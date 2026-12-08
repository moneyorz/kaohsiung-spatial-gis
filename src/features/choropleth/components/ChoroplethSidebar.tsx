import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Database,
  Download,
  FileSpreadsheet,
  Palette,
  RotateCcw,
  Sparkles,
  Tag,
} from 'lucide-react';
import type { LabelConfig, ThemeMode } from '../../../core/map/mapTypes';
import type {
  ChoroplethConfig,
  ChoroplethDataset,
  ClassBin,
  ClassificationMethod,
} from '../types';
import { GRADIENT_PRESETS, SOLID_PRESETS } from '../data/palettes';
import { downloadKaohsiungExcelTemplate } from '../utils/excelImport';
import { resolvePaletteColors } from '../utils/classification';
import { DistrictLabelControls } from '../../../core/labels/DistrictLabelControls';

type SidebarTab = 'data' | 'style' | 'labels';

interface ChoroplethSidebarProps {
  theme: ThemeMode;
  dataset: ChoroplethDataset;
  choroplethConfig: ChoroplethConfig;
  labelConfig: LabelConfig;
  bins: ClassBin[];
  breaks: number[];
  top5Districts: string[];
  onChangeChoropleth: (patch: Partial<ChoroplethConfig>) => void;
  onChangeLabels: (patch: Partial<LabelConfig>) => void;
  onOpenExcelModal: () => void;
  onResetBuiltinData: () => void;
  onSelectMetric: (metricId: string) => void;
}

