import React, { useState } from 'react';
import { Compass, Moon, Sun } from 'lucide-react';
import type { FeatureModuleId, ThemeMode } from '../core/map/mapTypes';
import { FEATURE_MODULES } from './featureRegistry';
import { ChoroplethWorkspace } from '../features/choropleth/ChoroplethWorkspace';
import { HeatmapWorkspace } from '../features/heatmap/HeatmapWorkspace';
import { BufferWorkspace } from '../features/buffer/BufferWorkspace';

export const AppShell: React.FC = () => {
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [activeFeature, setActiveFeature] = useState<FeatureModuleId>('choropleth');

  const isDark = theme === 'dark';

  return (
    <div
      className={`w-screen h-screen flex flex-col overflow-hidden ${
        isDark ? 'bg-[#0b1120] text-slate-100' : 'bg-[#f1f5f9] text-slate-900'
      }`}
    >
      {/* Unified Top Shell Navigation */}
      <header
        className={`h-13 shrink-0 px-4 border-b flex items-center justify-between gap-3 z-30 backdrop-blur-xl ${
          isDark ? 'bg-slate-950/92 border-slate-800' : 'bg-white/95 border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-sky-500/20 shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <div className="truncate">
            <h1 className="text-sm font-bold leading-tight truncate">
              高雄市空間分析地圖系統
            </h1>
            <p className="text-[10px] opacity-60 leading-tight truncate">
              Kaohsiung Exclusive Spatial Platform
            </p>
          </div>
        </div>

        {/* Central Feature Module Switcher */}
        <nav
          className={`flex items-center p-1 rounded-xl border ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
          }`}
          aria-label="空間分析功能模組切換"
        >
          {FEATURE_MODULES.map((mod) => {
            const Icon = mod.icon;
            const active = activeFeature === mod.id;
            return (
              <button
                key={mod.id}
                onClick={() => setActiveFeature(mod.id)}
                title={mod.shortDesc}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-sky-500 text-white shadow'
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{mod.name}</span>
                {mod.status === 'ready' && (
                  <span
                    className={`text-[9px] px-1.5 py-0.2 rounded-full ${
                      active ? 'bg-white/20 text-white' : 'bg-amber-500/20 text-amber-400'
                    }`}
                  >
                    預備
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Global Theme Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isDark
                ? 'border-slate-700 hover:bg-slate-800 text-amber-300'
                : 'border-slate-200 hover:bg-slate-100 text-slate-700'
            }`}
            title={isDark ? '切換至淺色模式' : '切換至深色模式'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Active Feature Module Workspace */}
      <div className="flex-1 flex min-h-0">
        {activeFeature === 'choropleth' && (
          <ChoroplethWorkspace theme={theme} onChangeTheme={setTheme} />
        )}
        {activeFeature === 'heatmap' && (
          <HeatmapWorkspace theme={theme} onChangeTheme={setTheme} />
        )}
        {activeFeature === 'buffer' && <BufferWorkspace theme={theme} />}
      </div>
    </div>
  );
};
