# 高雄市空間分析地圖系統（Kaohsiung Spatial GIS）

專為 **高雄市本島 38 個行政區** 打造之模組化空間分析平台，全程採用反向遮罩隱藏其他縣市與外海，支援拉近載入 Google 街道圖與跨電腦雲端部署。

- 🌐 **線上應用網址（GitHub Pages）**：`https://moneyorz.github.io/kaohsiung-spatial-gis/`
- 📦 **GitHub 儲存庫**：`https://github.com/moneyorz/kaohsiung-spatial-gis`
- 📐 **系統架構與擴充規範**：詳見 [ARCHITECTURE.md](./ARCHITECTURE.md) 與 [docs/FEATURE_DEV_GUIDE.md](./docs/FEATURE_DEV_GUIDE.md)

---

## 核心功能模組

### 1. 面量圖（`src/features/choropleth/`）
- 高雄市 38 區真實邊界，放大時保持純淨面量圖（不載入街道圖）。
- 支援匯入 `.xlsx / .xls / .csv`（自動對應「左營＝左營區」），並可一鍵下載完整 38 區內建範例。
- 預設 5 等份（可自訂 2–10 級；等距、等分位、自然間斷 Jenks、手動斷點）。
- 漸層／純色各 7 組專業配色＋自動雙層高對比區界線，不吃色。
- 行政區名稱顯示控制（全顯／全隱／前 5 名／市區重點／個別勾選、9–24px 字體）＋圖形太小時自動不交叉拉線標註。
- 依當前縮放百分比所見即所得截取 **局部或全市高解析度 PNG**，支援 JSON 設定檔存讀。

### 2. 熱力圖（`src/features/heatmap/`）
- 三種空間演算法一鍵切換：**平滑 KDE（四次方／高斯／線性／均勻 4 種核函數）**、**六角蜂巢（Hexbin）**、**方格網格（Grid）**。
- 支援實際地理距離（公尺）與螢幕像素（px）雙模式，內建 2D Silverman 自動最佳參數推薦。
- 共用 Google Map (`WGS84`) 座標系檢核核心：優先偵測 X/Y 軸對調、自動研判 TWD97 / TWD67 / Web Mercator / DMS 並明確詢問使用者確認後轉換。
- 支援多數值權重欄位隨時切換、分類篩選、7 組專業熱力色帶、雜訊門檻、拉近自動載入 Google 街道圖（嚴格裁切於高雄市內）與局部 PNG 出圖。

---

## 跨電腦同步與本機啟動

### 在另一台電腦首次取得專案
```bash
git clone https://github.com/moneyorz/kaohsiung-spatial-gis.git
cd kaohsiung-spatial-gis
```
Windows 可直接**點兩下 `啟動地圖系統.bat`**（會自動安裝套件並開啟瀏覽器），或手動執行：
```bash
npm install
npm run dev
```

### 跨電腦修改同步指令
- 開始修改前，先拉取最新版本：
  ```bash
  git pull
  ```
- 修改完成後，推送回 GitHub（推送至 `main` 後會自動重新部署更新 GitHub Pages 線上版）：
  ```bash
  git add .
  git commit -m "說明這次修改內容"
  git push
  ```
