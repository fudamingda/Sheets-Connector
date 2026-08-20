# Sheets Connector

一個優雅且高效的全端整合控制面板，基於 Node.js 結合 Express 服務，並介接 Google Sheets API 與 Nodemailer 發信模組，前端則使用現代化 CSS 玻璃擬態設計（Glassmorphism）與 Chart.js 進行即時視覺化監控。

---

## 🚀 功能特色

- **伺服器健康檢測**：整合 `/health` 端點，支援前端即時對連線狀態進行輪詢。
- **資料整合看板**：預載 Chart.js 走勢圖，能視覺化呈現 Google Sheets 的寫入次數與郵件發送成功次數。
- **Google Sheets API 連接器**：自動偵測「第一個工作表」並讀寫試算表資料。
- **自動化信件發送**：排除已回覆名單，自動寄發感謝信給目標聯絡人，並將回覆狀態同步寫入試算表。

---

## 🛠️ 技術堆疊

- **Backend**: Node.js + Express.js
- **Frontend**: HTML5 / Vanilla CSS3 / Vanilla JS
- **Visuals**: Chart.js (CDN)
- **Integrations**: `googleapis` (Google Sheets API), `nodemailer` (SMTP 發信)
- **Configurations**: `dotenv` (環境變數讀取)

---

## 📁 專案目錄結構

```text
Sheets Connector/
├── assets/                          # 靜態多媒體資源庫
│   └── .gitkeep
├── public/                          # 前端網頁靜態資料夾
│   ├── index.html                   # 儀表板頁面結構
│   ├── style.css                    # 玻璃擬態樣式表
│   └── script.js                    # 前端互動與圖表邏輯
├── .env.example                     # 環境變數設定範本
├── server.js                        # Node.js Express 伺服器核心
├── package.json                     # 專案相依套件與指令定義
└── README.md                        # 專案說明文件
```

---

## 🔑 環境變數說明

本專案支援透過 `.env` 檔案或「作業系統環境變數」來設定參數。必填欄位如下：

| 變數名稱 | 說明 | 範例 |
| :--- | :--- | :--- |
| `EMAIL_USER` | Gmail 帳號 | `your-email@gmail.com` |
| `EMAIL_PASS` | Gmail 應用程式密碼（若包含空格，系統會自動排除） | `abcd efgh ijkl mnop` |
| `SPREADSHEET_ID` | Google 試算表 ID | `1a2b3c4d5e6f7g8h9i0j...` |
| `GOOGLE_APPLICATION_CREDENTIALS` | 服務帳戶憑證 JSON 檔案路徑 | `./credentials.json` |
| `PORT` | 伺服器監聽連接埠 (預設 3000) | `3000` |

### Windows 系統環境變數設定指令

如果您不想手動建立 `.env` 檔案，可以使用以下指令將環境變數直接匯入 Windows 命令列環境：

#### 1. 使用 Command Prompt (cmd)
```cmd
set EMAIL_USER=your-email@gmail.com
set EMAIL_PASS=abcd efgh ijkl mnop
set SPREADSHEET_ID=your-google-spreadsheet-id
set GOOGLE_APPLICATION_CREDENTIALS=./credentials.json
set PORT=3000
```

#### 2. 使用 PowerShell
```powershell
$env:EMAIL_USER="your-email@gmail.com"
$env:EMAIL_PASS="abcd efgh ijkl mnop"
$env:SPREADSHEET_ID="your-google-spreadsheet-id"
$env:GOOGLE_APPLICATION_CREDENTIALS="./credentials.json"
$env:PORT="3000"
```

---

## 🔌 API 規格說明

### 1. 伺服器狀態檢測 (Health Check)
- **Path**: `GET /health`
- **Response (200 OK)**:
  ```json
  { "ok": true }
  ```

### 2. 試算表資料預覽 (Preview Data)
- **Path**: `GET /api/preview`
- **Response (200 OK)**:
  - 成功且有資料：
    ```json
    {
      "headers": ["姓名", "Email", "是否自動回覆"],
      "data": [
        {
          "_rowIndex": 2,
          "姓名": "張三",
          "Email": "zhangsan@example.com",
          "是否自動回覆": ""
        },
        {
          "_rowIndex": 3,
          "姓名": "李四",
          "Email": "lisi@example.com",
          "是否自動回覆": "Y"
        }
      ]
    }
    ```
  - 無資料：
    ```json
    {
      "headers": [],
      "data": []
    }
    ```
- **Error Response (500 Internal Server Error)**:
  ```json
  { "error": "無法從 Google 試算表讀取資料" }
  ```

### 3. 執行信件自動派發與狀態回寫 (Execute Automation)
- **Path**: `POST /api/execute`
- **Description**: 尋找第一個工作表中有 `姓名`、`Email`、`是否自動回覆` 三個必要欄位的資料，若「是否自動回覆」為空，則寄送感謝信，寄送成功後將該儲存格內容回寫更新為 `Y`。
- **Response (200 OK)**:
  ```json
  {
    "message": "執行完成",
    "processed": 1
  }
  ```
- **Error Response (400 Bad Request)**:
  ```json
  { "error": "找不到必要的欄位 (姓名, Email, 是否自動回覆)" }
  ```
- **Error Response (500 Internal Server Error)**:
  ```json
  { "error": "執行任務失敗" }
  ```

---

## ⚡ 快速開始與啟動

### 1. 安裝相依套件
```bash
npm install
```

### 2. 準備憑證與變數
- 將 Google Cloud Platform 產生的金鑰 `.json` 檔案命名為 `credentials.json` 置於根目錄下。
- 設定上面的環境變數（使用 `.env` 檔案或在 Windows 終端執行 `SET` 命令）。

### 3. 啟動伺服器
```bash
# 開發監控模式
npm run dev

# 生產模式啟動
npm start
```
