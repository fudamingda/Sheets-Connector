# Cloudflare 免費版部署指南 (使用官方 `cf` CLI)

本專案已升級支援 Cloudflare 最新 **`cf` CLI** 與 **`cloudflare.config.ts`** 架構（參考 [Use `cf` with coding agents](https://developers.cloudflare.com/cf/agents/)），可 100% 免費部署於 **Cloudflare Workers + Static Assets**。

---

## 1. 準備環境變數 (`.dev.vars`)

為了安全起見，Cloudflare 不將 `credentials.json` 打包進程式碼，而是透過環境變數 (Secrets) 注入。

1. 複製專案根目錄的 `.dev.vars.example` 並重新命名為 **`.dev.vars`**：
   ```bash
   cp .dev.vars.example .dev.vars
   ```
2. 打開 `.dev.vars` 並填入您的真實設定：
   ```ini
   EMAIL_USER=您的Gmail帳號@gmail.com
   EMAIL_PASS=您的16位元Gmail應用程式密碼
   SPREADSHEET_ID=您的Google試算表ID
   GOOGLE_CREDENTIALS_JSON={"type":"service_account", ...整份 credentials.json 壓縮成一行的內容...}
   ```
   > **提示**：`GOOGLE_CREDENTIALS_JSON` 只需把您原本 `credentials.json` 檔案裡的所有內容移除換行（變成單行 JSON 字串）貼上即可。

---

## 2. 本機開發與測試 (`cf dev`)

在專案目錄下執行：

```bash
npm run dev
# 或直接執行
cf dev
```

啟動後打開瀏覽器前往終端機顯示的網址（預設為 `http://localhost:5173`）：
- 首頁會自動載入 `public/` 底下的 Cyberpunk 數據儀表板。
- `/api/preview` 與 `/api/execute` 會在本地模擬的 Cloudflare Edge Worker 中執行。

---

## 3. 部署到 Cloudflare 免費帳號 (`cf deploy`)

### 步驟 1：登入 Cloudflare 免費帳號
首次部署前，請在終端機執行：

```bash
cf auth login
```
這會自動開啟瀏覽器，請登入您的 Cloudflare 免費帳號並點擊 **Allow (允許授權)**。

### 步驟 2：先預覽部署 (Dry Run，不會實際發送請求)
根據 [Use `cf` with coding agents](https://developers.cloudflare.com/cf/agents/) 建議，您可以先用 `--dry-run` 檢查建置與設定：

```bash
cf deploy --dry-run
```

### 步驟 3：正式部署並一鍵上傳環境變數 (Secrets)
當 `.dev.vars` 已經填好您的憑證後，執行以下指令即可將前端網頁、後端 Worker 與 4 個機密變數一次部署上線：

```bash
cf deploy --secrets-file .dev.vars
```
（之後若只修改程式碼、不需重傳變數，直接執行 `cf deploy` 或 `npm run deploy` 即可！）

部署完成後，終端機會顯示您的專屬免費網址（例如 `https://google-sheets-connector.<您的子網域>.workers.dev`），打開即可直接使用！
