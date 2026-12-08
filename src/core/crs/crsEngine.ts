import proj4 from 'proj4';
import {
  KAOHSIUNG_DISTRICTS_GEO,
  normalizeKaohsiungDistrict,
} from '../geo/kaohsiungDistricts';
import type { ImportedPointFeature, SupportedCrsId } from '../map/mapTypes';

// Standard Taiwan CRS definitions (EPSG:3826 TWD97 TM2 & EPSG:3828 TWD67 TM2)
proj4.defs(
  'EPSG:3826',
  '+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs'
);
proj4.defs(
  'EPSG:3828',
  '+proj=tmerc +lat_0=0 +lon_0=121 +k=0.9999 +x_0=250000 +y_0=0 +ellps=aust_SA +towgs84=-752,-358,-179,0,0,0,0 +units=m +no_defs'
);

export const CRS_LABELS: Record<SupportedCrsId, string> = {
  'EPSG:4326': 'Google Map 標準經緯度 (WGS84 / EPSG:4326)',
  'EPSG:3826': 'TWD97 二度分帶 TM2 (EPSG:3826)',
  'EPSG:3828': 'TWD67 舊制二度分帶 TM2 (EPSG:3828)',
  'EPSG:3857': 'Web 麥卡托公尺座標 (EPSG:3857)',
  DMS_WGS84: '度分秒格式經緯度 (DMS → WGS84)',
  UNKNOWN: '未知或超出台灣範圍之座標系',
};

