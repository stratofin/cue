# BrightBoost

讓 M1 Pro / M1 Max / M2+ MacBook Pro 的 Liquid Retina XDR 螢幕在一般（SDR）內容下突破約 500 nits 的亮度上限的選單列小工具。

## 原理
1. 在螢幕角落放一個 1×1 的 Metal EDR 視窗，色值 > 1.0，讓 macOS 打開 XDR 的 HDR headroom（背光拉高）。
2. 用顯示器 gamma 表把整個畫面乘上倍率（最多不超過目前 headroom），SDR 內容就跟著變亮。
3. 結束 App 時還原 ColorSync 原本的 gamma。

## 功能
- 彩度／對比補償滑桿（0–100%，預設 80%）：冪次曲線讓黑色更沉、顏色不偏白
- 選單列滑桿：100%–200% 線性亮度（約 500–1000 nits，預設 140%），三色等比例增亮不改彩度
- 快捷鍵 ⌃⌥⌘B 開關
- 過熱（thermalState serious 以上）自動暫停
- 電量 < 20% 且未接電源自動暫停
- 登入時自動啟動（需把 App 放在「應用程式」資料夾）

## 編譯
```bash
./build.sh
open build/BrightBoost.app
```
只需要 Command Line Tools 的 Swift，不需要 Xcode 專案。

注意：不要和 BrightIntosh 同時執行，兩者都會改 gamma 表。
