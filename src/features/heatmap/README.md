# `src/features/heatmap/` — 高雄市空間熱力圖獨立模組

本資料夾完全獨立承載 **高雄市多演算法空間熱力圖** 功能，共用 `src/core/` 底層（高雄市專屬反向遮罩、拉近自動載入 Google 街道圖、Google Map 座標系檢核與詢問轉換、局部 PNG 匯出）。

## 核心能力
- **三種空間熱力演算法自由切換**：
  - **平滑核密度估計（KDE）**：支援 4 種真實數學核函數（**四次方 Quartic / 高斯 Gaussian / 線性三角 Triangular / 均勻圓核 Uniform**），並支援切換 **實際地理距離（公尺）** 與 **螢幕像素自適應（px）**。
  - **六角蜂巢網格（Hexbin）** 與 **方格網格（Square Grid）**：以真實地理公尺切分，支援點數、權重總和、平均值、最大值 4 種聚合與懸停互動查表。
- **資料驅動自動參數推薦（`utils/autoDefaults.ts`）**：透過 2D Silverman 自動頻寬估計法，在匯入新資料或點擊「自動最佳化」時依點位分佈密度自動推薦最佳半徑、格距、權重與雜訊門檻。
- **視覺微調與底圖控制**：7 組專業熱力色帶（支援反轉）、強度與低熱度雜訊濾除門檻、原始點位／38 區界線／標籤開關、以及拉近自動載入 Google 街道圖（或純淨簡報底圖）。

## 檔案索引
- `HeatmapWorkspace.tsx`：熱力圖獨立工作區
- `types.ts`：演算法、核函數、網格聚合與設定檔型別
- `data/colorRamps.ts`：7 組熱力色帶與 256 階 RGBA LUT
- `data/samplePoints.ts`：240+ 筆高雄市真實座標模擬熱點（含 4 類別與權重）
- `utils/kdeEngine.ts`：真地理距離多核函數 KDE 運算引擎
- `utils/spatialGridEngine.ts`：真地理距離六角蜂巢與方格聚合引擎
- `utils/autoDefaults.ts`：2D Silverman 自動預設參數推薦引擎
- `components/`：`HeatmapSidebar.tsx`、`HeatmapLegend.tsx`、`HeatmapStatsDrawer.tsx`
