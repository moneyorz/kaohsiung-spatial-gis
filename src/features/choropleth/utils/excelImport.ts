import * as XLSX from 'xlsx';
import type { ChoroplethDataset, MetricDefinition } from '../types';
import {
  KAOHSIUNG_38_DISTRICTS,
  normalizeKaohsiungDistrict,
} from '../../../core/geo/kaohsiungDistricts';
import { createBuiltinChoroplethDataset } from '../data/sampleData';

export function parseNumericCell(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const cleaned = String(raw)
    .trim()
    .replace(/,/g, '')
    .replace(/%/g, '')
    .replace(/^\$/, '')
    .replace(/^NT\$/i, '')
    .trim();
  if (
    !cleaned ||
    cleaned === '-' ||
    cleaned === '—' ||
    cleaned.toLowerCase() === 'null' ||
    cleaned.toLowerCase() === 'n/a'
  ) {
    return null;
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export interface ParsedWorkbookPreview {
  fileName: string;
  sheetNames: string[];
  activeSheet: string;
  headers: string[];
  rows: Record<string, unknown>[];
  detectedDistrictCol: string;
  detectedMetricCols: string[];
  workbook: XLSX.WorkBook;
}

export async function readExcelWorkbook(file: File): Promise<ParsedWorkbookPreview> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  return parseSheetPreview(workbook, file.name, workbook.SheetNames[0]);
}

export function parseSheetPreview(
  workbook: XLSX.WorkBook,
  fileName: string,
  sheetName: string
): ParsedWorkbookPreview {
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: null });

  const headersSet = new Set<string>();
  for (const row of rows) {
    Object.keys(row).forEach((k) => headersSet.add(k));
  }
  const headers = Array.from(headersSet);

  let detectedDistrictCol = headers[0] || '';
  let bestMatchCount = -1;
  for (const h of headers) {
    let matches = 0;
    for (const row of rows) {
      if (normalizeKaohsiungDistrict(row[h])) matches++;
    }
    const headerHint = /區|行政區|鄉鎮|district|town/i.test(h) ? 2 : 0;
    if (matches + headerHint > bestMatchCount) {
      bestMatchCount = matches + headerHint;
      detectedDistrictCol = h;
    }
  }

  const detectedMetricCols: string[] = [];
  for (const h of headers) {
    if (h === detectedDistrictCol) continue;
    let validNums = 0;
    for (const row of rows) {
      if (parseNumericCell(row[h]) !== null) validNums++;
    }
    if (validNums > 0) detectedMetricCols.push(h);
  }

  return {
    fileName,
    sheetNames: workbook.SheetNames,
    activeSheet: sheetName,
    headers,
    rows,
    detectedDistrictCol,
    detectedMetricCols,
    workbook,
  };
}

export function buildDatasetFromSheet(
  preview: ParsedWorkbookPreview,
  districtCol: string,
  metricCols: string[]
): ChoroplethDataset {
  const colsToUse = metricCols.length > 0 ? metricCols : preview.detectedMetricCols;

  const metrics: MetricDefinition[] = colsToUse.map((col, idx) => {
    const unitMatch = col.match(/[（(]([^）)]+)[）)]/);
    const unit = unitMatch
      ? unitMatch[1]
      : col.includes('%') || col.includes('率') || col.includes('比')
        ? '%'
        : '';
    let hasDecimal = false;
    for (const row of preview.rows) {
      const val = parseNumericCell(row[col]);
      if (val !== null && Math.abs(val % 1) > 1e-6) {
        hasDecimal = true;
        break;
      }
    }
    return {
      id: `excel_col_${idx}_${col}`,
      label: col.replace(/[（(][^）)]+[）)]/g, '').trim() || col,
      unit,
      decimals: hasDecimal ? 2 : 0,
      description: `匯入自 ${preview.fileName}（工作表：${preview.activeSheet}）`,
    };
  });

  const records: Record<string, Record<string, number | null>> = {};
  const unmatchedRows: string[] = [];

  for (const row of preview.rows) {
    const rawDist = row[districtCol];
    if (rawDist === null || rawDist === undefined || String(rawDist).trim() === '') continue;
    const normalized = normalizeKaohsiungDistrict(rawDist);
    if (!normalized) {
      unmatchedRows.push(String(rawDist).trim());
      continue;
    }
    if (!records[normalized]) records[normalized] = {};
    colsToUse.forEach((col, idx) => {
      const mId = metrics[idx].id;
      const val = parseNumericCell(row[col]);
      if (val !== null) {
        const prev = records[normalized][mId];
        records[normalized][mId] = prev !== null && prev !== undefined ? prev + val : val;
      } else if (records[normalized][mId] === undefined) {
        records[normalized][mId] = null;
      }
    });
  }

  return {
    id: `excel-${Date.now()}`,
    name: `${preview.fileName} (${preview.activeSheet})`,
    origin: 'excel',
    metrics,
    records,
    unmatchedRows,
  };
}

export function downloadKaohsiungExcelTemplate(): void {
  const builtin = createBuiltinChoroplethDataset();
  const sampleRows = KAOHSIUNG_38_DISTRICTS.map((district) => {
    const rec = builtin.records[district] || {};
    return {
      行政區: district,
      '總人口數(人)': rec.population ?? 0,
      '人口密度(人/km²)': rec.density ?? 0,
      '土地面積(km²)': rec.area ?? 0,
      '高齡化比例(%)': rec.agingRate ?? 0,
    };
  });

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [{ wch: 12 }, { wch: 15 }, { wch: 18 }, { wch: 15 }, { wch: 15 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '高雄市38區內建範例');
  XLSX.writeFile(wb, '高雄市38區面量圖內建範例.xlsx');
}
