import type maplibregl from 'maplibre-gl';
import type { DistrictFeatureProps, LabelContentMode } from '../map/mapTypes';
import { formatNumber } from '../../shared/utils/colorContrast';

export interface PlacedDistrictLabel {
  district: string;
  nameText: string;
  valueText: string | null;
  anchorX: number;
  anchorY: number;
  labelX: number;
  labelY: number;
  width: number;
  height: number;
  isExternal: boolean;
  side?: 'left' | 'right';
  bendX?: number;
  bendY?: number;
  fillColor: string;
}

interface BBox2D {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function boxesOverlap(a: BBox2D, b: BBox2D, pad = 2): boolean {
  return !(
    a.x1 + pad < b.x0 ||
    b.x1 + pad < a.x0 ||
    a.y1 + pad < b.y0 ||
    b.y1 + pad < a.y0
  );
}

function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0;
  for (const ch of text) {
    width += /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch)
      ? fontSize * 1.06
      : fontSize * 0.62;
  }
  return width;
}

interface CandidateItem {
  props: DistrictFeatureProps;
  anchorX: number;
  anchorY: number;
  polyW: number;
  polyH: number;
  polyAreaPx: number;
  nameText: string;
  valueText: string | null;
  labelW: number;
  labelH: number;
  fillColor: string;
}

const EAST_SIDE_DISTRICTS = new Set([
  '大寮區', '大樹區', '大社區', '仁武區', '鳥松區', '鳳山區', '林園區',
  '美濃區', '旗山區', '杉林區', '甲仙區', '六龜區', '茂林區', '桃源區', '那瑪夏區', '內門區', '燕巢區', '田寮區',
]);

/**
 * Shared Kaohsiung district label & zero-crossing auto leader-line layout engine.
 * Large/medium districts keep labels inside polygons; tiny urban districts pull out
 * cleanly to left/right callout columns and snap back inside as the user zooms in.
 */
