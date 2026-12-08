import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Cpu,
  Database,
  Download,
  Flame,
  Grid2x2,
  Hexagon,
  MapPin,
  Palette,
  RotateCcw,
  Sparkles,
  Tag,
} from 'lucide-react';
import type {
  BasemapProvider,
  BasemapSettings,
  LabelConfig,
  PointLayerDataset,
  StreetBasemapPolicy,
  ThemeMode,
} from '../../../core/map/mapTypes';
import type {
  GridAggregation,
  HeatmapAlgorithm,
  HeatmapConfig,
  KdeKernelType,
} from '../types';
import { HEATMAP_COLOR_RAMPS } from '../data/colorRamps';
import { DistrictLabelControls } from '../../../core/labels/DistrictLabelControls';

type HeatmapTab = 'data' | 'algo' | 'visual' | 'labels';

const KERNEL_INFO: Array<{ id: KdeKernelType; label: string; hint: string }> = [
  { id: 'quartic', label: '四次方核 (Quartic)', hint: 'QGIS 預設，熱點核心集中清晰' },
  { id: 'gaussian', label: '高斯核 (Gaussian)', hint: '鐘形平滑擴散，過渡最自然' },
  { id: 'triangular', label: '線性三角核 (Linear)', hint: '距離遞減線性衰減' },
  { id: 'uniform', label: '均勻圓核 (Uniform)', hint: '半徑內等權重計數覆蓋' },
];

interface HeatmapSidebarProps {
  theme: ThemeMode;
  dataset: PointLayerDataset;
  isBuiltinDemo: boolean;
  allCategories: string[];
  activeDistricts: string[];
  activePointCount: number;
  autoNote: string | null;
  config: HeatmapConfig;
  basemap: BasemapSettings;
  labelConfig: LabelConfig;
  onChangeConfig: (patch: Partial<HeatmapConfig>) => void;
  onChangeBasemap: (patch: Partial<BasemapSettings>) => void;
  onChangeLabels: (patch: Partial<LabelConfig>) => void;
  onAutoOptimize: () => void;
  onOpenImportModal: () => void;
  onDownloadBuiltinSample: () => void;
  onResetBuiltinDemo: () => void;
}

