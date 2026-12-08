# 高雄市空間分析地圖系統 — 系統架構與核心規範 (`ARCHITECTURE.md`)

> 本文件為本專案的最高架構指導原則。所有已實作與未來擴充的獨立空間分析模組（如面量圖、熱力圖、環域分析、點位群聚等）皆須嚴格遵守以下核心規範與目錄分層。

---

## 一、不可違反的 4 大核心鐵則

1. **全程鎖定高雄市（Kaohsiung-Only Mask）**
   - 範圍限定為 **高雄市本島 38 個行政區**（含旗津，排除東沙／南沙群島）。
   - 無論地圖怎麼無限拉遠或拉近，**其他縣市與外海全程完全不顯示**。
   - 技術實作：`src/core/map/KaohsiungBaseMap.tsx` 永遠將全球反向遮罩圖層 `KAOHSIUNG_MASK_LAYER_ID`（`kaohsiung-mask-layer`）置於所有圖層之上。任何新功能掛載自訂圖層時，**必須將圖層插入於 `KAOHSIUNG_MASK_LAYER_ID` 之前**，確保圖塊、點位或熱力圖光暈絕不外溢高雄市界。

2. **多尺度底圖策略（依功能模組決定是否載入街道圖）**
   - 核心引擎支援 `disabled`（純區界，放大不載入街道圖）、`auto_on_zoom`（拉遠看行政區界，拉近自動載入 Google 街道圖）與 `always_on`。
   - **面量圖（Choropleth）**：固定 `policy: 'disabled'`，放大時只專注於純淨面量圖與出圖，不載入街道圖。
   - **熱力圖（Heatmap）與未來街區分析模組**：啟用 `policy: 'auto_on_zoom'`，拉近自動載入 Google 街道圖（附 NLSC / OSM 備援），且嚴格裁切於高雄市內。

3. **Google Map（WGS84 / `EPSG:4326`）為主的座標防呆與詢問轉換**
   - 所有內部地圖渲染與空間運算一律採用 **Google Map 標準經緯度 `WGS84 (EPSG:4326)` `[lng, lat]`**。
   - 凡涉及匯入座標檔案之模組，一律呼叫共用核心 `src/core/crs/`：
     1. **先檢查 X/Y 軸是否相反**（如經緯度寫反、東／北距對調）。
     2. **再檢查座標系是否非 Google Map**（如 `TWD97 EPSG:3826`、`TWD67 EPSG:3828`、`Web Mercator EPSG:3857`、度分秒 `DMS`）。
     3. 若發現異常，系統自動研判來源座標系並預演轉換結果（含高雄市 38 區命中率檢核與 TWD97/TWD67 交叉比對），**必須明確詢問使用者同意後才執行轉換**，絕不默默偷轉。

4. **功能模組高度隔離（Feature Isolation）**
   - 每一個獨立空間分析功能都必須放在 `src/features/<feature-name>/` 自己專屬的資料夾內。
   - **禁止跨功能互相直接 import**（例如 `heatmap` 不可直接 import `choropleth` 內部元件）；若兩個以上功能需要共用邏輯，必須先抽離至 `src/core/` 或 `src/shared/`。

---

## 二、目錄架構總覽

```text
地圖系統/
├── ARCHITECTURE.md                     # 本文件：系統核心規範與目錄藍圖
├── docs/
│   └── FEATURE_DEV_GUIDE.md            # 新增獨立功能模組標準 SOP 與範例
├── scripts/
│   └── build-kaohsiung-geo.mjs         # 內政部 1:10,000 高雄 38 區 GeoJSON + 反向遮罩建置腳本
└── src/
    ├── main.tsx                        # 進入點（掛載 AppShell）
    ├── index.css                       # 全域樣式與 Tailwind
    ├── app/                            # 應用程式外殼與功能註冊中心
    │   ├── AppShell.tsx                # 頂部模組切換列＋全域主題（深／淺色）
    │   └── featureRegistry.ts          # 統一註冊所有獨立功能模組
    ├── core/                           # 【共用核心與基層】（所有功能共同繼承）
    │   ├── README.md
    │   ├── geo/                        # 高雄 38 區 GeoJSON、反向遮罩、外框、區名正規化
    │   ├── map/                        # KaohsiungBaseMap 共用地圖引擎與底圖設定
    │   ├── crs/                        # proj4 台灣座標轉換、X/Y 對調偵測、PointImportModal
    │   ├── labels/                     # 行政區標籤與自動不交叉拉線標註引擎
    │   └── export/                     # 所見即所得局部／全市高畫質 PNG 匯出核心
    ├── shared/                         # 【共用通用工具】
    │   └── utils/colorContrast.ts      # 數字格式化、漸層插值、WCAG 高對比邊界線運算
    └── features/                       # 【獨立功能模組區】
        ├── choropleth/                 # 面量圖獨立模組（純面量圖功能）
        ├── heatmap/                    # 熱力圖獨立模組（已建好骨架，待擴充細部規格）
        └── buffer/                     # 環域分析獨立模組（準備中）
```

---

## 三、已註冊功能模組狀態

| 模組 ID | 名稱 | 資料夾位置 | 街道底圖策略 | 狀態 |
| :--- | :--- | :--- | :--- | :--- |
| `choropleth` | 面量圖 | `src/features/choropleth/` | `disabled`（放大不載入街道） | ✅ v1 完成 |
| `heatmap` | 熱力圖 | `src/features/heatmap/` | `auto_on_zoom`（拉近載入街道） | ✅ v1 完成（KDE / Hexbin / Grid + 自動參數推薦） |
| `buffer` | 環域分析 | `src/features/buffer/` | `auto_on_zoom`（規劃中） | 🚧 準備中 |
