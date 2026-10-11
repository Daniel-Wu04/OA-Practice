#!/usr/bin/env bash
# Builds "Local Practice.app" (web app + Swift wrapper) and installs it into ~/Applications.
# Run from anywhere: pnpm app:build
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
REPO="$(cd "$APP_DIR/.." && pwd -P)"
BUNDLE="$APP_DIR/build/Local Practice.app"
INSTALLED="$HOME/Applications/Local Practice.app"
cd "$REPO"

# 1. Replacing the bundle under a running app would pull its files out from under it.
if pgrep -f "Local Practice.app/Contents/MacOS/LocalPractice" >/dev/null; then
  echo "Quit Local Practice first." >&2
  exit 1
fi

# 2. The web app the server will serve (web/dist).
pnpm --filter ./web build

# 3. The bundle, with the repo path written into Info.plist.
#    plutil sets the placeholder's value, so any character in the path is escaped correctly.
rm -rf "$BUNDLE"
mkdir -p "$BUNDLE/Contents/MacOS" "$BUNDLE/Contents/Resources"
PLIST="$BUNDLE/Contents/Info.plist"
cp "$APP_DIR/Info.plist" "$PLIST"
if [[ "$(/usr/libexec/PlistBuddy -c 'Print :LPRepoPath' "$PLIST")" != "__REPO_PATH__" ]]; then
  echo "app/Info.plist: LPRepoPath must be the __REPO_PATH__ placeholder." >&2
  exit 1
fi
plutil -replace LPRepoPath -string "$REPO" "$PLIST"
plutil -lint "$PLIST"

# 3b. The app icon, drawn in code (D50): PNGs → AppIcon.icns.
ICON_TMP="$(mktemp -d)"
trap 'rm -rf "$ICON_TMP"' EXIT
xcrun swift "$APP_DIR/Icon/make-icon.swift" "$ICON_TMP/AppIcon.iconset"
iconutil -c icns "$ICON_TMP/AppIcon.iconset" -o "$BUNDLE/Contents/Resources/AppIcon.icns"

# 4. The executable.
xcrun swiftc -O -swift-version 5 -target arm64-apple-macos14.0 \
  -framework AppKit -framework WebKit \
  "$APP_DIR"/Sources/*.swift \
  -o "$BUNDLE/Contents/MacOS/LocalPractice"

# 5. Ad-hoc signature (no developer account needed).
codesign --force --sign - "$BUNDLE"
codesign --verify "$BUNDLE"

# 6. Install.
mkdir -p "$HOME/Applications"
rm -rf "$INSTALLED"
ditto "$BUNDLE" "$INSTALLED"
echo "Installed: $INSTALLED"
