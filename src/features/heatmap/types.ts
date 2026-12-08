import type { BasemapSettings, ExportConfig, LabelConfig, ThemeMode } from '../../core/map/mapTypes';

export type HeatmapAlgorithm = 'kde' | 'hexbin' | 'grid';
export type KdeKernelType = 'gaussian' | 'quartic' | 'triangular' | 'uniform';
export type RadiusUnitMode = 'meters' | 'pixels';
export type GridAggregation = 'count' | 'sum' | 'avg' | 'max';

export interface HeatmapColorRamp {
  id: string;
  name: string;
  stops: string[]; // 5 colors from low -> high heat
}

export interface HeatmapConfig {
  algorithm: HeatmapAlgorithm;
  kdeKernel: KdeKernelType;
  radiusUnit: RadiusUnitMode;
  radiusMeters: number; // 200..5000m (for geographic KDE)
  radiusPixels: number; // 12..60px (for screen-adaptive WebGL KDE)
  cellSizeMeters: number; // 250..3000m (for Hexbin / Grid)
  gridAggregation: GridAggregation;
  useWeight: boolean;
  activeWeightField: string;
  selectedCategories: string[]; // empty or all selected
  colorRampId: string;
  reverseRamp: boolean;
  intensity: number; // 0.4..3.0
  noiseThreshold: number; // 0.0..0.55 (hides low-density tail noise)
  opacity: number; // 0.25..1.0
  showPointsOverlay: boolean;
  showDistrictBorders: boolean;
  showLegend: boolean;
  legendTitle: string;
}

export interface GridCellProperties {
  cellId: string;
  count: number;
  sum: number;
  avg: number;
  max: number;
  metricValue: number;
  normalized: number;
  color: string;
  topPointName: string;
  district: string;
}

export interface SavedHeatmapProfile {
  version: 1;
  savedAt: string;
  theme: ThemeMode;
  heatmap: HeatmapConfig;
  basemap: BasemapSettings;
  labels: LabelConfig;
  exportConfig: ExportConfig;
}
