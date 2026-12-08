import type { Feature, FeatureCollection, Polygon } from 'geojson';
import type { ImportedPointFeature } from '../../../core/map/mapTypes';
import type { GridAggregation, GridCellProperties } from '../types';
import { resolveRampStops, sampleRampColor } from '../data/colorRamps';

const REF_LNG = 120.55;
const REF_LAT = 22.85;
const METERS_PER_DEG_LAT = 110742;
const METERS_PER_DEG_LNG = 111320 * Math.cos((REF_LAT * Math.PI) / 180);

function toLocalMeters(lng: number, lat: number): [number, number] {
  return [(lng - REF_LNG) * METERS_PER_DEG_LNG, (lat - REF_LAT) * METERS_PER_DEG_LAT];
}

function fromLocalMeters(x: number, y: number): [number, number] {
  return [REF_LNG + x / METERS_PER_DEG_LNG, REF_LAT + y / METERS_PER_DEG_LAT];
}

interface BinAccumulator {
  key: string;
  centerX: number;
  centerY: number;
  count: number;
  sum: number;
  max: number;
  topPointName: string;
  topPointWeight: number;
  districtCounts: Record<string, number>;
}

/** Axial fractional -> integer cube rounding for exact pointy-top hex binning */
function axialRound(qf: number, rf: number): [number, number] {
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);

  const qDiff = Math.abs(q - qf);
  const rDiff = Math.abs(r - rf);
  const sDiff = Math.abs(s - sf);

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s;
  } else if (rDiff > sDiff) {
    r = -q - s;
  }
  return [q, r];
}

function buildHexPolygon(cx: number, cy: number, radiusM: number): number[][] {
  const ring: number[][] = [];
  for (let i = 0; i < 6; i++) {
    const angle = ((60 * i - 30) * Math.PI) / 180; // pointy-top hex
    const vx = cx + radiusM * Math.cos(angle);
    const vy = cy + radiusM * Math.sin(angle);
    ring.push(fromLocalMeters(vx, vy));
  }
  ring.push(ring[0]);
  return ring;
}

function buildSquarePolygon(cx: number, cy: number, halfSizeM: number): number[][] {
  const p0 = fromLocalMeters(cx - halfSizeM, cy - halfSizeM);
  const p1 = fromLocalMeters(cx + halfSizeM, cy - halfSizeM);
  const p2 = fromLocalMeters(cx + halfSizeM, cy + halfSizeM);
  const p3 = fromLocalMeters(cx - halfSizeM, cy + halfSizeM);
  return [p0, p1, p2, p3, p0];
}

export interface SpatialGridResult {
  geojson: FeatureCollection<Polygon, GridCellProperties>;
  minVal: number;
  maxVal: number;
  cellCount: number;
  topCells: GridCellProperties[];
}

/**
 * Generates exact Geographic-Meter Hexbin (六角蜂巢) or Square Grid (方格網格)
 * spatial aggregation GeoJSON over Kaohsiung points.
 */
export function buildSpatialGrid(params: {
  points: ImportedPointFeature[];
  shape: 'hexbin' | 'grid';
  cellSizeMeters: number;
  aggregation: GridAggregation;
  useWeight: boolean;
  colorRampId: string;
  reverseRamp: boolean;
  noiseThreshold: number;
}): SpatialGridResult {
  const {
    points,
    shape,
    cellSizeMeters,
    aggregation,
    useWeight,
    colorRampId,
    reverseRamp,
    noiseThreshold,
  } = params;

  if (points.length === 0) {
    return {
      geojson: { type: 'FeatureCollection', features: [] },
      minVal: 0,
      maxVal: 0,
      cellCount: 0,
      topCells: [],
    };
  }

  const sizeM = Math.max(150, Math.min(5000, cellSizeMeters));
  const hexRadius = sizeM / Math.sqrt(3); // flat-to-flat distance = sizeM
  const bins = new Map<string, BinAccumulator>();

  for (const pt of points) {
    const [mx, my] = toLocalMeters(pt.lng, pt.lat);
    let key: string;
    let cx: number;
    let cy: number;

    if (shape === 'hexbin') {
      const qf = ((Math.sqrt(3) / 3) * mx - (1 / 3) * my) / hexRadius;
      const rf = ((2 / 3) * my) / hexRadius;
      const [q, r] = axialRound(qf, rf);
      key = `${q},${r}`;
      cx = hexRadius * Math.sqrt(3) * (q + r / 2);
      cy = hexRadius * (3 / 2) * r;
    } else {
      const gx = Math.floor(mx / sizeM);
      const gy = Math.floor(my / sizeM);
      key = `${gx},${gy}`;
      cx = (gx + 0.5) * sizeM;
      cy = (gy + 0.5) * sizeM;
    }

    const w = useWeight ? Math.max(0, pt.weight) : 1;
    let acc = bins.get(key);
    if (!acc) {
      acc = {
        key,
        centerX: cx,
        centerY: cy,
        count: 0,
        sum: 0,
        max: -Infinity,
        topPointName: pt.name,
        topPointWeight: -Infinity,
        districtCounts: {},
      };
      bins.set(key, acc);
    }

    acc.count += 1;
    acc.sum += w;
    if (w > acc.max) acc.max = w;
    if (w > acc.topPointWeight) {
      acc.topPointWeight = w;
      acc.topPointName = pt.name;
    }
    if (pt.district) {
      acc.districtCounts[pt.district] = (acc.districtCounts[pt.district] || 0) + 1;
    }
  }

  const metricOf = (b: BinAccumulator): number => {
    switch (aggregation) {
      case 'count':
        return b.count;
      case 'sum':
        return b.sum;
      case 'avg':
        return b.count > 0 ? b.sum / b.count : 0;
      case 'max':
        return Number.isFinite(b.max) ? b.max : 0;
    }
  };

  const allAccs = Array.from(bins.values());
  const vals = allAccs.map(metricOf);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const stops = resolveRampStops(colorRampId, reverseRamp);

  const features: Feature<Polygon, GridCellProperties>[] = [];
  const allProps: GridCellProperties[] = [];

  for (const acc of allAccs) {
    const val = metricOf(acc);
    const norm = maxVal > minVal ? (val - minVal) / (maxVal - minVal) : 1;
    if (noiseThreshold > 0 && norm < noiseThreshold) continue;

    const topDistrict =
      Object.entries(acc.districtCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '高雄市';

    const props: GridCellProperties = {
      cellId: acc.key,
      count: acc.count,
      sum: Number(acc.sum.toFixed(2)),
      avg: Number((acc.sum / acc.count).toFixed(2)),
      max: Number(acc.max.toFixed(2)),
      metricValue: Number(val.toFixed(2)),
      normalized: norm,
      color: sampleRampColor(stops, norm),
      topPointName: acc.topPointName,
      district: topDistrict,
    };

    const ring =
      shape === 'hexbin'
        ? buildHexPolygon(acc.centerX, acc.centerY, hexRadius)
        : buildSquarePolygon(acc.centerX, acc.centerY, sizeM / 2);

    features.push({
      type: 'Feature',
      properties: props,
      geometry: { type: 'Polygon', coordinates: [ring] },
    });
    allProps.push(props);
  }

  allProps.sort((a, b) => b.metricValue - a.metricValue);

  return {
    geojson: { type: 'FeatureCollection', features },
    minVal,
    maxVal,
    cellCount: features.length,
    topCells: allProps.slice(0, 5),
  };
}
