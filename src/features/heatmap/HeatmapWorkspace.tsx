import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type maplibregl from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import {
  BarChart3,
  Camera,
  MapPin,
  Maximize2,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
} from 'lucide-react';
import { KAOHSIUNG_38_DISTRICTS } from '../../core/geo/kaohsiungDistricts';
import { KAOHSIUNG_MASK_LAYER_ID } from '../../core/map/basemapConfig';
import type {
  BasemapSettings,
  ExportConfig,
  ExportLegendItem,
  LabelConfig,
  PointLayerDataset,
  ThemeMode,
} from '../../core/map/mapTypes';
import {
  KaohsiungBaseMap,
  type DistrictStyleSpec,
  type KaohsiungBaseMapHandle,
} from '../../core/map/KaohsiungBaseMap';
import { PointImportModal } from '../../core/crs/PointImportModal';
import { exportViewportToPng } from '../../core/export/exportPng';
import { ExportModal } from '../../core/export/ExportModal';
import { formatNumber } from '../../shared/utils/colorContrast';
import {
  createBuiltinKaohsiungHeatmapPoints,
  downloadBuiltinHeatmapSampleExcel,
} from './data/samplePoints';
import { resolveRampStops } from './data/colorRamps';
import type { GridCellProperties, HeatmapConfig, SavedHeatmapProfile } from './types';
import { computeGeographicKdeRaster } from './utils/kdeEngine';
import { buildSpatialGrid } from './utils/spatialGridEngine';
import {
  applyAutoDefaultsToConfig,
  computeAutoHeatmapDefaults,
} from './utils/autoDefaults';
import { HeatmapSidebar } from './components/HeatmapSidebar';
import { HeatmapLegend } from './components/HeatmapLegend';
import { HeatmapStatsDrawer } from './components/HeatmapStatsDrawer';

const BUILTIN_POINTS = createBuiltinKaohsiungHeatmapPoints();
const INITIAL_AUTO = computeAutoHeatmapDefaults(BUILTIN_POINTS.points, true);

const KDE_RASTER_SRC = 'hm-kde-raster-src';
const KDE_RASTER_LAYER = 'hm-kde-raster-layer';
const GRID_SRC = 'hm-grid-src';
const GRID_FILL_LAYER = 'hm-grid-fill-layer';
const GRID_LINE_LAYER = 'hm-grid-line-layer';
const POINTS_SRC = 'hm-points-src';
const WEBGL_HM_LAYER = 'hm-webgl-layer';
const POINTS_DOT_LAYER = 'hm-points-dot-layer';

interface HeatmapWorkspaceProps {
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
}

/**
 * Full Independent Heatmap Feature Module (src/features/heatmap/).
 * Built on src/core/map (Kaohsiung mask + zoom Google Street Map),
 * src/core/crs (Google Map WGS84 priority + X/Y swap & CRS confirm),
 * and src/core/export (WYSIWYG local/city PNG export).
 */
