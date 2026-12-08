import type { ChoroplethDataset } from '../types';

const RAW_SAMPLE_ROWS: Array<{
  district: string;
  population: number;
  area: number;
  agingRate: number;
}> = [
  { district: '鳳山區', population: 356210, area: 26.76, agingRate: 18.4 },
  { district: '三民區', population: 332850, area: 19.79, agingRate: 20.8 },
  { district: '左營區', population: 197420, area: 19.38, agingRate: 18.9 },
  { district: '楠梓區', population: 193860, area: 25.83, agingRate: 15.6 },
  { district: '前鎮區', population: 180240, area: 19.12, agingRate: 21.5 },
  { district: '苓雅區', population: 163950, area: 8.15, agingRate: 22.9 },
  { district: '小港區', population: 155480, area: 45.44, agingRate: 17.8 },
  { district: '鼓山區', population: 141220, area: 14.75, agingRate: 19.6 },
  { district: '大寮區', population: 112150, area: 71.04, agingRate: 18.2 },
  { district: '仁武區', population: 97840, area: 36.08, agingRate: 13.4 },
  { district: '岡山區', population: 95680, area: 47.94, agingRate: 19.3 },
  { district: '林園區', population: 68140, area: 32.29, agingRate: 18.7 },
  { district: '路竹區', population: 50420, area: 48.43, agingRate: 19.8 },
  { district: '新興區', population: 49860, area: 1.98, agingRate: 24.7 },
  { district: '鳥松區', population: 44690, area: 24.59, agingRate: 19.5 },
  { district: '橋頭區', population: 42310, area: 25.94, agingRate: 16.4 },
  { district: '大樹區', population: 40780, area: 66.98, agingRate: 21.2 },
  { district: '美濃區', population: 37150, area: 120.03, agingRate: 27.6 },
  { district: '旗山區', population: 34420, area: 94.61, agingRate: 25.1 },
  { district: '梓官區', population: 34890, area: 11.60, agingRate: 20.6 },
  { district: '大社區', population: 33760, area: 26.58, agingRate: 18.3 },
  { district: '湖內區', population: 29540, area: 20.16, agingRate: 19.1 },
  { district: '茄萣區', population: 29120, area: 15.76, agingRate: 22.8 },
  { district: '燕巢區', population: 28930, area: 65.40, agingRate: 21.4 },
  { district: '阿蓮區', population: 27680, area: 34.62, agingRate: 21.9 },
  { district: '前金區', population: 27240, area: 1.86, agingRate: 24.1 },
  { district: '旗津區', population: 26520, area: 1.46, agingRate: 22.3 },
  { district: '鹽埕區', population: 22480, area: 1.42, agingRate: 26.4 },
  { district: '彌陀區', population: 18420, area: 14.78, agingRate: 21.7 },
  { district: '永安區', population: 13840, area: 22.61, agingRate: 20.9 },
  { district: '內門區', population: 13260, area: 95.62, agingRate: 27.9 },
  { district: '六龜區', population: 11840, area: 194.16, agingRate: 28.4 },
  { district: '杉林區', population: 11120, area: 104.00, agingRate: 26.8 },
  { district: '田寮區', population: 6580, area: 92.68, agingRate: 33.2 },
  { district: '甲仙區', population: 5620, area: 124.03, agingRate: 29.5 },
  { district: '桃源區', population: 4180, area: 928.98, agingRate: 15.1 },
  { district: '那瑪夏區', population: 3140, area: 252.99, agingRate: 13.8 },
  { district: '茂林區', population: 1910, area: 194.00, agingRate: 14.9 },
];

export function createBuiltinChoroplethDataset(): ChoroplethDataset {
  const records: Record<string, Record<string, number | null>> = {};
  for (const row of RAW_SAMPLE_ROWS) {
    records[row.district] = {
      population: row.population,
      density: Math.round(row.population / row.area),
      area: row.area,
      agingRate: row.agingRate,
    };
  }

  return {
    id: 'builtin-kaohsiung-demo',
    name: '高雄市 38 區內建範例統計資料',
    origin: 'builtin',
    metrics: [
      { id: 'population', label: '總人口數', unit: '人', decimals: 0 },
      { id: 'density', label: '人口密度', unit: '人/km²', decimals: 0 },
      { id: 'area', label: '土地面積', unit: 'km²', decimals: 2 },
      { id: 'agingRate', label: '高齡化比例', unit: '%', decimals: 1 },
    ],
    records,
  };
}
