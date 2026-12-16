#!/bin/bash
# 打包成 BrightBoost.dmg（拖進「應用程式」安裝）
set -euo pipefail
cd "$(dirname "$0")"
./build.sh
STAGE=build/dmg
rm -rf "$STAGE" build/BrightBoost.dmg
mkdir -p "$STAGE"
ditto build/BrightBoost.app "$STAGE/BrightBoost.app"
ln -s /Applications "$STAGE/Applications"
cat > "$STAGE/安裝說明.txt" <<'TXT'
BrightBoost 安裝說明

1. 把 BrightBoost 拖到右邊的「應用程式」資料夾。
2. 第一次打開會被擋（因為沒有 Apple 開發者簽名）：
   打開「系統設定」→「隱私權與安全性」，往下捲找到 BrightBoost，按「強制打開」。
3. 打開後選單列會出現太陽圖示。快捷鍵 ⌃⌥⌘B 開關。

注意：
- 只有 Liquid Retina XDR 螢幕（14/16 吋 MacBook Pro M1 Pro 以後）能增亮。
  MacBook Air 的螢幕沒有 HDR 空間，打開後選單會顯示「無法增亮」。
- 不要和 BrightIntosh 同時開。
TXT
hdiutil create -volname BrightBoost -srcfolder "$STAGE" -ov -format UDZO build/BrightBoost.dmg >/dev/null
echo "Built build/BrightBoost.dmg"
