import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  KAOHSIUNG_DISTRICT_PROPS,
  KAOHSIUNG_DISTRICTS_GEO,
  KAOHSIUNG_MASK_GEO,
  KAOHSIUNG_OUTLINE_GEO,
} from '../geo/kaohsiungDistricts';
import {
  getBasemapTiles,
  KAOHSIUNG_FIT_BOUNDS,
  KAOHSIUNG_MASK_LAYER_ID,
  KAOHSIUNG_MAX_BOUNDS,
} from './basemapConfig';
import type { BasemapSettings, LabelConfig, ThemeMode } from './mapTypes';
import { computeDistrictLabels, type PlacedDistrictLabel } from '../labels/leaderLines';
import { getReadableLabelColors } from '../../shared/utils/colorContrast';

export interface KaohsiungBaseMapHandle {
  getMap: () => maplibregl.Map | null;
  getPlacedLabels: () => PlacedDistrictLabel[];
  fitCity: () => void;
  flyToDistrict: (districtName: string) => void;
  zoomIn: () => void;
  zoomOut: () => void;
}

export interface DistrictStyleSpec {
  colorsByDistrict: Record<string, string>;
  fallbackColor: string;
  fillOpacity: number;
  borderStroke: string;
  borderCasing: string;
  borderWidth: number;
}

interface KaohsiungBaseMapProps {
  theme: ThemeMode;
  basemap: BasemapSettings;
  districtStyle: DistrictStyleSpec;
  labelConfig: LabelConfig;
  labelValues?: Record<string, number | null>;
  labelDecimals?: number;
  labelUnit?: string;
  selectedDistrict?: string | null;
  onSelectDistrict?: (name: string | null) => void;
  onHoverDistrict?: (info: { name: string; x: number; y: number } | null) => void;
  onZoomChange?: (zoom: number, zoomPercent: number, streetVisible: boolean) => void;
  /** Feature modules hook in here to add custom sources/layers BEFORE KAOHSIUNG_MASK_LAYER_ID */
  onMapReady?: (map: maplibregl.Map) => void;
  mapHandleRef: React.MutableRefObject<KaohsiungBaseMapHandle | null>;
  children?: React.ReactNode;
}

/**
 * Shared Core Kaohsiung Map Engine:
 * - Enforces Kaohsiung 38-district mainland boundaries + World-minus-Kaohsiung inverse mask at ALL zoom levels.
 * - Supports configurable Street Map zoom loading (disabled for Choropleth; auto-on-zoom for Heatmap / Explorer).
 * - Provides shared zero-crossing auto leader-line labels and WebGL drawing buffer preservation for PNG export.
 */
