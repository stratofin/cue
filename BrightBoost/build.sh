#!/bin/bash
# 編譯 BrightBoost 並包成 BrightBoost.app（ad-hoc 簽名）
set -euo pipefail
cd "$(dirname "$0")"
swift build -c release
APP=build/BrightBoost.app
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp .build/release/BrightBoost "$APP/Contents/MacOS/BrightBoost"
cp Info.plist "$APP/Contents/Info.plist"
cp Resources/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
codesign --force --sign - "$APP"
echo "Built $APP"
