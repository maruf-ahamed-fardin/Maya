#!/usr/bin/env bash
# Maya macOS & Linux Installer
# Usage: curl -fsSL https://raw.githubusercontent.com/maruf-ahamed-fardin/Maya/main/get.sh | bash
set -euo pipefail

REPO="maruf-ahamed-fardin/Maya"
API_URL="https://api.github.com/repos/${REPO}/releases/latest"

OS="$(uname -s)"
ARCH="$(uname -m)"

printf '\n  Maya — Voice-First AI Desktop Companion\n'
printf '  Fetching latest release from github.com/%s ...\n' "$REPO"

JSON="$(curl -fsSL -H 'User-Agent: Maya-Installer' "$API_URL")"

pick_asset() {
  local pattern="$1"
  printf '%s' "$JSON" | grep -oE '"browser_download_url":[[:space:]]*"[^"]+"' | sed -E 's/^"browser_download_url":[[:space:]]*"(.*)"$/\1/' | grep -E "$pattern" | head -n 1 || true
}

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

case "$OS" in
  Darwin)
    case "$ARCH" in
      arm64) URL="$(pick_asset 'aarch64\.dmg$|arm64\.dmg$')" ;;
      x86_64) URL="$(pick_asset 'x64\.dmg$|x86_64\.dmg$')" ;;
      *) echo "Unsupported macOS architecture: $ARCH" >&2; exit 1 ;;
    esac
    [ -n "$URL" ] || URL="$(pick_asset '\.dmg$')"
    [ -n "$URL" ] || { echo "No macOS DMG found on latest release. See https://github.com/${REPO}/releases" >&2; exit 1; }
    DMG="$TMP_DIR/Maya.dmg"
    printf '  Downloading %s ...\n' "$(basename "$URL")"
    curl -fL --progress-bar -o "$DMG" "$URL"
    MNT="$TMP_DIR/mnt"
    mkdir -p "$MNT"
    hdiutil attach -nobrowse -readonly -mountpoint "$MNT" "$DMG" >/dev/null
    APP_SRC="$(find "$MNT" -maxdepth 1 -name '*.app' | head -n 1)"
    [ -n "$APP_SRC" ] || { hdiutil detach -quiet "$MNT"; echo "No .app bundle inside DMG" >&2; exit 1; }
    rm -rf /Applications/Maya.app
    cp -R "$APP_SRC" /Applications/Maya.app
    hdiutil detach -quiet "$MNT"
    printf '\n  Installed /Applications/Maya.app!\n'
    printf '  Open Maya from Applications and paste your free Google AI Studio API key.\n\n'
    ;;
  Linux)
    [ "$ARCH" = "x86_64" ] || { echo "Unsupported Linux architecture: $ARCH (x86_64 supported)" >&2; exit 1; }
    URL="$(pick_asset '\.AppImage$')"
    [ -n "$URL" ] || { echo "No Linux AppImage found on latest release. See https://github.com/${REPO}/releases" >&2; exit 1; }
    DEST="${HOME}/.local/bin/maya.AppImage"
    mkdir -p "$(dirname "$DEST")"
    printf '  Downloading %s ...\n' "$(basename "$URL")"
    curl -fL --progress-bar -o "$DEST" "$URL"
    chmod +x "$DEST"
    printf '\n  Installed %s!\n' "$DEST"
    printf '  Run "%s" and paste your free Google AI Studio API key.\n\n' "$DEST"
    ;;
  *)
    echo "Unsupported OS: $OS. On Windows, run get.ps1 in PowerShell." >&2
    exit 1
    ;;
esac
