import React, { useMemo, useState } from 'react';
import { BarChart3, ChevronRight, Eye, EyeOff, MapPin, Search } from 'lucide-react';
import type { LabelConfig, ThemeMode } from '../../../core/map/mapTypes';
import { KAOHSIUNG_38_DISTRICTS } from '../../../core/geo/kaohsiungDistricts';
import { formatNumber } from '../../../shared/utils/colorContrast';
import type { ChoroplethConfig } from '../types';

interface InspectorDrawerProps {
  open: boolean;
  theme: ThemeMode;
  choroplethConfig: ChoroplethConfig;
  labelConfig: LabelConfig;
  valuesByDistrict: Record<string, number | null>;
  colorsByDistrict: Record<string, string>;
  ranksByDistrict: Record<string, number>;
  selectedDistrict: string | null;
  onSelectDistrict: (name: string) => void;
  onToggleLabel: (name: string) => void;
  onClose: () => void;
}

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  open,
  theme,
  choroplethConfig,
  labelConfig,
  valuesByDistrict,
  colorsByDistrict,
  ranksByDistrict,
  selectedDistrict,
  onSelectDistrict,
  onToggleLabel,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const isDark = theme === 'dark';

  const stats = useMemo(() => {
    const valid = Object.values(valuesByDistrict).filter(
      (v): v is number => v !== null && v !== undefined && Number.isFinite(v)
    );
    if (valid.length === 0) return { min: 0, max: 0, avg: 0, count: 0 };
    const min = Math.min(...valid);
    const max = Math.max(...valid);
    const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
    return { min, max, avg, count: valid.length };
  }, [valuesByDistrict]);

  const rows = useMemo(() => {
    const q = search.trim();
    return KAOHSIUNG_38_DISTRICTS.filter((d) => !q || d.includes(q))
      .map((name) => ({
        name,
        val: valuesByDistrict[name],
        rank: ranksByDistrict[name],
        color: colorsByDistrict[name] || choroplethConfig.noDataColor,
        labelOn: labelConfig.enabled && labelConfig.selectedDistricts.includes(name),
      }))
      .sort((a, b) => {
        if (a.val === null || a.val === undefined) return 1;
        if (b.val === null || b.val === undefined) return -1;
        return b.val - a.val;
      });
  }, [
    search,
    valuesByDistrict,
    ranksByDistrict,
    colorsByDistrict,
    choroplethConfig.noDataColor,
    labelConfig,
  ]);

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
          <BarChart3 className="w-4 h-4 text-sky-400" />
          <h2 className="text-xs font-bold">高雄市 38 區數據排行</h2>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-md hover:bg-current/10 cursor-pointer"
          title="收合面板"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1.5 p-3 border-b border-current/10 text-center">
        <div className={`rounded-lg p-2 ${isDark ? 'bg-slate-800/70' : 'bg-slate-100'}`}>
          <div className="text-[10px] opacity-65">最高值</div>
          <div className="text-xs font-bold tabular-nums mt-0.5 text-sky-400 truncate">
            {formatNumber(stats.max, choroplethConfig.legendDecimals)}
          </div>
        </div>
        <div className={`rounded-lg p-2 ${isDark ? 'bg-slate-800/70' : 'bg-slate-100'}`}>
          <div className="text-[10px] opacity-65">平均值</div>
          <div className="text-xs font-bold tabular-nums mt-0.5 truncate">
            {formatNumber(stats.avg, choroplethConfig.legendDecimals)}
          </div>
        </div>
        <div className={`rounded-lg p-2 ${isDark ? 'bg-slate-800/70' : 'bg-slate-100'}`}>
          <div className="text-[10px] opacity-65">有效區數</div>
          <div className="text-xs font-bold tabular-nums mt-0.5 text-emerald-400">
            {stats.count} / 38
          </div>
        </div>
      </div>

      <div className="px-3 pt-2.5 pb-1.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="篩選行政區..."
            className={`w-full rounded-lg border pl-8 pr-2.5 py-1.5 text-xs ${
              isDark
                ? 'bg-slate-950 border-slate-700 text-slate-100'
                : 'bg-white border-slate-300 text-slate-900'
            }`}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-1.5 space-y-1">
        {rows.map((row) => {
          const pct =
            row.val !== null && row.val !== undefined && stats.max > 0
              ? Math.max(4, Math.min(100, (row.val / stats.max) * 100))
              : 0;
          const active = selectedDistrict === row.name;
          return (
            <div
              key={row.name}
              onClick={() => onSelectDistrict(row.name)}
              className={`group rounded-lg p-2 border transition-all cursor-pointer ${
                active
                  ? 'border-sky-400 bg-sky-500/15'
                  : isDark
                    ? 'border-transparent hover:bg-slate-800/70'
                    : 'border-transparent hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-5 text-[10px] tabular-nums opacity-55 text-right shrink-0">
                    {row.rank ? `#${row.rank}` : '—'}
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0 border border-white/25"
                    style={{ backgroundColor: row.color }}
                  />
                  <span className="font-semibold truncate">{row.name}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-medium tabular-nums">
                    {row.val !== null && row.val !== undefined
                      ? `${formatNumber(row.val, choroplethConfig.legendDecimals)}`
                      : '無資料'}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLabel(row.name);
                    }}
                    title={row.labelOn ? '隱藏此區名稱標籤' : '顯示此區名稱標籤'}
                    className={`p-1 rounded transition-colors cursor-pointer ${
                      row.labelOn
                        ? 'text-sky-400 hover:bg-sky-500/20'
                        : 'opacity-35 hover:opacity-80'
                    }`}
                  >
                    {row.labelOn ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="mt-1.5 h-1.5 rounded-full bg-current/10 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, backgroundColor: row.color }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="px-3 py-2 border-t border-current/10 text-[10px] opacity-60 flex items-center gap-1.5">
        <MapPin className="w-3 h-3 shrink-0" />
        點擊行政區可聚焦縮放；點擊眼睛圖示可單獨開關區名標籤
      </div>
    </aside>
  );
};
