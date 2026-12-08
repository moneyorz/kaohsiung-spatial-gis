import type { BasemapProvider } from './mapTypes';

export const KAOHSIUNG_FIT_BOUNDS: [[number, number], [number, number]] = [
  [120.12, 22.44],
  [121.08, 23.50],
];

/**
 * Wide panning anchor so users can zoom arbitrarily far out while
 * Kaohsiung stays centered and the inverse mask hides all other counties.
 */
export const KAOHSIUNG_MAX_BOUNDS: [[number, number], [number, number]] = [
  [113.0, 17.0],
  [128.0, 29.0],
];

/** Layer ID anchor: feature modules MUST insert their custom layers BEFORE this mask layer! */
export const KAOHSIUNG_MASK_LAYER_ID = 'kaohsiung-mask-layer';

export function getBasemapTiles(provider: BasemapProvider, googleApiKey = ''): string[] {
  const keySuffix = googleApiKey.trim()
    ? `&key=${encodeURIComponent(googleApiKey.trim())}`
    : '';
  switch (provider) {
    case 'google_street':
      return [
        `https://mt0.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=zh-TW${keySuffix}`,
        `https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=zh-TW${keySuffix}`,
        `https://mt2.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=zh-TW${keySuffix}`,
      ];
    case 'google_hybrid':
      return [
        `https://mt0.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&hl=zh-TW${keySuffix}`,
        `https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}&hl=zh-TW${keySuffix}`,
      ];
    case 'nlsc_emap':
      return [
        'https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{z}/{y}/{x}',
      ];
    case 'osm':
      return ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'];
  }
}
