# Fast Maya updater for Windows (updates UI + sidecar without downloading/reinstalling the full .exe).
# Usage:
#   .\scripts\update-live.ps1           # Sync directly from this local repo (offline, ~2 sec)
#   .\scripts\update-live.ps1 -Remote   # Download lightweight maya-live.zip from GitHub (no .exe download)
#   .\scripts\update-live.ps1 -Full     # Run full .exe installer from GitHub Releases (for Rust changes)
param(
  [switch]$Remote,
  [switch]$Full,
  [switch]$NoLaunch,
  [string]$Repo = 'maruf-ahamed-fardin/Maya'
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot

if ($Full) {
  $running = Get-Process -Name 'maya', 'maya-node', 'maya-voice', 'maya-hands' -ErrorAction SilentlyContinue
  if ($running) {
    Write-Host 'Stopping running Maya before full update...' -ForegroundColor Gray
    $running | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 700
  }
  Write-Host 'Running full Maya Windows installer from GitHub Releases...' -ForegroundColor Cyan
  & (Join-Path $RepoRoot 'get.ps1')
  exit $LASTEXITCODE
}

$DataRoot = if ($env:MAYA_DATA_DIR) { Join-Path $env:MAYA_DATA_DIR 'Maya\Data' } else { Join-Path $env:USERPROFILE 'Maya\Data' }
$LiveDir = Join-Path $DataRoot 'live'

function Find-MayaExe {
  $proc = Get-Process -Name 'maya' -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($proc -and $proc.Path -and (Test-Path $proc.Path)) { return $proc.Path }
  $candidates = @(
    (Join-Path $env:USERPROFILE 'Maya\maya.exe'),
    (Join-Path $env:LOCALAPPDATA 'Maya\maya.exe'),
    (Join-Path $env:ProgramFiles 'Maya\maya.exe')
  )
  foreach ($c in $candidates) {
    if ($c -and (Test-Path $c)) { return $c }
  }
  return $null
}

$MayaExe = Find-MayaExe
$InstallDir = if ($MayaExe) { Split-Path -Parent $MayaExe } else { $null }
$TempStage = Join-Path ([System.IO.Path]::GetTempPath()) ("maya-live-stage-" + [guid]::NewGuid().ToString('N').Substring(0, 8))

try {
  if ($Remote) {
    Write-Host "Fetching lightweight Maya live bundle from github.com/$Repo ..." -ForegroundColor Cyan
    $TagBases = @(
      "https://github.com/$Repo/releases/download/live-latest",
      "https://github.com/$Repo/releases/latest/download"
    )
    $Manifest = $null
    $BaseUsed = $null
    foreach ($base in $TagBases) {
      try {
        $Manifest = Invoke-RestMethod -Uri "$base/live-manifest.json" -Headers @{ 'User-Agent' = 'Maya-LiveUpdater' }
        $BaseUsed = $base
        break
      } catch { }
    }
    if (-not $Manifest -or -not $BaseUsed) {
      throw "No live bundle found on GitHub Releases for $Repo. Run locally without -Remote, or trigger the Live Bundle workflow on GitHub."
    }
    $ZipUrl = "$BaseUsed/maya-live.zip"
    $ZipPath = "$TempStage.zip"
    Invoke-WebRequest -Uri $ZipUrl -OutFile $ZipPath -UseBasicParsing
    $Hash = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($Manifest.sha256 -and ($Hash -ne $Manifest.sha256.ToLowerInvariant())) {
      throw "Checksum mismatch on maya-live.zip (expected $($Manifest.sha256), got $Hash)."
    }
    New-Item -ItemType Directory -Force -Path $TempStage | Out-Null
    if (Get-Command tar.exe -ErrorAction SilentlyContinue) {
      & tar.exe -xf $ZipPath -C $TempStage
      if ($LASTEXITCODE -ne 0) { throw "tar.exe failed extracting $ZipPath" }
    } else {
      Expand-Archive -Path $ZipPath -DestinationPath $TempStage -Force
    }
    Remove-Item $ZipPath -Force -ErrorAction SilentlyContinue
    Write-Host "Verified live bundle (commit $($Manifest.commit), base v$($Manifest.baseVersion))." -ForegroundColor Gray
  } else {
    $SidecarDir = Join-Path $RepoRoot 'showcase\tauri\sidecar'
    if (-not (Test-Path (Join-Path $SidecarDir 'node_modules\esbuild'))) {
      Write-Host 'Installing sidecar dependencies (one-time)...' -ForegroundColor Yellow
      Push-Location $SidecarDir
      try { npm ci } finally { Pop-Location }
    }
    Write-Host 'Bundling Maya UI + sidecar from local repo...' -ForegroundColor Cyan
    node (Join-Path $RepoRoot 'scripts\pack-live.mjs') --stage $TempStage
    if ($LASTEXITCODE -ne 0) { throw "pack-live.mjs failed with exit code $LASTEXITCODE" }
  }

  # Stop running Maya processes so sidecar files aren't locked while swapping.
  $running = Get-Process -Name 'maya', 'maya-node', 'maya-voice', 'maya-hands' -ErrorAction SilentlyContinue
  if ($running) {
    Write-Host 'Stopping running Maya...' -ForegroundColor Gray
    $running | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 700
  }

  # 1) Populate ~/Maya/Data/live/ (used by LiveAssets + live sidecar in updated builds).
  New-Item -ItemType Directory -Force -Path $LiveDir | Out-Null
  foreach ($sub in @('dist', 'sidecar')) {
    $target = Join-Path $LiveDir $sub
    if (Test-Path $target) { Remove-Item $target -Recurse -Force }
    Copy-Item (Join-Path $TempStage $sub) $target -Recurse -Force
  }
  Copy-Item (Join-Path $TempStage 'base-version.txt') (Join-Path $LiveDir 'base-version.txt') -Force

  # 2) Also mirror sidecar/ directly into the installed Maya folder so even existing builds get sidecar updates immediately.
  if ($InstallDir -and (Test-Path $InstallDir)) {
    $InstallSidecar = Join-Path $InstallDir 'sidecar'
    if (Test-Path $InstallSidecar) { Remove-Item $InstallSidecar -Recurse -Force }
    Copy-Item (Join-Path $TempStage 'sidecar') $InstallSidecar -Recurse -Force
    Write-Host "Updated sidecar in $InstallSidecar" -ForegroundColor Green
  }

  Write-Host "Updated live bundle in $LiveDir" -ForegroundColor Green

  if (-not $NoLaunch -and $MayaExe -and (Test-Path $MayaExe)) {
    Write-Host "Relaunching $MayaExe ..." -ForegroundColor Cyan
    Start-Process -FilePath $MayaExe
  } elseif (-not $MayaExe) {
    Write-Host 'Note: No installed maya.exe found yet. Install once via get.ps1 or GitHub Releases.' -ForegroundColor Yellow
  }
} finally {
  if (Test-Path $TempStage) { Remove-Item $TempStage -Recurse -Force -ErrorAction SilentlyContinue }
}
