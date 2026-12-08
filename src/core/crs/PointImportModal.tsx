import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  MapPin,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import type { PointLayerDataset, SupportedCrsId, ThemeMode } from '../map/mapTypes';
import {
  analyzeCoordinateRows,
  CRS_LABELS,
  evaluateWithExplicitCrs,
  type CrsAnalysisResult,
  type RawPointRowInput,
} from './crsEngine';

interface PointImportModalProps {
  open: boolean;
  theme: ThemeMode;
  title?: string;
  onDownloadBuiltinSample?: () => void;
  onClose: () => void;
  onApplyPointLayer: (layer: PointLayerDataset) => void;
}

interface ParsedPointFile {
  fileName: string;
  sheetNames: string[];
  activeSheet: string;
  headers: string[];
  rows: Record<string, unknown>[];
  workbook: XLSX.WorkBook;
}

function detectCoordColumns(headers: string[]) {
  const lower = headers.map((h) => ({ raw: h, l: h.toLowerCase().trim() }));

  const findMatch = (patterns: RegExp[], exclude: string[] = []) =>
    lower.find(
      (h) => !exclude.includes(h.raw) && patterns.some((re) => re.test(h.l))
    )?.raw || '';

  const xCol =
    findMatch([/^x$/, /lng|lon|long|經度|東距|tm2_?x|twd\d*_?x|_x$|x座標|x軸/]) ||
    headers[1] ||
    headers[0] ||
    '';

  const yCol =
    findMatch([/^y$/, /lat|緯度|北距|tm2_?y|twd\d*_?y|_y$|y座標|y軸/], [xCol]) ||
    headers.find((h) => h !== xCol) ||
    '';

  const nameCol =
    findMatch([/名稱|店名|站名|地點|標題|name|title|label|編號|id/], [xCol, yCol]) ||
    headers.find((h) => h !== xCol && h !== yCol) ||
    '';

  const weightCol = findMatch(
    [/權重|數值|金額|人數|次數|件數|數量|weight|value|count|score|amount/],
    [xCol, yCol, nameCol]
  );

  const distCol = findMatch(
    [/行政區|區別|區名|鄉鎮|district|town/],
    [xCol, yCol, nameCol, weightCol]
  );

  const catCol = findMatch(
    [/類別|分類|類型|業態|category|type|group/],
    [xCol, yCol, nameCol, weightCol, distCol]
  );

  return { xCol, yCol, nameCol, weightCol, distCol, catCol };
}

