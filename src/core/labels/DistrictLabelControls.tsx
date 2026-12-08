import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { LabelConfig, LabelContentMode, ThemeMode } from '../map/mapTypes';
import { KAOHSIUNG_38_DISTRICTS } from '../geo/kaohsiungDistricts';

const URBAN_MICRO_DISTRICTS = [
  '鹽埕區', '前金區', '新興區', '苓雅區', '旗津區', '鼓山區', '三民區', '前鎮區', '鳳山區', '左營區',
];

interface DistrictLabelControlsProps {
  theme: ThemeMode;
  accent?: 'sky' | 'orange';
  labelConfig: LabelConfig;
  showContentModePicker?: boolean;
  quickPresetLabel?: string;
  quickPresetDistricts?: string[];
  onChangeLabels: (patch: Partial<LabelConfig>) => void;
}

/**
 * Shared Core District Label & Auto Leader-Line Control Panel.
 * Reusable across Choropleth, Heatmap, and any future Kaohsiung analysis module.
 */
export const DistrictLabelControls: React.FC<DistrictLabelControlsProps> = ({
  theme,
  accent = 'sky',
  labelConfig,
  showContentModePicker = false,
  quickPresetLabel,
  quickPresetDistricts,
  onChangeLabels,
}) => {
  const [districtSearch, setDistrictSearch] = useState('');
  const isDark = theme === 'dark';

  const filteredDistricts = useMemo(() => {
    const q = districtSearch.trim();
    if (!q) return [...KAOHSIUNG_38_DISTRICTS];
    return KAOHSIUNG_38_DISTRICTS.filter((d) => d.includes(q));
  }, [districtSearch]);

  const toggleSingle = (name: string) => {
    const exists = labelConfig.selectedDistricts.includes(name);
    const next = exists
      ? labelConfig.selectedDistricts.filter((d) => d !== name)
      : [...labelConfig.selectedDistricts, name];
    onChangeLabels({ enabled: true, selectedDistricts: next });
  };

  const cardBg = isDark
    ? 'bg-slate-800/60 border-slate-700/70'
    : 'bg-slate-50 border-slate-200';
  const inputBg = isDark
    ? 'bg-slate-900 border-slate-700 text-slate-100'
    : 'bg-white border-slate-300 text-slate-900';

  const activePill =
    accent === 'orange'
      ? 'bg-orange-500/20 border-orange-400 text-orange-300'
      : 'bg-sky-500/20 border-sky-400 text-sky-300';
  const accentText = accent === 'orange' ? 'text-orange-400' : 'text-sky-400';
  const accentRange = accent === 'orange' ? 'accent-orange-500' : 'accent-sky-500';

  return (
    <>
      <div className={`rounded-xl border p-3 space-y-3 ${cardBg}`}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold">在地圖上顯示行政區標籤</span>
          <input
            type="checkbox"
            checked={labelConfig.enabled}
            onChange={(e) => onChangeLabels({ enabled: e.target.checked })}
            className={`${accentRange} cursor-pointer`}
          />
        </div>

        {/* Quick Selection Buttons */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={() =>
              onChangeLabels({
                enabled: true,
                selectedDistricts: [...KAOHSIUNG_38_DISTRICTS],
              })
            }
            className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${activePill}`}
          >
            全部顯示 (38區)
          </button>
          <button
            onClick={() => onChangeLabels({ enabled: false, selectedDistricts: [] })}
            className={`py-1.5 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
              isDark
                ? 'bg-slate-900/60 border-slate-700 hover:bg-slate-800'
                : 'bg-white border-slate-300 hover:bg-slate-100'
            }`}
          >
            全部不顯示
          </button>

          {quickPresetLabel && quickPresetDistricts && (
            <button
              onClick={() =>
                onChangeLabels({ enabled: true, selectedDistricts: [...quickPresetDistricts] })
              }
              className={`py-1.5 px-2 rounded-lg text-xs font-medium border cursor-pointer ${
                isDark
                  ? 'bg-slate-900/60 border-slate-700 hover:bg-slate-800'
                  : 'bg-white border-slate-300 hover:bg-slate-100'
              }`}
            >
              {quickPresetLabel}
            </button>
          )}

          <button
            onClick={() =>
              onChangeLabels({
                enabled: true,
                selectedDistricts: [...URBAN_MICRO_DISTRICTS],
              })
            }
            className={`py-1.5 px-2 rounded-lg text-xs font-medium border cursor-pointer ${
              isDark
                ? 'bg-slate-900/60 border-slate-700 hover:bg-slate-800'
                : 'bg-white border-slate-300 hover:bg-slate-100'
            }`}
          >
            僅顯示市區重點
          </button>
        </div>

        {showContentModePicker && (
          <div className="space-y-1.5 pt-2 border-t border-current/10">
            <label className="block text-[11px] font-bold">標籤顯示內容</label>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'name', label: '只顯示區名' },
                  { id: 'name_value', label: '區名＋數值' },
                  { id: 'value', label: '只顯示數值' },
                ] as Array<{ id: LabelContentMode; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  onClick={() => onChangeLabels({ contentMode: item.id })}
                  className={`py-1.5 px-1.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                    labelConfig.contentMode === item.id
                      ? activePill
                      : isDark
                        ? 'bg-slate-900/60 border-slate-700 text-slate-300'
                        : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Font Size Slider (9px - 24px for street-level clarity) */}
        <div className="space-y-1.5 pt-1">
          <div className="flex justify-between text-[11px]">
            <span>標籤字體大小</span>
            <span className={`tabular-nums font-bold ${accentText}`}>
              {labelConfig.fontSize} px
            </span>
          </div>
          <input
            type="range"
            min={9}
            max={24}
            step={1}
            value={labelConfig.fontSize}
            onChange={(e) => onChangeLabels({ fontSize: Number(e.target.value) })}
            className={`w-full ${accentRange} cursor-pointer`}
          />
          <div className="grid grid-cols-4 gap-1 text-[10px]">
            {[11, 14, 18, 22].map((sz) => (
              <button
                key={sz}
                onClick={() => onChangeLabels({ fontSize: sz })}
                className={`py-0.5 rounded border cursor-pointer ${
                  labelConfig.fontSize === sz
                    ? activePill
                    : 'border-current/15 opacity-70 hover:opacity-100'
                }`}
              >
                {sz}px
              </button>
            ))}
          </div>
        </div>

        {/* Auto Leader Lines */}
        <div className="pt-2 border-t border-current/10 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">圖形太小時自動拉線標註</span>
            <input
              type="checkbox"
              checked={labelConfig.autoLeaderLines}
              onChange={(e) => onChangeLabels({ autoLeaderLines: e.target.checked })}
              className={`${accentRange} cursor-pointer`}
            />
          </div>
          <p className="text-[11px] opacity-70 leading-relaxed">
            縮小時自動將小面積行政區拉線至兩側避免重疊；放大至街道層級後自動收進區內並可自由調大字體。
          </p>
        </div>
      </div>

      {/* Individual 38-District Checklist */}
      <div className={`rounded-xl border p-3 space-y-2.5 ${cardBg}`}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold">個別挑選顯示行政區</span>
          <span className={`text-[11px] font-semibold tabular-nums ${accentText}`}>
            已選 {labelConfig.selectedDistricts.length} / 38
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={districtSearch}
            onChange={(e) => setDistrictSearch(e.target.value)}
            placeholder="搜尋行政區（例：左營、美濃）"
            className={`w-full rounded-lg border pl-8 pr-2.5 py-1.5 text-xs ${inputBg}`}
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5 max-h-[250px] overflow-y-auto pr-0.5">
          {filteredDistricts.map((name) => {
            const checked = labelConfig.enabled && labelConfig.selectedDistricts.includes(name);
            return (
              <button
                key={name}
                onClick={() => toggleSingle(name)}
                className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium border text-center transition-all cursor-pointer truncate ${
                  checked
                    ? `${activePill} font-semibold`
                    : isDark
                      ? 'bg-slate-900/50 border-slate-700/80 text-slate-400 hover:text-slate-200'
                      : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
};
