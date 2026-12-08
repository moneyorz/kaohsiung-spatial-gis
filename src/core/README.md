# `src/core/` — 共用核心與基層模組

本資料夾存放所有空間分析功能共同依賴的核心底層，**不得包含單一功能模組（如面量圖或熱力圖）的專屬業務邏輯**。

## 子目錄職責

| 子目錄 | 職責說明 | 主要檔案 |
| :--- | :--- | :--- |
| `geo/` | 高雄市本島 38 行政區真實 GeoJSON、全球反向遮罩、外框與區名容錯正規化 | `kaohsiung_districts.json`, `kaohsiung_mask.json`, `kaohsiung_outline.json`, `kaohsiungDistricts.ts` |
| `map/` | 高雄市專屬 MapLibre 地圖核心元件、底圖圖磚設定（Google / NLSC / OSM）、遮罩錨點 `KAOHSIUNG_MASK_LAYER_ID` | `KaohsiungBaseMap.tsx`, `basemapConfig.ts`, `mapTypes.ts` |
| `crs/` | 以 Google Map (`EPSG:4326`) 為主標準之座標檢核與 `proj4` 轉換引擎（先判 X/Y 對調、再判 TWD97/TWD67/3857/DMS 並明確詢問確認） | `crsEngine.ts`, `PointImportModal.tsx` |
| `labels/` | 行政區名稱／數值標籤與自動不交叉肘形拉線標註引擎 | `leaderLines.ts` |
| `export/` | 所見即所得局部／全市高解析度 PNG 合成匯出核心與視窗 | `exportPng.ts`, `ExportModal.tsx` |
