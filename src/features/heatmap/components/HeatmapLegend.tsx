import React from 'react';
import type { ThemeMode } from '../../../core/map/mapTypes';
import { formatNumber } from '../../../shared/utils/colorContrast';
import type { HeatmapConfig } from '../types';
import { resolveRampStops } from '../data/colorRamps';

interface HeatmapLegendProps {
  theme: ThemeMode;
  config: HeatmapConfig;
  pointCount: number;
  gridMin?: number;
  gridMax?: number;
  gridCellCount?: number;
}

const KERNEL_SHORT: Record<string, string> = {
  gaussian: '高斯核',
  quartic: '四次方核',
  triangular: '線性核',
  uniform: '均勻核',
};

const AGG_SHORT: Record<string, string> = {
  count: '點位數',
  sum: '權重總和',
  avg: '權重平均',
  max: '最大值',
};

export const HeatmapLegend: React.FC<HeatmapLegendProps> = ({
  theme,
  config,
  pointCount,
  gridMin = 0,
  gridMax = 0,
  gridCellCount = 0,
}) => {
  if (!config.showLegend) return null;

  const isDark = theme === 'dark';
  const stops = resolveRampStops(config.colorRampId, config.reverseRamp);

  const algoSubtitle =
    config.algorithm === 'kde'
      ? config.radiusUnit === 'meters'
        ? `KDE ${KERNEL_SHORT[config.kdeKernel]} · 半徑 ${
            config.radiusMeters >= 1000
              ? `${(config.radiusMeters / 1000).toFixed(1)}km`
              : `${config.radiusMeters}m`
          }`
        : `KDE 螢幕自適應 · ${config.radiusPixels}px`
      : `${config.algorithm === 'hexbin' ? '六角蜂巢' : '方格網格'} · ${
          config.cellSizeMeters >= 1000
            ? `${(config.cellSizeMeters / 1000).toFixed(1)}km`
            : `${config.cellSizeMeters}m`
        } · ${AGG_SHORT[config.gridAggregation]}`;

  return (
    <div
      className={`absolute bottom-5 right-5 z-20 min-w-[230px] max-w-[280px] rounded-xl border p-3.5 shadow-2xl backdrop-blur-md ${
        isDark
          ? 'bg-slate-900/88 border-slate-700/70 text-slate-100'
          : 'bg-white/92 border-slate-200/90 text-slate-900'
      }`}
    >
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <h3 className="text-xs font-bold truncate">
          {config.legendTitle || '空間熱度分布'}
        </h3>
        <span className="text-[10px] opacity-65 tabular-nums shrink-0">{pointCount} 筆點位</span>
      </div>
      <div className="text-[10px] opacity-70 mb-2.5">{algoSubtitle}</div>

      <div
        className="h-3.5 w-full rounded-md border border-current/15"
        style={{ background: `linear-gradient(to right, ${stops.join(', ')})` }}
      />

      <div className="flex items-center justify-between text-[11px] mt-1.5 font-medium tabular-nums">
        {config.algorithm === 'kde' ? (
          <>
            <span className="opacity-70">
              {config.noiseThreshold > 0
                ? `門檻 ${Math.round(config.noiseThreshold * 100)}%`
                : '低熱度'}
            </span>
            <span className="text-orange-400 font-bold">核心高熱區</span>
          </>
        ) : (
          <>
            <span className="opacity-75">
              {gridCellCount > 0 ? formatNumber(gridMin, config.gridAggregation === 'avg' ? 1 : 0) : '0'}
            </span>
            <span className="text-[10px] opacity-60">{gridCellCount} 格</span>
            <span className="text-orange-400 font-bold">
              {gridCellCount > 0 ? formatNumber(gridMax, config.gridAggregation === 'avg' ? 1 : 0) : '0'}
            </span>
          </>
        )}
      </div>
    </div>
  );
};