export function downloadSamplePointExcel(variant: 'wgs84' | 'twd97' | 'swapped') {
  const base = [
    { 名稱: '高雄車站', 行政區: '三民區', 權重: 95, lng: 120.30255, lat: 22.63961, e97: 178302, n97: 2504691 },
    { 名稱: '漢神巨蛋', 行政區: '左營區', 權重: 88, lng: 120.30222, lat: 22.66963, e97: 178283, n97: 2508016 },
    { 名稱: '駁二藝術特區', 行政區: '鹽埕區', 權重: 76, lng: 120.28162, lat: 22.62004, e97: 176142, n97: 2502534 },
    { 名稱: '衛武營國家藝術文化中心', 行政區: '鳳山區', 權重: 82, lng: 120.34241, lat: 22.62348, e97: 182393, n97: 2502887 },
    { 名稱: '夢時代購物中心', 行政區: '前鎮區', 權重: 91, lng: 120.30692, lat: 22.59514, e97: 178730, n97: 2499765 },
    { 名稱: '旗津渡輪站', 行政區: '旗津區', 權重: 64, lng: 120.26973, lat: 22.61433, e97: 174917, n97: 2501908 },
    { 名稱: '美濃民俗村', 行政區: '美濃區', 權重: 52, lng: 120.51791, lat: 22.88585, e97: 200531, n97: 2531870 },
    { 名稱: '岡山之眼', 行政區: '岡山區', 權重: 60, lng: 120.33758, lat: 22.81542, e97: 181986, n97: 2524143 },
  ];

  const rows = base.map((b) => {
    if (variant === 'wgs84') {
      return { 名稱: b.名稱, 行政區: b.行政區, 權重: b.權重, X_經度: b.lng, Y_緯度: b.lat };
    }
    if (variant === 'twd97') {
      return { 名稱: b.名稱, 行政區: b.行政區, 權重: b.權重, X座標: b.e97, Y座標: b.n97 };
    }
    return { 名稱: b.名稱, 行政區: b.行政區, 權重: b.權重, X: b.lat, Y: b.lng };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '高雄市點位');
  const fname =
    variant === 'wgs84'
      ? '高雄市點位範本_GoogleMap_WGS84.xlsx'
      : variant === 'twd97'
        ? '高雄市點位測試_TWD97二度分帶.xlsx'
        : '高雄市點位測試_XY寫反.xlsx';
  XLSX.writeFile(wb, fname);
}

/**
 * Shared Core Coordinate Point Import & CRS Confirmation Modal.
 * Reusable by Heatmap, Buffer, Clustering, or any future point-based spatial module.
 */
export const PointImportModal: React.FC<PointImportModalProps> = ({
  open,
  theme,
  title = '匯入座標點位（以 Google Map 座標系為主＋自動檢核詢問轉換）',
  onDownloadBuiltinSample,
  onClose,
  onApplyPointLayer,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [parsed, setParsed] = useState<ParsedPointFile | null>(null);
  const [xCol, setXCol] = useState('');
  const [yCol, setYCol] = useState('');
  const [nameCol, setNameCol] = useState('');
  const [weightCol, setWeightCol] = useState('');
  const [distCol, setDistCol] = useState('');
  const [catCol, setCatCol] = useState('');
  const [overrideCrs, setOverrideCrs] = useState<SupportedCrsId | null>(null);
  const [overrideSwap, setOverrideSwap] = useState<boolean | null>(null);
  const [filterInsideOnly, setFilterInsideOnly] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const isDark = theme === 'dark';

  const loadSheet = (wb: XLSX.WorkBook, fileName: string, sheetName: string) => {
    const sheet = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });
    const headerSet = new Set<string>();
    rows.forEach((r) => Object.keys(r).forEach((k) => headerSet.add(k)));
    const headers = Array.from(headerSet);

    const detected = detectCoordColumns(headers);
    setParsed({
      fileName,
      sheetNames: wb.SheetNames,
      activeSheet: sheetName,
      headers,
      rows,
      workbook: wb,
    });
    setXCol(detected.xCol);
    setYCol(detected.yCol);
    setNameCol(detected.nameCol);
    setWeightCol(detected.weightCol);
    setDistCol(detected.distCol);
    setCatCol(detected.catCol);
    setOverrideCrs(null);
    setOverrideSwap(null);
  };

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      loadSheet(wb, file.name, wb.SheetNames[0]);
    } catch (e) {
      setError(e instanceof Error ? e.message : '無法解析檔案，請確認格式為 .xlsx / .xls / .csv');
    }
  };

  const numericHeaders = useMemo(() => {
    if (!parsed) return [];
    const cols: string[] = [];
    for (const h of parsed.headers) {
      if (h === xCol || h === yCol || h === nameCol || h === distCol || h === catCol) continue;
      let validCount = 0;
      for (const r of parsed.rows) {
        const raw = r[h];
        if (raw === null || raw === undefined || raw === '') continue;
        const n = Number(String(raw).replace(/,/g, '').replace(/%/g, '').trim());
        if (Number.isFinite(n)) validCount++;
      }
      if (validCount > 0) cols.push(h);
    }
    return cols;
  }, [parsed, xCol, yCol, nameCol, distCol, catCol]);

  const rawRows: RawPointRowInput[] = useMemo(() => {
    if (!parsed || !xCol || !yCol) return [];
    return parsed.rows.map((r, i) => {
      const numericFields: Record<string, number> = {};
      for (const col of numericHeaders) {
        const raw = r[col];
        if (raw !== null && raw !== undefined && raw !== '') {
          const n = Number(String(raw).replace(/,/g, '').replace(/%/g, '').trim());
          if (Number.isFinite(n)) numericFields[col] = n;
        }
      }
      return {
        id: `pt-${i + 1}`,
        name: nameCol && r[nameCol] ? String(r[nameCol]) : `點位 #${i + 1}`,
        category: catCol && r[catCol] ? String(r[catCol]).trim() : undefined,
        weight: weightCol ? r[weightCol] : 1,
        numericFields,
        rawX: r[xCol],
        rawY: r[yCol],
        sourceDistrict: distCol ? r[distCol] : undefined,
      };
    });
  }, [parsed, xCol, yCol, nameCol, catCol, weightCol, distCol, numericHeaders]);

  const autoAnalysis: CrsAnalysisResult | null = useMemo(() => {
    if (rawRows.length === 0) return null;
    return analyzeCoordinateRows(rawRows, xCol, yCol);
  }, [rawRows, xCol, yCol]);

  const activeAnalysis: CrsAnalysisResult | null = useMemo(() => {
    if (!autoAnalysis) return null;
    if (overrideCrs === null && overrideSwap === null) return autoAnalysis;
    const crs = overrideCrs ?? autoAnalysis.detectedCrs;
    const swap = overrideSwap ?? autoAnalysis.xySwapped;
    return evaluateWithExplicitCrs(rawRows, crs, swap, {
      tm2Comparison: autoAnalysis.tm2Comparison,
    });
  }, [autoAnalysis, overrideCrs, overrideSwap, rawRows]);

  const handleDownloadConvertedExcel = () => {
    if (!activeAnalysis) return;
    const rows = activeAnalysis.points.map((p) => ({
      名稱: p.name,
      權重: p.weight,
      GoogleMap_經度_X: p.lng,
      GoogleMap_緯度_Y: p.lat,
      歸屬高雄市行政區: p.district || '高雄市外',
      原始X: p.rawX,
      原始Y: p.rawY,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '已轉換GoogleMap座標');
    XLSX.writeFile(wb, `已轉換WGS84_${parsed?.fileName.replace(/\.[^.]+$/, '') || '點位'}.xlsx`);
  };

  const handleConfirmApply = () => {
    if (!activeAnalysis || !parsed) return;
    const kept = filterInsideOnly
      ? activeAnalysis.points.filter((p) => p.inKaohsiung)
      : activeAnalysis.points;

    const layer: PointLayerDataset = {
      id: `pts-${Date.now()}`,
      name: `${parsed.fileName} (${parsed.activeSheet})`,
      sourceCrs: activeAnalysis.detectedCrs,
      wasSwapped: activeAnalysis.xySwapped,
      wasConverted: !activeAnalysis.isGoogleMapStandard,
      weightColumnName: weightCol || numericHeaders[0] || undefined,
      numericFieldNames: numericHeaders,
      points: kept,
      visible: true,
      color: '#f97316',
    };

    onApplyPointLayer(layer);
    onClose();
  };

  if (!open) return null;

  const selectCls = `w-full rounded-lg border px-2.5 py-1.5 text-xs ${
    isDark
      ? 'bg-slate-800 border-slate-700 text-slate-100'
      : 'bg-white border-slate-300 text-slate-900'
  }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div
        className={`w-full max-w-3xl rounded-2xl border shadow-2xl overflow-hidden ${
          isDark
            ? 'bg-slate-900 border-slate-700 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-current/10">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-bold text-base">{title}</h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                優先檢查 X/Y 軸是否相反 → 檢查是否符合 Google Map (WGS84) → 異常時自動研判轉換並詢問確認
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-current/10 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold opacity-80">下載範例／測試檔案：</span>
            <div className="flex flex-wrap gap-2">
              {onDownloadBuiltinSample && (
                <button
                  onClick={onDownloadBuiltinSample}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-sky-500/18 text-sky-400 hover:bg-sky-500/28 font-semibold cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  下載完整內建範例 (.xlsx)
                </button>
              )}
              <button
                onClick={() => downloadSamplePointExcel('wgs84')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                精簡 WGS84 範本
              </button>
              <button
                onClick={() => downloadSamplePointExcel('twd97')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                TWD97 測試檔
              </button>
              <button
                onClick={() => downloadSamplePointExcel('swapped')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                X/Y 寫反測試檔
              </button>
            </div>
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
              const f = e.dataTransfer.files?.[0];
              if (f) handleFile(f);
            }}
            onClick={() => inputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all ${
              dragging
                ? 'border-amber-400 bg-amber-500/10'
                : isDark
                  ? 'border-slate-700 hover:border-amber-400/70 bg-slate-800/40'
                  : 'border-slate-300 hover:border-amber-500 bg-slate-50'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
            />
            <Upload className="w-7 h-7 mx-auto mb-1.5 text-amber-400" />
            <div className="text-sm font-semibold">
              {parsed
                ? `已載入：${parsed.fileName}（共 ${parsed.rows.length} 筆）`
                : '拖曳或點擊上傳含座標的 Excel / CSV 檔案'}
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-rose-500/15 border border-rose-500/40 p-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          {parsed && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
              <div>
                <label className="block text-[11px] font-semibold mb-1">X 欄（經度/東距）</label>
                <select
                  value={xCol}
                  onChange={(e) => {
                    setXCol(e.target.value);
                    setOverrideCrs(null);
                    setOverrideSwap(null);
                  }}
                  className={selectCls}
                >
                  {parsed.headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Y 欄（緯度/北距）</label>
                <select
                  value={yCol}
                  onChange={(e) => {
                    setYCol(e.target.value);
                    setOverrideCrs(null);
                    setOverrideSwap(null);
                  }}
                  className={selectCls}
                >
                  {parsed.headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">點位名稱（選填）</label>
                <select value={nameCol} onChange={(e) => setNameCol(e.target.value)} className={selectCls}>
                  <option value="">（自動編號）</option>
                  {parsed.headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">權重欄位（選填）</label>
                <select value={weightCol} onChange={(e) => setWeightCol(e.target.value)} className={selectCls}>
                  <option value="">（等權重 = 1）</option>
                  {parsed.headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">分類篩選欄（選填）</label>
                <select value={catCol} onChange={(e) => setCatCol(e.target.value)} className={selectCls}>
                  <option value="">（無分類）</option>
                  {parsed.headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">行政區驗證欄（選填）</label>
                <select
                  value={distCol}
                  onChange={(e) => {
                    setDistCol(e.target.value);
                    setOverrideCrs(null);
                  }}
                  className={selectCls}
                >
                  <option value="">（無）</option>
                  {parsed.headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {activeAnalysis && (
            <div className="space-y-3">
              <div
                className={`rounded-xl border p-3.5 space-y-2.5 ${
                  activeAnalysis.severity === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/35'
                    : activeAnalysis.severity === 'warning'
                      ? 'bg-amber-500/12 border-amber-500/45'
                      : 'bg-rose-500/12 border-rose-500/45'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {activeAnalysis.severity === 'ok' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  ) : activeAnalysis.severity === 'warning' ? (
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-sm">{activeAnalysis.headline}</div>
                    <p className="text-xs opacity-85 mt-1 leading-relaxed">
                      {activeAnalysis.explanation}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-current/10 text-xs">
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold tabular-nums">
                    高雄市內命中：{activeAnalysis.inKaohsiungCount} / {activeAnalysis.validCoordRows} 筆
                  </span>
                  {activeAnalysis.outsideKaohsiungCount > 0 && (
                    <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-semibold tabular-nums">
                      高雄市外：{activeAnalysis.outsideKaohsiungCount} 筆
                    </span>
                  )}

                  <div className="ml-auto flex flex-wrap items-center gap-2">
                    <select
                      value={overrideCrs ?? activeAnalysis.detectedCrs}
                      onChange={(e) => setOverrideCrs(e.target.value as SupportedCrsId)}
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                        isDark
                          ? 'bg-slate-900 border-slate-600 text-slate-100'
                          : 'bg-white border-slate-300 text-slate-900'
                      }`}
                    >
                      <option value="EPSG:4326">{CRS_LABELS['EPSG:4326']}</option>
                      <option value="EPSG:3826">{CRS_LABELS['EPSG:3826']}</option>
                      <option value="EPSG:3828">{CRS_LABELS['EPSG:3828']}</option>
                      <option value="EPSG:3857">{CRS_LABELS['EPSG:3857']}</option>
                      <option value="DMS_WGS84">{CRS_LABELS['DMS_WGS84']}</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setOverrideSwap(!(overrideSwap ?? activeAnalysis.xySwapped))}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                        (overrideSwap ?? activeAnalysis.xySwapped)
                          ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                          : isDark
                            ? 'bg-slate-800 border-slate-600 text-slate-300'
                            : 'bg-white border-slate-300 text-slate-700'
                      }`}
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      {(overrideSwap ?? activeAnalysis.xySwapped) ? '已啟用 X/Y 對調修正' : '對調 X/Y 測試'}
                    </button>
                  </div>
                </div>

                {activeAnalysis.tm2Comparison && (
                  <div className="rounded-lg bg-black/20 px-3 py-2 text-[11px]">
                    <strong>TWD97 vs TWD67 驗證對照：</strong>
                    TWD97 命中高雄 <strong>{activeAnalysis.tm2Comparison.twd97InKaohsiung}</strong> 筆
                    {activeAnalysis.tm2Comparison.hasDistrictCrossCheck &&
                      `（行政區吻合 ${activeAnalysis.tm2Comparison.twd97DistrictMatch} 筆）`}
                    {' ｜ '}
                    TWD67 命中高雄 <strong>{activeAnalysis.tm2Comparison.twd67InKaohsiung}</strong> 筆
                    {activeAnalysis.tm2Comparison.hasDistrictCrossCheck &&
                      `（行政區吻合 ${activeAnalysis.tm2Comparison.twd67DistrictMatch} 筆）`}
                  </div>
                )}
              </div>

              {activeAnalysis.points.length > 0 && (
                <div className="rounded-xl border border-current/10 overflow-hidden">
                  <div className="px-3 py-2 text-[11px] font-bold bg-current/5 flex items-center justify-between">
                    <span>座標轉換預覽（前 5 筆 → 轉換為 Google Map WGS84 經緯度）</span>
                    {activeAnalysis.needsUserConfirmation && (
                      <button
                        onClick={handleDownloadConvertedExcel}
                        className="text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        下載已轉換的標準 WGS84 Excel
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px]">
                      <thead className="border-b border-current/10 opacity-70">
                        <tr>
                          <th className="text-left px-3 py-1.5">點位名稱</th>
                          <th className="text-left px-3 py-1.5">原始 (X, Y)</th>
                          <th className="text-left px-3 py-1.5">Google Map (經度, 緯度)</th>
                          <th className="text-left px-3 py-1.5">高雄落點檢核</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-current/10">
                        {activeAnalysis.points.slice(0, 5).map((pt) => (
                          <tr key={pt.id}>
                            <td className="px-3 py-1.5 font-medium">{pt.name}</td>
                            <td className="px-3 py-1.5 tabular-nums opacity-75">
                              {pt.rawX}, {pt.rawY}
                            </td>
                            <td className="px-3 py-1.5 tabular-nums font-semibold text-sky-400">
                              {pt.lng.toFixed(5)}, {pt.lat.toFixed(5)}
                            </td>
                            <td className="px-3 py-1.5">
                              {pt.inKaohsiung ? (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-semibold">
                                  高雄市 {pt.district}
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 font-semibold">
                                  高雄市外
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 text-xs pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={filterInsideOnly}
                  onChange={(e) => setFilterInsideOnly(e.target.checked)}
                  className="accent-sky-500 cursor-pointer"
                />
                <span>僅載入高雄市 38 區範圍內的點位（自動過濾高雄市外異常點）</span>
              </label>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-current/10">
          <div className="text-xs opacity-75">
            {activeAnalysis?.needsUserConfirmation
              ? '請確認是否同意由系統自動轉換為 Google Map (WGS84) 座標系？'
              : activeAnalysis
                ? '座標驗證通過，可直接載入至高雄市地圖。'
                : '請先選擇或上傳座標檔案。'}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-600'
              }`}
            >
              取消
            </button>
            <button
              onClick={handleConfirmApply}
              disabled={!activeAnalysis || activeAnalysis.inKaohsiungCount === 0}
              className={`px-4 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer ${
                activeAnalysis?.needsUserConfirmation
                  ? 'bg-amber-500 hover:bg-amber-400'
                  : 'bg-sky-500 hover:bg-sky-400'
              }`}
            >
              {activeAnalysis?.needsUserConfirmation
                ? `同意自動轉換為 Google Map 並載入 (${
                    filterInsideOnly
                      ? activeAnalysis.inKaohsiungCount
                      : activeAnalysis.points.length
                  } 筆)`
                : `載入至高雄市地圖 (${
                    activeAnalysis
                      ? filterInsideOnly
                        ? activeAnalysis.inKaohsiungCount
                        : activeAnalysis.points.length
                      : 0
                  } 筆)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
