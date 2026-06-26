# 🎒 微縮樂園 (Weisuo Paradise) — 3D WebGL 沉浸式校園社交遊戲

微縮樂園是一款基於 **React + Three.js (WebGL) + Supabase** 開發的沉浸式 3D 線上社交遊戲。玩家可以控制可愛的 3D 小木偶在微縮校園的各個地標中自由探索、與線上玩家或模擬居民相遇、遊玩主題迷你遊戲，並透過溫馨的「卡片交換儀式」締結友誼。

本專案採用**完全開源、零託管成本**的架構設計。前端可直接部署於免費的 **GitHub Pages**，後端則完全架設在 **Supabase 免費方案**之上，非常適合學習、二次開發或作為個人開源作品分享！

---

## 🌟 核心特色

* 🎮 **3D 沉浸式校園**：基於 Three.js 打造的精緻 3D 地圖，支援滑鼠拖曳視角旋轉、鍵盤 WASD / 方向鍵控制木偶行走。
* ☕ **五大主題場景**：校園大門、露天咖啡廳 (☕)、圖書館 (📖)、運動場跑道 (🏃)、中庭花園 (🌳)、音樂教室 (🎵)。
* 💬 **即時多人連線與聊天**：整合 Supabase Presence 技術，可在地圖上即時看見其他在線玩家的走動，並進行一對一即時打字聊天。
* 🎯 **地標主題迷你遊戲**：
  * **運動場**：像素風 3D 障礙奔跑跳躍遊戲。
  * **音樂教室**：考驗反應力的節奏點擊打擊遊戲。
  * **中庭花園（許願池）**：拋擲金幣許願的物理模擬小遊戲。
* 🎴 **角色卡交換儀式**：添加好友時觸發精緻的 3D 卡片翻轉動畫，解鎖對方的聯絡資訊，並記錄在手帳通訊錄中。
* 🎵 ** procedural 音訊引擎**：使用 Web Audio API 原生合成的輕快背景音樂與豐富的 8-bit 互動音效，不需加載任何龐大的 MP3 檔案，音質純淨且載入極快。

---

## 🛠️ 開源部署與本機運行指南

想要擁有自己專屬的微縮樂園，或者分享給朋友玩，只需按照以下三個步驟進行：

### 步驟 1：建立免費的 Supabase 後端

1. 前往 [Supabase 官網](https://supabase.com/) 註冊免費帳號。
2. 建立一個新專案（Project），記下你的 **Project URL** 與 **API Anon Key**。
3. 進入專案的左側選單，點擊 **SQL Editor** -> **New Query**。
4. 打開本專案根目錄下的 [`schema.sql`](./schema.sql) 檔案，將裡面的 SQL 語法複製，貼上至 Supabase 的 SQL 編輯器中，點擊 **Run**。
   * *這將會自動建立所有必備的資料表（`profiles`、`messages`、`friendships`、`invite_codes`）並配置好安全策略（RLS）與即時同步。*

*(選用)* 如果你需要產生註冊用的邀請碼，可以在 Supabase 的 `invite_codes` 資料表中手動新增幾筆資料，例如：`code = 'CAMPUS2026', is_used = false`。

---

### 步驟 2：在本機運行遊戲

1. 克隆（Clone）本專案代碼至本機：
   ```bash
   git clone <你的 GitHub 倉庫網址>
   cd weisuo-paradise
   ```
2. 安裝套件依賴項：
   ```bash
   npm install
   ```
3. 設定環境變數：
   * 在專案根目錄下，將 `.env.example` 檔案複製並命名為 `.env`：
     ```bash
     cp .env.example .env
     ```
   * 打開 `.env`，將你在 Supabase 取得的網址與 Key 填入：
     ```env
     VITE_SUPABASE_URL=https://你的專案ID.supabase.co
     VITE_SUPABASE_ANON_KEY=你的匿名金鑰
     ```
4. 啟動本地開發伺服器：
   ```bash
   npm run dev
   ```
   *打開瀏覽器訪問 `http://localhost:5173` 即可開始遊玩！*

---

### 步驟 3：部署至免費的 GitHub Pages

本專案已內建 **GitHub Actions 自動部署工作流**。

1. 在 GitHub 上建立一個新的**公開（Public）**代碼倉庫。
2. 將你的本機代碼推送到該 GitHub 倉庫的 `main` 分支。
3. 前往 GitHub 倉庫的 **Settings** -> **Actions** -> **General**，確認 **Workflow permissions** 設定為 **Read and write permissions**（允許寫入以發布網頁）。
4. 每次你推送代碼時，GitHub 網頁中的 **Actions** 頁籤會自動開始編譯並發布。
5. 部署完成後，在 GitHub 倉庫的 **Settings** -> **Pages**，將 **Source** 設定為 `Deploy from a branch`，分支選擇 `gh-pages`，資料夾選擇 `/ (root)`。
   * *稍等一分鐘，你就可以透過 `https://<你的 GitHub 帳號>.github.io/<倉庫名稱>/` 在線上與朋友連線遊玩了！*

---

## 📂 專案結構簡介

```text
weisuo-paradise/
├── .github/workflows/   # GitHub Actions 自動部署設定
│   └── deploy.yml
├── public/              # 靜態資源檔 (Icons, Favicon)
├── src/
│   ├── assets/          # 3D 紋理與視覺素材
│   ├── App.jsx          # 遊戲主邏輯與 UI 介面
│   ├── Campus3D.jsx     # 3D Canvas React 包裝組件
│   ├── Campus3DManager.js # Three.js 核心 3D 場景與物理/相機控制器
│   ├── SoundManager.js  # Web Audio API 原生音訊合成與音效管理器 (BGM 核心)
│   ├── MultiplayerManager.js # Supabase 即時連線協調器
│   ├── MiniGames.jsx    # 運動場跑跳、節奏打擊、中庭許願池等小遊戲實作
│   └── main.jsx
├── schema.sql           # 一鍵初始化 Supabase 資料庫的 SQL 指令碼
├── vite.config.js       # Vite 編譯設定 (已配置支援 GitHub Pages 的相對路徑)
└── README.md            # 本說明文件
```

---

## 📜 開源許可與致謝

* 本專案架構完全免費開源，歡迎自由 Fork、修改或作為學術交流使用。
* 特別感謝原創的 3D 與音訊技術分享，讓本校園樂園能夠以超輕量、免伺服器成本的優雅之姿呈現。
