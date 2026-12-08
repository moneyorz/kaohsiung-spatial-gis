import React from 'react';
import { Target } from 'lucide-react';
import type { ThemeMode } from '../../core/map/mapTypes';

interface BufferWorkspaceProps {
  theme: ThemeMode;
}

export const BufferWorkspace: React.FC<BufferWorkspaceProps> = ({ theme }) => {
  const isDark = theme === 'dark';

  return (
    <div
      className={`flex-1 flex items-center justify-center p-6 ${
        isDark ? 'bg-[#0b1120] text-slate-100' : 'bg-[#f1f5f9] text-slate-900'
      }`}
    >
      <div
        className={`flex flex-col items-center gap-3 px-10 py-8 rounded-2xl border text-center ${
          isDark
            ? 'bg-slate-900/70 border-slate-800 shadow-xl shadow-black/30'
            : 'bg-white border-slate-200 shadow-lg shadow-slate-200/60'
        }`}
      >
        <div className="w-12 h-12 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
          <Target className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold tracking-wide">環域分析</h2>
        <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          準備中...
        </p>
      </div>
    </div>
  );
};
