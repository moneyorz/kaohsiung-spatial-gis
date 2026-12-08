import * as XLSX from 'xlsx';
import type { ImportedPointFeature, PointLayerDataset } from '../../../core/map/mapTypes';
import { locateKaohsiungDistrict } from '../../../core/crs/crsEngine';

/** Deterministic PRNG so demo hotspots are consistent across reloads */
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface HotspotSeed {
  label: string;
  lng: number;
  lat: number;
  count: number;
  spreadDeg: number;
  category: string;
  baseWeight: number;
}

const KAOHSIUNG_HOTSPOT_SEEDS: HotspotSeed[] = [
  { label: '漢神巨蛋商圈', lng: 120.3022, lat: 22.6696, count: 32, spreadDeg: 0.011, category: '商業零售', baseWeight: 85 },
  { label: '瑞豐夜市周邊', lng: 120.2998, lat: 22.6661, count: 24, spreadDeg: 0.008, category: '餐飲夜市', baseWeight: 92 },
  { label: '高雄車站核心', lng: 120.3026, lat: 22.6396, count: 26, spreadDeg: 0.012, category: '交通樞紐', baseWeight: 88 },
  { label: '三多／新堀江商圈', lng: 120.3036, lat: 22.6168, count: 28, spreadDeg: 0.013, category: '商業零售', baseWeight: 82 },
  { label: '駁二鹽埕港區', lng: 120.2816, lat: 22.6200, count: 20, spreadDeg: 0.009, category: '觀光休閒', baseWeight: 78 },
  { label: '夢時代亞灣區', lng: 120.3069, lat: 22.5951, count: 18, spreadDeg: 0.011, category: '商業零售', baseWeight: 80 },
  { label: '鳳山衛武營／大東', lng: 120.3545, lat: 22.6258, count: 25, spreadDeg: 0.016, category: '觀光休閒', baseWeight: 72 },
  { label: '左營高鐵生活圈', lng: 120.3075, lat: 22.6875, count: 16, spreadDeg: 0.012, category: '交通樞紐', baseWeight: 84 },
  { label: '楠梓科技園區', lng: 120.3108, lat: 22.7212, count: 14, spreadDeg: 0.015, category: '商業零售', baseWeight: 65 },
  { label: '小港機場／餐飲圈', lng: 120.3488, lat: 22.5672, count: 12, spreadDeg: 0.014, category: '交通樞紐', baseWeight: 68 },
  { label: '岡山火車站商圈', lng: 120.2952, lat: 22.7946, count: 11, spreadDeg: 0.015, category: '餐飲夜市', baseWeight: 62 },
  { label: '旗津海岸老街', lng: 120.2697, lat: 22.6143, count: 8, spreadDeg: 0.006, category: '觀光休閒', baseWeight: 70 },
  { label: '大寮鳳林商圈', lng: 120.3955, lat: 22.6042, count: 8, spreadDeg: 0.018, category: '餐飲夜市', baseWeight: 54 },
  { label: '旗山老街', lng: 120.4819, lat: 22.8872, count: 7, spreadDeg: 0.012, category: '觀光休閒', baseWeight: 66 },
  { label: '美濃民俗商圈', lng: 120.5416, lat: 22.8986, count: 6, spreadDeg: 0.015, category: '觀光休閒', baseWeight: 58 },
  { label: '林園市區', lng: 120.3962, lat: 22.5056, count: 6, spreadDeg: 0.012, category: '餐飲夜市', baseWeight: 52 },
];

export function createBuiltinKaohsiungHeatmapPoints(): PointLayerDataset {
  const rand = mulberry32(20260640);
  const points: ImportedPointFeature[] = [];
  let seq = 1;

  for (const seed of KAOHSIUNG_HOTSPOT_SEEDS) {
    for (let i = 0; i < seed.count; i++) {
      // Box-Muller Gaussian scatter for natural realistic hotspot clusters
      const u1 = Math.max(1e-6, rand());
      const u2 = rand();
      const z0 = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      const z1 = Math.sqrt(-2 * Math.log(u1)) * Math.sin(2 * Math.PI * u2);

      const lng = Number((seed.lng + z0 * seed.spreadDeg * 0.65).toFixed(6));
      const lat = Number((seed.lat + z1 * seed.spreadDeg * 0.65).toFixed(6));
      const district = locateKaohsiungDistrict(lng, lat);
      if (!district) continue;

      const weight = Math.max(10, Math.round(seed.baseWeight * (0.55 + rand() * 0.9)));
      const revenueMultiplier =
        seed.category === '商業零售' ? 4.2 : seed.category === '餐飲夜市' ? 2.1 : 1.5;
      const revenue = Math.max(15, Math.round(weight * revenueMultiplier * (0.7 + rand() * 0.8)));

      points.push({
        id: `demo-pt-${seq}`,
        name: `${seed.label} #${i + 1}`,
        category: seed.category,
        weight,
        numericFields: {
          人流熱度指數: weight,
          '預估月營收(萬)': revenue,
        },
        lng,
        lat,
        rawX: String(lng),
        rawY: String(lat),
        district,
        inKaohsiung: true,
      });
      seq++;
    }
  }

  return {
    id: 'builtin-kaohsiung-heatmap-demo',
    name: '高雄市模擬人流與商業熱點（內建範例）',
    sourceCrs: 'EPSG:4326',
    wasSwapped: false,
    wasConverted: false,
    weightColumnName: '人流熱度指數',
    numericFieldNames: ['人流熱度指數', '預估月營收(萬)'],
    points,
    visible: true,
    color: '#f97316',
  };
}

/** Export the exact built-in Kaohsiung demo hotspot dataset as an editable .xlsx file */
export function downloadBuiltinHeatmapSampleExcel(points?: ImportedPointFeature[]): void {
  const list = points && points.length > 0 ? points : createBuiltinKaohsiungHeatmapPoints().points;
  const rows = list.map((p) => ({
    名稱: p.name,
    類別: p.category || '',
    行政區: p.district || '',
    人流熱度指數: p.numericFields?.['人流熱度指數'] ?? p.weight,
    '預估月營收(萬)': p.numericFields?.['預估月營收(萬)'] ?? p.weight * 2,
    X_經度: p.lng,
    Y_緯度: p.lat,
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 22 },
    { wch: 12 },
    { wch: 10 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '高雄市熱力圖內建範例');
  XLSX.writeFile(wb, `高雄市熱力圖內建範例_${list.length}筆_GoogleMap.xlsx`);
}
