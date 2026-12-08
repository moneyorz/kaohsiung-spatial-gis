import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Camera,
  FileSpreadsheet,
  Maximize2,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
} from 'lucide-react';
import { KAOHSIUNG_38_DISTRICTS } from '../../core/geo/kaohsiungDistricts';
import type {
  BasemapSettings,
  ExportConfig,
  ExportLegendItem,
  LabelConfig,
  ThemeMode,
} from '../../core/map/mapTypes';
import {
  KaohsiungBaseMap,
  type DistrictStyleSpec,
  type KaohsiungBaseMapHandle,
} from '../../core/map/KaohsiungBaseMap';
import { exportViewportToPng } from '../../core/export/exportPng';
import { ExportModal } from '../../core/export/ExportModal';
import { computeAutoContrastBorder, formatNumber } from '../../shared/utils/colorContrast';
import { createBuiltinChoroplethDataset } from './data/sampleData';
import { GRADIENT_PRESETS, SOLID_PRESETS } from './data/palettes';
import type {
  ChoroplethConfig,
  ChoroplethDataset,
  SavedChoroplethProfile,
} from './types';
import {
  buildClassBins,
  getColorForValue,
  resolvePaletteColors,
} from './utils/classification';
import { ChoroplethSidebar } from './components/ChoroplethSidebar';
import { InspectorDrawer } from './components/InspectorDrawer';
import { LegendOverlay } from './components/LegendOverlay';
import { ExcelImportModal } from './components/ExcelImportModal';

const BUILTIN_DATASET = createBuiltinChoroplethDataset();

/** Choropleth feature NEVER loads street tiles when zoomed in */
const CHOROPLETH_BASEMAP_POLICY: BasemapSettings = {
  policy: 'disabled',
  provider: 'google_street',
  streetZoomThreshold: 12.2,
  googleApiKey: '',
  smartTranslucentFill: false,
};

interface ChoroplethWorkspaceProps {
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
}

/**
 * Isolated Choropleth Feature Module (src/features/choropleth/).
 * Strictly contains ONLY Choropleth functionality built on top of src/core/.
 */
