import type { ExportConfig, LabelConfig, ThemeMode } from '../../core/map/mapTypes';

export type ClassificationMethod = 'equal' | 'quantile' | 'jenks' | 'manual';
export type ColorMode = 'gradient' | 'solid';

export interface MetricDefinition {
  id: string;
  label: string;
  unit: string;
  decimals: number;
  description?: string;
}

export interface ChoroplethDataset {
  id: string;
  name: string;
  origin: 'builtin' | 'excel';
  metrics: MetricDefinition[];
  records: Record<string, Record<string, number | null>>;
  unmatchedRows?: string[];
}

export interface GradientPreset {
  id: string;
  name: string;
  stops: string[];
  borderLightTheme: string;
  borderDarkTheme: string;
  casingLightTheme: string;
  casingDarkTheme: string;
}

export interface SolidPreset {
  id: string;
  name: string;
  colors: string[];
  borderLightTheme: string;
  borderDarkTheme: string;
  casingLightTheme: string;
  casingDarkTheme: string;
}

export interface ChoroplethConfig {
  metricId: string;
  classCount: number; // default 5, range 2..10
  method: ClassificationMethod;
  manualBreaks: number[];
  colorMode: ColorMode;
  gradientPresetId: string;
  useCustomGradient: boolean;
  customGradientStart: string;
  customGradientEnd: string;
  reverseColors: boolean;
  solidPresetId: string;
  customSolidColors: string[];
  noDataColor: string;
  fillOpacity: number;
  autoContrastBorder: boolean;
  customBorderColor: string;
  borderWidth: number;
  legendTitle: string;
  legendUnit: string;
  legendDecimals: number;
  showLegend: boolean;
}

export interface ClassBin {
  index: number;
  min: number;
  max: number;
  color: string;
  count: number;
  label: string;
}

export interface SavedChoroplethProfile {
  version: 1;
  savedAt: string;
  theme: ThemeMode;
  choropleth: ChoroplethConfig;
  labels: LabelConfig;
  exportConfig: ExportConfig;
}
