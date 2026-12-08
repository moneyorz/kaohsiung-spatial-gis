import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as topojson from 'topojson-client';
import polylabel from 'polylabel';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function ringSignedArea(ring) {
  let area = 0;
  for (let i = 0, len = ring.length - 1; i < len; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    area += (x2 - x1) * (y2 + y1);
  }
  return area / 2;
}

// Shoelace signed area: positive = clockwise in lon/lat (standard Cartesian? Wait: (x2-x1)*(y2+y1) is >0 for CW!)
// Let's use standard standard formula: sum(x1*y2 - x2*y1)/2 -> >0 is CCW, <0 is CW.
function shoelaceArea(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return sum / 2;
}

function ensureWinding(ring, ccw) {
  const area = shoelaceArea(ring);
  const isCcw = area > 0;
  if (isCcw !== ccw) {
    return [...ring].reverse();
  }
  return ring;
}

function polygonBBox(coords) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const ring of coords) {
    for (const [x, y] of ring) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return [minX, minY, maxX, maxY];
}

function isKaohsiungMainlandPolygon(coords) {
  const [minX, minY, maxX, maxY] = polygonBBox(coords);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  // Kaohsiung mainland + Qijin sits within lon [120.1, 121.2], lat [22.4, 23.6]
  // Excludes Dongsha (~116.7E, 20.7N) and Nansha/Taiping (~114.3E, 10.3N)
  return cx >= 120.1 && cx <= 121.2 && cy >= 22.4 && cy <= 23.6;
}

function filterGeometryToMainland(geometry) {
  if (geometry.type === 'Polygon') {
    return isKaohsiungMainlandPolygon(geometry.coordinates) ? geometry : null;
  }
  if (geometry.type === 'MultiPolygon') {
    const kept = geometry.coordinates.filter(isKaohsiungMainlandPolygon);
    if (kept.length === 0) return null;
    if (kept.length === 1) {
      return { type: 'Polygon', coordinates: kept[0] };
    }
    return { type: 'MultiPolygon', coordinates: kept };
  }
  return null;
}

function largestPolygonCoords(geometry) {
  if (geometry.type === 'Polygon') {
    return geometry.coordinates;
  }
  let best = geometry.coordinates[0];
  let bestArea = -1;
  for (const poly of geometry.coordinates) {
    const a = Math.abs(shoelaceArea(poly[0]));
    if (a > bestArea) {
      bestArea = a;
      best = poly;
    }
  }
  return best;
}

function geomBBox(geometry) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const poly of polys) {
    const [x0, y0, x1, y1] = polygonBBox(poly);
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  }
  return [minX, minY, maxX, maxY];
}

function main() {
  const atlasDir = path.join(rootDir, 'node_modules', 'taiwan-atlas');
  const candidates = ['towns-10t.json', 'towns-10t-topo.json', 'towns.json'];
  let topoPath = null;
  for (const file of candidates) {
    const p = path.join(atlasDir, file);
    if (fs.existsSync(p)) {
      topoPath = p;
      break;
    }
  }
  if (!topoPath) {
    const files = fs.readdirSync(atlasDir);
    throw new Error(`Could not find towns topojson in taiwan-atlas. Files: ${files.join(', ')}`);
  }

  const topo = JSON.parse(fs.readFileSync(topoPath, 'utf8'));
  const objKey = Object.keys(topo.objects)[0];
  const townObject = topo.objects[objKey];

  const khGeoms = townObject.geometries.filter(
    (g) => g.properties && (g.properties.COUNTYNAME === '高雄市' || g.properties.COUNTYCODE === '64000')
  );

  console.log(`Found ${khGeoms.length} Kaohsiung geometries in ${path.basename(topoPath)}`);

  const featureCollection = topojson.feature(topo, {
    type: 'GeometryCollection',
    geometries: khGeoms,
  });

  const features = [];
  for (const f of featureCollection.features) {
    const cleaned = filterGeometryToMainland(f.geometry);
    if (!cleaned) continue;
    const mainPoly = largestPolygonCoords(cleaned);
    const labelPoint = polylabel(mainPoly, 0.0005);
    const bbox = geomBBox(cleaned);
    const name = f.properties.TOWNNAME || f.properties.TOWN || '';
    const code = f.properties.TOWNCODE || f.properties.TOWNID || name;
    features.push({
      type: 'Feature',
      id: code,
      properties: {
        code,
        name,
        county: '高雄市',
        labelLng: Number(labelPoint[0].toFixed(6)),
        labelLat: Number(labelPoint[1].toFixed(6)),
        bbox: bbox.map((v) => Number(v.toFixed(6))),
      },
      geometry: cleaned,
    });
  }

  features.sort((a, b) => a.properties.code.localeCompare(b.properties.code));
  console.log(`Processed ${features.length} mainland Kaohsiung districts:`, features.map((f) => f.properties.name).join('、'));

  // Merge all Kaohsiung geometries via topojson.merge for seam-free silhouette!
  const merged = topojson.merge(topo, khGeoms);
  const cleanedMerged = filterGeometryToMainland(merged);

  // Extract outer rings of Kaohsiung mainland as holes in the World Inverse Mask
  const mergedPolys =
    cleanedMerged.type === 'Polygon' ? [cleanedMerged.coordinates] : cleanedMerged.coordinates;

  // World outer ring (CCW):
  const worldRing = ensureWinding(
    [
      [-180, -85],
      [180, -85],
      [180, 85],
      [-180, 85],
      [-180, -85],
    ],
    true
  );

  // Keep only substantial mainland + Qijin rings (ignore microscopic sub-pixel rocks if any, keep all > 0.00001 deg^2)
  const holes = [];
  const outlinePolygons = [];
  for (const poly of mergedPolys) {
    const outerRing = poly[0];
    const area = Math.abs(shoelaceArea(outerRing));
    if (area > 1e-6) {
      holes.push(ensureWinding(outerRing, false)); // CW for holes
      outlinePolygons.push([ensureWinding(outerRing, true)]);
    }
  }

  console.log(`Inverse mask built with ${holes.length} Kaohsiung cutout ring(s)`);

  const maskGeoJSON = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Kaohsiung Inverse Mask' },
        geometry: {
          type: 'Polygon',
          coordinates: [worldRing, ...holes],
        },
      },
    ],
  };

  const outlineGeoJSON = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: '高雄市外框' },
        geometry: {
          type: 'MultiPolygon',
          coordinates: outlinePolygons,
        },
      },
    ],
  };

  const outDir = path.join(rootDir, 'src', 'core', 'geo');
  fs.mkdirSync(outDir, { recursive: true });

  fs.writeFileSync(
    path.join(outDir, 'kaohsiung_districts.json'),
    JSON.stringify({ type: 'FeatureCollection', features })
  );
  fs.writeFileSync(path.join(outDir, 'kaohsiung_mask.json'), JSON.stringify(maskGeoJSON));
  fs.writeFileSync(path.join(outDir, 'kaohsiung_outline.json'), JSON.stringify(outlineGeoJSON));

  console.log('Successfully generated GeoJSON files in src/core/geo/');
}

main();