export const HeatmapWorkspace: React.FC<HeatmapWorkspaceProps> = ({
  theme,
  onChangeTheme,
}) => {
  const mapHandleRef = useRef<KaohsiungBaseMapHandle | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [statsOpen, setStatsOpen] = useState(true);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const [dataset, setDataset] = useState<PointLayerDataset>(BUILTIN_POINTS);
  const [autoNote, setAutoNote] = useState<string | null>(INITIAL_AUTO.summaryNote);
  const [zoomState, setZoomState] = useState({ zoom: 9.2, zoomPercent: 100, streetVisible: false });

  const [hoveredCell, setHoveredCell] = useState<{
    props: GridCellProperties;
    x: number;
    y: number;
  } | null>(null);
  const [hoveredPoint, setHoveredPoint] = useState<{
    name: string;
    category: string;
    district: string;
    weight: number;
    lng: number;
    lat: number;
    x: number;
    y: number;
  } | null>(null);

  const allCategories = useMemo(() => {
    const set = new Set<string>();
    for (const p of dataset.points) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [dataset.points]);

  const [config, setConfig] = useState<HeatmapConfig>({
    algorithm: 'kde',
    kdeKernel: 'quartic',
    radiusUnit: 'meters',
    radiusMeters: INITIAL_AUTO.radiusMeters,
    radiusPixels: INITIAL_AUTO.radiusPixels,
    cellSizeMeters: INITIAL_AUTO.cellSizeMeters,
    gridAggregation: 'sum',
    useWeight: INITIAL_AUTO.useWeight,
    activeWeightField: BUILTIN_POINTS.weightColumnName || BUILTIN_POINTS.numericFieldNames?.[0] || '',
    selectedCategories: Array.from(
      new Set(BUILTIN_POINTS.points.map((p) => p.category).filter((c): c is string => Boolean(c)))
    ),
    colorRampId: 'classic-fire',
    reverseRamp: false,
    intensity: INITIAL_AUTO.intensity,
    noiseThreshold: INITIAL_AUTO.noiseThreshold,
    opacity: 0.85,
    showPointsOverlay: false,
    showDistrictBorders: true,
    showLegend: true,
    legendTitle: '高雄市空間熱度分布',
  });

  const [basemap, setBasemap] = useState<BasemapSettings>({
    policy: 'auto_on_zoom',
    provider: 'google_street',
    streetZoomThreshold: 12.2,
    googleApiKey: '',
    smartTranslucentFill: true,
  });

  const [labelConfig, setLabelConfig] = useState<LabelConfig>({
    enabled: true,
    selectedDistricts: [...KAOHSIUNG_38_DISTRICTS],
    contentMode: 'name',
    fontSize: 12,
    autoLeaderLines: true,
    leaderLineColorMode: 'auto',
    customLeaderLineColor: '#e2e8f0',
  });

  const [exportConfig, setExportConfig] = useState<ExportConfig>({
    title: '高雄市空間熱力分析圖',
    subtitle: '',
    includeTitle: true,
    includeLegend: true,
    pixelRatio: 2,
  });

  // Filtered points with active weight field dynamically resolved!
  const filteredPoints = useMemo(() => {
    const activeSet = new Set(config.selectedCategories);
    const base =
      allCategories.length === 0
        ? dataset.points
        : dataset.points.filter((p) => !p.category || activeSet.has(p.category));

    if (!config.activeWeightField) return base;
    return base.map((p) => {
      const fieldVal = p.numericFields?.[config.activeWeightField];
      return fieldVal !== undefined && Number.isFinite(fieldVal)
        ? { ...p, weight: fieldVal }
        : p;
    });
  }, [dataset.points, allCategories.length, config.selectedCategories, config.activeWeightField]);

  const activeDistricts = useMemo(
    () =>
      Array.from(
        new Set(filteredPoints.map((p) => p.district).filter((d): d is string => Boolean(d)))
      ),
    [filteredPoints]
  );

  // Compute Geographic KDE raster when algorithm === 'kde' && radiusUnit === 'meters'
  const kdeRaster = useMemo(() => {
    if (config.algorithm !== 'kde' || config.radiusUnit !== 'meters') return null;
    return computeGeographicKdeRaster({
      points: filteredPoints,
      kernel: config.kdeKernel,
      radiusMeters: config.radiusMeters,
      useWeight: config.useWeight,
      colorRampId: config.colorRampId,
      reverseRamp: config.reverseRamp,
      intensity: config.intensity,
      noiseThreshold: config.noiseThreshold,
    });
  }, [
    config.algorithm,
    config.radiusUnit,
    config.kdeKernel,
    config.radiusMeters,
    config.useWeight,
    config.colorRampId,
    config.reverseRamp,
    config.intensity,
    config.noiseThreshold,
    filteredPoints,
  ]);

  // Compute Hexbin or Square Grid GeoJSON when algorithm === 'hexbin' | 'grid'
  const gridResult = useMemo(() => {
    if (config.algorithm === 'kde') return null;
    return buildSpatialGrid({
      points: filteredPoints,
      shape: config.algorithm,
      cellSizeMeters: config.cellSizeMeters,
      aggregation: config.gridAggregation,
      useWeight: config.useWeight,
      colorRampId: config.colorRampId,
      reverseRamp: config.reverseRamp,
      noiseThreshold: config.noiseThreshold,
    });
  }, [
    config.algorithm,
    config.cellSizeMeters,
    config.gridAggregation,
    config.useWeight,
    config.colorRampId,
    config.reverseRamp,
    config.noiseThreshold,
    filteredPoints,
  ]);

  const districtStyle: DistrictStyleSpec = useMemo(
    () => ({
      colorsByDistrict: {},
      fallbackColor: theme === 'dark' ? '#131d33' : '#e2e8f0',
      fillOpacity: 0.85,
      borderStroke: config.showDistrictBorders
        ? theme === 'dark'
          ? 'rgba(148, 163, 184, 0.72)'
          : 'rgba(51, 65, 85, 0.65)'
        : 'rgba(0,0,0,0)',
      borderCasing: config.showDistrictBorders
        ? theme === 'dark'
          ? 'rgba(11, 17, 32, 0.7)'
          : 'rgba(255, 255, 255, 0.75)'
        : 'rgba(0,0,0,0)',
      borderWidth: config.showDistrictBorders ? 1.1 : 0,
    }),
    [theme, config.showDistrictBorders]
  );

  // Mount all Heatmap layers strictly BEFORE KAOHSIUNG_MASK_LAYER_ID so nothing bleeds outside Kaohsiung!
  const handleMapReady = useCallback((map: maplibregl.Map) => {
    if (!map.getSource(POINTS_SRC)) {
      map.addSource(POINTS_SRC, {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
    }
    if (!map.getSource(GRID_SRC)) {
      map.addSource(GRID_SRC, {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
    }

    // 1. WebGL Pixel-Adaptive Heatmap Layer (active when KDE + pixels mode)
    if (!map.getLayer(WEBGL_HM_LAYER)) {
      map.addLayer(
        {
          id: WEBGL_HM_LAYER,
          type: 'heatmap',
          source: POINTS_SRC,
          layout: { visibility: 'none' },
          paint: {
            'heatmap-weight': 1,
            'heatmap-intensity': 1.2,
            'heatmap-radius': 24,
            'heatmap-opacity': 0.85,
          },
        },
        KAOHSIUNG_MASK_LAYER_ID
      );
    }

    // 2. Hexbin / Square Grid Layers
    if (!map.getLayer(GRID_FILL_LAYER)) {
      map.addLayer(
        {
          id: GRID_FILL_LAYER,
          type: 'fill',
          source: GRID_SRC,
          layout: { visibility: 'none' },
          paint: {
            'fill-color': ['get', 'color'],
            'fill-opacity': 0.82,
          },
        },
        KAOHSIUNG_MASK_LAYER_ID
      );
    }
    if (!map.getLayer(GRID_LINE_LAYER)) {
      map.addLayer(
        {
          id: GRID_LINE_LAYER,
          type: 'line',
          source: GRID_SRC,
          layout: { visibility: 'none' },
          paint: {
            'line-color': 'rgba(255, 255, 255, 0.35)',
            'line-width': 0.9,
          },
        },
        KAOHSIUNG_MASK_LAYER_ID
      );
    }

    // 3. Optional Raw Points Overlay (dots)
    if (!map.getLayer(POINTS_DOT_LAYER)) {
      map.addLayer(
        {
          id: POINTS_DOT_LAYER,
          type: 'circle',
          source: POINTS_SRC,
          layout: { visibility: 'none' },
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 3.2, 13, 5.2, 16, 6.8],
            'circle-color': '#ffffff',
            'circle-stroke-color': '#0f172a',
            'circle-stroke-width': 1.3,
            'circle-opacity': 0.92,
          },
        },
        KAOHSIUNG_MASK_LAYER_ID
      );
    }

    map.on('mousemove', GRID_FILL_LAYER, (e) => {
      const f = e.features?.[0];
      if (!f) return;
      map.getCanvas().style.cursor = 'pointer';
      const p = f.properties as unknown as GridCellProperties;
      setHoveredCell({ props: p, x: e.point.x, y: e.point.y });
    });
    map.on('mouseleave', GRID_FILL_LAYER, () => {
      map.getCanvas().style.cursor = '';
      setHoveredCell(null);
    });

    map.on('mousemove', POINTS_DOT_LAYER, (e) => {
      const f = e.features?.[0];
      if (!f) return;
      const p = f.properties || {};
      setHoveredPoint({
        name: String(p.name || ''),
        category: String(p.category || ''),
        district: String(p.district || ''),
        weight: Number(p.weight || 1),
        lng: Number(p.lng || 0),
        lat: Number(p.lat || 0),
        x: e.point.x,
        y: e.point.y,
      });
    });
    map.on('mouseleave', POINTS_DOT_LAYER, () => {
      setHoveredPoint(null);
    });

    setMapReady(true);
  }, []);

  // Sync Points GeoJSON + WebGL Pixel-Adaptive Heatmap Layer
  useEffect(() => {
    const map = mapHandleRef.current?.getMap();
    if (!map || !mapReady) return;

    const ptSrc = map.getSource(POINTS_SRC) as maplibregl.GeoJSONSource | undefined;
    if (ptSrc) {
      const maxW = Math.max(1, ...filteredPoints.map((p) => p.weight));
      const fc: FeatureCollection = {
        type: 'FeatureCollection',
        features: filteredPoints.map((p) => ({
          type: 'Feature',
          properties: {
            id: p.id,
            name: p.name,
            category: p.category || '',
            district: p.district || '',
            weight: p.weight,
            normWeight: p.weight / maxW,
            lng: p.lng,
            lat: p.lat,
          },
          geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
        })),
      };
      ptSrc.setData(fc);
    }

    // Raw points dot overlay
    map.setLayoutProperty(
      POINTS_DOT_LAYER,
      'visibility',
      config.showPointsOverlay ? 'visible' : 'none'
    );

    // WebGL Pixel KDE layer
    const showWebglKde = config.algorithm === 'kde' && config.radiusUnit === 'pixels';
    map.setLayoutProperty(WEBGL_HM_LAYER, 'visibility', showWebglKde ? 'visible' : 'none');

    if (showWebglKde) {
      const stops = resolveRampStops(config.colorRampId, config.reverseRamp);
      const t0 = Math.max(0.01, config.noiseThreshold);
      const span = Math.max(0.1, 1 - t0);
      map.setPaintProperty(
        WEBGL_HM_LAYER,
        'heatmap-weight',
        config.useWeight ? ['coalesce', ['get', 'normWeight'], 0.5] : 1
      );
      map.setPaintProperty(WEBGL_HM_LAYER, 'heatmap-radius', config.radiusPixels);
      map.setPaintProperty(WEBGL_HM_LAYER, 'heatmap-intensity', config.intensity);
      map.setPaintProperty(WEBGL_HM_LAYER, 'heatmap-opacity', config.opacity);
      map.setPaintProperty(WEBGL_HM_LAYER, 'heatmap-color', [
        'interpolate',
        ['linear'],
        ['heatmap-density'],
        0,
        'rgba(0,0,0,0)',
        t0,
        'rgba(0,0,0,0)',
        t0 + span * 0.12,
        stops[0],
        t0 + span * 0.35,
        stops[1],
        t0 + span * 0.58,
        stops[2],
        t0 + span * 0.80,
        stops[3],
        1.0,
        stops[4],
      ]);
    }
  }, [mapReady, filteredPoints, config]);

  // Sync Geographic Meter KDE Raster Image Layer (always inserted BEFORE POINTS_DOT_LAYER & KAOHSIUNG_MASK_LAYER_ID)
  useEffect(() => {
    const map = mapHandleRef.current?.getMap();
    if (!map || !mapReady) return;

    const showGeoKde =
      config.algorithm === 'kde' && config.radiusUnit === 'meters' && kdeRaster !== null;

    if (!showGeoKde) {
      if (map.getLayer(KDE_RASTER_LAYER)) {
        map.setLayoutProperty(KDE_RASTER_LAYER, 'visibility', 'none');
      }
      return;
    }

    const existingSrc = map.getSource(KDE_RASTER_SRC) as maplibregl.ImageSource | undefined;
    if (existingSrc) {
      existingSrc.updateImage({
        url: kdeRaster.dataUrl,
        coordinates: kdeRaster.coordinates,
      });
    } else {
      map.addSource(KDE_RASTER_SRC, {
        type: 'image',
        url: kdeRaster.dataUrl,
        coordinates: kdeRaster.coordinates,
      });
    }

    if (!map.getLayer(KDE_RASTER_LAYER)) {
      const beforeLayer = map.getLayer(POINTS_DOT_LAYER)
        ? POINTS_DOT_LAYER
        : KAOHSIUNG_MASK_LAYER_ID;
      map.addLayer(
        {
          id: KDE_RASTER_LAYER,
          type: 'raster',
          source: KDE_RASTER_SRC,
          paint: {
            'raster-opacity': config.opacity,
            'raster-fade-duration': 0,
          },
        },
        beforeLayer
      );
    } else {
      map.setLayoutProperty(KDE_RASTER_LAYER, 'visibility', 'visible');
      map.setPaintProperty(KDE_RASTER_LAYER, 'raster-opacity', config.opacity);
    }
  }, [mapReady, config.algorithm, config.radiusUnit, config.opacity, kdeRaster]);

  // Sync Hexbin / Square Grid GeoJSON Layer
  useEffect(() => {
    const map = mapHandleRef.current?.getMap();
    if (!map || !mapReady) return;

    const showGrid = config.algorithm !== 'kde' && gridResult !== null;
    const src = map.getSource(GRID_SRC) as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(
        showGrid && gridResult ? gridResult.geojson : { type: 'FeatureCollection', features: [] }
      );
    }
    map.setLayoutProperty(GRID_FILL_LAYER, 'visibility', showGrid ? 'visible' : 'none');
    map.setLayoutProperty(GRID_LINE_LAYER, 'visibility', showGrid ? 'visible' : 'none');
    if (showGrid) {
      map.setPaintProperty(GRID_FILL_LAYER, 'fill-opacity', config.opacity);
      map.setPaintProperty(
        GRID_LINE_LAYER,
        'line-color',
        theme === 'dark' ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.28)'
      );
    }
  }, [mapReady, config.algorithm, config.opacity, gridResult, theme]);

  // Apply newly imported point dataset + auto-optimize spatial defaults!
  const handleApplyImportedPoints = useCallback((nextLayer: PointLayerDataset) => {
    setDataset(nextLayer);
    const cats = Array.from(
      new Set(nextLayer.points.map((p) => p.category).filter((c): c is string => Boolean(c)))
    );
    const defaultField =
      nextLayer.weightColumnName || nextLayer.numericFieldNames?.[0] || '';
    const rec = computeAutoHeatmapDefaults(
      nextLayer.points,
      Boolean(nextLayer.numericFieldNames && nextLayer.numericFieldNames.length > 0)
    );
    setAutoNote(rec.summaryNote);
    setConfig((prev) => ({
      ...applyAutoDefaultsToConfig(prev, rec),
      activeWeightField: defaultField,
      selectedCategories: cats,
    }));
  }, []);

  const handleResetBuiltinDemo = useCallback(() => {
    handleApplyImportedPoints(BUILTIN_POINTS);
  }, [handleApplyImportedPoints]);

  const handleAutoOptimize = useCallback(() => {
    const rec = computeAutoHeatmapDefaults(filteredPoints, Boolean(dataset.weightColumnName));
    setAutoNote(rec.summaryNote);
    setConfig((prev) => applyAutoDefaultsToConfig(prev, rec));
  }, [filteredPoints, dataset.weightColumnName]);

  const handleZoomChange = useCallback(
    (zoom: number, zoomPercent: number, streetVisible: boolean) => {
      setZoomState((prev) =>
        Math.abs(prev.zoom - zoom) < 0.05 &&
        prev.zoomPercent === zoomPercent &&
        prev.streetVisible === streetVisible
          ? prev
          : { zoom, zoomPercent, streetVisible }
      );
    },
    []
  );

  // WYSIWYG Local / City PNG Export using shared src/core/export/
  const handleExportPng = useCallback(async () => {
    const handle = mapHandleRef.current;
    const map = handle?.getMap();
    if (!map || !handle) return { ok: false, error: '地圖尚未初始化完成' };

    const stops = resolveRampStops(config.colorRampId, config.reverseRamp);
    const legendItems: ExportLegendItem[] = [
      { color: stops[4], label: '核心極高熱區' },
      { color: stops[3], label: '高熱度區' },
      { color: stops[2], label: '中度熱區' },
      { color: stops[1], label: '輕度熱區' },
      { color: stops[0], label: '低熱度邊緣' },
    ];

    return exportViewportToPng({
      map,
      labels: handle.getPlacedLabels(),
      labelConfig,
      legendTitle: config.legendTitle,
      legendUnit: config.algorithm === 'kde' ? `${config.radiusMeters}m` : `${config.cellSizeMeters}m`,
      legendItems,
      showLegend: config.showLegend,
      exportConfig,
      theme,
      zoomPercent: zoomState.zoomPercent,
      filePrefix: '高雄市熱力圖',
    });
  }, [config, labelConfig, exportConfig, theme, zoomState.zoomPercent]);

  const handleSaveProfileJson = useCallback(() => {
    const profile: SavedHeatmapProfile = {
      version: 1,
      savedAt: new Date().toISOString(),
      theme,
      heatmap: config,
      basemap,
      labels: labelConfig,
      exportConfig,
    };
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kaohsiung-heatmap-profile-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [theme, config, basemap, labelConfig, exportConfig]);

  const handleLoadProfileJson = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as SavedHeatmapProfile;
          if (parsed.theme) onChangeTheme(parsed.theme);
          if (parsed.heatmap) setConfig((prev) => ({ ...prev, ...parsed.heatmap }));
          if (parsed.basemap) setBasemap((prev) => ({ ...prev, ...parsed.basemap }));
          if (parsed.labels) setLabelConfig((prev) => ({ ...prev, ...parsed.labels }));
          if (parsed.exportConfig) setExportConfig((prev) => ({ ...prev, ...parsed.exportConfig }));
        } catch {
          // Ignore invalid JSON
        }
      };
      reader.readAsText(file);
    },
    [onChangeTheme]
  );

  const isDark = theme === 'dark';

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Heatmap Feature Sub-Toolbar */}
      <div
        className={`h-10 shrink-0 px-3 border-b flex items-center justify-between gap-2 text-xs ${
          isDark
            ? 'bg-slate-900/75 border-slate-800/80 text-slate-200'
            : 'bg-slate-50/90 border-slate-200 text-slate-800'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="p-1.5 rounded-md hover:bg-current/10 transition-colors cursor-pointer"
            title={sidebarOpen ? '收合控制面板' : '展開控制面板'}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>
          <span className="font-semibold opacity-80 shrink-0">熱力圖工作區</span>
          <span className="opacity-30">|</span>
          <span className="opacity-70 truncate max-w-[240px]">{dataset.name}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setImportOpen(true)}
            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            匯入座標 Excel
          </button>
          <button
            onClick={() => setExportOpen(true)}
            className="px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            局部 / 全市匯出
          </button>
          <button
            onClick={() => setStatsOpen((v) => !v)}
            className={`px-2 py-1 rounded-lg border inline-flex items-center gap-1 cursor-pointer ${
              statsOpen
                ? 'border-orange-500/50 bg-orange-500/15 text-orange-400'
                : 'border-current/15 hover:bg-current/10'
            }`}
            title="開關熱點統計與 38 區排行"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">熱點排行</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 relative">
        {sidebarOpen && (
          <HeatmapSidebar
            theme={theme}
            dataset={dataset}
            isBuiltinDemo={dataset.id === BUILTIN_POINTS.id}
            allCategories={allCategories}
            activeDistricts={activeDistricts}
            activePointCount={filteredPoints.length}
            autoNote={autoNote}
            config={config}
            basemap={basemap}
            labelConfig={labelConfig}
            onChangeConfig={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
            onChangeBasemap={(patch) => setBasemap((prev) => ({ ...prev, ...patch }))}
            onChangeLabels={(patch) => setLabelConfig((prev) => ({ ...prev, ...patch }))}
            onAutoOptimize={handleAutoOptimize}
            onOpenImportModal={() => setImportOpen(true)}
            onDownloadBuiltinSample={() =>
              downloadBuiltinHeatmapSampleExcel(BUILTIN_POINTS.points)
            }
            onResetBuiltinDemo={handleResetBuiltinDemo}
          />
        )}

        <main className="flex-1 relative min-w-0 h-full">
          <KaohsiungBaseMap
            theme={theme}
            basemap={basemap}
            districtStyle={districtStyle}
            labelConfig={labelConfig}
            onMapReady={handleMapReady}
            onZoomChange={handleZoomChange}
            mapHandleRef={mapHandleRef}
          >
            {/* Compact Status Pill */}
            <div
              className={`absolute top-4 left-4 z-20 max-w-[calc(100%-72px)] flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] shadow-lg backdrop-blur-md whitespace-nowrap overflow-hidden ${
                isDark
                  ? 'bg-slate-900/85 border-slate-700/70 text-slate-200'
                  : 'bg-white/90 border-slate-200 text-slate-800'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-bold truncate">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    zoomState.streetVisible ? 'bg-emerald-400' : 'bg-orange-400'
                  }`}
                />
                <span className="truncate">
                  {zoomState.streetVisible
                    ? '熱力圖＋街道圖（限高雄市）'
                    : basemap.policy === 'disabled'
                      ? '純淨熱力圖'
                      : `熱力總覽（Z${basemap.streetZoomThreshold.toFixed(1)}↑載入街道）`}
                </span>
              </span>
              <span className="opacity-35 shrink-0">|</span>
              <span className="tabular-nums font-semibold text-orange-400 shrink-0">
                {zoomState.zoomPercent}%
              </span>
              <span className="text-[10px] opacity-60 tabular-nums shrink-0">
                Z{zoomState.zoom.toFixed(1)}
              </span>
            </div>

            {/* Zoom Controls */}
            <div
              className={`absolute top-4 right-4 z-20 flex flex-col rounded-xl border overflow-hidden shadow-lg backdrop-blur-md ${
                isDark
                  ? 'bg-slate-900/88 border-slate-700/70 text-slate-100'
                  : 'bg-white/92 border-slate-200 text-slate-800'
              }`}
            >
              <button
                onClick={() => mapHandleRef.current?.zoomIn()}
                className="p-2 hover:bg-current/10 border-b border-current/10 cursor-pointer"
                title="放大"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                onClick={() => mapHandleRef.current?.zoomOut()}
                className="p-2 hover:bg-current/10 border-b border-current/10 cursor-pointer"
                title="縮小"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                onClick={() => mapHandleRef.current?.fitCity()}
                className="p-2 hover:bg-current/10 cursor-pointer"
                title="重設回高雄市全景"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>

            {/* Dynamic Heatmap Legend */}
            <HeatmapLegend
              theme={theme}
              config={config}
              pointCount={filteredPoints.length}
              gridMin={gridResult?.minVal}
              gridMax={gridResult?.maxVal}
              gridCellCount={gridResult?.cellCount}
            />

            {/* Interactive Hover Tooltip for Points or Hexbin/Grid Cells */}
            {hoveredPoint ? (
              <div
                className={`pointer-events-none absolute z-30 rounded-lg border px-3 py-2 shadow-xl backdrop-blur-md text-xs ${
                  isDark
                    ? 'bg-slate-900/94 border-orange-500/60 text-slate-100'
                    : 'bg-white/95 border-orange-400 text-slate-900'
                }`}
                style={{ left: hoveredPoint.x + 14, top: Math.max(12, hoveredPoint.y - 64) }}
              >
                <div className="font-bold text-orange-400">{hoveredPoint.name}</div>
                <div className="mt-1 text-[11px] space-y-0.5 tabular-nums">
                  {hoveredPoint.category && <div>類別：{hoveredPoint.category}</div>}
                  <div>行政區：高雄市 {hoveredPoint.district}</div>
                  <div>權重值：{hoveredPoint.weight}</div>
                </div>
              </div>
            ) : (
              hoveredCell && (
                <div
                  className={`pointer-events-none absolute z-30 rounded-lg border px-3 py-2 shadow-xl backdrop-blur-md text-xs ${
                    isDark
                      ? 'bg-slate-900/94 border-slate-700 text-slate-100'
                      : 'bg-white/95 border-slate-200 text-slate-900'
                  }`}
                  style={{ left: hoveredCell.x + 14, top: Math.max(12, hoveredCell.y - 72) }}
                >
                  <div className="flex items-center gap-2 font-bold">
                    <span
                      className="w-2.5 h-2.5 rounded-sm"
                      style={{ backgroundColor: hoveredCell.props.color }}
                    />
                    <span>
                      高雄市 {hoveredCell.props.district}（
                      {config.algorithm === 'hexbin' ? '六角格' : '方格'}）
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] space-y-0.5 tabular-nums">
                    <div>涵蓋點位數：{hoveredCell.props.count} 筆</div>
                    <div>權重總和：{formatNumber(hoveredCell.props.sum, 1)}</div>
                    <div>權重平均：{formatNumber(hoveredCell.props.avg, 1)}</div>
                    <div className="opacity-75">代表熱點：{hoveredCell.props.topPointName}</div>
                  </div>
                </div>
              )
            )}
          </KaohsiungBaseMap>
        </main>

        <HeatmapStatsDrawer
          open={statsOpen}
          theme={theme}
          points={filteredPoints}
          config={config}
          topGridCells={gridResult?.topCells || []}
          onFlyToDistrict={(name) => mapHandleRef.current?.flyToDistrict(name)}
          onClose={() => setStatsOpen(false)}
        />
      </div>

      {/* Shared Core Modals */}
      <PointImportModal
        open={importOpen}
        theme={theme}
        title="匯入熱力圖座標檔（Google Map 座標系檢核＋自動研判詢問轉換）"
        onDownloadBuiltinSample={() =>
          downloadBuiltinHeatmapSampleExcel(BUILTIN_POINTS.points)
        }
        onClose={() => setImportOpen(false)}
        onApplyPointLayer={handleApplyImportedPoints}
      />

      <ExportModal
        open={exportOpen}
        theme={theme}
        zoomPercent={zoomState.zoomPercent}
        exportConfig={exportConfig}
        onChangeExportConfig={(patch) => setExportConfig((prev) => ({ ...prev, ...patch }))}
        onExportPng={handleExportPng}
        onSaveProfileJson={handleSaveProfileJson}
        onLoadProfileJson={handleLoadProfileJson}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
};
