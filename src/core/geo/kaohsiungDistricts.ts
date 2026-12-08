import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import districtsRaw from './kaohsiung_districts.json';
import maskRaw from './kaohsiung_mask.json';
import outlineRaw from './kaohsiung_outline.json';
import type { DistrictFeatureProps } from '../map/mapTypes';

export const KAOHSIUNG_38_DISTRICTS = [
  '鹽埕區', '鼓山區', '左營區', '楠梓區', '三民區', '新興區', '前金區', '苓雅區',
  '前鎮區', '旗津區', '小港區', '鳳山區', '林園區', '大寮區', '大樹區', '大社區',
  '仁武區', '鳥松區', '岡山區', '橋頭區', '燕巢區', '田寮區', '阿蓮區', '路竹區',
  '湖內區', '茄萣區', '永安區', '彌陀區', '梓官區', '旗山區', '美濃區', '六龜區',
  '甲仙區', '杉林區', '內門區', '茂林區', '桃源區', '那瑪夏區',
] as const;

export const KAOHSIUNG_DISTRICTS_GEO = districtsRaw as unknown as FeatureCollection<
  Polygon | MultiPolygon,
  DistrictFeatureProps
>;
export const KAOHSIUNG_MASK_GEO = maskRaw as unknown as FeatureCollection;
export const KAOHSIUNG_OUTLINE_GEO = outlineRaw as unknown as FeatureCollection;

export const KAOHSIUNG_DISTRICT_PROPS: DistrictFeatureProps[] =
  KAOHSIUNG_DISTRICTS_GEO.features.map((f) => f.properties);

const DISTRICT_SET = new Set<string>(KAOHSIUNG_38_DISTRICTS);

const ALIAS_MAP: Record<string, string> = {
  塩埕: '鹽埕區',
  塩埕區: '鹽埕區',
  鹽程: '鹽埕區',
  鹽程區: '鹽埕區',
  那瑪夏: '那瑪夏區',
};

/** Normalize Kaohsiung district strings such as "左營" / "高雄市左營區" / "塩埕" -> "左營區" / "鹽埕區" */
export function normalizeKaohsiungDistrict(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim();
  if (!s) return null;
  s = s.replace(/^高雄市\s*/u, '').replace(/\s+/g, '');
  if (DISTRICT_SET.has(s)) return s;
  if (ALIAS_MAP[s]) return ALIAS_MAP[s];
  if (!s.endsWith('區') && DISTRICT_SET.has(`${s}區`)) {
    return `${s}區`;
  }
  for (const dist of KAOHSIUNG_38_DISTRICTS) {
    const short = dist.replace(/區$/, '');
    if (s.includes(dist) || s.includes(short)) {
      return dist;
    }
  }
  return null;
}
