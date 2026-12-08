import React from 'react';
import type { ThemeMode } from '../../../core/map/mapTypes';
import type { ChoroplethConfig, ClassBin } from '../types';

interface LegendOverlayProps {
  bins: ClassBin[];
  noDataCount: number;
  config: ChoroplethConfig;
  theme: ThemeMode;
}

export const LegendOverlay: React.FC<LegendOverlayProps> = ({
  bins,
  noDataCount,
  config,
  theme,
}) => {
  if (!config.showLegend || bins.length === 0) return null;

  const isDark = theme === 'dark';
  const ordered = [...bins].reverse();

  return (
    <div
      className={`absolute bottom-5 right-5 z-20 min-w-[205px] max-w-[270px] rounded-xl border p-3.5 shadow-2xl backdrop-blur-md transition-colors ${
        isDark
          ? 'bg-slate-900/88 border-slate-700/70 text-slate-100'
          : 'bg-white/92 border-slate-200/90 text-slate-900'
      }`}
    >
      <div className="flex items-baseline justify-between gap-2 pb-2 mb-2 border-b border-current/10">
        <h3 className="text-xs font-bold tracking-wide truncate">
          {config.legendTitle || '分級圖例'}
        </h3>
        {config.legendUnit && (
          <span className={`text-[11px] shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            單位：{config.legendUnit}
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        {ordered.map((bin) => (
          <div key={bin.index} className="flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-4 h-3.5 rounded-[3px] shrink-0 border"
                style={{
                  backgroundColor: bin.color,
                  borderColor: isDark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.22)',
                }}
              />
              <span className="tabular-nums truncate font-medium">{bin.label}</span>
            </div>
            <span
              className={`text-[11px] tabular-nums shrink-0 ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {bin.count} 區
            </span>
          </div>
        ))}

        {noDataCount > 0 && (
          <div className="flex items-center justify-between gap-3 text-xs pt-1 border-t border-current/10">
            <div className="flex items-center gap-2">
              <span
                className="w-4 h-3.5 rounded-[3px] shrink-0 border"
                style={{
                  backgroundColor: config.noDataColor,
                  borderColor: isDark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.22)',
                }}
              />
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>無資料</span>
            </div>
            <span
              className={`text-[11px] tabular-nums ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {noDataCount} 區
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
