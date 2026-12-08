import type { ImportedPointFeature } from '../../../core/map/mapTypes';
import type { HeatmapConfig } from '../types';

const REF_LAT = 22.85;
const METERS_PER_DEG_LAT = 110742;
const METERS_PER_DEG_LNG = 111320 * Math.cos((REF_LAT * Math.PI) / 180);

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export interface AutoHeatmapRecommendation {
  radiusMeters: number;
  radiusPixels: number;
  cellSizeMeters: number;
  useWeight: boolean;
  intensity: number;
  noiseThreshold: number;
  summaryNote: string;
}

/**
 * Data-driven spatial parameter estimator using 2D Silverman's Rule of Thumb
 * + point density heuristics so every newly imported dataset immediately renders
 * with sensible, crisp defaults (while still letting the user adjust freely).
 */
export function computeAutoHeatmapDefaults(
  points: ImportedPointFeature[],
  hasWeightColumn: boolean
): AutoHeatmapRecommendation {
  const n = points.length;
  if (n < 2) {
    return {
      radiusMeters: 1000,
      radiusPixels: 28,
      cellSizeMeters: 750,
      useWeight: false,
      intensity: 1.4,
      noiseThreshold: 0.04,
      summaryNote: '點位數量較少，套用預設 1,000m 半徑與 750m 網格',
    };
  }

  // Project to local Kaohsiung meters
  const xs = points.map((p) => p.lng * METERS_PER_DEG_LNG);
  const ys = points.map((p) => p.lat * METERS_PER_DEG_LAT);

  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let varX = 0;
  let varY = 0;
  for (let i = 0; i < n; i++) {
    varX += (xs[i] - meanX) ** 2;
    varY += (ys[i] - meanY) ** 2;
  }
  const stdX = Math.sqrt(varX / n);
  const stdY = Math.sqrt(varY / n);
  const stdDist = Math.sqrt((stdX * stdX + stdY * stdY) / 2);

  // Robust spread via Interquartile Range (prevents one far mountain outlier from blowing up downtown radius!)
  const sortedX = [...xs].sort((a, b) => a - b);
  const sortedY = [...ys].sort((a, b) => a - b);
  const iqrX = (percentile(sortedX, 0.75) - percentile(sortedX, 0.25)) / 1.349;
  const iqrY = (percentile(sortedY, 0.75) - percentile(sortedY, 0.25)) / 1.349;
  const robustSpread = Math.sqrt((iqrX * iqrX + iqrY * iqrY) / 2);

  const sigma = robustSpread > 50 ? Math.min(stdDist, robustSpread) : stdDist;

  // 2D Silverman bandwidth: h = 0.9 * sigma * n^(-1/6), tuned slightly sharper for urban GIS readability
  const rawBandwidth = 0.62 * sigma * Math.pow(n, -1 / 6);
  const clampedRadius = Math.max(300, Math.min(3500, rawBandwidth));
  const radiusMeters = Math.round(clampedRadius / 100) * 100;

  // Recommended Hexbin / Grid size (~0.65 of KDE radius, snapped to 50m)
  const clampedCell = Math.max(300, Math.min(2500, radiusMeters * 0.68));
  const cellSizeMeters = Math.round(clampedCell / 50) * 50;

  // Screen pixel radius scales gently inversely with point count
  const radiusPixels = Math.max(16, Math.min(42, Math.round(44 - Math.log2(n) * 2.4)));

  // Check if weights actually vary across points
  let minW = Infinity;
  let maxW = -Infinity;
  for (const p of points) {
    if (p.weight < minW) minW = p.weight;
    if (p.weight > maxW) maxW = p.weight;
  }
  const useWeight = hasWeightColumn && maxW > minW;

  // Intensity & noise threshold scale with density to prevent washout or faintness
  const intensity = n < 40 ? 1.5 : n > 500 ? 1.0 : 1.2;
  const noiseThreshold = n < 40 ? 0.02 : n > 400 ? 0.12 : 0.06;

  const rLabel = radiusMeters >= 1000 ? `${(radiusMeters / 1000).toFixed(1)}km` : `${radiusMeters}m`;
  const cLabel = cellSizeMeters >= 1000 ? `${(cellSizeMeters / 1000).toFixed(2)}km` : `${cellSizeMeters}m`;

  return {
    radiusMeters,
    radiusPixels,
    cellSizeMeters,
    useWeight,
    intensity,
    noiseThreshold,
    summaryNote: `已依 ${n} 筆點位空間分佈自動推薦：半徑 ${rLabel}、格距 ${cLabel}${useWeight ? '、啟用加權' : ''}`,
  };
}

export function applyAutoDefaultsToConfig(
  prev: HeatmapConfig,
  rec: AutoHeatmapRecommendation
): HeatmapConfig {
  return {
    ...prev,
    radiusMeters: rec.radiusMeters,
    radiusPixels: rec.radiusPixels,
    cellSizeMeters: rec.cellSizeMeters,
    useWeight: rec.useWeight,
    intensity: rec.intensity,
    noiseThreshold: rec.noiseThreshold,
  };
}
