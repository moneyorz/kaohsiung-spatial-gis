export interface RGB {
  r: number;
  g: number;
  b: number;
}

export function formatNumber(value: number, decimals: number): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('zh-TW', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function interpolateHex(hexA: string, hexB: string, t: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const clamped = Math.max(0, Math.min(1, t));
  return rgbToHex({
    r: a.r + (b.r - a.r) * clamped,
    g: a.g + (b.g - a.g) * clamped,
    b: a.b + (b.b - a.b) * clamped,
  });
}

export function sampleMultiStopGradient(stops: string[], count: number): string[] {
  if (count <= 1) return [stops[Math.floor(stops.length / 2)] || '#3b82f6'];
  if (stops.length === 0) return Array(count).fill('#3b82f6');
  if (stops.length === 1) return Array(count).fill(stops[0]);

  const result: string[] = [];
  const segments = stops.length - 1;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const scaled = t * segments;
    const idx = Math.min(Math.floor(scaled), segments - 1);
    const localT = scaled - idx;
    result.push(interpolateHex(stops[idx], stops[idx + 1], localT));
  }
  return result;
}

/** WCAG 2.1 relative luminance (0 = black, 1 = white) */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Computes a high-contrast cartographic border stroke + dual-tone casing pair
 * so district boundaries remain crisp and legible across ALL fill colors.
 */
export function computeAutoContrastBorder(
  paletteColors: string[],
  theme: 'dark' | 'light'
): { stroke: string; casing: string } {
  if (paletteColors.length === 0) {
    return theme === 'dark'
      ? { stroke: '#e2e8f0', casing: 'rgba(15, 23, 42, 0.75)' }
      : { stroke: '#1e293b', casing: 'rgba(255, 255, 255, 0.8)' };
  }

  const luminances = paletteColors.map(relativeLuminance);
  const avgLum = luminances.reduce((a, b) => a + b, 0) / luminances.length;
  const minLum = Math.min(...luminances);
  const maxLum = Math.max(...luminances);
  const isWideRange = maxLum - minLum > 0.45;

  const candidates =
    theme === 'dark'
      ? ['#f8fafc', '#0f172a', '#e2e8f0', '#fef08a']
      : ['#0f172a', '#ffffff', '#1e293b', '#334155'];

  if (isWideRange) {
    if (avgLum < 0.38) {
      return { stroke: '#f8fafc', casing: 'rgba(15, 23, 42, 0.78)' };
    }
    return { stroke: '#0f172a', casing: 'rgba(255, 255, 255, 0.82)' };
  }

  let best = candidates[0];
  let bestScore = -1;
  for (const cand of candidates) {
    const worst = Math.min(...paletteColors.map((c) => contrastRatio(cand, c)));
    if (worst > bestScore) {
      bestScore = worst;
      best = cand;
    }
  }

  const bestLum = relativeLuminance(best);
  const casing = bestLum > 0.5 ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.78)';
  return { stroke: best, casing };
}

/** Pick readable label text + halo color for a given polygon fill color */
export function getReadableLabelColors(
  fillHex: string,
  isExternal: boolean,
  theme: 'dark' | 'light'
): { text: string; halo: string } {
  if (isExternal) {
    return theme === 'dark'
      ? { text: '#f1f5f9', halo: 'rgba(11, 17, 32, 0.92)' }
      : { text: '#0f172a', halo: 'rgba(248, 250, 252, 0.94)' };
  }
  const lum = relativeLuminance(fillHex);
  if (lum > 0.42) {
    return { text: '#0f172a', halo: 'rgba(255, 255, 255, 0.92)' };
  }
  return { text: '#ffffff', halo: 'rgba(15, 23, 42, 0.92)' };
}