export const HeatmapSidebar: React.FC<HeatmapSidebarProps> = ({
  theme,
  dataset,
  isBuiltinDemo,
  allCategories,
  activeDistricts,
  activePointCount,
  autoNote,
  config,
  basemap,
  labelConfig,
  onChangeConfig,
  onChangeBasemap,
  onChangeLabels,
  onAutoOptimize,
  onOpenImportModal,
  onDownloadBuiltinSample,
  onResetBuiltinDemo,
}) => {
  const [tab, setTab] = useState<HeatmapTab>('algo');
  const isDark = theme === 'dark';

  const cardBg = isDark
    ? 'bg-slate-800/60 border-slate-700/70'
    : 'bg-slate-50 border-slate-200';
  const inputBg = isDark
    ? 'bg-slate-900 border-slate-700 text-slate-100'
    : 'bg-white border-slate-300 text-slate-900';

  const toggleCategory = (cat: string) => {
    const exists = config.selectedCategories.includes(cat);
    const next = exists
      ? config.selectedCategories.filter((c) => c !== cat)
      : [...config.selectedCategories, cat];
    onChangeConfig({ selectedCategories: next });
  };

  return (
    <aside
      className={`w-[332px] shrink-0 h-full flex flex-col border-r backdrop-blur-xl z-20 ${
        isDark
          ? 'bg-slate-900/94 border-slate-800 text-slate-100'
          : 'bg-white/95 border-slate-200 text-slate-900'
      }`}
    >
      {/* 4-Tab Header */}
      <div className="grid grid-cols-4 border-b border-current/10 p-1.5 gap-1">
        {(
          [
            { id: 'data', label: '資料篩選', icon: Database },
            { id: 'algo', label: '演算法', icon: Cpu },
            { id: 'visual', label: '視覺底圖', icon: Palette },
            { id: 'labels', label: '區名標籤', icon: Tag },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex flex-col items-center justify-center gap-1 py-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-orange-500 text-white shadow-sm'
                  : isDark
                    ? 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* TAB 1: DATA, WEIGHT & CATEGORY FILTER */}
        {tab === 'data' && (
          <>
            <div className={`rounded-xl border p-3 space-y-2.5 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-amber-400" />
                  點位資料來源
                </span>
                {!isBuiltinDemo && (
                  <button
                    onClick={onResetBuiltinDemo}
                    className="text-[11px] text-slate-400 hover:text-orange-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    還原範例
                  </button>
                )}
              </div>

              <div className="text-xs font-medium truncate" title={dataset.name}>
                {dataset.name}
              </div>
              <div className="text-[11px] opacity-75">
                篩選後有效點位：<strong className="text-orange-400">{activePointCount}</strong> /{' '}
                {dataset.points.length} 筆
                {dataset.wasConverted && (
                  <span className="block mt-0.5 text-emerald-400">
                    ✓ 已由 {dataset.sourceCrs} 轉換為 Google Map (WGS84)
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={onOpenImportModal}
                  className="py-2 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  匯入座標檔
                </button>
                <button
                  onClick={onDownloadBuiltinSample}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isDark
                      ? 'border-slate-600 hover:bg-slate-700/60 text-slate-200'
                      : 'border-slate-300 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  下載內建範例
                </button>
              </div>
            </div>

            {/* Weight Mode */}
            <div className={`rounded-xl border p-3 space-y-2.5 ${cardBg}`}>
              <div className="text-xs font-bold">熱度數值權重方式</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => onChangeConfig({ useWeight: false })}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                    !config.useWeight
                      ? 'bg-orange-500/20 border-orange-400 text-orange-400'
                      : isDark
                        ? 'bg-slate-900/60 border-slate-700 text-slate-300'
                        : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  純點位密集度
                </button>
                <button
                  onClick={() => onChangeConfig({ useWeight: true })}
                  disabled={!dataset.numericFieldNames || dataset.numericFieldNames.length === 0}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    config.useWeight
                      ? 'bg-orange-500/20 border-orange-400 text-orange-400'
                      : isDark
                        ? 'bg-slate-900/60 border-slate-700 text-slate-300'
                        : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  加權數值熱度
                </button>
              </div>

              {config.useWeight &&
                dataset.numericFieldNames &&
                dataset.numericFieldNames.length > 0 && (
                  <div className="pt-1">
                    <label className="block text-[11px] font-semibold opacity-80 mb-1">
                      選擇加權數值欄位（可隨時切換比較）
                    </label>
                    <select
                      value={config.activeWeightField}
                      onChange={(e) => onChangeConfig({ activeWeightField: e.target.value })}
                      className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${inputBg}`}
                    >
                      {dataset.numericFieldNames.map((field) => (
                        <option key={field} value={field}>
                          {field}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              <p className="text-[11px] opacity-70 leading-relaxed">
                {config.useWeight
                  ? `目前依「${config.activeWeightField || dataset.weightColumnName || '權重欄位'}」加權運算，數值越大的點位熱度越高。`
                  : '每個點位權重均為 1，純粹反映點位在空間上的聚集密集程度。'}
              </p>
            </div>

            {/* Category Filter */}
            {allCategories.length > 0 && (
              <div className={`rounded-xl border p-3 space-y-2.5 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">點位分類篩選</span>
                  <div className="flex gap-2 text-[11px]">
                    <button
                      onClick={() => onChangeConfig({ selectedCategories: [...allCategories] })}
                      className="text-sky-400 hover:underline cursor-pointer"
                    >
                      全選
                    </button>
                    <button
                      onClick={() => onChangeConfig({ selectedCategories: [] })}
                      className="opacity-65 hover:opacity-100 cursor-pointer"
                    >
                      清除
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {allCategories.map((cat) => {
                    const active = config.selectedCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        onClick={() => toggleCategory(cat)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
                          active
                            ? 'bg-orange-500/20 border-orange-400 text-orange-300 font-semibold'
                            : isDark
                              ? 'bg-slate-900/50 border-slate-700 text-slate-400'
                              : 'bg-white border-slate-300 text-slate-600'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 2: SPATIAL ALGORITHMS */}
        {tab === 'algo' && (
          <>
            {/* Auto-Optimize from Data Card */}
            <div className={`rounded-xl border p-2.5 space-y-2 ${cardBg}`}>
              <button
                onClick={onAutoOptimize}
                className="w-full py-1.5 px-2.5 rounded-lg bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/40 text-sky-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                依目前資料自動最佳化參數
              </button>
              {autoNote && (
                <div className="text-[10px] opacity-75 leading-relaxed">{autoNote}</div>
              )}
            </div>

            {/* Primary Algorithm Switch */}
            <div className="space-y-2">
              <div className="text-xs font-bold">選擇熱力空間演算法</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'kde', label: '平滑 KDE', icon: Flame },
                    { id: 'hexbin', label: '六角蜂巢', icon: Hexagon },
                    { id: 'grid', label: '方格網格', icon: Grid2x2 },
                  ] as Array<{ id: HeatmapAlgorithm; label: string; icon: React.ElementType }>
                ).map(({ id, label, icon: Icon }) => {
                  const active = config.algorithm === id;
                  return (
                    <button
                      key={id}
                      onClick={() => onChangeConfig({ algorithm: id })}
                      className={`flex flex-col items-center gap-1 py-2.5 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-orange-500/20 border-orange-400 text-orange-400 shadow-sm'
                          : isDark
                            ? 'bg-slate-800/50 border-slate-700 text-slate-300 hover:border-slate-500'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* KDE Specific Controls */}
            {config.algorithm === 'kde' ? (
              <>
                {/* Radius Unit Switch */}
                <div className={`rounded-xl border p-3 space-y-2.5 ${cardBg}`}>
                  <div className="text-xs font-bold">影響半徑計量單位</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => onChangeConfig({ radiusUnit: 'meters' })}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        config.radiusUnit === 'meters'
                          ? 'bg-sky-500/20 border-sky-400 text-sky-400'
                          : isDark
                            ? 'bg-slate-900/60 border-slate-700 text-slate-300'
                            : 'bg-white border-slate-300 text-slate-600'
                      }`}
                    >
                      地理距離（公尺）
                    </button>
                    <button
                      onClick={() => onChangeConfig({ radiusUnit: 'pixels' })}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        config.radiusUnit === 'pixels'
                          ? 'bg-sky-500/20 border-sky-400 text-sky-400'
                          : isDark
                            ? 'bg-slate-900/60 border-slate-700 text-slate-300'
                            : 'bg-white border-slate-300 text-slate-600'
                      }`}
                    >
                      螢幕像素（px）
                    </button>
                  </div>

                  {config.radiusUnit === 'meters' ? (
                    <div className="space-y-2 pt-1">
                      <div className="flex justify-between text-xs">
                        <span>核密度影響半徑</span>
                        <span className="font-bold text-orange-400 tabular-nums">
                          {config.radiusMeters >= 1000
                            ? `${(config.radiusMeters / 1000).toFixed(1)} 公里`
                            : `${config.radiusMeters} 公尺`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={200}
                        max={4000}
                        step={100}
                        value={config.radiusMeters}
                        onChange={(e) => onChangeConfig({ radiusMeters: Number(e.target.value) })}
                        className="w-full accent-orange-500 cursor-pointer"
                      />
                      <div className="grid grid-cols-4 gap-1 text-[11px]">
                        {[300, 600, 1200, 2500].map((m) => (
                          <button
                            key={m}
                            onClick={() => onChangeConfig({ radiusMeters: m })}
                            className={`py-1 rounded border cursor-pointer ${
                              config.radiusMeters === m
                                ? 'border-orange-400 text-orange-400 font-bold'
                                : 'border-current/15 opacity-75 hover:opacity-100'
                            }`}
                          >
                            {m >= 1000 ? `${m / 1000}km` : `${m}m`}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 pt-1">
                      <div className="flex justify-between text-xs">
                        <span>螢幕聚合半徑（隨縮放自適應）</span>
                        <span className="font-bold text-orange-400 tabular-nums">
                          {config.radiusPixels} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={64}
                        step={2}
                        value={config.radiusPixels}
                        onChange={(e) => onChangeConfig({ radiusPixels: Number(e.target.value) })}
                        className="w-full accent-orange-500 cursor-pointer"
                      />
                    </div>
                  )}
                </div>

                {/* Kernel Selector (active for Geographic Meters KDE) */}
                <div className={`rounded-xl border p-3 space-y-2 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">核函數選擇（Kernel Function）</span>
                    {config.radiusUnit === 'pixels' && (
                      <span className="text-[10px] text-amber-400">切回「公尺」模式生效</span>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {KERNEL_INFO.map((k) => {
                      const active = config.kdeKernel === k.id;
                      return (
                        <button
                          key={k.id}
                          onClick={() =>
                            onChangeConfig({ kdeKernel: k.id, radiusUnit: 'meters' })
                          }
                          className={`w-full text-left p-2 rounded-lg border transition-all cursor-pointer ${
                            active && config.radiusUnit === 'meters'
                              ? 'bg-orange-500/18 border-orange-400'
                              : isDark
                                ? 'bg-slate-900/50 border-slate-700/70 hover:border-slate-500'
                                : 'bg-white border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <div className="text-xs font-bold">{k.label}</div>
                          <div className="text-[10px] opacity-65 mt-0.5">{k.hint}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              /* HEXBIN / SQUARE GRID CONTROLS */
              <div className={`rounded-xl border p-3 space-y-3 ${cardBg}`}>
                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold">
                      {config.algorithm === 'hexbin' ? '六角網格間距' : '方格邊長'}（實際公尺）
                    </span>
                    <span className="font-bold text-orange-400 tabular-nums">
                      {config.cellSizeMeters >= 1000
                        ? `${(config.cellSizeMeters / 1000).toFixed(2)} km`
                        : `${config.cellSizeMeters} m`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={250}
                    max={3000}
                    step={50}
                    value={config.cellSizeMeters}
                    onChange={(e) => onChangeConfig({ cellSizeMeters: Number(e.target.value) })}
                    className="w-full accent-orange-500 cursor-pointer"
                  />
                  <div className="grid grid-cols-4 gap-1 text-[11px]">
                    {[400, 750, 1200, 2000].map((m) => (
                      <button
                        key={m}
                        onClick={() => onChangeConfig({ cellSizeMeters: m })}
                        className={`py-1 rounded border cursor-pointer ${
                          config.cellSizeMeters === m
                            ? 'border-orange-400 text-orange-400 font-bold'
                            : 'border-current/15 opacity-75 hover:opacity-100'
                        }`}
                      >
                        {m >= 1000 ? `${m / 1000}km` : `${m}m`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-current/10 space-y-1.5">
                  <label className="block text-xs font-bold">單格數值聚合統計方式</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'count', label: '點位數量 (Count)' },
                        { id: 'sum', label: '權重總和 (Sum)' },
                        { id: 'avg', label: '權重平均 (Avg)' },
                        { id: 'max', label: '單格最大 (Max)' },
                      ] as Array<{ id: GridAggregation; label: string }>
                    ).map((agg) => (
                      <button
                        key={agg.id}
                        onClick={() =>
                          onChangeConfig({
                            gridAggregation: agg.id,
                            useWeight: agg.id !== 'count' ? true : config.useWeight,
                          })
                        }
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          config.gridAggregation === agg.id
                            ? 'bg-orange-500/20 border-orange-400 text-orange-400'
                            : isDark
                              ? 'bg-slate-900/60 border-slate-700 text-slate-300'
                              : 'bg-white border-slate-300 text-slate-700'
                        }`}
                      >
                        {agg.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 3: VISUALS, THRESHOLD & STREET BASEMAP */}
        {tab === 'visual' && (
          <>
            {/* Color Ramps */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">專業熱力色帶（7 組）</span>
                <button
                  onClick={() => onChangeConfig({ reverseRamp: !config.reverseRamp })}
                  className="inline-flex items-center gap-1 text-[11px] text-orange-400 hover:underline cursor-pointer"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  反轉色帶
                </button>
              </div>
              <div className="space-y-1.5">
                {HEATMAP_COLOR_RAMPS.map((ramp) => {
                  const active = config.colorRampId === ramp.id;
                  const stops = config.reverseRamp ? [...ramp.stops].reverse() : ramp.stops;
                  return (
                    <button
                      key={ramp.id}
                      onClick={() => onChangeConfig({ colorRampId: ramp.id })}
                      className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-lg border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-orange-400 bg-orange-500/15'
                          : isDark
                            ? 'border-slate-700/70 bg-slate-800/40 hover:border-slate-600'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <span className="text-xs font-medium shrink-0 w-24 truncate">
                        {ramp.name}
                      </span>
                      <div
                        className="flex-1 h-4 rounded border border-current/15"
                        style={{ background: `linear-gradient(to right, ${stops.join(', ')})` }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Intensity, Noise Threshold, Opacity */}
            <div className={`rounded-xl border p-3 space-y-3 ${cardBg}`}>
              {config.algorithm === 'kde' && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span>熱度增益強度 (Intensity)</span>
                    <span className="tabular-nums font-bold">{config.intensity.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={3.0}
                    step={0.1}
                    value={config.intensity}
                    onChange={(e) => onChangeConfig({ intensity: Number(e.target.value) })}
                    className="w-full accent-orange-500 cursor-pointer"
                  />
                </div>
              )}

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span>低熱度雜訊濾除門檻</span>
                  <span className="tabular-nums font-bold">
                    {Math.round(config.noiseThreshold * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.55}
                  step={0.02}
                  value={config.noiseThreshold}
                  onChange={(e) => onChangeConfig({ noiseThreshold: Number(e.target.value) })}
                  className="w-full accent-orange-500 cursor-pointer"
                />
                <p className="text-[10px] opacity-65">
                  拉高門檻可將邊緣微弱雜訊透明化，只聚焦核心高熱區。
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span>熱力圖層透明度</span>
                  <span className="tabular-nums font-bold">
                    {Math.round(config.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={1}
                  step={0.05}
                  value={config.opacity}
                  onChange={(e) => onChangeConfig({ opacity: Number(e.target.value) })}
                  className="w-full accent-orange-500 cursor-pointer"
                />
              </div>
            </div>

            {/* Overlay Toggles & Street Basemap */}
            <div className={`rounded-xl border p-3 space-y-2.5 text-xs ${cardBg}`}>
              <div className="font-bold">圖層疊加與 Google 街道底圖</div>

              <label className="flex items-center justify-between cursor-pointer">
                <span>疊加原始點位圓點</span>
                <input
                  type="checkbox"
                  checked={config.showPointsOverlay}
                  onChange={(e) => onChangeConfig({ showPointsOverlay: e.target.checked })}
                  className="accent-orange-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span>顯示高雄市 38 區界線</span>
                <input
                  type="checkbox"
                  checked={config.showDistrictBorders}
                  onChange={(e) => onChangeConfig({ showDistrictBorders: e.target.checked })}
                  className="accent-orange-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span>顯示行政區名稱標籤</span>
                <input
                  type="checkbox"
                  checked={labelConfig.enabled}
                  onChange={(e) => onChangeLabels({ enabled: e.target.checked })}
                  className="accent-orange-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span>顯示右下角熱力色帶圖例</span>
                <input
                  type="checkbox"
                  checked={config.showLegend}
                  onChange={(e) => onChangeConfig({ showLegend: e.target.checked })}
                  className="accent-orange-500 cursor-pointer"
                />
              </label>

              <div className="pt-2 border-t border-current/10 space-y-2">
                <div>
                  <label className="block text-[11px] opacity-75 mb-1">街道底圖切換策略</label>
                  <select
                    value={basemap.policy}
                    onChange={(e) =>
                      onChangeBasemap({ policy: e.target.value as StreetBasemapPolicy })
                    }
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs ${inputBg}`}
                  >
                    <option value="auto_on_zoom">拉近自動載入 Google 街道圖（預設）</option>
                    <option value="always_on">永遠顯示街道底圖（限高雄市內）</option>
                    <option value="disabled">純淨畫布模式（不載入街道圖，適合簡報）</option>
                  </select>
                </div>

                {basemap.policy !== 'disabled' && (
                  <div>
                    <label className="block text-[11px] opacity-75 mb-1">底圖圖資來源</label>
                    <select
                      value={basemap.provider}
                      onChange={(e) =>
                        onChangeBasemap({ provider: e.target.value as BasemapProvider })
                      }
                      className={`w-full rounded-lg border px-2.5 py-1.5 text-xs ${inputBg}`}
                    >
                      <option value="google_street">Google 街道圖</option>
                      <option value="google_hybrid">Google 衛星＋街道混合圖</option>
                      <option value="nlsc_emap">台灣國土測繪通用電子地圖 (NLSC)</option>
                      <option value="osm">OpenStreetMap</option>
                    </select>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* TAB 4: SHARED DISTRICT LABELS & LEADER LINES */}
        {tab === 'labels' && (
          <DistrictLabelControls
            theme={theme}
            accent="orange"
            labelConfig={labelConfig}
            showContentModePicker={false}
            quickPresetLabel="僅顯示有熱點區"
            quickPresetDistricts={activeDistricts}
            onChangeLabels={onChangeLabels}
          />
        )}
      </div>
    </aside>
  );
};
