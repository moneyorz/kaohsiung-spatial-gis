import type { ChoroplethConfig, ClassBin, ClassificationMethod } from '../types';
import { GRADIENT_PRESETS, SOLID_PRESETS } from '../data/palettes';
import { formatNumber, sampleMultiStopGradient } from '../../../shared/utils/colorContrast';

export function computeJenksBreaks(values: number[], numClasses: number): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  if (n === 0) return [0, 1];
  const k = Math.max(1, Math.min(numClasses, n));
  if (k === 1) return [sorted[0], sorted[n - 1]];

  const unique = Array.from(new Set(sorted));
  if (unique.length <= k) {
    return computeEqualIntervalBreaks(sorted, numClasses);
  }

  const lowerClassLimits: number[][] = Array.from({ length: n + 1 }, () =>
    Array(k + 1).fill(0)
  );
  const varianceCombinations: number[][] = Array.from({ length: n + 1 }, () =>
    Array(k + 1).fill(Infinity)
  );

  for (let i = 1; i <= k; i++) {
    lowerClassLimits[1][i] = 1;
    varianceCombinations[1][i] = 0;
  }

  for (let l = 2; l <= n; l++) {
    let sum = 0;
    let sumSquares = 0;
    let w = 0;
    let variance = 0;

    for (let m = 1; m <= l; m++) {
      const lowerClassLimit = l - m + 1;
      const val = sorted[lowerClassLimit - 1];
      w++;
      sum += val;
      sumSquares += val * val;
      variance = sumSquares - (sum * sum) / w;
      const i4 = lowerClassLimit - 1;

      if (i4 !== 0) {
        for (let j = 2; j <= k; j++) {
          if (varianceCombinations[l][j] >= variance + varianceCombinations[i4][j - 1]) {
            lowerClassLimits[l][j] = lowerClassLimit;
            varianceCombinations[l][j] = variance + varianceCombinations[i4][j - 1];
          }
        }
      }
    }

    lowerClassLimits[l][1] = 1;
    varianceCombinations[l][1] = variance;
  }

  const breaks = Array(k + 1).fill(0);
  breaks[k] = sorted[n - 1];
  breaks[0] = sorted[0];

  let countNum = k;
  let kClass = n;
  while (countNum >= 2) {
    const idx = lowerClassLimits[kClass][countNum] - 1;
    breaks[countNum - 1] = sorted[Math.max(0, idx)];
    kClass = lowerClassLimits[kClass][countNum] - 1;
    countNum--;
  }

  return breaks;
}

export function computeEqualIntervalBreaks(values: number[], numClasses: number): number[] {
  if (values.length === 0) return [0, 1];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const k = Math.max(2, numClasses);
  if (min === max) {
    const step = min === 0 ? 1 : Math.abs(min) * 0.1;
    return Array.from({ length: k + 1 }, (_, i) => min + i * step);
  }
  const step = (max - min) / k;
  return Array.from({ length: k + 1 }, (_, i) => (i === k ? max : min + i * step));
}

export function computeQuantileBreaks(values: number[], numClasses: number): number[] {
  if (values.length === 0) return [0, 1];
  const sorted = [...values].sort((a, b) => a - b);
  const k = Math.max(2, numClasses);
  const breaks: number[] = [sorted[0]];
  for (let i = 1; i < k; i++) {
    const pos = (i / k) * (sorted.length - 1);
    const base = Math.floor(pos);
    const rest = pos - base;
    const val =
      sorted[base + 1] !== undefined
        ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
        : sorted[base];
    breaks.push(val);
  }
  breaks.push(sorted[sorted.length - 1]);
  return breaks;
}

export function computeBreaks(
  values: number[],
  numClasses: number,
  method: ClassificationMethod,
  manualBreaks: number[]
): number[] {
  if (values.length === 0) {
    return Array.from({ length: numClasses + 1 }, (_, i) => i);
  }
  if (method === 'manual' && manualBreaks.length === numClasses + 1) {
    return [...manualBreaks].sort((a, b) => a - b);
  }
  if (method === 'quantile') return computeQuantileBreaks(values, numClasses);
  if (method === 'jenks') return computeJenksBreaks(values, numClasses);
  return computeEqualIntervalBreaks(values, numClasses);
}

export function resolvePaletteColors(config: ChoroplethConfig): string[] {
  const n = Math.max(2, Math.min(10, config.classCount));
  let colors: string[] = [];

  if (config.colorMode === 'gradient') {
    if (config.useCustomGradient) {
      colors = sampleMultiStopGradient(
        [config.customGradientStart, config.customGradientEnd],
        n
      );
    } else {
      const preset =
        GRADIENT_PRESETS.find((p) => p.id === config.gradientPresetId) || GRADIENT_PRESETS[0];
      colors = sampleMultiStopGradient(preset.stops, n);
    }
  } else {
    const preset =
      SOLID_PRESETS.find((p) => p.id === config.solidPresetId) || SOLID_PRESETS[0];
    if (config.customSolidColors.length >= n) {
      colors = config.customSolidColors.slice(0, n);
    } else {
      colors = Array.from(
        { length: n },
        (_, i) => config.customSolidColors[i] || preset.colors[i % preset.colors.length]
      );
    }
  }

  return config.reverseColors ? [...colors].reverse() : colors;
}

export function buildClassBins(
  values: number[],
  config: ChoroplethConfig
): { bins: ClassBin[]; breaks: number[] } {
  const n = Math.max(2, Math.min(10, config.classCount));
  const breaks = computeBreaks(values, n, config.method, config.manualBreaks);
  const colors = resolvePaletteColors(config);

  const bins: ClassBin[] = [];
  for (let i = 0; i < n; i++) {
    const min = breaks[i] ?? 0;
    const max = breaks[i + 1] ?? min;
    const isLast = i === n - 1;
    const count = values.filter((v) =>
      isLast ? v >= min && v <= max : v >= min && v < max
    ).length;

    const minStr = formatNumber(min, config.legendDecimals);
    const maxStr = formatNumber(max, config.legendDecimals);
    bins.push({
      index: i,
      min,
      max,
      color: colors[i] || '#3b82f6',
      count,
      label: `${minStr} – ${maxStr}`,
    });
  }

  return { bins, breaks };
}

export function getColorForValue(
  value: number | null | undefined,
  bins: ClassBin[],
  noDataColor: string
): { color: string; binIndex: number } {
  if (value === null || value === undefined || !Number.isFinite(value) || bins.length === 0) {
    return { color: noDataColor, binIndex: -1 };
  }
  if (value < bins[0].min) {
    return { color: bins[0].color, binIndex: 0 };
  }
  for (let i = 0; i < bins.length; i++) {
    const isLast = i === bins.length - 1;
    if (isLast ? value <= bins[i].max : value < bins[i].max) {
      return { color: bins[i].color, binIndex: i };
    }
  }
  return { color: bins[bins.length - 1].color, binIndex: bins.length - 1 };
}