/** Pure Choropleth-only Control Sidebar (Data & Breaks / Colors & Borders / District Labels) */
export const ChoroplethSidebar: React.FC<ChoroplethSidebarProps> = ({
  theme,
  dataset,
  choroplethConfig,
  labelConfig,
  bins,
  breaks,
  top5Districts,
  onChangeChoropleth,
  onChangeLabels,
  onOpenExcelModal,
  onResetBuiltinData,
  onSelectMetric,
}) => {
  const [tab, setTab] = useState<SidebarTab>('style');

  const isDark = theme === 'dark';

  const currentColors = useMemo(
    () => resolvePaletteColors(choroplethConfig),
    [choroplethConfig]
  );

  const handleMethodChange = (method: ClassificationMethod) => {
    if (method === 'manual') {
      onChangeChoropleth({ method, manualBreaks: [...breaks] });
    } else {
      onChangeChoropleth({ method });
    }
  };

  const handleClassCountChange = (nextCount: number) => {
    const clamped = Math.max(2, Math.min(10, nextCount));
    const preset =
      SOLID_PRESETS.find((p) => p.id === choroplethConfig.solidPresetId) || SOLID_PRESETS[0];
    const nextSolid =
      choroplethConfig.customSolidColors.length > 0
        ? Array.from(
            { length: clamped },
            (_, i) =>
              choroplethConfig.customSolidColors[i] || preset.colors[i % preset.colors.length]
          )
        : [];
    onChangeChoropleth({
      classCount: clamped,
      method: choroplethConfig.method === 'manual' ? 'equal' : choroplethConfig.method,
      customSolidColors: nextSolid,
    });
  };

  const handleManualBreakEdit = (idx: number, valStr: string) => {
    const parsed = Number(valStr);
    if (!Number.isFinite(parsed)) return;
    const next = [
      ...(choroplethConfig.manualBreaks.length === choroplethConfig.classCount + 1
        ? choroplethConfig.manualBreaks
        : breaks),
    ];
    next[idx] = parsed;
    onChangeChoropleth({ method: 'manual', manualBreaks: next });
  };

  const handleConvertGradientToSolid = () => {
    onChangeChoropleth({
      colorMode: 'solid',
      customSolidColors: [...currentColors],
      reverseColors: false,
    });
  };

  const handleSolidColorPick = (idx: number, hex: string) => {
    const base = [...currentColors];
    base[idx] = hex;
    onChangeChoropleth({
      colorMode: 'solid',
      customSolidColors: base,
      reverseColors: false,
    });
  };

  const cardBg = isDark
    ? 'bg-slate-800/60 border-slate-700/70'
    : 'bg-slate-50 border-slate-200';
  const inputBg = isDark
    ? 'bg-slate-900 border-slate-700 text-slate-100'
    : 'bg-white border-slate-300 text-slate-900';

  return (
    <aside
      className={`w-[332px] shrink-0 h-full flex flex-col border-r backdrop-blur-xl z-20 ${
        isDark
          ? 'bg-slate-900/94 border-slate-800 text-slate-100'
          : 'bg-white/95 border-slate-200 text-slate-900'
      }`}
    >
      {/* Pure 3-Tab Choropleth Studio */}
      <div className="grid grid-cols-3 border-b border-current/10 p-1.5 gap-1">
        {(
          [
            { id: 'data', label: '資料分級', icon: Database },
            { id: 'style', label: '配色區界', icon: Palette },
            { id: 'labels', label: '區名標籤', icon: Tag },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-sky-500 text-white shadow-sm'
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
        {tab === 'data' && (
          <>
            <div className={`rounded-xl border p-3 space-y-2.5 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  面量圖資料來源
                </span>
                {dataset.origin === 'excel' && (
                  <button
                    onClick={onResetBuiltinData}
                    className="text-[11px] text-slate-400 hover:text-sky-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    還原範例
                  </button>
                )}
              </div>

              <div className="text-xs opacity-85 truncate" title={dataset.name}>
                目前：{dataset.name}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={onOpenExcelModal}
                  className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  匯入 Excel
                </button>
                <button
                  onClick={downloadKaohsiungExcelTemplate}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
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

            <div className="space-y-1.5">
              <label className="block text-xs font-bold">選擇分析指標</label>
              <select
                value={choroplethConfig.metricId}
                onChange={(e) => onSelectMetric(e.target.value)}
                className={`w-full rounded-lg border px-3 py-2 text-xs font-medium ${inputBg}`}
              >
                {dataset.metrics.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} {m.unit ? `(${m.unit})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className={`rounded-xl border p-3 space-y-3 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold">分級等份數</label>
                <span className="text-xs font-bold text-sky-400 tabular-nums">
                  {choroplethConfig.classCount} 等份
                </span>
              </div>
              <input
                type="range"
                min={2}
                max={10}
                step={1}
                value={choroplethConfig.classCount}
                onChange={(e) => handleClassCountChange(Number(e.target.value))}
                className="w-full accent-sky-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] opacity-60 tabular-nums">
                {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button
                    key={n}
                    onClick={() => handleClassCountChange(n)}
                    className={`px-1 rounded cursor-pointer ${
                      choroplethConfig.classCount === n ? 'text-sky-400 font-bold' : ''
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>

              <div className="pt-2 border-t border-current/10 space-y-1.5">
                <label className="block text-xs font-bold">分級計算方法</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'equal', label: '等距分級' },
                      { id: 'quantile', label: '等分位數' },
                      { id: 'jenks', label: '自然間斷 Jenks' },
                      { id: 'manual', label: '手動自訂斷點' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => handleMethodChange(m.id)}
                      className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
                        choroplethConfig.method === m.id
                          ? 'bg-sky-500/20 border-sky-400 text-sky-400'
                          : isDark
                            ? 'bg-slate-900/60 border-slate-700 text-slate-300 hover:border-slate-500'
                            : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {choroplethConfig.method === 'manual' && (
                <div className="pt-2 border-t border-current/10 space-y-1.5">
                  <div className="text-[11px] font-semibold opacity-80">
                    自訂各級斷點（由低至高）
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {breaks.map((b, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <span className="text-[10px] opacity-65 w-9 shrink-0">
                          {idx === 0
                            ? '最小'
                            : idx === breaks.length - 1
                              ? '最大'
                              : `斷點${idx}`}
                        </span>
                        <input
                          type="number"
                          step="any"
                          value={Number(b.toFixed(choroplethConfig.legendDecimals))}
                          onChange={(e) => handleManualBreakEdit(idx, e.target.value)}
                          className={`w-full rounded border px-2 py-1 text-xs tabular-nums ${inputBg}`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className={`rounded-xl border p-3 space-y-2.5 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">圖例顯示與格式</span>
                <input
                  type="checkbox"
                  checked={choroplethConfig.showLegend}
                  onChange={(e) => onChangeChoropleth({ showLegend: e.target.checked })}
                  className="accent-sky-500 cursor-pointer"
                />
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] opacity-75 mb-1">圖例標題</label>
                  <input
                    type="text"
                    value={choroplethConfig.legendTitle}
                    onChange={(e) => onChangeChoropleth({ legendTitle: e.target.value })}
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs ${inputBg}`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] opacity-75 mb-1">數值單位</label>
                    <input
                      type="text"
                      value={choroplethConfig.legendUnit}
                      placeholder="例：人、%"
                      onChange={(e) => onChangeChoropleth({ legendUnit: e.target.value })}
                      className={`w-full rounded-lg border px-2.5 py-1.5 text-xs ${inputBg}`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] opacity-75 mb-1">小數位數</label>
                    <select
                      value={choroplethConfig.legendDecimals}
                      onChange={(e) =>
                        onChangeChoropleth({ legendDecimals: Number(e.target.value) })
                      }
                      className={`w-full rounded-lg border px-2.5 py-1.5 text-xs ${inputBg}`}
                    >
                      {[0, 1, 2, 3].map((d) => (
                        <option key={d} value={d}>{d} 位小數</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {tab === 'style' && (
          <>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border border-current/10 bg-current/5">
              <button
                onClick={() => onChangeChoropleth({ colorMode: 'gradient' })}
                className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  choroplethConfig.colorMode === 'gradient'
                    ? 'bg-sky-500 text-white shadow'
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                漸層色系（預設）
              </button>
              <button
                onClick={() => onChangeChoropleth({ colorMode: 'solid' })}
                className={`py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  choroplethConfig.colorMode === 'solid'
                    ? 'bg-sky-500 text-white shadow'
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                自訂 N 色純色
              </button>
            </div>

            <div className={`rounded-xl border p-3 space-y-2 ${cardBg}`}>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">目前 {choroplethConfig.classCount} 級色階預覽</span>
                <button
                  onClick={() =>
                    onChangeChoropleth({ reverseColors: !choroplethConfig.reverseColors })
                  }
                  className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  反轉色階
                </button>
              </div>
              <div className="flex h-6 rounded-md overflow-hidden border border-current/15">
                {currentColors.map((c, i) => (
                  <div
                    key={i}
                    className="flex-1"
                    style={{ backgroundColor: c }}
                    title={`第 ${i + 1} 級：${bins[i]?.label || ''}`}
                  />
                ))}
              </div>
            </div>

            {choroplethConfig.colorMode === 'gradient' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">常用漸層色系（7 組）</span>
                  <button
                    onClick={handleConvertGradientToSolid}
                    className="text-[11px] text-sky-400 hover:underline cursor-pointer"
                  >
                    轉成純色微調 →
                  </button>
                </div>

                <div className="space-y-1.5">
                  {GRADIENT_PRESETS.map((preset) => {
                    const active =
                      !choroplethConfig.useCustomGradient &&
                      choroplethConfig.gradientPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        onClick={() =>
                          onChangeChoropleth({
                            useCustomGradient: false,
                            gradientPresetId: preset.id,
                          })
                        }
                        className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-lg border text-left transition-all cursor-pointer ${
                          active
                            ? 'border-sky-400 bg-sky-500/15'
                            : isDark
                              ? 'border-slate-700/70 bg-slate-800/40 hover:border-slate-600'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <span className="text-xs font-medium shrink-0 w-24 truncate">
                          {preset.name}
                        </span>
                        <div
                          className="flex-1 h-4 rounded border border-current/15"
                          style={{
                            background: `linear-gradient(to right, ${preset.stops.join(', ')})`,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>

                <div className={`rounded-xl border p-3 space-y-2 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">自訂起止雙色漸層</span>
                    <input
                      type="checkbox"
                      checked={choroplethConfig.useCustomGradient}
                      onChange={(e) =>
                        onChangeChoropleth({ useCustomGradient: e.target.checked })
                      }
                      className="accent-sky-500 cursor-pointer"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="color"
                        value={choroplethConfig.customGradientStart}
                        onChange={(e) =>
                          onChangeChoropleth({
                            useCustomGradient: true,
                            customGradientStart: e.target.value,
                          })
                        }
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <span>低值起色</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="color"
                        value={choroplethConfig.customGradientEnd}
                        onChange={(e) =>
                          onChangeChoropleth({
                            useCustomGradient: true,
                            customGradientEnd: e.target.value,
                          })
                        }
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <span>高值終色</span>
                    </label>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <span className="block text-xs font-bold">常用純色組合（7 組）</span>
                <div className="space-y-1.5">
                  {SOLID_PRESETS.map((preset) => {
                    const active =
                      choroplethConfig.customSolidColors.length === 0 &&
                      choroplethConfig.solidPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        onClick={() =>
                          onChangeChoropleth({
                            solidPresetId: preset.id,
                            customSolidColors: [],
                          })
                        }
                        className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-lg border text-left transition-all cursor-pointer ${
                          active
                            ? 'border-sky-400 bg-sky-500/15'
                            : isDark
                              ? 'border-slate-700/70 bg-slate-800/40 hover:border-slate-600'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <span className="text-xs font-medium shrink-0 w-24 truncate">
                          {preset.name}
                        </span>
                        <div className="flex-1 flex gap-0.5 h-4">
                          {preset.colors.slice(0, choroplethConfig.classCount).map((c, idx) => (
                            <span
                              key={idx}
                              className="flex-1 rounded-[2px] border border-black/15"
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className={`rounded-xl border p-3 space-y-2 ${cardBg}`}>
                  <div className="text-xs font-bold">
                    逐級自訂純色（共 {choroplethConfig.classCount} 色）
                  </div>
                  <div className="space-y-1.5">
                    {bins.map((bin, idx) => (
                      <div key={bin.index} className="flex items-center justify-between gap-2 text-xs">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="color"
                            value={currentColors[idx] || bin.color}
                            onChange={(e) => handleSolidColorPick(idx, e.target.value)}
                            className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                          />
                          <span className="font-medium">第 {idx + 1} 級</span>
                        </label>
                        <span className="text-[11px] opacity-70 tabular-nums truncate">
                          {bin.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className={`rounded-xl border p-3 space-y-2.5 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  區界邊界線自動高對比
                </span>
                <input
                  type="checkbox"
                  checked={choroplethConfig.autoContrastBorder}
                  onChange={(e) =>
                    onChangeChoropleth({ autoContrastBorder: e.target.checked })
                  }
                  className="accent-sky-500 cursor-pointer"
                />
              </div>
              <p className="text-[11px] opacity-70 leading-relaxed">
                自動依面量圖色階亮度搭配雙層反差邊界線，確保所有行政區界清晰不吃色。
              </p>

              {!choroplethConfig.autoContrastBorder && (
                <label className="flex items-center justify-between text-xs pt-1 cursor-pointer">
                  <span>手動區界線條顏色</span>
                  <input
                    type="color"
                    value={choroplethConfig.customBorderColor}
                    onChange={(e) =>
                      onChangeChoropleth({ customBorderColor: e.target.value })
                    }
                    className="w-7 h-7 rounded cursor-pointer bg-transparent"
                  />
                </label>
              )}

              <div className="space-y-1 pt-1">
                <div className="flex justify-between text-[11px]">
                  <span>區界線條粗細</span>
                  <span className="tabular-nums">{choroplethConfig.borderWidth.toFixed(1)} px</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={3.2}
                  step={0.2}
                  value={choroplethConfig.borderWidth}
                  onChange={(e) =>
                    onChangeChoropleth({ borderWidth: Number(e.target.value) })
                  }
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span>面量圖填色透明度</span>
                  <span className="tabular-nums">
                    {Math.round(choroplethConfig.fillOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={choroplethConfig.fillOpacity}
                  onChange={(e) =>
                    onChangeChoropleth({ fillOpacity: Number(e.target.value) })
                  }
                  className="w-full accent-sky-500 cursor-pointer"
                />
              </div>

              <label className="flex items-center justify-between text-[11px] pt-1 cursor-pointer">
                <span>無資料行政區底色</span>
                <input
                  type="color"
                  value={choroplethConfig.noDataColor}
                  onChange={(e) => onChangeChoropleth({ noDataColor: e.target.value })}
                  className="w-6 h-6 rounded cursor-pointer bg-transparent"
                />
              </label>
            </div>
          </>
        )}

        {tab === 'labels' && (
          <DistrictLabelControls
            theme={theme}
            accent="sky"
            labelConfig={labelConfig}
            showContentModePicker={true}
            quickPresetLabel="僅顯示前 5 名"
            quickPresetDistricts={top5Districts}
            onChangeLabels={onChangeLabels}
          />
        )}
      </div>
    </aside>
  );
};
