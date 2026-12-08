import type maplibregl from 'maplibre-gl';
import type { ExportConfig, ExportLegendItem, LabelConfig, ThemeMode } from '../map/mapTypes';
import type { PlacedDistrictLabel } from '../labels/leaderLines';
import { getReadableLabelColors } from '../../shared/utils/colorContrast';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Shared Core WYSIWYG Viewport PNG Exporter.
 * Works across Choropleth, Heatmap, Explorer, and all future feature modules.
 */
export async function exportViewportToPng(params: {
  map: maplibregl.Map;
  labels: PlacedDistrictLabel[];
  labelConfig: LabelConfig;
  legendTitle?: string;
  legendUnit?: string;
  legendItems?: ExportLegendItem[];
  showLegend?: boolean;
  exportConfig: ExportConfig;
  theme: ThemeMode;
  zoomPercent: number;
  filePrefix?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const {
    map,
    labels,
    labelConfig,
    legendTitle = '圖例',
    legendUnit = '',
    legendItems = [],
    showLegend = true,
    exportConfig,
    theme,
    zoomPercent,
    filePrefix = '高雄市地圖',
  } = params;

  try {
    await new Promise<void>((resolve) => {
      map.once('render', () => resolve());
      map.triggerRepaint();
      setTimeout(resolve, 120);
    });

    const container = map.getContainer();
    const cssW = container.clientWidth;
    const cssH = container.clientHeight;
    const scale = exportConfig.pixelRatio || 2;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = Math.round(cssW * scale);
    outCanvas.height = Math.round(cssH * scale);
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return { ok: false, error: '無法建立匯出畫布' };

    const bgColor = theme === 'dark' ? '#0b1120' : '#f1f5f9';
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

    ctx.drawImage(map.getCanvas(), 0, 0, outCanvas.width, outCanvas.height);

    ctx.save();
    ctx.scale(scale, scale);

    // Draw Leader Lines & District Labels
    if (labelConfig.enabled && labels.length > 0) {
      const autoLineColor = theme === 'dark' ? '#cbd5e1' : '#334155';
      const lineColor =
        labelConfig.leaderLineColorMode === 'custom'
          ? labelConfig.customLeaderLineColor
          : autoLineColor;

      for (const lbl of labels) {
        if (!lbl.isExternal || lbl.bendX === undefined || lbl.bendY === undefined) continue;
        const endX =
          lbl.side === 'left' ? lbl.labelX + lbl.width / 2 + 2 : lbl.labelX - lbl.width / 2 - 2;

        ctx.beginPath();
        ctx.moveTo(lbl.anchorX, lbl.anchorY);
        ctx.lineTo(lbl.bendX, lbl.bendY);
        ctx.lineTo(endX, lbl.labelY);
        ctx.strokeStyle = theme === 'dark' ? 'rgba(11,17,32,0.85)' : 'rgba(255,255,255,0.88)';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(lbl.anchorX, lbl.anchorY);
        ctx.lineTo(lbl.bendX, lbl.bendY);
        ctx.lineTo(endX, lbl.labelY);
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 1.35;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(lbl.anchorX, lbl.anchorY, 3, 0, Math.PI * 2);
        ctx.fillStyle = lineColor;
        ctx.fill();
        ctx.strokeStyle = theme === 'dark' ? '#0b1120' : '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const lbl of labels) {
        const { text, halo } = getReadableLabelColors(lbl.fillColor, lbl.isExternal, theme);
        if (lbl.isExternal) {
          const bx = lbl.labelX - lbl.width / 2;
          const by = lbl.labelY - lbl.height / 2;
          roundRectPath(ctx, bx, by, lbl.width, lbl.height, 4);
          ctx.fillStyle = theme === 'dark' ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.92)';
          ctx.fill();
          ctx.strokeStyle =
            theme === 'dark' ? 'rgba(148, 163, 184, 0.4)' : 'rgba(100, 116, 139, 0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        const fs = labelConfig.fontSize;
        if (lbl.valueText) {
          ctx.font = `700 ${fs}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
          const y1 = lbl.labelY - fs * 0.55;
          if (!lbl.isExternal) {
            ctx.strokeStyle = halo;
            ctx.lineWidth = 3.2;
            ctx.lineJoin = 'round';
            ctx.strokeText(lbl.nameText, lbl.labelX, y1);
          }
          ctx.fillStyle = text;
          ctx.fillText(lbl.nameText, lbl.labelX, y1);

          const vFs = Math.max(9, Math.round(fs * 0.85));
          ctx.font = `600 ${vFs}px "Inter", "Noto Sans TC", sans-serif`;
          const y2 = lbl.labelY + fs * 0.58;
          if (!lbl.isExternal) {
            ctx.strokeStyle = halo;
            ctx.lineWidth = 3;
            ctx.strokeText(lbl.valueText, lbl.labelX, y2);
          }
          ctx.fillStyle = text;
          ctx.fillText(lbl.valueText, lbl.labelX, y2);
        } else {
          ctx.font = `700 ${fs}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
          if (!lbl.isExternal) {
            ctx.strokeStyle = halo;
            ctx.lineWidth = 3.4;
            ctx.lineJoin = 'round';
            ctx.strokeText(lbl.nameText, lbl.labelX, lbl.labelY);
          }
          ctx.fillStyle = text;
          ctx.fillText(lbl.nameText, lbl.labelX, lbl.labelY);
        }
      }
    }

    // Optional Title Card
    if (exportConfig.includeTitle && (exportConfig.title.trim() || exportConfig.subtitle.trim())) {
      const padX = 16;
      const padY = 12;
      const titleText = exportConfig.title.trim() || filePrefix;
      const subText = exportConfig.subtitle.trim() || `視窗縮放比例：${zoomPercent}%`;

      ctx.font = `700 18px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
      const tw = ctx.measureText(titleText).width;
      ctx.font = `500 12px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
      const sw = ctx.measureText(subText).width;

      const cardW = Math.max(tw, sw) + padX * 2;
      const cardH = padY * 2 + 40;
      const x = 20;
      const y = 20;

      roundRectPath(ctx, x, y, cardW, cardH, 10);
      ctx.fillStyle = theme === 'dark' ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.92)';
      ctx.fill();
      ctx.strokeStyle = theme === 'dark' ? 'rgba(148,163,184,0.28)' : 'rgba(15,23,42,0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `700 18px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
      ctx.fillStyle = theme === 'dark' ? '#f8fafc' : '#0f172a';
      ctx.fillText(titleText, x + padX, y + padY);

      ctx.font = `500 12px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
      ctx.fillStyle = theme === 'dark' ? '#94a3b8' : '#475569';
      ctx.fillText(subText, x + padX, y + padY + 24);
    }

    // Optional Dynamic Legend Card
    if (exportConfig.includeLegend && showLegend && legendItems.length > 0) {
      const unitSuffix = legendUnit ? `（${legendUnit}）` : '';
      const header = `${legendTitle}${unitSuffix}`;
      const rowH = 22;
      const pad = 14;

      ctx.font = `700 13px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
      let maxRowW = ctx.measureText(header).width;
      ctx.font = `500 12px "Inter", "Noto Sans TC", sans-serif`;
      for (const item of legendItems) {
        const w = 28 + ctx.measureText(`${item.label} ${item.countText || ''}`).width;
        if (w > maxRowW) maxRowW = w;
      }

      const cardW = Math.max(190, maxRowW + pad * 2 + 8);
      const cardH = pad * 2 + 24 + legendItems.length * rowH;
      const x = cssW - cardW - 20;
      const y = cssH - cardH - 20;

      roundRectPath(ctx, x, y, cardW, cardH, 10);
      ctx.fillStyle = theme === 'dark' ? 'rgba(15, 23, 42, 0.90)' : 'rgba(255, 255, 255, 0.94)';
      ctx.fill();
      ctx.strokeStyle = theme === 'dark' ? 'rgba(148,163,184,0.28)' : 'rgba(15,23,42,0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `700 13px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
      ctx.fillStyle = theme === 'dark' ? '#f8fafc' : '#0f172a';
      ctx.fillText(header, x + pad, y + pad);

      legendItems.forEach((item, idx) => {
        const ry = y + pad + 26 + idx * rowH;
        roundRectPath(ctx, x + pad, ry + 2, 16, 14, 3);
        ctx.fillStyle = item.color;
        ctx.fill();
        ctx.strokeStyle = theme === 'dark' ? 'rgba(255,255,255,0.35)' : 'rgba(15,23,42,0.25)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = `500 12px "Inter", "Noto Sans TC", sans-serif`;
        ctx.fillStyle = theme === 'dark' ? '#e2e8f0' : '#1e293b';
        ctx.fillText(item.label, x + pad + 24, ry + 2);

        if (item.countText) {
          ctx.textAlign = 'right';
          ctx.fillStyle = theme === 'dark' ? '#94a3b8' : '#64748b';
          ctx.fillText(item.countText, x + cardW - pad, ry + 2);
          ctx.textAlign = 'left';
        }
      });
    }

    ctx.restore();

    const dataUrl = outCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    const safeTitle = (exportConfig.title || filePrefix).replace(/[\\/:*?"<>|]/g, '_');
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    a.href = dataUrl;
    a.download = `${safeTitle}_${zoomPercent}pct_${stamp}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    return { ok: true };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : '匯出失敗（若底圖不允許跨網域存取，請切換至純向量模式或台灣通用電子地圖再試）';
    return { ok: false, error: msg };
  }
}
