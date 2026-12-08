import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import type { ThemeMode } from '../../../core/map/mapTypes';
import { normalizeKaohsiungDistrict } from '../../../core/geo/kaohsiungDistricts';
import type { ChoroplethDataset } from '../types';
import {
  buildDatasetFromSheet,
  downloadKaohsiungExcelTemplate,
  parseSheetPreview,
  readExcelWorkbook,
  type ParsedWorkbookPreview,
} from '../utils/excelImport';

interface ExcelImportModalProps {
  open: boolean;
  theme: ThemeMode;
  onClose: () => void;
  onApplyDataset: (dataset: ChoroplethDataset) => void;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  open,
  theme,
  onClose,
  onApplyDataset,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<ParsedWorkbookPreview | null>(null);
  const [districtCol, setDistrictCol] = useState<string>('');
  const [selectedMetrics, setSelectedMetrics] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const isDark = theme === 'dark';

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const parsed = await readExcelWorkbook(file);
      if (parsed.headers.length === 0) {
        setError('檔案內容為空或無法辨識欄位標題。');
        return;
      }
      setPreview(parsed);
      setDistrictCol(parsed.detectedDistrictCol);
      setSelectedMetrics(
        parsed.detectedMetricCols.length > 0
          ? parsed.detectedMetricCols
          : parsed.headers.filter((h) => h !== parsed.detectedDistrictCol).slice(0, 1)
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : '無法解析此檔案，請確認為 .xlsx / .xls / .csv 格式');
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (!preview) return;
    const next = parseSheetPreview(preview.workbook, preview.fileName, sheetName);
    setPreview(next);
    setDistrictCol(next.detectedDistrictCol);
    setSelectedMetrics(next.detectedMetricCols);
  };

  const matchSummary = useMemo(() => {
    if (!preview || !districtCol) return null;
    const matched = new Set<string>();
    const unmatched: string[] = [];
    for (const row of preview.rows) {
      const raw = row[districtCol];
      if (raw === null || raw === undefined || String(raw).trim() === '') continue;
      const norm = normalizeKaohsiungDistrict(raw);
      if (norm) matched.add(norm);
      else unmatched.push(String(raw).trim());
    }
    return { matchedCount: matched.size, unmatched };
  }, [preview, districtCol]);

  const toggleMetricCol = (col: string) => {
    setSelectedMetrics((prev) =>
      prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col]
    );
  };

  const handleConfirm = () => {
    if (!preview || !districtCol || selectedMetrics.length === 0) return;
    const ds = buildDatasetFromSheet(preview, districtCol, selectedMetrics);
    onApplyDataset(ds);
    onClose();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div
        className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden ${
          isDark
            ? 'bg-slate-900 border-slate-700 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-current/10">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="font-bold text-base">匯入 Excel / CSV 製作高雄市面量圖</h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                支援 .xlsx / .xls / .csv，自動辨識高雄市 38 區名稱（如「左營」自動對應「左營區」）
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-current/10 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium opacity-80">步驟 1：選擇資料檔案</span>
            <button
              onClick={downloadKaohsiungExcelTemplate}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              下載高雄市 38 區完整內建範例 (.xlsx)
            </button>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
            onClick={() => inputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
              dragging
                ? 'border-sky-400 bg-sky-500/10'
                : isDark
                  ? 'border-slate-700 hover:border-sky-500/70 bg-slate-800/40'
                  : 'border-slate-300 hover:border-sky-500 bg-slate-50'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
            <Upload className="w-8 h-8 mx-auto mb-2 text-sky-400" />
            <p className="text-sm font-semibold">
              {preview ? `已選擇：${preview.fileName}` : '拖曳 Excel / CSV 檔案到此處，或點擊上傳'}
            </p>
            <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              所有資料僅在瀏覽器本機運算，不會上傳至外部伺服器
            </p>
          </div>

          {error && (
            <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {preview && (
            <div className="space-y-4 pt-2 border-t border-current/10">
              {preview.sheetNames.length > 1 && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5">選擇工作表 (Sheet)</label>
                  <select
                    value={preview.activeSheet}
                    onChange={(e) => handleSheetChange(e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 text-sm ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-100'
                        : 'bg-white border-slate-300 text-slate-900'
                    }`}
                  >
                    {preview.sheetNames.map((sn) => (
                      <option key={sn} value={sn}>{sn}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  行政區名稱欄位（自動偵測）
                </label>
                <select
                  value={districtCol}
                  onChange={(e) => setDistrictCol(e.target.value)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm ${
                    isDark
                      ? 'bg-slate-800 border-slate-700 text-slate-100'
                      : 'bg-white border-slate-300 text-slate-900'
                  }`}
                >
                  {preview.headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>

              {matchSummary && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2.5 ${
                    matchSummary.matchedCount > 0
                      ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                      : 'bg-amber-500/10 border-amber-500/35 text-amber-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      成功對應高雄市 {matchSummary.matchedCount} / 38 個行政區
                      {matchSummary.matchedCount < 38 &&
                        `（其餘 ${38 - matchSummary.matchedCount} 區將標示為「無資料」）`}
                    </div>
                    {matchSummary.unmatched.length > 0 && (
                      <div className="mt-1 opacity-80">
                        略過非高雄行政區列：{matchSummary.unmatched.slice(0, 6).join('、')}
                        {matchSummary.unmatched.length > 6 ? '…' : ''}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  選擇要載入的數值指標欄位（可複選，匯入後可隨時切換）
                </label>
                <div className="flex flex-wrap gap-2">
                  {preview.headers
                    .filter((h) => h !== districtCol)
                    .map((col) => {
                      const active = selectedMetrics.includes(col);
                      return (
                        <button
                          key={col}
                          type="button"
                          onClick={() => toggleMetricCol(col)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
                            active
                              ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                              : isDark
                                ? 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                                : 'bg-slate-100 border-slate-300 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {col}
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-current/10">
          <button
            onClick={onClose}
            className={`px-4 py-2 rounded-lg text-xs font-medium cursor-pointer ${
              isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-600'
            }`}
          >
            取消
          </button>
          <button
            onClick={handleConfirm}
            disabled={
              !preview ||
              !districtCol ||
              selectedMetrics.length === 0 ||
              (matchSummary?.matchedCount ?? 0) === 0
            }
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            套用至面量圖
          </button>
        </div>
      </div>
    </div>
  );
};
