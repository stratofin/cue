# cue｜舞台段落遙控器

把音樂或影片載入電腦，標記「主歌 / 副歌 / 橋段」或任何自訂段落，
再用手機或 iPad 當遙控器：按一下就跳到該段、可循環、可設定何時接上。
適合邊唱邊控制伴奏，也適合簡報時控制影片段落。

## 怎麼用

1. **電腦**開 `/player`（播放端）
   - 選擇本機音樂/影片檔（只在瀏覽器播放，不會上傳；會存在這台電腦的瀏覽器裡，下次不用重選），或貼 YouTube 連結。
   - 一邊播放，聽到段落開始時按「＋主歌」「＋副歌」「＋自訂…」等按鈕，就會在當下時間新增段落；也可以手動輸入秒數（`1:23.5` 或 `83.5`）。
   - 每個段落可設定：名稱、顏色、起點、終點（空白＝到下一段）、**切換時機**、**播完後動作**。
2. 按右上角「房號 · 📱 遙控」，用手機**掃 QR code**（或在手機開 `/remote` 輸入房號）。
3. 手機上就會出現大大的段落按鈕：
   - 按段落 → 跳過去；**重複按同一段 → 一直回到那一段開頭**
   - 上一段 / 下一段 / 本段重來 / 播放暫停
   - 若在等待切換中，可按「立即跳」或「取消」；再按一次同一個段落也會立即跳

### 切換時機（按下按鈕後何時接上）

| 選項 | 說明 |
| --- | --- |
| 立即跳 | 馬上跳過去 |
| 等本段播完 | 目前段落結束時才接上 |
| 下一拍 / 下一小節 | 依 BPM 對齊拍點（可用「點拍算 BPM」，並按「現在是第一拍」對齊） |
| 延遲秒數 | 等設定的秒數後再跳 |
| 淡出淡入 | 設定秒數後，切換時會先淡出再淡入 |

每首歌有「預設切換時機」，每個段落也能單獨覆寫。

### 播完後動作

繼續往下播 / 循環本段 / 停住 / 接下一段 / 接指定段落 —— 可以排出自己的演出流程。

### 鍵盤與藍牙翻頁器（播放端）

`1`–`9`、`0` 跳段落 · `空白鍵` 播放/暫停 · `←` `→`（或簡報翻頁器的 PageUp/PageDown）上/下一段 ·
`Enter` 立即執行等待中的切換 · `Esc` 取消 · `R` 本段重來 · `M` 在目前時間加段落

### 存檔

設定會自動存在瀏覽器（localStorage）。可用「匯出 / 匯入」備份或搬到別台電腦（媒體檔本身不匯出，換電腦需重新選檔）。

---

## 部署到 Vercel

### 1. 建立 Supabase（免費，用來讓手機和電腦即時連線）

1. 到 <https://supabase.com> 註冊並 **New project**（免費方案即可，資料庫不會用到）。
2. 專案建立後，到 **Project Settings → API Keys**（或 **API**）複製：
   - **Project URL**（像 `https://xxxx.supabase.co`）
   - **anon / publishable key**（公開金鑰，可以放在前端）
3. 本專案只用 Supabase Realtime 的 Broadcast 功能傳遞按鈕訊號，不需要建立任何資料表。
   如果之後連不上，請到 **Realtime → Settings** 確認有允許公開頻道（public access）。

### 2. 匯入 Vercel

1. 到 <https://vercel.com/new>，選 **Import** `stratofin/cue` 這個 GitHub repo。
2. Framework 會自動偵測為 **Next.js**，其他設定不用改。
3. 在 **Environment Variables** 加入：

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | 上面的 Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 上面的 anon / publishable key |

4. 按 **Deploy**。之後每次推到 `main` 都會自動重新部署。
   （若部署後才加環境變數，要到 Deployments 按 **Redeploy** 才會生效。）

> 還沒設定 Supabase 也能用：播放端、段落、鍵盤快捷鍵都正常；遙控器只能在**同一台電腦同一個瀏覽器的另一個分頁**測試。

### 舞台使用小提醒

- 電腦與手機都需要連上網路（不必同一個 Wi‑Fi）。
- 手機遙控頁面會嘗試保持螢幕常亮；iPhone 可用 Safari「加入主畫面」當成 App 開。
- 第一次播放前請先在電腦上點一下播放，讓瀏覽器允許聲音。
- 房號固定存在電腦上，同一台電腦每次開都是同一個房號；要換可在 QR 視窗按「換新房號」。

---

## 本機開發

```bash
npm install
cp .env.example .env.local   # 填入 Supabase 設定（可留空）
npm run dev                  # http://localhost:3000
npm test                     # 段落邏輯測試
```

### 程式結構

- `app/player` 播放端、`app/remote` 遙控端
- `lib/cue-engine.ts` 播放引擎（跳段、切換時機、播完後動作、淡出淡入）
- `lib/engine.ts` 時間計算工具
- `lib/transport.ts` 即時連線（Supabase Realtime；未設定時改用 BroadcastChannel）
- `lib/media.ts` 本機檔案 / YouTube 播放器介面
- `lib/storage.ts` localStorage 設定與 IndexedDB 媒體檔

## 之後可以加

歌單連播、簡報模式（PDF/投影片換頁＋段落）、多人遙控權限、雲端同步設定。