function pointInRing(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(lng: number, lat: number, rings: number[][][]): boolean {
  if (!rings.length || !pointInRing(lng, lat, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (pointInRing(lng, lat, rings[i])) return false;
  }
  return true;
}

/** Exact Point-in-Polygon lookup against Kaohsiung's 38 mainland districts */
export function locateKaohsiungDistrict(lng: number, lat: number): string | null {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (lng < 120.16 || lng > 121.06 || lat < 22.45 || lat > 23.49) return null;

  for (const feat of KAOHSIUNG_DISTRICTS_GEO.features) {
    const [minX, minY, maxX, maxY] = feat.properties.bbox;
    if (lng < minX || lng > maxX || lat < minY || lat > maxY) continue;

    if (feat.geometry.type === 'Polygon') {
      if (pointInPolygonCoords(lng, lat, feat.geometry.coordinates)) {
        return feat.properties.name;
      }
    } else if (feat.geometry.type === 'MultiPolygon') {
      for (const poly of feat.geometry.coordinates) {
        if (pointInPolygonCoords(lng, lat, poly)) {
          return feat.properties.name;
        }
      }
    }
  }
  return null;
}

export function parseCoordinateValue(raw: unknown): { value: number | null; isDms: boolean } {
  if (raw === null || raw === undefined || raw === '') {
    return { value: null, isDms: false };
  }
  if (typeof raw === 'number') {
    return { value: Number.isFinite(raw) ? raw : null, isDms: false };
  }
  const str = String(raw).trim();
  if (!str) return { value: null, isDms: false };

  const dmsRegex = /^([+-]?\d+(?:\.\d+)?)\s*[°度]\s*(\d+(?:\.\d+)?)?\s*['′分]?\s*(\d+(?:\.\d+)?)?\s*["″秒]?\s*([NSEWnsew])?$/;
  const m = str.match(dmsRegex);
  if (m) {
    const deg = parseFloat(m[1]);
    const min = m[2] ? parseFloat(m[2]) : 0;
    const sec = m[3] ? parseFloat(m[3]) : 0;
    const hemi = (m[4] || '').toUpperCase();
    let dec = Math.abs(deg) + min / 60 + sec / 3600;
    if (deg < 0 || hemi === 'S' || hemi === 'W') dec = -dec;
    return { value: Number.isFinite(dec) ? dec : null, isDms: true };
  }

  const cleaned = str.replace(/,/g, '').replace(/[NSEWnsew°度]/g, '').trim();
  const num = Number(cleaned);
  return { value: Number.isFinite(num) ? num : null, isDms: false };
}

export function transformPairToWgs84(
  x: number,
  y: number,
  sourceCrs: SupportedCrsId,
  swapXY: boolean
): [number, number] | null {
  const inX = swapXY ? y : x;
  const inY = swapXY ? x : y;
  if (!Number.isFinite(inX) || !Number.isFinite(inY)) return null;

  try {
    if (sourceCrs === 'EPSG:4326' || sourceCrs === 'DMS_WGS84') {
      return [inX, inY];
    }
    if (sourceCrs === 'EPSG:3826' || sourceCrs === 'EPSG:3828' || sourceCrs === 'EPSG:3857') {
      const [lng, lat] = proj4(sourceCrs, 'EPSG:4326', [inX, inY]);
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        return [lng, lat];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export interface RawPointRowInput {
  id: string;
  name: string;
  category?: string;
  weight?: unknown;
  numericFields?: Record<string, number>;
  rawX: unknown;
  rawY: unknown;
  sourceDistrict?: unknown;
}

export interface Tm2ComparisonStats {
  twd97InKaohsiung: number;
  twd67InKaohsiung: number;
  twd97DistrictMatch: number;
  twd67DistrictMatch: number;
  hasDistrictCrossCheck: boolean;
  headerHint: 'EPSG:3826' | 'EPSG:3828' | null;
}

export interface CrsAnalysisResult {
  isGoogleMapStandard: boolean;
  needsUserConfirmation: boolean;
  detectedCrs: SupportedCrsId;
  xySwapped: boolean;
  severity: 'ok' | 'warning' | 'error';
  headline: string;
  explanation: string;
  totalRows: number;
  validCoordRows: number;
  invalidCoordRows: number;
  inKaohsiungCount: number;
  outsideKaohsiungCount: number;
  tm2Comparison?: Tm2ComparisonStats;
  points: ImportedPointFeature[];
}

function median(nums: number[]): number {
  if (nums.length === 0) return NaN;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

function inRange(v: number, min: number, max: number): boolean {
  return Number.isFinite(v) && v >= min && v <= max;
}

export function evaluateWithExplicitCrs(
  rows: RawPointRowInput[],
  sourceCrs: SupportedCrsId,
  xySwapped: boolean,
  overrideMeta?: {
    headline?: string;
    explanation?: string;
    tm2Comparison?: Tm2ComparisonStats;
  }
): CrsAnalysisResult {
  const points: ImportedPointFeature[] = [];
  let validCoordRows = 0;
  let invalidCoordRows = 0;
  let inKaohsiungCount = 0;
  let outsideKaohsiungCount = 0;

  for (const row of rows) {
    const px = parseCoordinateValue(row.rawX);
    const py = parseCoordinateValue(row.rawY);
    if (px.value === null || py.value === null) {
      invalidCoordRows++;
      continue;
    }
    validCoordRows++;

    const pair = transformPairToWgs84(px.value, py.value, sourceCrs, xySwapped);
    if (!pair) {
      invalidCoordRows++;
      continue;
    }

    const [lng, lat] = pair;
    const district = locateKaohsiungDistrict(lng, lat);
    const inKaohsiung = district !== null;
    if (inKaohsiung) inKaohsiungCount++;
    else outsideKaohsiungCount++;

    const rawWeight =
      row.weight !== undefined && row.weight !== null && row.weight !== ''
        ? Number(String(row.weight).replace(/,/g, ''))
        : 1;
    const weight = Number.isFinite(rawWeight) && rawWeight > 0 ? rawWeight : 1;

    points.push({
      id: row.id,
      name: row.name,
      category: row.category,
      weight,
      numericFields: row.numericFields,
      lng: Number(lng.toFixed(6)),
      lat: Number(lat.toFixed(6)),
      rawX: String(row.rawX ?? ''),
      rawY: String(row.rawY ?? ''),
      district,
      inKaohsiung,
      sourceDistrictColValue: row.sourceDistrict ? String(row.sourceDistrict) : null,
    });
  }

  const isGoogleMapStandard = sourceCrs === 'EPSG:4326' && !xySwapped;
  const needsUserConfirmation = !isGoogleMapStandard;

  let severity: 'ok' | 'warning' | 'error' = 'ok';
  if (sourceCrs === 'UNKNOWN' || validCoordRows === 0 || inKaohsiungCount === 0) {
    severity = 'error';
  } else if (needsUserConfirmation || outsideKaohsiungCount > 0) {
    severity = 'warning';
  }

  const defaultHeadline = isGoogleMapStandard
    ? `符合 Google Map 標準座標系（WGS84）`
    : xySwapped && sourceCrs === 'EPSG:4326'
      ? `偵測到 X/Y 軸相反（緯度與經度對調）`
      : xySwapped
        ? `偵測到 X/Y 軸相反，且座標系為 ${CRS_LABELS[sourceCrs]}`
        : `座標系非 Google Map（WGS84），研判為 ${CRS_LABELS[sourceCrs]}`;

  const defaultExplanation = isGoogleMapStandard
    ? `共 ${validCoordRows} 筆有效座標，其中 ${inKaohsiungCount} 筆準確落在高雄市 38 區內。`
    : `系統已預先試算轉換至 Google Map (WGS84)：轉換後共有 ${inKaohsiungCount} / ${validCoordRows} 筆落在高雄市 38 區內。請確認是否同意由系統自動轉換？`;

  return {
    isGoogleMapStandard,
    needsUserConfirmation,
    detectedCrs: sourceCrs,
    xySwapped,
    severity,
    headline: overrideMeta?.headline ?? defaultHeadline,
    explanation: overrideMeta?.explanation ?? defaultExplanation,
    totalRows: rows.length,
    validCoordRows,
    invalidCoordRows,
    inKaohsiungCount,
    outsideKaohsiungCount,
    tm2Comparison: overrideMeta?.tm2Comparison,
    points,
  };
}

/**
 * Shared Core CRS Detection Engine (Google Map WGS84 first):
 * 1. Check whether X and Y axes are swapped.
 * 2. Check whether CRS differs from Google Map WGS84 (EPSG:4326).
 * 3. For TM2, cross-check Kaohsiung 38-district boundaries + header hints to distinguish TWD97 vs TWD67.
 * 4. Return diagnostic preview so UI always ASKS user before converting.
 */
export function analyzeCoordinateRows(
  rows: RawPointRowInput[],
  xColName = '',
  yColName = ''
): CrsAnalysisResult {
  const xs: number[] = [];
  const ys: number[] = [];
  let dmsCount = 0;

  for (const r of rows) {
    const px = parseCoordinateValue(r.rawX);
    const py = parseCoordinateValue(r.rawY);
    if (px.value !== null && py.value !== null) {
      xs.push(px.value);
      ys.push(py.value);
      if (px.isDms || py.isDms) dmsCount++;
    }
  }

  if (xs.length === 0) {
    return evaluateWithExplicitCrs(rows, 'UNKNOWN', false, {
      headline: '找不到可解析的數值座標',
      explanation: '請確認所選的 X 與 Y 欄位包含有效的經緯度或平面座標數值。',
    });
  }

  const medX = median(xs);
  const medY = median(ys);
  const headerCombined = `${xColName} ${yColName}`.toLowerCase();

  if (inRange(medX, 118.0, 123.5) && inRange(medY, 20.5, 26.5)) {
    if (dmsCount > 0) {
      return evaluateWithExplicitCrs(rows, 'DMS_WGS84', false, {
        headline: '偵測到度分秒格式（DMS），非標準 Google Map 十進位座標',
        explanation:
          '檔案座標使用度分秒文字格式（如 22°37\'38"），系統可自動轉換為 Google Map 標準十進位經緯度（WGS84）。是否同意轉換？',
      });
    }
    return evaluateWithExplicitCrs(rows, 'EPSG:4326', false);
  }

  if (inRange(medX, 20.5, 26.5) && inRange(medY, 118.0, 123.5)) {
    const crs: SupportedCrsId = dmsCount > 0 ? 'DMS_WGS84' : 'EPSG:4326';
    return evaluateWithExplicitCrs(rows, crs, true, {
      headline: '偵測到 X / Y 軸相反！（緯度與經度欄位對調）',
      explanation: `X 欄中位數為 ${medX.toFixed(4)}（緯度範圍）、Y 欄中位數為 ${medY.toFixed(4)}（經度範圍），與 Google Map 標準 [經度, 緯度] 順序相反。系統已自動預演對調修正，是否同意轉換並載入？`,
    });
  }

  const isNormalTm2 = inRange(medX, 120000, 380000) && inRange(medY, 2380000, 2850000);
  const isSwappedTm2 = inRange(medX, 2380000, 2850000) && inRange(medY, 120000, 380000);

  if (isNormalTm2 || isSwappedTm2) {
    const swapped = isSwappedTm2;
    const headerHint: 'EPSG:3826' | 'EPSG:3828' | null = /67|twd67/.test(headerCombined)
      ? 'EPSG:3828'
      : /97|twd97|3826/.test(headerCombined)
        ? 'EPSG:3826'
        : null;

    const eval97 = evaluateWithExplicitCrs(rows, 'EPSG:3826', swapped);
    const eval67 = evaluateWithExplicitCrs(rows, 'EPSG:3828', swapped);

    let match97 = 0;
    let match67 = 0;
    let hasDistrictCrossCheck = false;

    for (let i = 0; i < eval97.points.length; i++) {
      const p97 = eval97.points[i];
      const p67 = eval67.points[i];
      const expectedDist = normalizeKaohsiungDistrict(p97.sourceDistrictColValue);
      if (expectedDist) {
        hasDistrictCrossCheck = true;
        if (p97.district === expectedDist) match97++;
        if (p67?.district === expectedDist) match67++;
      }
    }

    let bestCrs: 'EPSG:3826' | 'EPSG:3828' = 'EPSG:3826';
    if (headerHint) {
      bestCrs = headerHint;
    } else if (hasDistrictCrossCheck && match67 !== match97) {
      bestCrs = match67 > match97 ? 'EPSG:3828' : 'EPSG:3826';
    } else if (eval67.inKaohsiungCount > eval97.inKaohsiungCount) {
      bestCrs = 'EPSG:3828';
    }

    const tm2Comparison: Tm2ComparisonStats = {
      twd97InKaohsiung: eval97.inKaohsiungCount,
      twd67InKaohsiung: eval67.inKaohsiungCount,
      twd97DistrictMatch: match97,
      twd67DistrictMatch: match67,
      hasDistrictCrossCheck,
      headerHint,
    };

    const chosenEval = bestCrs === 'EPSG:3826' ? eval97 : eval67;
    const swapNote = swapped ? '同時偵測到 X/Y 軸相反（北距與東距對調），' : '';
    const clueNote = headerHint
      ? `（依據欄位名稱線索研判為 ${bestCrs === 'EPSG:3826' ? 'TWD97' : 'TWD67'}）`
      : hasDistrictCrossCheck
        ? `（經行政區交叉比對：TWD97 吻合 ${match97} 筆 vs TWD67 吻合 ${match67} 筆）`
        : `（高雄市內命中率：TWD97 ${eval97.inKaohsiungCount} 筆 vs TWD67 ${eval67.inKaohsiungCount} 筆；因兩者相差約 850 公尺，建議確認來源制式）`;

    return {
      ...chosenEval,
      tm2Comparison,
      headline: swapped
        ? `偵測到 X/Y 軸相反，且座標系為 ${CRS_LABELS[bestCrs]}`
        : `座標系不屬於 Google Map (WGS84)，系統研判為 ${CRS_LABELS[bestCrs]}`,
      explanation: `${swapNote}檔案為台灣二度分帶公尺座標而非 Google Map 經緯度${clueNote}。是否同意自動轉換為 Google Map (WGS84) 並載入？`,
    };
  }

  const isNormal3857 = inRange(medX, 13150000, 13700000) && inRange(medY, 2400000, 2980000);
  const isSwapped3857 = inRange(medX, 2400000, 2980000) && inRange(medY, 13150000, 13700000);
  if (isNormal3857 || isSwapped3857) {
    return evaluateWithExplicitCrs(rows, 'EPSG:3857', isSwapped3857, {
      headline: isSwapped3857
        ? '偵測到 X/Y 軸相反，且座標系為 Web Mercator (EPSG:3857)'
        : '座標系不屬於 Google Map 經緯度，研判為 Web Mercator (EPSG:3857)',
      explanation:
        '檔案為 Web 麥卡托公尺座標，非標準經緯度（WGS84）。系統可自動轉換為 Google Map 標準經緯度，是否同意轉換？',
    });
  }

  return evaluateWithExplicitCrs(rows, 'UNKNOWN', false, {
    headline: '座標系錯誤或超出高雄市／台灣合理範圍',
    explanation: `偵測到 X 中位數 ${medX.toFixed(2)}、Y 中位數 ${medY.toFixed(2)}，不符合 Google Map (WGS84)、TWD97/67 二度分帶或 Web Mercator 台灣範圍。請檢查欄位選擇或手動指定座標系。`,
  });
}
