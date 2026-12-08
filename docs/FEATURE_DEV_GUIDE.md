# 新增獨立空間分析功能模組指南 (`FEATURE_DEV_GUIDE.md`)

當未來要新增任何新功能（例如 **熱力圖 `heatmap`**、**環域分析 `buffer`**、**點位群聚 `cluster`**、**測距面積 `measure`**），請嚴格依照以下 5 步驟施工，確保所有模組維持一致的架構與核心品質。

---

## 標準資料夾範本

在 `src/features/<feature-id>/` 下建立獨立資料夾：

```text
src/features/<feature-id>/
├── README.md                  # 簡述本模組功能、輸入格式與專屬設定
├── types.ts                   # 本模組專屬 TypeScript 型別
├── <Feature>Workspace.tsx     # 本模組主畫面（掛載 KaohsiungBaseMap 與專屬面板）
├── components/                # 本模組專屬側邊欄、圖例、視窗元件
├── utils/                     # 本模組專屬演算法與資料處理
└── data/                      # 本模組預設色帶或範例資料
```

---

## 步驟 1：掛載共用高雄市地圖核心 (`KaohsiungBaseMap`)

永遠透過 `src/core/map/KaohsiungBaseMap.tsx` 渲染地圖，**不要自行重新 new `maplibregl.Map`**。

### 關鍵規則：自訂圖層必須插入在遮罩之下
透過 `onMapReady(map)` callback 掛載本模組的 GeoJSON Source 與 Layer 時，**第二參數必須傳入 `KAOHSIUNG_MASK_LAYER_ID`**：

```tsx
import { KAOHSIUNG_MASK_LAYER_ID } from '../../core/map/basemapConfig';

const handleMapReady = useCallback((map: maplibregl.Map) => {
  map.addSource('my-feature-src', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });

  // 重要：插入在 KAOHSIUNG_MASK_LAYER_ID 之前，確保任何圖形與光暈都只顯示在高雄市內！
  map.addLayer(
    {
      id: 'my-feature-layer',
      type: 'heatmap', // 或 circle / fill / line
      source: 'my-feature-src',
      paint: { /* ... */ },
    },
    KAOHSIUNG_MASK_LAYER_ID
  );
}, []);
```

---

## 步驟 2：決定本模組的街道底圖策略 (`basemap.policy`)

- 若本模組屬於統計主題圖、放大時不需要街道干擾（如面量圖）→ 設定 `policy: 'disabled'`。
- 若本模組需要在拉近時對照街道地標（如熱力圖、門市環域分析）→ 設定 `policy: 'auto_on_zoom'`（預設 `streetZoomThreshold: 12.2`）。

---

## 步驟 3：凡涉及座標點位匯入，一律共用 `src/core/crs/`

不要在個別模組重寫座標轉換，直接引入：
- `src/core/crs/PointImportModal.tsx`（含 X/Y 對調檢查、WGS84/TWD97/TWD67 自動研判與明確詢問視窗、權重欄、高雄 38 區落點檢核）
- `src/core/crs/crsEngine.ts`（`analyzeCoordinateRows`、`locateKaohsiungDistrict`）

---

## 步驟 4：需要局部／全市出圖時，共用 `src/core/export/`

直接呼叫 `exportViewportToPng()` 與 `<ExportModal />`，將本模組的圖例轉為標準 `ExportLegendItem[]` 傳入，即可自動獲得依目前縮放百分比所見即所得的高畫質 PNG 匯出功能。

---

## 步驟 5：註冊至統一外殼 (`src/app/`)

1. 在 `src/core/map/mapTypes.ts` 的 `FeatureModuleId` 聯集型別中加入新模組 ID。
2. 在 `src/app/featureRegistry.ts` 的 `FEATURE_MODULES` 陣列登記模組名稱、圖示與資料夾路徑。
3. 在 `src/app/AppShell.tsx` 根據 `activeFeature` 條件掛載 `<YourFeatureWorkspace />`。
4. 更新根目錄 `ARCHITECTURE.md` 的模組狀態表。
