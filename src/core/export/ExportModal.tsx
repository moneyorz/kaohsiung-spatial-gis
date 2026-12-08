import React, { useRef, useState } from 'react';
import { Camera, Download, FolderUp, Save, X } from 'lucide-react';
import type { ExportConfig, ThemeMode } from '../map/mapTypes';

interface ExportModalProps {
  open: boolean;
  theme: ThemeMode;
  zoomPercent: number;
  exportConfig: ExportConfig;
  onChangeExportConfig: (patch: Partial<ExportConfig>) => void;
  onExportPng: () => Promise<{ ok: boolean; error?: string }>;
  onSaveProfileJson?: () => void;
  onLoadProfileJson?: (file: File) => void;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  theme,
  zoomPercent,
  exportConfig,
  onChangeExportConfig,
  onExportPng,
  onSaveProfileJson,
  onLoadProfileJson,
  onClose,
}) => {
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const profileInputRef = useRef<HTMLInputElement | null>(null);

  const isDark = theme === 'dark';

  if (!open) return null;

  const handleRunExport = async () => {
    setBusy(true);
    setStatusMsg(null);
    const res = await onExportPng();
    setBusy(false);
    setStatusMsg(res.ok ? '已成功匯出目前視窗的高解析度 PNG 圖片！' : res.error || '匯出失敗');
  };

  const inputBg = isDark
    ? 'bg-slate-800 border-slate-700 text-slate-100'
    : 'bg-white border-slate-300 text-slate-900';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div
        className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
          isDark
            ? 'bg-slate-900 border-slate-700 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-current/10">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="font-bold text-base">局部 / 全市出圖與設定檔管理</h2>
              <p className="text-xs opacity-70">
                依目前地圖縮放範圍所見即所得匯出（目前縮放：{zoomPercent}%）
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-current/10 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-sky-500/12 border border-sky-500/30 px-3.5 py-2.5 text-xs leading-relaxed">
            <strong>擷取範圍提示：</strong>
            目前地圖視窗為 <strong>{zoomPercent}%</strong>
            {zoomPercent > 125
              ? '（局部放大視角 — 匯出將精準截取您目前看到的局部行政區）'
              : '（高雄市全景視角 — 匯出完整高雄市圖面）'}
            ，完整包含可見的自動拉線標籤與動態圖例。
          </div>

          <div className="space-y-2.5">
            <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
              <span>出圖包含左上角標題卡片</span>
              <input
                type="checkbox"
                checked={exportConfig.includeTitle}
                onChange={(e) => onChangeExportConfig({ includeTitle: e.target.checked })}
                className="accent-sky-500 cursor-pointer"
              />
            </label>

            {exportConfig.includeTitle && (
              <div className="space-y-2 pl-2 border-l-2 border-sky-500/40">
                <input
                  type="text"
                  value={exportConfig.title}
                  onChange={(e) => onChangeExportConfig({ title: e.target.value })}
                  placeholder="主標題"
                  className={`w-full rounded-lg border px-3 py-1.5 text-xs ${inputBg}`}
                />
                <input
                  type="text"
                  value={exportConfig.subtitle}
                  onChange={(e) => onChangeExportConfig({ subtitle: e.target.value })}
                  placeholder="副標題（選填，留空顯示縮放比例）"
                  className={`w-full rounded-lg border px-3 py-1.5 text-xs ${inputBg}`}
                />
              </div>
            )}

            <label className="flex items-center justify-between text-xs font-semibold cursor-pointer pt-1">
              <span>出圖包含右下角動態圖例</span>
              <input
                type="checkbox"
                checked={exportConfig.includeLegend}
                onChange={(e) => onChangeExportConfig({ includeLegend: e.target.checked })}
                className="accent-sky-500 cursor-pointer"
              />
            </label>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="font-semibold">輸出解析度倍率</span>
              <div className="flex gap-1.5">
                {([2, 3] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => onChangeExportConfig({ pixelRatio: r })}
                    className={`px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                      exportConfig.pixelRatio === r
                        ? 'bg-sky-500 text-white border-sky-500'
                        : isDark
                          ? 'bg-slate-800 border-slate-700'
                          : 'bg-slate-100 border-slate-300'
                    }`}
                  >
                    {r}x 高畫質
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            onClick={handleRunExport}
            disabled={busy}
            className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 disabled:opacity-50 transition-all cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {busy ? '正在合成高解析度 PNG...' : '立即匯出目前視窗 PNG'}
          </button>

          {statusMsg && (
            <div className="text-xs text-center text-emerald-400 font-medium">{statusMsg}</div>
          )}

          {onSaveProfileJson && onLoadProfileJson && (
            <div className="pt-3 border-t border-current/10 space-y-2">
              <div className="text-xs font-bold opacity-80">配色、分級與標籤設定檔（JSON）</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={onSaveProfileJson}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    isDark
                      ? 'border-slate-700 hover:bg-slate-800'
                      : 'border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <Save className="w-3.5 h-3.5" />
                  儲存設定檔
                </button>
                <button
                  onClick={() => profileInputRef.current?.click()}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                    isDark
                      ? 'border-slate-700 hover:bg-slate-800'
                      : 'border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  <FolderUp className="w-3.5 h-3.5" />
                  載入設定檔
                </button>
                <input
                  ref={profileInputRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onLoadProfileJson(file);
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
