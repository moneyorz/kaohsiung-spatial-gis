import type { HeatmapColorRamp } from '../types';
import { hexToRgb } from '../../../shared/utils/colorContrast';

/** 7 curated GIS Heatmap Color Ramps (low heat -> peak hotspot) */
export const HEATMAP_COLOR_RAMPS: HeatmapColorRamp[] = [
  {
    id: 'classic-fire',
    name: '經典氣象火焰',
    stops: ['#1d4ed8', '#06b6d4', '#22c55e', '#facc15', '#ef4444'],
  },
  {
    id: 'molten-lava',
    name: '熔岩炙熱紅金',
    stops: ['#7f1d1d', '#dc2626', '#f97316', '#facc15', '#fef9c3'],
  },
  {
    id: 'plasma',
    name: '科學電漿 Plasma',
    stops: ['#0d0887', '#7e03a8', '#cc4778', '#f89540', '#f0f921'],
  },
  {
    id: 'aurora-cyan',
    name: '極光青翠亮黃',
    stops: ['#0f172a', '#0e7490', '#14b8a6', '#84cc16', '#fef08a'],
  },
  {
    id: 'magma-violet',
    name: '星雲紫橘微光',
    stops: ['#1e1b4b', '#6d28d9', '#db2777', '#fb923c', '#fde68a'],
  },
  {
    id: 'emerald-pulse',
    name: '翡翠生態綠',
    stops: ['#064e3b', '#059669', '#34d399', '#bef264', '#fef9c3'],
  },
  {
    id: 'ocean-pulse',
    name: '港都湛藍高對比',
    stops: ['#1e3a8a', '#2563eb', '#38bdf8', '#a5f3fc', '#ffffff'],
  },
];

export function resolveRampStops(rampId: string, reverse: boolean): string[] {
  const found = HEATMAP_COLOR_RAMPS.find((r) => r.id === rampId) || HEATMAP_COLOR_RAMPS[0];
  return reverse ? [...found.stops].reverse() : [...found.stops];
}

/** Precompute a 256-entry RGBA lookup table for blazing-fast KDE raster rendering */
export function buildRampLut(stops: string[]): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 3);
  const rgbs = stops.map(hexToRgb);
  const segs = Math.max(1, rgbs.length - 1);

  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const scaled = t * segs;
    const idx = Math.min(Math.floor(scaled), segs - 1);
    const localT = scaled - idx;
    const a = rgbs[idx];
    const b = rgbs[Math.min(idx + 1, rgbs.length - 1)];
    lut[i * 3] = Math.round(a.r + (b.r - a.r) * localT);
    lut[i * 3 + 1] = Math.round(a.g + (b.g - a.g) * localT);
    lut[i * 3 + 2] = Math.round(a.b + (b.b - a.b) * localT);
  }
  return lut;
}

export function sampleRampColor(stops: string[], t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const rgbs = stops.map(hexToRgb);
  const segs = Math.max(1, rgbs.length - 1);
  const scaled = clamped * segs;
  const idx = Math.min(Math.floor(scaled), segs - 1);
  const localT = scaled - idx;
  const a = rgbs[idx];
  const b = rgbs[Math.min(idx + 1, rgbs.length - 1)];
  const r = Math.round(a.r + (b.r - a.r) * localT);
  const g = Math.round(a.g + (b.g - a.g) * localT);
  const bl = Math.round(a.b + (b.b - a.b) * localT);
  return `rgb(${r}, ${g}, ${bl})`;
}
