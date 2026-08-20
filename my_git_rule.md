# Git 提交與分支管理規範

本文件旨在建立團隊統一的 Git 使用標準，提升代碼審查（Code Review）效率，並確保版本變更歷史清晰可追溯。

## 📌 1. Commit Message 規範

我們採用社區通用的 **Angular 規範**。每條 Commit 訊息應包含：**Header（類型與範圍）**、**Body（詳細描述）** 和 **Footer（關閉的 Issue）**。

### 1.1 格式範例
```text
<type>(<scope>): <subject>

<body>

<footer>
```

### 1.2 Type（類型）說明
必須使用以下其中一個標籤來開頭：

*   **feat**: 新增功能（Feature）。
*   **fix**: 修復錯誤（Bug fix）。
*   **docs**: 僅修改文件（Documentation）。
*   **style**: 不影響代碼含義的修改（如：空格、格式化、補上分號等）。
*   **refactor**: 代碼重構（既不是修復錯誤，也不是新增功能的代碼更改）。
*   **perf**: 提升效能的代碼更改。
*   **test**: 新增或修改現有的測試代碼。
*   **chore**: 構建程序或輔助工具的變更（如：修改 npm 依賴、CI/CD 腳本）。
*   **revert**: 撤銷之前的某次 Commit。

### 1.3 範例參考
*   `feat(auth): 新增 Google 第三方登入功能`
*   `fix(cart): 修復購物車在特定情況下數量計算錯誤的問題`
*   `docs(readme): 更新本地開發環境安裝步驟說明`

---

## 🌿 2. 分支管理規範 (Git Flow 簡化版)

專案主要維護以下幾種分支：

### 2.1 長期分支
*   **main / master**: 線上產品環境分支。此分支的代碼必須是隨時可發佈、穩定且經過測試的。
*   **develop**: 開發主分支。所有新功能開發完成後，都會合併回此分支進行整合測試。

### 2.2 短期分支
*   **feature/* (功能分支)**:
    *   說明：從 `develop` 切出，用於開發新功能。
    *   命名：`feature/功能名稱` 或 `feature/issue-號碼`（例如：`feature/user-profile`）。
    *   合併：開發完成後，提交 Pull Request (PR) 合併回 `develop`。
*   **hotfix/* (緊急修復分支)**:
    *   說明：從 `main` 切出，用於緊急修復線上正式環境的重大問題。
    *   命名：`hotfix/問題簡述`（例如：`hotfix/login-crash`）。
    *   合併：修復並測試完成後，必須同時合併回 `main` 與 `develop`。

---

## 🚀 3. 合併與部署流程

1.  **保持同步**：在開始開發前，或準備提交 PR 前，請務必先拉取最新代碼：
    ```bash
    git checkout develop
    git pull origin develop
    ```
2.  **提交 PR**：不允許直接推送到 `main` 或 `develop` 分支。所有變更必須透過 Pull Request。
3.  **代碼審查**：每個 PR 至少需要 **1 位團隊成員** 審查（Approve）後方可合併。
4.  **拒絕髒 Commit**：合併前建議使用 `git rebase` 整理 Commit 歷史，避免過多「fix」、「test」等無意義的無效 Commit。
