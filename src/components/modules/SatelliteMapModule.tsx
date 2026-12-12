import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Activity,
  Crosshair,
  Layers,
  MapPin,
  Navigation,
  Satellite,
} from 'lucide-react';
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  YAxis,
} from 'recharts';
import {
  ModuleId,
  ObservationPoint,
  PROVENANCE_LABELS,
  RegionDataset,
} from '../../types/insar';
import { velocityColorHex, velocitySeverityLabel } from '../../utils/mintpyParser';

interface SatelliteMapModuleProps {
  regions: RegionDataset[];
  activeRegion: RegionDataset;
  selectedStationId: string | null;
  onSelectRegion: (regionId: string) => void;
  onSelectStation: (stationId: string, navigateTo?: ModuleId) => void;
  onSetReferencePoint: (stationId: string) => void;
}

type BaseMapType = 'geographical' | 'satellite';

export const SatelliteMapModule: React.FC<SatelliteMapModuleProps> = ({
  regions,
  activeRegion,
  selectedStationId,
  onSelectRegion,
  onSelectStation,
  onSetReferencePoint,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const velocityLayerRef = useRef<L.LayerGroup | null>(null);
  const cumulativeLayerRef = useRef<L.LayerGroup | null>(null);
  const pointsLayerRef = useRef<L.LayerGroup | null>(null);
  const hotspotsLayerRef = useRef<L.LayerGroup | null>(null);

  const [baseMap, setBaseMap] = useState<BaseMapType>('satellite');
  const [showVelocity, setShowVelocity] = useState(true);
  const [showCumulative, setShowCumulative] = useState(false);
  const [showPoints, setShowPoints] = useState(true);
  const [showHotspots, setShowHotspots] = useState(true);
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(null);

  const activePoint: ObservationPoint | undefined = useMemo(() => {
    if (selectedStationId) {
      const found = activeRegion.points.find((p) => p.id === selectedStationId);
      if (found) return found;
    }
    return [...activeRegion.points].sort((a, b) => a.velocityVerticalMmYr - b.velocityVerticalMmYr)[0];
  }, [activeRegion, selectedStationId]);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: activeRegion.center,
      zoom: activeRegion.defaultZoom,
      zoomControl: true,
    });

    velocityLayerRef.current = L.layerGroup().addTo(map);
    cumulativeLayerRef.current = L.layerGroup().addTo(map);
    hotspotsLayerRef.current = L.layerGroup().addTo(map);
    pointsLayerRef.current = L.layerGroup().addTo(map);

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setCursorCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    mapRef.current = map;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 180);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch Base Tile Layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
    }

    const tileUrl =
      baseMap === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';

    const attribution =
      baseMap === 'satellite'
        ? 'Imagery &copy; Esri World Imagery'
        : '&copy; OpenStreetMap &copy; CARTO';

    baseLayerRef.current = L.tileLayer(tileUrl, {
      maxZoom: 18,
      attribution,
    }).addTo(map);
    baseLayerRef.current.bringToBack();
  }, [baseMap]);

  // Smooth flyTo when activeRegion changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo(activeRegion.center, activeRegion.defaultZoom, { duration: 1.1 });
  }, [activeRegion.id, activeRegion.center, activeRegion.defaultZoom]);

  // Render Scientific Overlays
  useEffect(() => {
    const velGroup = velocityLayerRef.current;
    const cumGroup = cumulativeLayerRef.current;
    const ptsGroup = pointsLayerRef.current;
    const hsGroup = hotspotsLayerRef.current;
    if (!velGroup || !cumGroup || !ptsGroup || !hsGroup) return;

    velGroup.clearLayers();
    cumGroup.clearLayers();
    ptsGroup.clearLayers();
    hsGroup.clearLayers();

    if (showVelocity) {
      activeRegion.points.forEach((pt) => {
        const mag = Math.abs(pt.velocityVerticalMmYr);
        const radius = Math.max(650, Math.min(3400, 600 + mag * 18));
        const color = velocityColorHex(pt.velocityVerticalMmYr);
        L.circle([pt.lat, pt.lng], {
          radius,
          color,
          weight: 1,
          opacity: 0.45,
          fillColor: color,
          fillOpacity: 0.22,
          interactive: false,
        }).addTo(velGroup);
      });
    }

    if (showCumulative) {
      activeRegion.points.forEach((pt) => {
        const cumMag = Math.abs(pt.cumulativeVerticalMm);
        const radius = Math.max(850, Math.min(4600, 750 + cumMag * 5.2));
        L.circle([pt.lat, pt.lng], {
          radius,
          color: '#22D3EE',
          weight: 1.4,
          dashArray: '4 4',
          opacity: 0.7,
          fillColor: '#06B6D4',
          fillOpacity: 0.12,
          interactive: false,
        }).addTo(cumGroup);
      });
    }

    if (showHotspots) {
      activeRegion.hotspots.forEach((hs) => {
        const strokeColor =
          hs.priority === 'High Priority'
            ? '#F43F5E'
            : hs.priority === 'Elevated'
              ? '#F59E0B'
              : '#38BDF8';
        const circle = L.circle([hs.lat, hs.lng], {
          radius: hs.radiusMeters,
          color: strokeColor,
          weight: 2,
          dashArray: '6 5',
          fillColor: strokeColor,
          fillOpacity: 0.11,
        });
        circle.bindPopup(
          `<div style="min-width:200px">
            <div style="font-size:11px;color:${strokeColor};font-family:monospace">${hs.priority} Monitoring Zone</div>
            <div style="font-weight:600;margin-top:2px;font-size:13px">${hs.name}</div>
            <div style="margin-top:6px;font-family:monospace;font-size:11px;color:#cbd5e1">
              Peak Rate: ${hs.maxVelocityMmYr.toFixed(1)} mm/yr<br/>
              Max Cumul.: ${hs.maxCumulativeMm.toFixed(1)} mm<br/>
              Zone Area: ${hs.affectedAreaKm2} km²
            </div>
          </div>`
        );
        circle.addTo(hsGroup);
      });
    }

    if (showPoints) {
      activeRegion.points.forEach((pt) => {
        const isRef = pt.id === activeRegion.referencePointId;
        const isSelected = activePoint?.id === pt.id;
        const color = isRef ? '#10B981' : velocityColorHex(pt.velocityVerticalMmYr);

        const marker = L.circleMarker([pt.lat, pt.lng], {
          radius: isSelected ? 9 : isRef ? 8 : 6.5,
          color: isSelected ? '#FFFFFF' : isRef ? '#A7F3D0' : '#060B14',
          weight: isSelected ? 2.5 : 1.5,
          fillColor: color,
          fillOpacity: 0.95,
        });

        marker.bindTooltip(
          `${pt.id}: ${pt.name} (${pt.velocityVerticalMmYr.toFixed(1)} mm/yr)`,
          { direction: 'top', offset: [0, -8] }
        );

        marker.on('click', () => {
          onSelectStation(pt.id);
        });

        marker.addTo(ptsGroup);
      });
    }
  }, [
    activeRegion,
    activePoint?.id,
    showVelocity,
    showCumulative,
    showPoints,
    showHotspots,
    onSelectStation,
  ]);

  const handleZoomToStation = (pt: ObservationPoint) => {
    mapRef.current?.flyTo([pt.lat, pt.lng], 13, { duration: 0.9 });
    onSelectStation(pt.id);
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Top Geospatial Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#192840] bg-[#0A1322] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="map-city-select" className="text-xs font-medium text-slate-400 whitespace-nowrap">
              City Region
            </label>
            <select
              id="map-city-select"
              value={activeRegion.id}
              onChange={(e) => onSelectRegion(e.target.value)}
              className="rounded-lg border border-[#243959] bg-[#060B14] px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.city} — {r.country} ({PROVENANCE_LABELS[r.provenance].short})
                </option>
              ))}
            </select>
          </div>

          <div className="h-5 w-px bg-[#1B2C47] hidden sm:block" />

          {/* Base Map Segmented Control */}
          <div className="inline-flex items-center rounded-lg bg-[#060B14] p-1 border border-[#192840]">
            <button
              type="button"
              onClick={() => setBaseMap('geographical')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                baseMap === 'geographical'
                  ? 'bg-[#15243D] text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Geographical Map
            </button>
            <button
              type="button"
              onClick={() => setBaseMap('satellite')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                baseMap === 'satellite'
                  ? 'bg-[#15243D] text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Satellite className="h-3.5 w-3.5" />
              Satellite Imagery
            </button>
          </div>
        </div>

        {/* Scientific Data Layer Toggles */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs text-slate-400 mr-1">
            <Layers className="h-3.5 w-3.5 text-cyan-400" />
            Layers:
          </span>
          {[
            { label: 'Deformation Velocity', active: showVelocity, toggle: () => setShowVelocity((v) => !v) },
            { label: 'Cumulative Displacement', active: showCumulative, toggle: () => setShowCumulative((v) => !v) },
            { label: 'Monitoring Points', active: showPoints, toggle: () => setShowPoints((v) => !v) },
            { label: 'Hotspot Zones', active: showHotspots, toggle: () => setShowHotspots((v) => !v) },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.toggle}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                item.active
                  ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                  : 'border-[#1E2E48] bg-[#060B14] text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Workspace: Interactive Leaflet Map + Station Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Map Canvas (8 cols) */}
        <div className="relative overflow-hidden rounded-xl border border-[#192840] bg-[#060B14] xl:col-span-8">
          <div ref={mapContainerRef} className="h-[540px] w-full z-0" />

          {/* Live Cursor Coordinates HUD (Bottom-Left) */}
          <div className="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-md border border-[#1E314D] bg-[#060B14]/90 px-3 py-1.5 font-mono text-[11px] text-slate-300 tabular-nums">
            {cursorCoords
              ? `WGS84: ${cursorCoords.lat.toFixed(5)}°, ${cursorCoords.lng.toFixed(5)}°`
              : `Center: ${activeRegion.center[0].toFixed(4)}°, ${activeRegion.center[1].toFixed(4)}°`}
            <span className="mx-2 text-slate-600">|</span>
            <span className="text-cyan-300">{PROVENANCE_LABELS[activeRegion.provenance].short}</span>
          </div>

          {/* Velocity Color Legend (Top-Right inside Map) */}
          <div className="absolute top-3 right-3 z-[400] rounded-lg border border-[#1E314D] bg-[#060B14]/92 p-3 text-[11px]">
            <div className="font-mono font-medium text-slate-200 mb-2">
              Vertical Velocity (mm/yr)
            </div>
            <div className="space-y-1.5 font-mono text-slate-300">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" />
                <span>&le; -60 Severe Subsidence</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#F97316]" />
                <span>-60 to -25 High Subsidence</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#F59E0B]" />
                <span>-25 to -10 Moderate</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#06B6D4]" />
                <span>-10 to -3 Mild</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#10B981]" />
                <span>-3 to +3 Stable / Ref</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#38BDF8]" />
                <span>&gt; +3 Uplift / Rebound</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side Station Inspector (4 cols) */}
        <div className="flex flex-col justify-between rounded-xl border border-[#192840] bg-[#0A1322] p-5 xl:col-span-4">
          {activePoint ? (
            <div className="space-y-5">
              <div className="border-b border-[#162338] pb-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-cyan-400">
                    {activePoint.id} · {activePoint.district}
                  </span>
                  {activePoint.id === activeRegion.referencePointId && (
                    <span className="font-mono text-xs font-medium text-emerald-400">
                      Active Reference Point
                    </span>
                  )}
                </div>
                <h3 className="mt-1 font-display text-lg font-semibold text-slate-100">
                  {activePoint.name}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-slate-400">
                  <span>{activePoint.lat.toFixed(4)}°N, {activePoint.lng.toFixed(4)}°E</span>
                  <span>·</span>
                  <span>{activePoint.landUse}</span>
                </div>
              </div>

              {/* Telemetry Grid */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-slate-400">Vertical Velocity</div>
                  <div
                    className="mt-1 font-mono text-xl font-semibold tabular-nums"
                    style={{ color: velocityColorHex(activePoint.velocityVerticalMmYr) }}
                  >
                    {activePoint.velocityVerticalMmYr.toFixed(1)}
                    <span className="ml-1 text-xs text-slate-400">mm/yr</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {velocitySeverityLabel(activePoint.velocityVerticalMmYr)}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-400">LOS Velocity</div>
                  <div className="mt-1 font-mono text-xl font-semibold text-slate-100 tabular-nums">
                    {activePoint.velocityLosMmYr.toFixed(1)}
                    <span className="ml-1 text-xs text-slate-400">mm/yr</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Incidence {activeRegion.incidenceAngleDeg}°
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-400">Cumulative Vertical</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                    {activePoint.cumulativeVerticalMm.toFixed(1)}
                    <span className="ml-1 text-xs text-slate-400">mm</span>
                  </div>
                </div>

                <div>
                  <div className="text-xs text-slate-400">Temporal Coherence</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-emerald-300 tabular-nums">
                    {activePoint.temporalCoherence.toFixed(3)}
                    <span className="ml-1 text-xs text-slate-400">γ</span>
                  </div>
                </div>
              </div>

              {activePoint.anomalyFlag && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                  <span className="font-mono font-semibold">Detected Pattern:</span>{' '}
                  {activePoint.anomalyFlag} (Acceleration: {activePoint.accelerationMmYr2.toFixed(1)} mm/yr²)
                </div>
              )}

              {/* Mini Time-Series Sparkline */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                  <span>Vertical Displacement Trend ({activeRegion.monitoringStart.slice(0, 4)}–{activeRegion.monitoringEnd.slice(0, 4)})</span>
                  <span className="font-mono text-[11px] text-slate-500">{activePoint.timeSeries.length} epochs</span>
                </div>
                <div className="h-32 w-full rounded-lg border border-[#16243B] bg-[#060C16] p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={activePoint.timeSeries}>
                      <YAxis hide domain={['auto', 'auto']} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B1424',
                          border: '1px solid #1E3250',
                          borderRadius: '6px',
                          fontSize: '11px',
                        }}
                        formatter={(val: unknown) => [`${Number(val).toFixed(1)} mm`, 'Vertical']}
                      />
                      <Line
                        type="monotone"
                        dataKey="verticalMm"
                        stroke="#22D3EE"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Station Actions */}
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSelectStation(activePoint.id, 'deformation')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 cursor-pointer"
                >
                  <Activity className="h-3.5 w-3.5" />
                  Inspect Full Time-Series
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleZoomToStation(activePoint)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#243959] bg-[#0D182C] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/60 cursor-pointer"
                  >
                    <Navigation className="h-3.5 w-3.5 text-cyan-400" />
                    Zoom Here
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetReferencePoint(activePoint.id)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#243959] bg-[#0D182C] px-3 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/60 cursor-pointer"
                  >
                    <Crosshair className="h-3.5 w-3.5 text-emerald-400" />
                    Set Reference
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-sm text-slate-400">
              Select a monitoring scatterer on the satellite map to inspect telemetry.
            </div>
          )}

          {/* Quick Jump Station Selector */}
          <div className="mt-5 border-t border-[#162338] pt-4">
            <div className="mb-2 flex items-center gap-1.5 text-xs text-slate-400">
              <MapPin className="h-3.5 w-3.5 text-cyan-400" />
              Quick Focus Monitoring Station
            </div>
            <select
              aria-label="Quick focus monitoring station"
              value={activePoint?.id ?? ''}
              onChange={(e) => {
                const pt = activeRegion.points.find((p) => p.id === e.target.value);
                if (pt) handleZoomToStation(pt);
              }}
              className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {activeRegion.points.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.id} — {pt.name} ({pt.velocityVerticalMmYr.toFixed(1)} mm/yr)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
