import React, { useMemo, useState } from 'react';
import { ChevronRight, Flame, MapPin } from 'lucide-react';
import type { ImportedPointFeature, ThemeMode } from '../../../core/map/mapTypes';
import { KAOHSIUNG_38_DISTRICTS } from '../../../core/geo/kaohsiungDistricts';
import { formatNumber } from '../../../shared/utils/colorContrast';
import type { GridCellProperties, HeatmapConfig } from '../types';

interface HeatmapStatsDrawerProps {
  open: boolean;
  theme: ThemeMode;
  points: ImportedPointFeature[];
  config: HeatmapConfig;
  topGridCells: GridCellProperties[];
  onFlyToDistrict: (districtName: string) => void;
  onClose: () => void;
}

export const HeatmapStatsDrawer: React.FC<HeatmapStatsDrawerProps> = ({
  open,
  theme,
  points,
  config,
  topGridCells,
  onFlyToDistrict,
  onClose,
}) => {
  const [sortBy, setSortBy] = useState<'count' | 'weight'>('count');
  const isDark = theme === 'dark';

  const summary = useMemo(() => {
    const byDist: Record<string, { count: number; weightSum: number }> = {};
    for (const d of KAOHSIUNG_38_DISTRICTS) {
      byDist[d] = { count: 0, weightSum: 0 };
    }
    let totalWeight = 0;
    for (const pt of points) {
      totalWeight += pt.weight;
      if (pt.district && byDist[pt.district]) {
        byDist[pt.district].count += 1;
        byDist[pt.district].weightSum += pt.weight;
      }
    }

    const ranked = Object.entries(byDist)
      .map(([name, st]) => ({ name, ...st }))
      .filter((r) => r.count > 0)
      .sort((a, b) =>
        sortBy === 'weight' ? b.weightSum - a.weightSum : b.count - a.count
      );

    return {
      totalPoints: points.length,
      totalWeight,
      coveredDistricts: ranked.length,
      ranked,
      maxMetric:
        ranked.length > 0
          ? sortBy === 'weight'
            ? ranked[0].weightSum
            : ranked[0].count
          : 1,
    };
  }, [points, sortBy]);

  if (!open) return null;

  return (
    <aside
      className={`w-[290px] shrink-0 h-full flex flex-col border-l backdrop-blur-xl z-20 ${
        isDark
          ? 'bg-slate-900/94 border-slate-800 text-slate-100'
          : 'bg-white/95 border-slate-200 text-slate-900'
      }`}
    >
      <div className="flex items-center justify-between px-3.5 py-3 border-b border-current/10">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-orange-400" />
          <h2 className="text-xs font-bold">熱點統計與 38 區排行</h2>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-md hover:bg-current/10 cursor-pointer"
          title="收合面板"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-1.5 p-3 border-b border-current/10 text-center">
        <div className={`rounded-lg p-2 ${isDark ? 'bg-slate-800/70' : 'bg-slate-100'}`}>
          <div className="text-[10px] opacity-65">有效點位</div>
          <div className="text-xs font-bold tabular-nums mt-0.5 text-orange-400">
            {summary.totalPoints}
          </div>
        </div>
        <div className={`rounded-lg p-2 ${isDark ? 'bg-slate-800/70' : 'bg-slate-100'}`}>
          <div className="text-[10px] opacity-65">涵蓋區數</div>
          <div className="text-xs font-bold tabular-nums mt-0.5 text-emerald-400">
            {summary.coveredDistricts} / 38
          </div>
        </div>
        <div className={`rounded-lg p-2 ${isDark ? 'bg-slate-800/70' : 'bg-slate-100'}`}>
          <div className="text-[10px] opacity-65">權重總和</div>
          <div className="text-xs font-bold tabular-nums mt-0.5 truncate">
            {formatNumber(summary.totalWeight, 0)}
          </div>
        </div>
      </div>

      {/* Top 5 Hot Cells when Hexbin / Grid is active */}
      {config.algorithm !== 'kde' && topGridCells.length > 0 && (
        <div className="p-3 border-b border-current/10 space-y-1.5">
          <div className="text-[11px] font-bold opacity-80">
            Top {topGridCells.length} 最熱{config.algorithm === 'hexbin' ? '六角格' : '方格'}
          </div>
          {topGridCells.map((c, idx) => (
            <button
              key={c.cellId}
              onClick={() => onFlyToDistrict(c.district)}
              className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11px] text-left cursor-pointer ${
                isDark ? 'bg-slate-800/60 hover:bg-slate-800' : 'bg-slate-100 hover:bg-slate-200'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: c.color }}
                />
                <span className="truncate font-semibold">
                  #{idx + 1} {c.district} · {c.topPointName}
                </span>
              </div>
              <span className="tabular-nums font-bold text-orange-400 shrink-0">
                {formatNumber(c.metricValue, config.gridAggregation === 'avg' ? 1 : 0)}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Sort Switch */}
      <div className="px-3 pt-2.5 pb-1 flex items-center justify-between text-[11px]">
        <span className="font-bold opacity-80">各行政區熱度排行</span>
        <div className="flex gap-1">
          <button
            onClick={() => setSortBy('count')}
            className={`px-2 py-0.5 rounded cursor-pointer ${
              sortBy === 'count' ? 'bg-orange-500/20 text-orange-400 font-bold' : 'opacity-60'
            }`}
          >
            點數
          </button>
          <button
            onClick={() => setSortBy('weight')}
            className={`px-2 py-0.5 rounded cursor-pointer ${
              sortBy === 'weight' ? 'bg-orange-500/20 text-orange-400 font-bold' : 'opacity-60'
            }`}
          >
            權重
          </button>
        </div>
      </div>

      {/* District List */}
      <div className="flex-1 overflow-y-auto px-2.5 py-1.5 space-y-1">
        {summary.ranked.map((row, idx) => {
          const val = sortBy === 'weight' ? row.weightSum : row.count;
          const pct = Math.max(5, Math.min(100, (val / summary.maxMetric) * 100));
          return (
            <div
              key={row.name}
              onClick={() => onFlyToDistrict(row.name)}
              className={`rounded-lg p-2 cursor-pointer transition-colors ${
                isDark ? 'hover:bg-slate-800/75' : 'hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="w-5 text-[10px] opacity-55 tabular-nums text-right">
                    #{idx + 1}
                  </span>
                  <span className="font-semibold">{row.name}</span>
                </div>
                <span className="text-[11px] font-bold tabular-nums text-orange-400">
                  {sortBy === 'weight'
                    ? formatNumber(row.weightSum, 0)
                    : `${row.count} 筆`}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-current/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="px-3 py-2 border-t border-current/10 text-[10px] opacity-60 flex items-center gap-1.5">
        <MapPin className="w-3 h-3 shrink-0" />
        點擊任一行政區直接拉近聚焦，自動載入該區 Google 街道圖檢視熱點
      </div>
    </aside>
  );
};