export const KaohsiungBaseMap: React.FC<KaohsiungBaseMapProps> = ({
  theme,
  basemap,
  districtStyle,
  labelConfig,
  labelValues,
  labelDecimals = 0,
  labelUnit = '',
  selectedDistrict = null,
  onSelectDistrict,
  onHoverDistrict,
  onZoomChange,
  onMapReady,
  mapHandleRef,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [placedLabels, setPlacedLabels] = useState<PlacedDistrictLabel[]>([]);
  const placedLabelsRef = useRef<PlacedDistrictLabel[]>([]);
  const baseFitZoomRef = useRef<number>(9.2);

  const selectedLabelSet = useMemo(
    () => new Set(labelConfig.selectedDistricts),
    [labelConfig.selectedDistricts]
  );

  // Initialize MapLibre instance once per workspace mount
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const bgColor = theme === 'dark' ? '#0b1120' : '#f1f5f9';
    const initialTiles = getBasemapTiles(basemap.provider, basemap.googleApiKey);

    const map = new maplibregl.Map({
      container: containerRef.current,
      center: [120.55, 22.92],
      zoom: 9.2,
      minZoom: 3.0,
      maxZoom: 18,
      maxBounds: KAOHSIUNG_MAX_BOUNDS,
      renderWorldCopies: false,
      attributionControl: false,
      canvasContextAttributes: {
        preserveDrawingBuffer: true,
        antialias: true,
      },
      style: {
        version: 8,
        sources: {
          basemap: {
            type: 'raster',
            tiles: initialTiles,
            tileSize: 256,
            maxzoom: 19,
          },
          districts: {
            type: 'geojson',
            data: KAOHSIUNG_DISTRICTS_GEO,
            promoteId: 'name',
          },
          'kaohsiung-mask': {
            type: 'geojson',
            data: KAOHSIUNG_MASK_GEO,
          },
          'kaohsiung-outline': {
            type: 'geojson',
            data: KAOHSIUNG_OUTLINE_GEO,
          },
        },
        layers: [
          {
            id: 'canvas-bg',
            type: 'background',
            paint: { 'background-color': bgColor },
          },
          {
            id: 'basemap-raster',
            type: 'raster',
            source: 'basemap',
            layout: { visibility: basemap.policy === 'disabled' ? 'none' : 'visible' },
            paint: { 'raster-opacity': 0, 'raster-fade-duration': 200 },
          },
          {
            id: 'districts-fill',
            type: 'fill',
            source: 'districts',
            paint: { 'fill-color': '#38bdf8', 'fill-opacity': 0.9 },
          },
          {
            id: 'districts-border-casing',
            type: 'line',
            source: 'districts',
            paint: { 'line-color': 'rgba(15,23,42,0.75)', 'line-width': 3.0, 'line-opacity': 0.85 },
          },
          {
            id: 'districts-border',
            type: 'line',
            source: 'districts',
            paint: { 'line-color': '#f8fafc', 'line-width': 1.4, 'line-opacity': 0.96 },
          },
          {
            id: 'districts-hover',
            type: 'line',
            source: 'districts',
            filter: ['==', ['get', 'name'], ''],
            paint: { 'line-color': '#fbbf24', 'line-width': 3.2 },
          },
          {
            id: 'districts-selected',
            type: 'line',
            source: 'districts',
            filter: ['==', ['get', 'name'], ''],
            paint: { 'line-color': '#38bdf8', 'line-width': 3.6 },
          },
          // Feature modules insert their custom layers BEFORE KAOHSIUNG_MASK_LAYER_ID
          {
            id: KAOHSIUNG_MASK_LAYER_ID,
            type: 'fill',
            source: 'kaohsiung-mask',
            paint: { 'fill-color': bgColor, 'fill-opacity': 1, 'fill-antialias': false },
          },
          {
            id: 'kaohsiung-outer-outline',
            type: 'line',
            source: 'kaohsiung-outline',
            paint: {
              'line-color': theme === 'dark' ? '#94a3b8' : '#334155',
              'line-width': 2.0,
              'line-opacity': 0.9,
            },
          },
        ],
      },
    });

    mapRef.current = map;

    map.on('load', () => {
      map.fitBounds(KAOHSIUNG_FIT_BOUNDS, {
        padding: { top: 44, bottom: 44, left: 68, right: 68 },
        duration: 0,
      });
      baseFitZoomRef.current = map.getZoom();
      onMapReady?.(map);
      setMapReady(true);
    });

    map.on('mousemove', 'districts-fill', (e) => {
      const feat = e.features?.[0];
      if (!feat) return;
      const name = String(feat.properties?.name || '');
      map.getCanvas().style.cursor = 'pointer';
      map.setFilter('districts-hover', ['==', ['get', 'name'], name]);
      onHoverDistrict?.({ name, x: e.point.x, y: e.point.y });
    });

    map.on('mouseleave', 'districts-fill', () => {
      map.getCanvas().style.cursor = '';
      map.setFilter('districts-hover', ['==', ['get', 'name'], '']);
      onHoverDistrict?.(null);
    });

    map.on('click', 'districts-fill', (e) => {
      const feat = e.features?.[0];
      if (!feat) return;
      onSelectDistrict?.(String(feat.properties?.name || ''));
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Imperative handle
  useEffect(() => {
    mapHandleRef.current = {
      getMap: () => mapRef.current,
      getPlacedLabels: () => placedLabelsRef.current,
      fitCity: () => {
        mapRef.current?.fitBounds(KAOHSIUNG_FIT_BOUNDS, {
          padding: { top: 44, bottom: 44, left: 68, right: 68 },
          duration: 500,
        });
      },
      flyToDistrict: (districtName: string) => {
        const m = mapRef.current;
        const prop = KAOHSIUNG_DISTRICT_PROPS.find((d) => d.name === districtName);
        if (!m || !prop) return;
        m.fitBounds(
          [
            [prop.bbox[0], prop.bbox[1]],
            [prop.bbox[2], prop.bbox[3]],
          ],
          { padding: 90, maxZoom: 14.5, duration: 550 }
        );
      },
      zoomIn: () => mapRef.current?.zoomIn({ duration: 260 }),
      zoomOut: () => mapRef.current?.zoomOut({ duration: 260 }),
    };
  }, [mapHandleRef]);

  // Sync basemap tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('basemap') as maplibregl.RasterTileSource | undefined;
    if (src && typeof src.setTiles === 'function') {
      src.setTiles(getBasemapTiles(basemap.provider, basemap.googleApiKey));
    }
  }, [mapReady, basemap.provider, basemap.googleApiKey]);

  // Sync theme, mask, district fills, borders, and basemap zoom policy
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const bgColor = theme === 'dark' ? '#0b1120' : '#f1f5f9';
    map.setPaintProperty('canvas-bg', 'background-color', bgColor);
    map.setPaintProperty(KAOHSIUNG_MASK_LAYER_ID, 'fill-color', bgColor);
    map.setPaintProperty(
      'kaohsiung-outer-outline',
      'line-color',
      theme === 'dark' ? '#94a3b8' : '#334155'
    );

    const matchExpr: unknown[] = ['match', ['get', 'name']];
    for (const d of KAOHSIUNG_DISTRICT_PROPS) {
      matchExpr.push(d.name, districtStyle.colorsByDistrict[d.name] || districtStyle.fallbackColor);
    }
    matchExpr.push(districtStyle.fallbackColor);
    map.setPaintProperty('districts-fill', 'fill-color', matchExpr);

    map.setPaintProperty('districts-border-casing', 'line-color', districtStyle.borderCasing);
    map.setPaintProperty(
      'districts-border-casing',
      'line-width',
      Math.max(2.2, districtStyle.borderWidth + 1.5)
    );
    map.setPaintProperty('districts-border', 'line-color', districtStyle.borderStroke);
    map.setPaintProperty('districts-border', 'line-width', districtStyle.borderWidth);

    const zThresh = basemap.streetZoomThreshold;
    if (basemap.policy === 'disabled') {
      map.setLayoutProperty('basemap-raster', 'visibility', 'none');
      map.setPaintProperty('basemap-raster', 'raster-opacity', 0);
      map.setPaintProperty('districts-fill', 'fill-opacity', districtStyle.fillOpacity);
    } else if (basemap.policy === 'always_on') {
      map.setLayoutProperty('basemap-raster', 'visibility', 'visible');
      map.setPaintProperty('basemap-raster', 'raster-opacity', 1);
      map.setPaintProperty(
        'districts-fill',
        'fill-opacity',
        basemap.smartTranslucentFill
          ? Math.min(0.24, districtStyle.fillOpacity)
          : districtStyle.fillOpacity
      );
    } else {
      map.setLayoutProperty('basemap-raster', 'visibility', 'visible');
      map.setPaintProperty('basemap-raster', 'raster-opacity', [
        'interpolate',
        ['linear'],
        ['zoom'],
        zThresh - 0.5,
        0,
        zThresh + 0.4,
        1,
      ]);
      if (basemap.smartTranslucentFill) {
        map.setPaintProperty('districts-fill', 'fill-opacity', [
          'interpolate',
          ['linear'],
          ['zoom'],
          zThresh - 0.5,
          districtStyle.fillOpacity,
          zThresh + 0.4,
          Math.min(0.22, districtStyle.fillOpacity),
        ]);
      } else {
        map.setPaintProperty('districts-fill', 'fill-opacity', districtStyle.fillOpacity);
      }
    }
  }, [mapReady, theme, basemap, districtStyle]);

  // Sync selected district outline
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.setFilter('districts-selected', ['==', ['get', 'name'], selectedDistrict || '']);
  }, [mapReady, selectedDistrict]);

  // Recompute smart labels + automatic leader lines smoothly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    let rafId = 0;

    const updateOverlay = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const z = map.getZoom();
        const zoomPct = Math.round(Math.pow(2, z - baseFitZoomRef.current) * 100);
        const streetVisible =
          basemap.policy === 'always_on' ||
          (basemap.policy === 'auto_on_zoom' && z >= basemap.streetZoomThreshold);
        onZoomChange?.(z, zoomPct, streetVisible);

        if (!labelConfig.enabled || labelConfig.selectedDistricts.length === 0) {
          placedLabelsRef.current = [];
          setPlacedLabels([]);
          return;
        }

        const next = computeDistrictLabels({
          map,
          districts: KAOHSIUNG_DISTRICT_PROPS,
          selectedSet: selectedLabelSet,
          valuesByDistrict: labelValues,
          colorsByDistrict: districtStyle.colorsByDistrict,
          contentMode: labelConfig.contentMode,
          fontSize: labelConfig.fontSize,
          decimals: labelDecimals,
          unit: labelUnit,
          autoLeaderLines: labelConfig.autoLeaderLines,
        });
        placedLabelsRef.current = next;
        setPlacedLabels(next);
      });
    };

    updateOverlay();
    map.on('move', updateOverlay);
    map.on('resize', updateOverlay);

    return () => {
      cancelAnimationFrame(rafId);
      map.off('move', updateOverlay);
      map.off('resize', updateOverlay);
    };
  }, [
    mapReady,
    basemap.policy,
    basemap.streetZoomThreshold,
    labelConfig,
    selectedLabelSet,
    labelValues,
    districtStyle.colorsByDistrict,
    labelDecimals,
    labelUnit,
    onZoomChange,
  ]);

  const leaderLineColor =
    labelConfig.leaderLineColorMode === 'custom'
      ? labelConfig.customLeaderLineColor
      : theme === 'dark'
        ? '#cbd5e1'
        : '#334155';

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />

      {/* Shared SVG Layer: District Labels + Zero-Crossing Auto Leader Lines */}
      {labelConfig.enabled && placedLabels.length > 0 && (
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full z-10 overflow-visible"
          aria-hidden="true"
        >
          {placedLabels.map((lbl) => {
            if (!lbl.isExternal || lbl.bendX === undefined || lbl.bendY === undefined) return null;
            const endX =
              lbl.side === 'left'
                ? lbl.labelX + lbl.width / 2 + 2
                : lbl.labelX - lbl.width / 2 - 2;
            const d = `M ${lbl.anchorX} ${lbl.anchorY} L ${lbl.bendX} ${lbl.bendY} L ${endX} ${lbl.labelY}`;
            return (
              <g key={`line-${lbl.district}`}>
                <path
                  d={d}
                  fill="none"
                  stroke={theme === 'dark' ? 'rgba(11,17,32,0.85)' : 'rgba(255,255,255,0.88)'}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={leaderLineColor}
                  strokeWidth={1.35}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  cx={lbl.anchorX}
                  cy={lbl.anchorY}
                  r={3}
                  fill={leaderLineColor}
                  stroke={theme === 'dark' ? '#0b1120' : '#ffffff'}
                  strokeWidth={1.2}
                />
              </g>
            );
          })}

          {placedLabels.map((lbl) => {
            const { text, halo } = getReadableLabelColors(lbl.fillColor, lbl.isExternal, theme);
            const fs = labelConfig.fontSize;
            const vFs = Math.max(9, Math.round(fs * 0.84));
            return (
              <g key={`lbl-${lbl.district}`}>
                {lbl.isExternal && (
                  <rect
                    x={lbl.labelX - lbl.width / 2}
                    y={lbl.labelY - lbl.height / 2}
                    width={lbl.width}
                    height={lbl.height}
                    rx={4}
                    fill={theme === 'dark' ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.92)'}
                    stroke={
                      theme === 'dark' ? 'rgba(148, 163, 184, 0.42)' : 'rgba(100, 116, 139, 0.35)'
                    }
                    strokeWidth={1}
                  />
                )}
                {lbl.valueText ? (
                  <>
                    <text
                      x={lbl.labelX}
                      y={lbl.labelY - fs * 0.42}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={fs}
                      fontWeight={700}
                      fill={text}
                      stroke={lbl.isExternal ? 'none' : halo}
                      strokeWidth={lbl.isExternal ? 0 : 3.2}
                      paintOrder="stroke"
                      style={{ fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif' }}
                    >
                      {lbl.nameText}
                    </text>
                    <text
                      x={lbl.labelX}
                      y={lbl.labelY + fs * 0.62}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={vFs}
                      fontWeight={600}
                      fill={text}
                      stroke={lbl.isExternal ? 'none' : halo}
                      strokeWidth={lbl.isExternal ? 0 : 2.8}
                      paintOrder="stroke"
                      style={{ fontFamily: '"Inter", "Noto Sans TC", sans-serif' }}
                    >
                      {lbl.valueText}
                    </text>
                  </>
                ) : (
                  <text
                    x={lbl.labelX}
                    y={lbl.labelY}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={fs}
                    fontWeight={700}
                    fill={text}
                    stroke={lbl.isExternal ? 'none' : halo}
                    strokeWidth={lbl.isExternal ? 0 : 3.4}
                    paintOrder="stroke"
                    style={{ fontFamily: '"Noto Sans TC", "Microsoft JhengHei", sans-serif' }}
                  >
                    {lbl.nameText}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}

      {/* Feature-specific floating overlays (tooltips, legends, controls) */}
      {children}
    </div>
  );
};
