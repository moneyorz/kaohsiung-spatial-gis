export type ThemeMode = 'dark' | 'light';

export type BasemapProvider = 'google_street' | 'google_hybrid' | 'nlsc_emap' | 'osm';
export type StreetBasemapPolicy = 'disabled' | 'auto_on_zoom' | 'always_on';

export type LabelContentMode = 'name' | 'name_value' | 'value';

export interface DistrictFeatureProps {
  code: string;
  name: string;
  county: string;
  labelLng: number;
  labelLat: number;
  bbox: [number, number, number, number];
}

export interface LabelConfig {
  enabled: boolean;
  selectedDistricts: string[];
  contentMode: LabelContentMode;
  fontSize: number;
  autoLeaderLines: boolean;
  leaderLineColorMode: 'auto' | 'custom';
  customLeaderLineColor: string;
}

export interface BasemapSettings {
  policy: StreetBasemapPolicy;
  provider: BasemapProvider;
  streetZoomThreshold: number;
  googleApiKey: string;
  smartTranslucentFill: boolean;
}

export interface ExportLegendItem {
  color: string;
  label: string;
  countText?: string;
}

export interface ExportConfig {
  title: string;
  subtitle: string;
  includeTitle: boolean;
  includeLegend: boolean;
  pixelRatio: 2 | 3;
}

export type SupportedCrsId =
  | 'EPSG:4326'
  | 'EPSG:3826'
  | 'EPSG:3828'
  | 'EPSG:3857'
  | 'DMS_WGS84'
  | 'UNKNOWN';

export interface ImportedPointFeature {
  id: string;
  name: string;
  category?: string;
  weight: number;
  numericFields?: Record<string, number>;
  lng: number;
  lat: number;
  rawX: string;
  rawY: string;
  district: string | null;
  inKaohsiung: boolean;
  sourceDistrictColValue?: string | null;
}

export interface PointLayerDataset {
  id: string;
  name: string;
  sourceCrs: SupportedCrsId;
  wasSwapped: boolean;
  wasConverted: boolean;
  weightColumnName?: string;
  numericFieldNames?: string[];
  points: ImportedPointFeature[];
  visible: boolean;
  color: string;
}

export type FeatureModuleId = 'choropleth' | 'heatmap' | 'buffer';
