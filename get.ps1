# Maya Windows Installer
# Usage: irm https://raw.githubusercontent.com/maruf-ahamed-fardin/Maya/main/get.ps1 | iex
$ErrorActionPreference = 'Stop'

$Repo = 'maruf-ahamed-fardin/Maya'
$ApiUrl = "https://api.github.com/repos/$Repo/releases/latest"

Write-Host ''
Write-Host '  Maya — Voice-First AI Desktop Companion (Windows Installer)' -ForegroundColor Cyan
Write-Host "  Fetching latest release from github.com/$Repo ..." -ForegroundColor Gray

try {
  $Release = Invoke-RestMethod -Uri $ApiUrl -Headers @{ 'User-Agent' = 'Maya-Installer' }
} catch {
  throw "Could not fetch the latest Maya release from $ApiUrl. Check your internet connection or download manually from https://github.com/$Repo/releases"
}

$Asset = $Release.assets | Where-Object { $_.name -like '*-setup.exe' } | Select-Object -First 1
if (-not $Asset) {
  throw "No Windows installer (*-setup.exe) was found on release $($Release.tag_name). Download manually from https://github.com/$Repo/releases"
}

$TempDir = Join-Path $env:TEMP 'maya-install'
New-Item -ItemType Directory -Force -Path $TempDir | Out-Null
$Installer = Join-Path $TempDir $Asset.name

Write-Host "  Downloading $($Asset.name) ($($Release.tag_name)) ..." -ForegroundColor Cyan
Invoke-WebRequest -Uri $Asset.browser_download_url -OutFile $Installer -UseBasicParsing

Write-Host '  Running Maya installer ...' -ForegroundColor Cyan
$Proc = Start-Process -FilePath $Installer -Wait -PassThru
if ($Proc.ExitCode -ne 0) {
  throw "Maya installer exited with code $($Proc.ExitCode)."
}

$AppExe = Join-Path $env:LOCALAPPDATA 'Maya\maya.exe'
Write-Host ''
Write-Host '  Maya installed successfully!' -ForegroundColor Green
if (Test-Path $AppExe) {
  Write-Host "  Binary: $AppExe" -ForegroundColor Gray
}
Write-Host '  Next: launch Maya from the Start Menu and paste your free Google AI Studio API key.' -ForegroundColor White
Write-Host '  Say "Maya ..." or "Hey Maya ..." to start talking hands-free.' -ForegroundColor Cyan
Write-Host ''
