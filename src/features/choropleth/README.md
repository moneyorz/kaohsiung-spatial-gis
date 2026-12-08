# `src/features/choropleth/` — 面量圖獨立模組

本資料夾完全獨立承載 **高雄市 38 行政區面量圖** 功能，不混雜點位或街道探索控制項。

## 設計重點
- **底圖政策**：固定 `basemap.policy = 'disabled'`（放大時保持純淨面量圖，不載入街道圖）。
- **資料與分級**：支援匯入 `.xlsx/.xls/.csv`、下載標準 38 區範本；預設 5 等份（可調 2–10 級），支援等距、等分位、自然間斷（Jenks）與手動斷點。
- **配色與高對比區界**：預設漸層（7 組預設＋雙色自訂＋反轉＋轉純色微調）、自訂 N 色純色（7 組預設＋逐級調色），並自動連動雙層高對比區界線確保邊界清晰不吃色。
- **標籤與出圖**：支援全顯示／全隱藏／前 5 名／市區重點／38 區個別勾選、自動拉線標註，以及依當前縮放百分比截取局部或全市高畫質 PNG。

## 檔案索引
- `ChoroplethWorkspace.tsx`：面量圖主工作區
- `types.ts`：面量圖專屬型別
- `data/palettes.ts`：7 組漸層與 7 組純色預設配色
- `data/sampleData.ts`：內建高雄市 38 區範例統計資料
- `utils/classification.ts`：分級演算法與色階計算
- `utils/excelImport.ts`：面量圖 Excel 解析與範本產生器
- `components/`：`ChoroplethSidebar.tsx`、`LegendOverlay.tsx`、`InspectorDrawer.tsx`、`ExcelImportModal.tsx`
