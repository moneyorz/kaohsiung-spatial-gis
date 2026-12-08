import type { ImportedPointFeature } from '../../../core/map/mapTypes';
import type { KdeKernelType } from '../types';
import { buildRampLut, resolveRampStops } from '../data/colorRamps';

const KAOHSIUNG_REF_LAT = 22.85;
const METERS_PER_DEG_LAT = 110742;
const METERS_PER_DEG_LNG = 111320 * Math.cos((KAOHSIUNG_REF_LAT * Math.PI) / 180);

export interface KdeRasterOutput {
  dataUrl: string;
  coordinates: [[number, number], [number, number], [number, number], [number, number]]; // NW, NE, SE, SW
  maxDensity: number;
  width: number;
  height: number;
}

function evalKernel(u: number, kernel: KdeKernelType): number {
  if (u >= 1) return 0;
  switch (kernel) {
    case 'gaussian': {
      // Smooth Gaussian truncated cleanly at u=1 (sigma = 0.38r)
      const g = Math.exp(-0.5 * Math.pow(u / 0.38, 2));
      const edge = Math.exp(-0.5 * Math.pow(1 / 0.38, 2));
      return Math.max(0, (g - edge) / (1 - edge));
    }
    case 'quartic': {
      // Classic GIS Biweight (QGIS default KDE kernel)
      const t = 1 - u * u;
      return t * t;
    }
    case 'triangular':
      return 1 - u;
    case 'uniform':
      return 1;
  }
}

/**
 * Computes a mathematically true Geographic-Distance Kernel Density Estimation (KDE)
 * raster in real Kaohsiung meters, rendered to a crisp transparent RGBA canvas dataURL
 * for MapLibre's `image` source (strictly clipped under KAOHSIUNG_MASK_LAYER_ID).
 */
export function computeGeographicKdeRaster(params: {
  points: ImportedPointFeature[];
  kernel: KdeKernelType;
  radiusMeters: number;
  useWeight: boolean;
  colorRampId: string;
  reverseRamp: boolean;
  intensity: number;
  noiseThreshold: number;
}): KdeRasterOutput | null {
  const {
    points,
    kernel,
    radiusMeters,
    useWeight,
    colorRampId,
    reverseRamp,
    intensity,
    noiseThreshold,
  } = params;

  if (points.length === 0) return null;

  const rM = Math.max(150, Math.min(8000, radiusMeters));
  const padLng = (rM * 1.15) / METERS_PER_DEG_LNG;
  const padLat = (rM * 1.15) / METERS_PER_DEG_LAT;

  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (const p of points) {
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
  }

  minLng -= padLng;
  maxLng += padLng;
  minLat -= padLat;
  maxLat += padLat;

  const spanX = Math.max(500, (maxLng - minLng) * METERS_PER_DEG_LNG);
  const spanY = Math.max(500, (maxLat - minLat) * METERS_PER_DEG_LAT);

  const maxDim = 360;
  let width: number;
  let height: number;
  if (spanX >= spanY) {
    width = maxDim;
    height = Math.max(48, Math.round((spanY / spanX) * maxDim));
  } else {
    height = maxDim;
    width = Math.max(48, Math.round((spanX / spanY) * maxDim));
  }

  const cellSizeX = spanX / width;
  const cellSizeY = spanY / height;
  const radPxX = Math.ceil(rM / cellSizeX);
  const radPxY = Math.ceil(rM / cellSizeY);

  // Precompute kernel stamp weights once per render for O(N * stampArea) blazing performance
  const stampW = radPxX * 2 + 1;
  const stampH = radPxY * 2 + 1;
  const stamp = new Float32Array(stampW * stampH);
  for (let dy = -radPxY; dy <= radPxY; dy++) {
    const my = dy * cellSizeY;
    for (let dx = -radPxX; dx <= radPxX; dx++) {
      const mx = dx * cellSizeX;
      const dist = Math.hypot(mx, my);
      const u = dist / rM;
      stamp[(dy + radPxY) * stampW + (dx + radPxX)] = evalKernel(u, kernel);
    }
  }

  const grid = new Float32Array(width * height);

  for (const p of points) {
    const px = Math.round(((p.lng - minLng) / (maxLng - minLng)) * (width - 1));
    // Canvas y=0 is top (maxLat)
    const py = Math.round(((maxLat - p.lat) / (maxLat - minLat)) * (height - 1));
    const w = useWeight ? Math.max(0.01, p.weight) : 1;

    const yStart = Math.max(0, py - radPxY);
    const yEnd = Math.min(height - 1, py + radPxY);
    const xStart = Math.max(0, px - radPxX);
    const xEnd = Math.min(width - 1, px + radPxX);

    for (let y = yStart; y <= yEnd; y++) {
      const sy = y - py + radPxY;
      const rowOff = y * width;
      const sRowOff = sy * stampW;
      for (let x = xStart; x <= xEnd; x++) {
        const kv = stamp[sRowOff + (x - px + radPxX)];
        if (kv > 0) {
          grid[rowOff + x] += kv * w;
        }
      }
    }
  }

  let maxDensity = 0;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] > maxDensity) maxDensity = grid[i];
  }
  if (maxDensity <= 0) return null;

  const stops = resolveRampStops(colorRampId, reverseRamp);
  const lut = buildRampLut(stops);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(width, height);
  const data = img.data;
  const thresh = Math.max(0, Math.min(0.75, noiseThreshold));
  const denom = Math.max(0.05, 1 - thresh);

  for (let i = 0; i < grid.length; i++) {
    const rawNorm = (grid[i] / maxDensity) * intensity;
    if (rawNorm <= thresh) continue;

    const clamped = Math.min(1, (rawNorm - thresh) / denom);
    const colorIdx = Math.min(255, Math.max(0, Math.round(clamped * 255)));
    // Smooth ramp-up alpha at low end so hotspot borders blend seamlessly onto streets/districts
    const alpha = Math.round(Math.min(1, Math.pow(clamped, 0.58) * 0.96) * 255);

    const pIdx = i * 4;
    data[pIdx] = lut[colorIdx * 3];
    data[pIdx + 1] = lut[colorIdx * 3 + 1];
    data[pIdx + 2] = lut[colorIdx * 3 + 2];
    data[pIdx + 3] = alpha;
  }

  ctx.putImageData(img, 0, 0);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    coordinates: [
      [minLng, maxLat], // NW
      [maxLng, maxLat], // NE
      [maxLng, minLat], // SE
      [minLng, minLat], // SW
    ],
    maxDensity,
    width,
    height,
  };
}