export function computeDistrictLabels(params: {
  map: maplibregl.Map;
  districts: DistrictFeatureProps[];
  selectedSet: Set<string>;
  valuesByDistrict?: Record<string, number | null>;
  colorsByDistrict?: Record<string, string>;
  contentMode: LabelContentMode;
  fontSize: number;
  decimals?: number;
  unit?: string;
  autoLeaderLines: boolean;
}): PlacedDistrictLabel[] {
  const {
    map,
    districts,
    selectedSet,
    valuesByDistrict = {},
    colorsByDistrict = {},
    contentMode,
    fontSize,
    decimals = 0,
    unit = '',
    autoLeaderLines,
  } = params;

  const container = map.getContainer();
  const viewW = container.clientWidth;
  const viewH = container.clientHeight;
  if (viewW === 0 || viewH === 0) return [];

  let cityMinX = Infinity;
  let cityMaxX = -Infinity;

  const candidates: CandidateItem[] = [];

  for (const props of districts) {
    const p = map.project([props.labelLng, props.labelLat]);
    const sw = map.project([props.bbox[0], props.bbox[1]]);
    const ne = map.project([props.bbox[2], props.bbox[3]]);
    const minX = Math.min(sw.x, ne.x);
    const maxX = Math.max(sw.x, ne.x);
    const minY = Math.min(sw.y, ne.y);
    const maxY = Math.max(sw.y, ne.y);

    cityMinX = Math.min(cityMinX, minX);
    cityMaxX = Math.max(cityMaxX, maxX);

    if (!selectedSet.has(props.name)) continue;
    if (p.x < -30 || p.x > viewW + 30 || p.y < -30 || p.y > viewH + 30) continue;

    const rawVal = valuesByDistrict[props.name];
    const formattedVal =
      rawVal !== null && rawVal !== undefined && Number.isFinite(rawVal)
        ? `${formatNumber(rawVal, decimals)}${unit ? ` ${unit}` : ''}`
        : '無資料';

    let nameText = props.name;
    let valueText: string | null = null;
    if (contentMode === 'name_value') {
      nameText = props.name;
      valueText = formattedVal;
    } else if (contentMode === 'value') {
      nameText = formattedVal;
      valueText = null;
    }

    const line1W = estimateTextWidth(nameText, fontSize);
    const line2W = valueText ? estimateTextWidth(valueText, fontSize * 0.86) : 0;
    const labelW = Math.max(line1W, line2W) + 10;
    const labelH = valueText ? fontSize * 2.25 + 6 : fontSize * 1.35 + 4;

    const polyW = maxX - minX;
    const polyH = maxY - minY;

    candidates.push({
      props,
      anchorX: p.x,
      anchorY: p.y,
      polyW,
      polyH,
      polyAreaPx: polyW * polyH,
      nameText,
      valueText,
      labelW,
      labelH,
      fillColor: colorsByDistrict[props.name] || '#64748b',
    });
  }

  if (candidates.length === 0) return [];

  const sorted = [...candidates].sort((a, b) => b.polyAreaPx - a.polyAreaPx);
  const placedInterior: PlacedDistrictLabel[] = [];
  const occupiedBoxes: BBox2D[] = [];
  const needCallout: CandidateItem[] = [];

  for (const item of sorted) {
    const fitsInside =
      item.polyW >= item.labelW * 0.62 && item.polyH >= item.labelH * 0.72;

    const box: BBox2D = {
      x0: item.anchorX - item.labelW / 2,
      y0: item.anchorY - item.labelH / 2,
      x1: item.anchorX + item.labelW / 2,
      y1: item.anchorY + item.labelH / 2,
    };

    const collides = occupiedBoxes.some((b) => boxesOverlap(box, b, 2));

    if (fitsInside && !collides) {
      occupiedBoxes.push(box);
      placedInterior.push({
        district: item.props.name,
        nameText: item.nameText,
        valueText: item.valueText,
        anchorX: item.anchorX,
        anchorY: item.anchorY,
        labelX: item.anchorX,
        labelY: item.anchorY,
        width: item.labelW,
        height: item.labelH,
        isExternal: false,
        fillColor: item.fillColor,
      });
    } else if (autoLeaderLines) {
      needCallout.push(item);
    } else {
      placedInterior.push({
        district: item.props.name,
        nameText: item.nameText,
        valueText: item.valueText,
        anchorX: item.anchorX,
        anchorY: item.anchorY,
        labelX: item.anchorX,
        labelY: item.anchorY,
        width: item.labelW,
        height: item.labelH,
        isExternal: false,
        fillColor: item.fillColor,
      });
    }
  }

  if (needCallout.length === 0) return placedInterior;

  const cityMidX = (cityMinX + cityMaxX) / 2;
  const leftItems: CandidateItem[] = [];
  const rightItems: CandidateItem[] = [];

  for (const item of needCallout) {
    if (EAST_SIDE_DISTRICTS.has(item.props.name) || item.anchorX > cityMidX) {
      rightItems.push(item);
    } else {
      leftItems.push(item);
    }
  }

  const layoutColumn = (
    items: CandidateItem[],
    side: 'left' | 'right'
  ): PlacedDistrictLabel[] => {
    if (items.length === 0) return [];
    const ordered = [...items].sort((a, b) => a.anchorY - b.anchorY);
    const maxW = Math.max(...ordered.map((it) => it.labelW));

    const topMargin = 58;
    const bottomMargin = side === 'right' ? 195 : 28;
    const gap = 4;

    let colEdgeX: number;
    if (side === 'left') {
      const targetOutside = Math.min(
        cityMinX - 10,
        Math.min(...ordered.map((it) => it.anchorX)) - 26
      );
      colEdgeX = Math.max(maxW + 10, Math.min(targetOutside, viewW * 0.34));
    } else {
      const targetOutside = Math.max(
        cityMaxX + 10,
        Math.max(...ordered.map((it) => it.anchorX)) + 26
      );
      colEdgeX = Math.min(viewW - maxW - 10, Math.max(targetOutside, viewW * 0.66));
    }

    const ys = ordered.map((it) =>
      Math.max(
        topMargin + it.labelH / 2,
        Math.min(viewH - bottomMargin - it.labelH / 2, it.anchorY)
      )
    );

    for (let iter = 0; iter < 12; iter++) {
      for (let i = 1; i < ys.length; i++) {
        const minDist = (ordered[i - 1].labelH + ordered[i].labelH) / 2 + gap;
        if (ys[i] - ys[i - 1] < minDist) {
          const overlap = minDist - (ys[i] - ys[i - 1]);
          ys[i - 1] -= overlap * 0.5;
          ys[i] += overlap * 0.5;
        }
      }
      if (ys[0] < topMargin + ordered[0].labelH / 2) {
        ys[0] = topMargin + ordered[0].labelH / 2;
      }
      for (let i = 1; i < ys.length; i++) {
        const minDist = (ordered[i - 1].labelH + ordered[i].labelH) / 2 + gap;
        if (ys[i] < ys[i - 1] + minDist) {
          ys[i] = ys[i - 1] + minDist;
        }
      }
      const last = ys.length - 1;
      const maxLastY = viewH - bottomMargin - ordered[last].labelH / 2;
      if (ys[last] > maxLastY) {
        ys[last] = maxLastY;
        for (let i = last - 1; i >= 0; i--) {
          const minDist = (ordered[i].labelH + ordered[i + 1].labelH) / 2 + gap;
          if (ys[i] > ys[i + 1] - minDist) {
            ys[i] = ys[i + 1] - minDist;
          }
        }
      }
    }

    return ordered.map((item, idx) => {
      const ly = ys[idx];
      const shelfLen = 14;
      const bendX = side === 'left' ? colEdgeX + shelfLen : colEdgeX - shelfLen;
      const bendY = ly;
      const labelX =
        side === 'left' ? colEdgeX - item.labelW / 2 : colEdgeX + item.labelW / 2;

      return {
        district: item.props.name,
        nameText: item.nameText,
        valueText: item.valueText,
        anchorX: item.anchorX,
        anchorY: item.anchorY,
        labelX,
        labelY: ly,
        width: item.labelW,
        height: item.labelH,
        isExternal: true,
        side,
        bendX,
        bendY,
        fillColor: item.fillColor,
      };
    });
  };

  return [
    ...placedInterior,
    ...layoutColumn(leftItems, 'left'),
    ...layoutColumn(rightItems, 'right'),
  ];
}