export const ChoroplethWorkspace: React.FC<ChoroplethWorkspaceProps> = ({
  theme,
  onChangeTheme,
}) => {
  const mapHandleRef = useRef<KaohsiungBaseMapHandle | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const [dataset, setDataset] = useState<ChoroplethDataset>(BUILTIN_DATASET);
  const [selectedDistrict, setSelectedDistrict] = useState<string | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<{ name: string; x: number; y: number } | null>(
    null
  );
  const [zoomState, setZoomState] = useState({ zoom: 9.2, zoomPercent: 100 });

  const [choroplethConfig, setChoroplethConfig] = useState<ChoroplethConfig>({
    metricId: BUILTIN_DATASET.metrics[0].id,
    classCount: 5,
    method: 'equal',
    manualBreaks: [],
    colorMode: 'gradient',
    gradientPresetId: 'ocean-blue',
    useCustomGradient: false,
    customGradientStart: '#e0f2fe',
    customGradientEnd: '#1e3a8a',
    reverseColors: false,
    solidPresetId: 'classic-report',
    customSolidColors: [],
    noDataColor: '#475569',
    fillOpacity: 0.92,
    autoContrastBorder: true,
    customBorderColor: '#ffffff',
    borderWidth: 1.4,
    legendTitle: BUILTIN_DATASET.metrics[0].label,
    legendUnit: BUILTIN_DATASET.metrics[0].unit,
    legendDecimals: BUILTIN_DATASET.metrics[0].decimals,
    showLegend: true,
  });

  const [labelConfig, setLabelConfig] = useState<LabelConfig>({
    enabled: true,
    selectedDistricts: [...KAOHSIUNG_38_DISTRICTS],
    contentMode: 'name',
    fontSize: 11,
    autoLeaderLines: true,
    leaderLineColorMode: 'auto',
    customLeaderLineColor: '#e2e8f0',
  });

  const [exportConfig, setExportConfig] = useState<ExportConfig>({
    title: '高雄市各行政區總人口數分布圖',
    subtitle: '',
    includeTitle: true,
    includeLegend: true,
    pixelRatio: 2,
  });

  const valuesByDistrict = useMemo(() => {
    const out: Record<string, number | null> = {};
    for (const d of KAOHSIUNG_38_DISTRICTS) {
      const rec = dataset.records[d];
      const val = rec ? rec[choroplethConfig.metricId] : null;
      out[d] = val !== undefined && val !== null && Number.isFinite(val) ? val : null;
    }
    return out;
  }, [dataset, choroplethConfig.metricId]);

  const validValues = useMemo(
    () =>
      Object.values(valuesByDistrict).filter(
        (v): v is number => v !== null && Number.isFinite(v)
      ),
    [valuesByDistrict]
  );

  const noDataCount = KAOHSIUNG_38_DISTRICTS.length - validValues.length;

  const { bins, breaks } = useMemo(
    () => buildClassBins(validValues, choroplethConfig),
    [validValues, choroplethConfig]
  );

  const { colorsByDistrict, ranksByDistrict, top5Districts } = useMemo(() => {
    const colors: Record<string, string> = {};
    const validEntries: Array<{ name: string; val: number }> = [];
    for (const d of KAOHSIUNG_38_DISTRICTS) {
      const val = valuesByDistrict[d];
      const { color } = getColorForValue(val, bins, choroplethConfig.noDataColor);
      colors[d] = color;
      if (val !== null) validEntries.push({ name: d, val });
    }
    validEntries.sort((a, b) => b.val - a.val);
    const ranks: Record<string, number> = {};
    validEntries.forEach((e, idx) => {
      ranks[e.name] = idx + 1;
    });
    return {
      colorsByDistrict: colors,
      ranksByDistrict: ranks,
      top5Districts: validEntries.slice(0, 5).map((e) => e.name),
    };
  }, [valuesByDistrict, bins, choroplethConfig.noDataColor]);

  // High-contrast paired district border colors
  const districtStyle: DistrictStyleSpec = useMemo(() => {
    let borderStroke = choroplethConfig.customBorderColor;
    let borderCasing =
      theme === 'dark' ? 'rgba(11, 17, 32, 0.72)' : 'rgba(255, 255, 255, 0.75)';

    if (choroplethConfig.autoContrastBorder) {
      if (choroplethConfig.colorMode === 'gradient' && !choroplethConfig.useCustomGradient) {
        const preset = GRADIENT_PRESETS.find((p) => p.id === choroplethConfig.gradientPresetId);
        if (preset) {
          borderStroke = theme === 'dark' ? preset.borderDarkTheme : preset.borderLightTheme;
          borderCasing = theme === 'dark' ? preset.casingDarkTheme : preset.casingLightTheme;
        }
      } else if (
        choroplethConfig.colorMode === 'solid' &&
        choroplethConfig.customSolidColors.length === 0
      ) {
        const preset = SOLID_PRESETS.find((p) => p.id === choroplethConfig.solidPresetId);
        if (preset) {
          borderStroke = theme === 'dark' ? preset.borderDarkTheme : preset.borderLightTheme;
          borderCasing = theme === 'dark' ? preset.casingDarkTheme : preset.casingLightTheme;
        }
      } else {
        const auto = computeAutoContrastBorder(resolvePaletteColors(choroplethConfig), theme);
        borderStroke = auto.stroke;
        borderCasing = auto.casing;
      }
    }

    return {
      colorsByDistrict,
      fallbackColor: choroplethConfig.noDataColor,
      fillOpacity: choroplethConfig.fillOpacity,
      borderStroke,
      borderCasing,
      borderWidth: choroplethConfig.borderWidth,
    };
  }, [choroplethConfig, colorsByDistrict, theme]);

  const handleSelectMetric = useCallback(
    (metricId: string) => {
      const meta = dataset.metrics.find((m) => m.id === metricId);
      setChoroplethConfig((prev) => ({
        ...prev,
        metricId,
        method: prev.method === 'manual' ? 'equal' : prev.method,
        legendTitle: meta ? meta.label : prev.legendTitle,
        legendUnit: meta ? meta.unit : prev.legendUnit,
        legendDecimals: meta ? meta.decimals : prev.legendDecimals,
      }));
      if (meta) {
        setExportConfig((prev) => ({ ...prev, title: `高雄市各行政區${meta.label}分布圖` }));
      }
    },
    [dataset.metrics]
  );

  const handleApplyExcelDataset = useCallback((nextDs: ChoroplethDataset) => {
    setDataset(nextDs);
    const first = nextDs.metrics[0];
    if (first) {
      setChoroplethConfig((prev) => ({
        ...prev,
        metricId: first.id,
        method: prev.method === 'manual' ? 'equal' : prev.method,
        legendTitle: first.label,
        legendUnit: first.unit,
        legendDecimals: first.decimals,
      }));
      setExportConfig((prev) => ({ ...prev, title: `高雄市各行政區${first.label}分布圖` }));
    }
  }, []);

  const handleExportPng = useCallback(async () => {
    const handle = mapHandleRef.current;
    const map = handle?.getMap();
    if (!map || !handle) return { ok: false, error: '地圖尚未初始化完成' };

    const legendItems: ExportLegendItem[] = [
      ...[...bins].reverse().map((b) => ({
        color: b.color,
        label: b.label,
        countText: `${b.count}區`,
      })),
      ...(noDataCount > 0
        ? [{ color: choroplethConfig.noDataColor, label: '無資料', countText: `${noDataCount}區` }]
        : []),
    ];

    return exportViewportToPng({
      map,
      labels: handle.getPlacedLabels(),
      labelConfig,
      legendTitle: choroplethConfig.legendTitle,
      legendUnit: choroplethConfig.legendUnit,
      legendItems,
      showLegend: choroplethConfig.showLegend,
      exportConfig,
      theme,
      zoomPercent: zoomState.zoomPercent,
      filePrefix: '高雄市面量圖',
    });
  }, [bins, noDataCount, choroplethConfig, labelConfig, exportConfig, theme, zoomState.zoomPercent]);

  const handleSaveProfileJson = useCallback(() => {
    const profile: SavedChoroplethProfile = {
      version: 1,
      savedAt: new Date().toISOString(),
      theme,
      choropleth: choroplethConfig,
      labels: labelConfig,
      exportConfig,
    };
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kaohsiung-choropleth-profile-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [theme, choroplethConfig, labelConfig, exportConfig]);

  const handleLoadProfileJson = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result)) as SavedChoroplethProfile;
          if (parsed.theme) onChangeTheme(parsed.theme);
          if (parsed.choropleth) setChoroplethConfig((prev) => ({ ...prev, ...parsed.choropleth }));
          if (parsed.labels) setLabelConfig((prev) => ({ ...prev, ...parsed.labels }));
          if (parsed.exportConfig) setExportConfig((prev) => ({ ...prev, ...parsed.exportConfig }));
        } catch {
          // Ignore malformed JSON
        }
      };
      reader.readAsText(file);
    },
    [onChangeTheme]
  );

  const handleZoomChange = useCallback((zoom: number, zoomPercent: number) => {
    setZoomState((prev) =>
      Math.abs(prev.zoom - zoom) < 0.05 && prev.zoomPercent === zoomPercent
        ? prev
        : { zoom, zoomPercent }
    );
  }, []);

  const isDark = theme === 'dark';
  const hoveredVal = hoveredInfo ? valuesByDistrict[hoveredInfo.name] : null;
  const hoveredRank = hoveredInfo ? ranksByDistrict[hoveredInfo.name] : undefined;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Pure Choropleth Feature Sub-Toolbar */}
      <div
        className={`h-10 shrink-0 px-3 border-b flex items-center justify-between gap-2 text-xs ${
          isDark
            ? 'bg-slate-900/75 border-slate-800/80 text-slate-200'
            : 'bg-slate-50/90 border-slate-200 text-slate-800'
        }`}
      >
        <div className="flex items-center gap-2">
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
          <span className="font-semibold opacity-80">面量圖工作區</span>
          <span className="opacity-30">|</span>
          <span className="opacity-70 truncate max-w-[240px]">{dataset.name}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setExcelModalOpen(true)}
            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            匯入 Excel
          </button>
          <button
            onClick={() => setExportModalOpen(true)}
            className="px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            局部 / 全市匯出
          </button>
          <button
            onClick={() => setInspectorOpen((v) => !v)}
            className={`px-2 py-1 rounded-lg border inline-flex items-center gap-1 cursor-pointer ${
              inspectorOpen
                ? 'border-sky-500/50 bg-sky-500/15 text-sky-400'
                : 'border-current/15 hover:bg-current/10'
            }`}
            title="開關 38 區數據排行"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">38 區排行</span>
          </button>
        </div>
      </div>

      {/* Main Split Stage */}
      <div className="flex-1 flex min-h-0 relative">
        {sidebarOpen && (
          <ChoroplethSidebar
            theme={theme}
            dataset={dataset}
            choroplethConfig={choroplethConfig}
            labelConfig={labelConfig}
            bins={bins}
            breaks={breaks}
            top5Districts={top5Districts}
            onChangeChoropleth={(patch) => setChoroplethConfig((prev) => ({ ...prev, ...patch }))}
            onChangeLabels={(patch) => setLabelConfig((prev) => ({ ...prev, ...patch }))}
            onOpenExcelModal={() => setExcelModalOpen(true)}
            onResetBuiltinData={() => handleApplyExcelDataset(BUILTIN_DATASET)}
            onSelectMetric={handleSelectMetric}
          />
        )}

        <main className="flex-1 relative min-w-0 h-full">
          <KaohsiungBaseMap
            theme={theme}
            basemap={CHOROPLETH_BASEMAP_POLICY}
            districtStyle={districtStyle}
            labelConfig={labelConfig}
            labelValues={valuesByDistrict}
            labelDecimals={choroplethConfig.legendDecimals}
            labelUnit={choroplethConfig.legendUnit}
            selectedDistrict={selectedDistrict}
            onSelectDistrict={setSelectedDistrict}
            onHoverDistrict={setHoveredInfo}
            onZoomChange={handleZoomChange}
            mapHandleRef={mapHandleRef}
          >
            {/* Status Pill */}
            <div
              className={`absolute top-4 left-4 z-20 max-w-[calc(100%-72px)] flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] shadow-lg backdrop-blur-md whitespace-nowrap overflow-hidden ${
                isDark
                  ? 'bg-slate-900/85 border-slate-700/70 text-slate-200'
                  : 'bg-white/90 border-slate-200 text-slate-800'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-bold">
                <span className="w-2 h-2 rounded-full bg-sky-400" />
                純淨面量圖
              </span>
              <span className="opacity-35">|</span>
              <span className="tabular-nums font-semibold text-sky-400">
                {zoomState.zoomPercent}%
              </span>
              <span className="text-[10px] opacity-60 tabular-nums">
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
                onClick={() => {
                  setSelectedDistrict(null);
                  mapHandleRef.current?.fitCity();
                }}
                className="p-2 hover:bg-current/10 cursor-pointer"
                title="重設回高雄市全景"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>

            {/* Dynamic Choropleth Legend */}
            <LegendOverlay
              bins={bins}
              noDataCount={noDataCount}
              config={choroplethConfig}
              theme={theme}
            />

            {/* Hover Tooltip */}
            {hoveredInfo && (
              <div
                className={`pointer-events-none absolute z-30 rounded-lg border px-3 py-2 shadow-xl backdrop-blur-md ${
                  isDark
                    ? 'bg-slate-900/92 border-slate-700/80 text-slate-100'
                    : 'bg-white/95 border-slate-200 text-slate-900'
                }`}
                style={{ left: hoveredInfo.x + 14, top: Math.max(12, hoveredInfo.y - 54) }}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-sm border border-white/40"
                    style={{
                      backgroundColor:
                        colorsByDistrict[hoveredInfo.name] || choroplethConfig.noDataColor,
                    }}
                  />
                  <span className="font-bold text-sm">高雄市 {hoveredInfo.name}</span>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-4 text-xs">
                  <span className="opacity-70">{choroplethConfig.legendTitle || '數值'}</span>
                  <span className="font-semibold tabular-nums">
                    {hoveredVal !== null && hoveredVal !== undefined
                      ? `${formatNumber(hoveredVal, choroplethConfig.legendDecimals)} ${choroplethConfig.legendUnit}`
                      : '無資料'}
                  </span>
                </div>
                {hoveredRank !== undefined && (
                  <div className="mt-0.5 flex items-center justify-between gap-4 text-[11px]">
                    <span className="opacity-70">全市排名</span>
                    <span className="font-semibold text-sky-400">第 {hoveredRank} 名</span>
                  </div>
                )}
              </div>
            )}
          </KaohsiungBaseMap>
        </main>

        <InspectorDrawer
          open={inspectorOpen}
          theme={theme}
          choroplethConfig={choroplethConfig}
          labelConfig={labelConfig}
          valuesByDistrict={valuesByDistrict}
          colorsByDistrict={colorsByDistrict}
          ranksByDistrict={ranksByDistrict}
          selectedDistrict={selectedDistrict}
          onSelectDistrict={(name) => {
            setSelectedDistrict(name);
            mapHandleRef.current?.flyToDistrict(name);
          }}
          onToggleLabel={(name) => {
            setLabelConfig((prev) => {
              const has = prev.selectedDistricts.includes(name);
              return {
                ...prev,
                enabled: true,
                selectedDistricts: has
                  ? prev.selectedDistricts.filter((d) => d !== name)
                  : [...prev.selectedDistricts, name],
              };
            });
          }}
          onClose={() => setInspectorOpen(false)}
        />
      </div>

      <ExcelImportModal
        open={excelModalOpen}
        theme={theme}
        onClose={() => setExcelModalOpen(false)}
        onApplyDataset={handleApplyExcelDataset}
      />

      <ExportModal
        open={exportModalOpen}
        theme={theme}
        zoomPercent={zoomState.zoomPercent}
        exportConfig={exportConfig}
        onChangeExportConfig={(patch) => setExportConfig((prev) => ({ ...prev, ...patch }))}
        onExportPng={handleExportPng}
        onSaveProfileJson={handleSaveProfileJson}
        onLoadProfileJson={handleLoadProfileJson}
        onClose={() => setExportModalOpen(false)}
      />
    </div>
  );
};
