import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Filter,
  FlaskConical,
  Layers,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Satellite,
  Sparkles,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DeformationHotspot,
  MintPyStageIndex,
  ModuleId,
  ObservationPoint,
  PROVENANCE_LABELS,
  RegionDataset,
  RiskFilterOption,
  SensorMissionPreset,
} from '../../types/insar';
import {
  generateAmbientClutterPixels,
  interferometricColorHex,
} from '../../utils/geophysicalVv';
import { MINTPY_CORRECTION_STAGES } from '../../utils/iirsLevel3Physics';
import { riskClassColor } from '../../utils/mintpyParser';

interface SatelliteMapModuleProps {
  regions: RegionDataset[];
  activeRegion: RegionDataset;
  activeMission: SensorMissionPreset;
  selectedStationId: string | null;
  coherenceMask: number;
  mintpyStage: MintPyStageIndex;
  onSelectRegion: (regionId: string) => void;
  onSelectStation: (stationId: string, navigateTo?: ModuleId) => void;
  onSetReferencePoint: (stationId: string) => void;
  onChangeMintPyStage: (stage: MintPyStageIndex) => void;
  onOpenAiDrawer: (zoneName?: string, stationId?: string) => void;
  onOpenVvDrawer: () => void;
  onOpenLevel3Lab: () => void;
}

type BaseMapType = 'geographical' | 'satellite';
type ApsMode = 'aps_on' | 'raw_uncorrected' | 'compare';

const CORRIDOR_PRESETS: Array<{
  regionId: string;
  label: string;
  sublabel: string;
}> = [
  {
    regionId: 'bengaluru-metro-aquifer',
    label: 'Bengaluru Metro / Whitefield',
    sublabel: 'Namma Metro & Aquifer',
  },
  {
    regionId: 'joshimath-himalayan-slope',
    label: 'Joshimath Slope',
    sublabel: 'Himalayan MCT Instability',
  },
  {
    regionId: 'mumbai-coastal-subsidence',
    label: 'Mumbai Coast',
    sublabel: 'BKC & Reclaimed Bay',
  },
];

export const SatelliteMapModule: React.FC<SatelliteMapModuleProps> = ({
  regions,
  activeRegion,
  activeMission,
  selectedStationId,
  coherenceMask,
  mintpyStage,
  onSelectRegion,
  onSelectStation,
  onSetReferencePoint,
  onChangeMintPyStage,
  onOpenAiDrawer,
  onOpenVvDrawer,
  onOpenLevel3Lab,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const velocityLayerRef = useRef<L.LayerGroup | null>(null);
  const clutterLayerRef = useRef<L.LayerGroup | null>(null);
  const pointsLayerRef = useRef<L.LayerGroup | null>(null);
  const hotspotsLayerRef = useRef<L.LayerGroup | null>(null);

  const [baseMap, setBaseMap] = useState<BaseMapType>('satellite');
  const [showVelocity, setShowVelocity] = useState(true);
  const [showPoints, setShowPoints] = useState(true);
  const [showHotspots, setShowHotspots] = useState(true);
  const [riskFilter, setRiskFilter] = useState<RiskFilterOption>('All');
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [activeHotspot, setActiveHotspot] = useState<DeformationHotspot | null>(null);
  const [apsMode, setApsMode] = useState<ApsMode>('compare');
  const [inspectorExpanded, setInspectorExpanded] = useState(true);

  const clutterPixels = useMemo(
    () => generateAmbientClutterPixels(activeRegion),
    [activeRegion]
  );

  const filteredPoints = useMemo(
    () =>
      activeRegion.points.filter((pt) => {
        const passesCoherence =
          pt.temporalCoherence >= coherenceMask || pt.id === activeRegion.referencePointId;
        const passesRisk = riskFilter === 'All' || pt.infrastructureRisk === riskFilter;
        return passesCoherence && passesRisk;
      }),
    [activeRegion.points, activeRegion.referencePointId, coherenceMask, riskFilter]
  );

  const filteredHotspots = useMemo(
    () =>
      activeRegion.hotspots.filter(
        (hs) => riskFilter === 'All' || hs.infrastructureRisk === riskFilter
      ),
    [activeRegion.hotspots, riskFilter]
  );

  const visibleClutter = useMemo(
    () => (riskFilter === 'All' ? clutterPixels.filter((px) => px.coherence >= coherenceMask) : []),
    [clutterPixels, coherenceMask, riskFilter]
  );

  const maskedOutCount =
    activeRegion.points.length -
    filteredPoints.length +
    (clutterPixels.length - visibleClutter.length);

  const activePoint: ObservationPoint | undefined = useMemo(() => {
    if (selectedStationId) {
      const foundInFiltered = filteredPoints.find((p) => p.id === selectedStationId);
      if (foundInFiltered) return foundInFiltered;
    }
    const pool = filteredPoints.length > 0 ? filteredPoints : activeRegion.points;
    return [...pool].sort((a, b) => a.velocityVerticalMmYr - b.velocityVerticalMmYr)[0];
  }, [activeRegion.points, filteredPoints, selectedStationId]);

  useEffect(() => {
    setActiveHotspot(null);
  }, [activeRegion.id, riskFilter]);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: activeRegion.center,
      zoom: activeRegion.defaultZoom,
      zoomControl: false,
    });

    velocityLayerRef.current = L.layerGroup().addTo(map);
    hotspotsLayerRef.current = L.layerGroup().addTo(map);
    clutterLayerRef.current = L.layerGroup().addTo(map);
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

  // Switch Base Tiles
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

  // Smooth Camera Fly-To when Region Changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo(activeRegion.center, activeRegion.defaultZoom, {
      duration: 1.25,
      easeLinearity: 0.25,
    });
  }, [activeRegion.id, activeRegion.center, activeRegion.defaultZoom]);

  // Render Deformation Velocity, Hotspots, Coherence-Filtered Clutter, and Risk-Filtered PS Scatterers
  useEffect(() => {
    const velGroup = velocityLayerRef.current;
    const hsGroup = hotspotsLayerRef.current;
    const clutterGroup = clutterLayerRef.current;
    const ptsGroup = pointsLayerRef.current;
    if (!velGroup || !hsGroup || !clutterGroup || !ptsGroup) return;

    velGroup.clearLayers();
    hsGroup.clearLayers();
    clutterGroup.clearLayers();
    ptsGroup.clearLayers();

    if (showVelocity) {
      filteredPoints.forEach((pt) => {
        const mag = Math.abs(pt.velocityLosMmYr);
        const baseScale = activeRegion.defaultZoom >= 13 ? 170 : 680;
        const radius = Math.max(
          baseScale * 0.65,
          Math.min(baseScale * 3.8, baseScale + mag * (activeRegion.defaultZoom >= 13 ? 4.2 : 18))
        );
        const color = interferometricColorHex(pt.velocityLosMmYr);
        L.circle([pt.lat, pt.lng], {
          radius,
          color,
          weight: 1.2,
          opacity: 0.55,
          fillColor: color,
          fillOpacity: 0.24,
          interactive: false,
        }).addTo(velGroup);
      });
    }

    if (showHotspots) {
      filteredHotspots.forEach((hs) => {
        const strokeColor =
          hs.infrastructureRisk === 'Critical'
            ? '#E11D48'
            : hs.infrastructureRisk === 'Moderate'
              ? '#FACC15'
              : '#2DD4BF';
        const circle = L.circle([hs.lat, hs.lng], {
          radius: hs.radiusMeters,
          color: strokeColor,
          weight: 2.2,
          dashArray: '7 5',
          fillColor: strokeColor,
          fillOpacity: 0.13,
        });
        circle.bindTooltip(
          `${hs.name} (${hs.infrastructureRisk} Risk · ${hs.maxVelocityMmYr.toFixed(1)} mm/yr)`,
          { direction: 'top' }
        );
        circle.on('click', () => {
          setActiveHotspot(hs);
          setInspectorExpanded(true);
          const leadStationId = hs.correlatedStationIds?.[0];
          if (leadStationId) {
            onSelectStation(leadStationId);
          }
        });
        circle.addTo(hsGroup);
      });
    }

    if (showPoints) {
      visibleClutter.forEach((px) => {
        const noiseMarker = L.circleMarker([px.lat, px.lng], {
          radius: 4.5,
          color: '#94A3B8',
          weight: 1,
          dashArray: '2 2',
          fillColor: interferometricColorHex(px.noisyVelocityLosMmYr),
          fillOpacity: 0.45,
        });
        noiseMarker.bindTooltip(
          `${px.id} · ${px.surfaceClass} (γ = ${px.coherence.toFixed(2)} — noisy pixel, raise γ mask to filter)`,
          { direction: 'top', offset: [0, -6] }
        );
        noiseMarker.addTo(clutterGroup);
      });

      filteredPoints.forEach((pt) => {
        const isRef = pt.id === activeRegion.referencePointId;
        const isSelected = activePoint?.id === pt.id;
        const color = isRef ? '#2DD4BF' : interferometricColorHex(pt.velocityLosMmYr);

        if (isSelected) {
          L.circleMarker([pt.lat, pt.lng], {
            radius: 15,
            color: '#22D3EE',
            weight: 1.5,
            opacity: 0.85,
            fillColor: '#22D3EE',
            fillOpacity: 0.14,
            interactive: false,
          }).addTo(ptsGroup);
        }

        const marker = L.circleMarker([pt.lat, pt.lng], {
          radius: isSelected ? 9 : isRef ? 8 : 6.8,
          color: isSelected ? '#FFFFFF' : isRef ? '#CCFBF1' : '#060A12',
          weight: isSelected ? 2.6 : 1.6,
          fillColor: color,
          fillOpacity: 0.96,
        });

        marker.bindTooltip(
          `${pt.id}: ${pt.name} (${pt.velocityLosMmYr.toFixed(1)} ±${pt.velocityUncertaintyMmYr.toFixed(1)} mm/yr LOS · ${pt.infrastructureRisk})`,
          { direction: 'top', offset: [0, -8] }
        );

        marker.on('click', () => {
          setActiveHotspot(null);
          setInspectorExpanded(true);
          onSelectStation(pt.id);
        });

        marker.addTo(ptsGroup);
      });
    }
  }, [
    activeRegion,
    activePoint?.id,
    filteredPoints,
    filteredHotspots,
    visibleClutter,
    showVelocity,
    showPoints,
    showHotspots,
    onSelectStation,
  ]);

  const handleZoomToStation = (pt: ObservationPoint) => {
    mapRef.current?.flyTo([pt.lat, pt.lng], Math.max(13, activeRegion.defaultZoom + 1), {
      duration: 0.95,
    });
    setActiveHotspot(null);
    onSelectStation(pt.id);
  };

  const chartData = useMemo(() => {
    if (!activePoint) return [];
    return activePoint.timeSeries.map((ep) => ({
      date: ep.date.slice(0, 7),
      losMm: ep.losMm,
      rawUnwrappedMm: ep.rawUnwrappedMm,
      linearTrendLosMm: ep.linearTrendLosMm,
    }));
  }, [activePoint]);

  const activeStageDef = MINTPY_CORRECTION_STAGES[mintpyStage];

  return (
    <div className="relative h-[calc(100vh-5.4rem)] min-h-[660px] w-full overflow-hidden rounded-xl border border-[#1B2E4B] bg-[#060A12]">
      {/* Full-Viewport Live Leaflet Satellite Canvas (75%+ Unobstructed Visibility) */}
      <div ref={mapContainerRef} className="h-full w-full z-0" />

      {/* TOP-LEFT FLOATING DARK-GLASS HUD: Urban Corridor Presets, Risk Filter & Layer Controls */}
      <div className="pointer-events-auto absolute top-3 left-3 z-[400] flex max-w-[calc(100%-6rem)] flex-col gap-2">
        {/* One-Click Corridor Camera Fly-To Presets */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#22385A]/90 bg-[#060C18]/84 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.55)] backdrop-blur-md">
          {CORRIDOR_PRESETS.map((preset) => {
            const isSelected = activeRegion.id === preset.regionId;
            return (
              <button
                key={preset.regionId}
                type="button"
                onClick={() => onSelectRegion(preset.regionId)}
                className={`rounded-lg px-3 py-1.5 text-left transition-all cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/60 shadow-[0_0_16px_rgba(34,211,238,0.2)]'
                    : 'border border-transparent text-slate-300 hover:bg-[#0E1A30] hover:text-white'
                }`}
              >
                <div className="font-display text-xs font-semibold leading-tight">
                  {preset.label}
                </div>
                <div className="font-mono text-[10px] text-slate-400 leading-tight">
                  {preset.sublabel}
                </div>
              </button>
            );
          })}

          {regions.length > 3 && (
            <select
              aria-label="Other study datasets"
              value={activeRegion.id}
              onChange={(e) => onSelectRegion(e.target.value)}
              className="rounded-lg border border-[#22385A] bg-[#070E1C] px-2.5 py-1.5 font-mono text-[11px] text-slate-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.city} ({PROVENANCE_LABELS[r.provenance].short})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Compact Base Map + Layer Strip + Infrastructure Risk Classification Filter Dropdown */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#1E3352]/85 bg-[#060C18]/82 px-2.5 py-1.5 text-[11px] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md">
          <button
            type="button"
            onClick={() => setBaseMap((b) => (b === 'satellite' ? 'geographical' : 'satellite'))}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#243B5E] bg-[#0B1629] px-2.5 py-1 font-medium text-cyan-200 hover:border-cyan-400 cursor-pointer whitespace-nowrap"
          >
            <Satellite className="h-3 w-3 text-cyan-400" />
            {baseMap === 'satellite' ? 'Satellite' : 'Dark Vector'}
          </button>

          <span className="text-slate-600">·</span>

          {/* Infrastructure Risk Classification Filter Dropdown */}
          <div className="inline-flex items-center gap-1.5">
            <Filter className="h-3 w-3 text-amber-300 shrink-0" />
            <select
              aria-label="Filter map by infrastructure risk classification"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as RiskFilterOption)}
              className="rounded-md border border-[#264066] bg-[#0B1629] px-2 py-1 font-mono text-[11px] font-semibold text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              <option value="All">All Risk Classes ({activeRegion.points.length})</option>
              <option value="Critical">Critical Risk Only</option>
              <option value="Moderate">Moderate Risk Only</option>
              <option value="Stable">Stable Risk Only</option>
            </select>
          </div>

          <span className="text-slate-600">·</span>

          {[
            { label: 'Velocity', active: showVelocity, toggle: () => setShowVelocity((v) => !v) },
            { label: 'Hotspots', active: showHotspots, toggle: () => setShowHotspots((v) => !v) },
            { label: 'PS Pins', active: showPoints, toggle: () => setShowPoints((v) => !v) },
          ].map((l) => (
            <button
              key={l.label}
              type="button"
              onClick={l.toggle}
              className={`rounded-md px-2 py-1 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                l.active
                  ? 'bg-cyan-500/18 text-cyan-200 border border-cyan-400/45'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {l.label}
            </button>
          ))}

          <span className="hidden md:inline text-slate-600">·</span>

          <button
            type="button"
            onClick={onOpenVvDrawer}
            title="Adjust Temporal Coherence Mask in Geophysical V&V Drawer"
            className="hidden md:inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-300 hover:text-emerald-200 cursor-pointer whitespace-nowrap tabular-nums"
          >
            <Layers className="h-3 w-3" />
            γ ≥ {coherenceMask.toFixed(2)} ({filteredPoints.length} PS · {maskedOutCount} masked)
          </button>
        </div>
      </div>

      {/* TOP-RIGHT FLOATING ACTION HUD: Level 3 SAR Lab + Geophysical V&V + AI Analyst + Zoom */}
      <div className="pointer-events-auto absolute top-3 right-3 z-[400] flex flex-col items-end gap-2">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onOpenLevel3Lab}
            className="hidden xl:inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-[#060C18]/86 px-3 py-2 text-xs font-semibold text-amber-200 shadow-[0_8px_28px_rgba(0,0,0,0.5)] backdrop-blur-md transition-colors hover:border-amber-300 hover:bg-amber-500/15 cursor-pointer whitespace-nowrap"
          >
            <Compass className="h-3.5 w-3.5 text-amber-300" />
            IIRS SAR Lab
          </button>

          <button
            type="button"
            onClick={onOpenVvDrawer}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-[#060C18]/86 px-3 py-2 text-xs font-semibold text-emerald-200 shadow-[0_8px_28px_rgba(0,0,0,0.5)] backdrop-blur-md transition-colors hover:border-emerald-300 hover:bg-emerald-500/15 cursor-pointer whitespace-nowrap"
          >
            <FlaskConical className="h-3.5 w-3.5 text-emerald-400" />
            Geophysical V&amp;V
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenAiDrawer(
                activeHotspot?.name ??
                  (activePoint ? `${activePoint.id} — ${activePoint.name}` : undefined),
                activePoint?.id
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-[0_8px_28px_rgba(34,211,238,0.32)] transition-colors hover:bg-cyan-300 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Deformation Analyst
          </button>
        </div>

        {/* Sleek Dark-Glass Zoom Controls */}
        <div className="flex flex-col overflow-hidden rounded-lg border border-[#22385A]/90 bg-[#060C18]/84 shadow-lg backdrop-blur-md">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Zoom in map"
            className="p-2 text-slate-300 hover:bg-[#11203A] hover:text-cyan-300 cursor-pointer border-b border-[#182944]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Zoom out map"
            className="p-2 text-slate-300 hover:bg-[#11203A] hover:text-cyan-300 cursor-pointer border-b border-[#182944]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              mapRef.current?.flyTo(activeRegion.center, activeRegion.defaultZoom, { duration: 1.0 })
            }
            aria-label="Recenter corridor"
            title="Recenter study corridor"
            className="p-2 text-slate-300 hover:bg-[#11203A] hover:text-cyan-300 cursor-pointer"
          >
            <Navigation className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* BOTTOM-LEFT FLOATING DARK-GLASS HUD: High-Contrast Colorblind-Safe Interferometric Colorbar */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex max-w-[370px] flex-col gap-2">
        <div className="pointer-events-auto rounded-xl border border-[#22385A]/90 bg-[#060C18]/86 p-3 shadow-[0_12px_32px_rgba(0,0,0,0.6)] backdrop-blur-md">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-slate-300">
            <span className="font-semibold text-slate-100">LOS Velocity Scale (Colorblind-Safe)</span>
            <span className="text-cyan-300">{activeMission.shortName}</span>
          </div>

          <div
            className="h-2.5 w-full rounded-sm border border-[#1E3352]"
            style={{
              background:
                'linear-gradient(90deg, #E11D48 0%, #F97316 25%, #FACC15 48%, #2DD4BF 67%, #38BDF8 84%, #6366F1 100%)',
            }}
          />

          <div className="mt-1 flex justify-between font-mono text-[10px] tabular-nums text-slate-300">
            <span className="text-rose-400">-40</span>
            <span>-25</span>
            <span>-10</span>
            <span className="text-teal-300">0</span>
            <span>+10</span>
            <span className="text-indigo-300">+20 mm/yr</span>
          </div>

          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
            <span>← Subsidence</span>
            <span>Stable</span>
            <span>Uplift →</span>
          </div>

          <div className="mt-2 border-t border-[#182944] pt-1.5 font-mono text-[10px] text-slate-400 tabular-nums">
            {cursorCoords
              ? `${cursorCoords.lat.toFixed(4)}°N, ${cursorCoords.lng.toFixed(4)}°E`
              : `${activeRegion.center[0].toFixed(4)}°N, ${activeRegion.center[1].toFixed(4)}°E`}
            <span className="mx-1.5 text-slate-600">·</span>
            <span className="text-amber-300">{PROVENANCE_LABELS[activeRegion.provenance].short}</span>
            {riskFilter !== 'All' && (
              <>
                <span className="mx-1.5 text-slate-600">·</span>
                <span className={riskClassColor(riskFilter)}>{riskFilter} Only</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* BOTTOM-RIGHT FLOATING DARK-GLASS HUD: Interactive PS Inspector, MintPy Stage Toggle & APS Chart */}
      <div className="pointer-events-auto absolute bottom-3 right-3 z-[400] w-[420px] max-w-[calc(100%-1.5rem)] rounded-xl border border-[#22385A]/90 bg-[#060C18]/88 shadow-[0_18px_48px_rgba(0,0,0,0.68)] backdrop-blur-xl">
        {/* Compact Collapsible Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#182944] px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span className="font-semibold text-cyan-300">
                PS {activePoint?.id ?? '—'}
              </span>
              {activePoint && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className={`font-semibold ${riskClassColor(activePoint.infrastructureRisk)}`}>
                    {activePoint.infrastructureRisk} Risk
                  </span>
                </>
              )}
            </div>
            <div className="truncate font-display text-xs font-semibold text-slate-100">
              {activeHotspot ? activeHotspot.name : activePoint?.name ?? 'Select a PS scatterer'}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activePoint && (
              <span
                className="font-mono text-xs font-bold tabular-nums"
                style={{ color: interferometricColorHex(activePoint.velocityLosMmYr) }}
              >
                {activePoint.velocityLosMmYr.toFixed(1)} ±{activePoint.velocityUncertaintyMmYr.toFixed(1)}
              </span>
            )}
            <button
              type="button"
              onClick={() => setInspectorExpanded((v) => !v)}
              aria-label={inspectorExpanded ? 'Collapse PS time-series card' : 'Expand PS time-series card'}
              className="rounded-md border border-[#1E3352] bg-[#0B1629] p-1 text-slate-300 hover:border-cyan-400 hover:text-cyan-200 cursor-pointer"
            >
              {inspectorExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {inspectorExpanded && activePoint && (
          <div className="p-3.5 space-y-3">
            {/* Live MintPy smallbaselineApp.py Stage Selector synced with map & time-series */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#192B47] bg-[#081121] px-2.5 py-1.5">
              <span className="font-mono text-[10px] text-slate-400 whitespace-nowrap">
                MintPy Stage
              </span>
              <select
                aria-label="Toggle MintPy cumulative correction stage on live map"
                value={mintpyStage}
                onChange={(e) => onChangeMintPyStage(Number(e.target.value) as MintPyStageIndex)}
                className="flex-1 truncate rounded border border-[#22385A] bg-[#050A14] px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
              >
                {MINTPY_CORRECTION_STAGES.map((st) => (
                  <option key={st.index} value={st.index}>
                    {st.index + 1}/6 · {st.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Key PS Telemetry Row */}
            <div className="grid grid-cols-4 gap-2 text-center font-mono tabular-nums">
              <div className="rounded-lg border border-[#16253E] bg-[#081121] px-2 py-1.5">
                <div className="text-[9px] text-slate-400">LOS Vel</div>
                <div
                  className="text-xs font-bold"
                  style={{ color: interferometricColorHex(activePoint.velocityLosMmYr) }}
                >
                  {activePoint.velocityLosMmYr.toFixed(1)}
                </div>
              </div>
              <div className="rounded-lg border border-[#16253E] bg-[#081121] px-2 py-1.5">
                <div className="text-[9px] text-slate-400">±σ (mm/yr)</div>
                <div className="text-xs font-bold text-slate-100">
                  ±{activePoint.velocityUncertaintyMmYr.toFixed(1)}
                </div>
              </div>
              <div className="rounded-lg border border-[#16253E] bg-[#081121] px-2 py-1.5">
                <div className="text-[9px] text-slate-400">DEM Δz</div>
                <div className="text-xs font-bold text-cyan-300">
                  {activePoint.elevationResidualM > 0 ? '+' : ''}
                  {activePoint.elevationResidualM.toFixed(1)}m
                </div>
              </div>
              <div className="rounded-lg border border-[#16253E] bg-[#081121] px-2 py-1.5">
                <div className="text-[9px] text-slate-400">Coh (γ)</div>
                <div className="text-xs font-bold text-emerald-300">
                  {activePoint.temporalCoherence.toFixed(2)}
                </div>
              </div>
            </div>

            {/* Interactive LOS Displacement (mm) vs Time Chart + Live APS Before/After Toggle */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-mono text-[10px] font-semibold text-slate-300">
                  LOS (mm) · {activeStageDef.shortLabel}
                </span>
                <div className="inline-flex items-center rounded-md border border-[#1E3352] bg-[#070E1C] p-0.5 text-[10px] font-mono">
                  {(
                    [
                      { id: 'compare', label: 'APS Before/After' },
                      { id: 'aps_on', label: 'APS ON' },
                      { id: 'raw_uncorrected', label: 'Raw' },
                    ] as Array<{ id: ApsMode; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setApsMode(opt.id)}
                      className={`rounded px-1.5 py-0.5 transition-colors cursor-pointer whitespace-nowrap ${
                        apsMode === opt.id
                          ? 'bg-cyan-500/25 text-cyan-200 font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-32 w-full rounded-lg border border-[#16253E] bg-[#050A14] p-1.5">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#15243A" />
                    <XAxis
                      dataKey="date"
                      stroke="#475569"
                      tick={{ fill: '#94A3B8', fontSize: 9, fontFamily: 'JetBrains Mono' }}
                      minTickGap={22}
                    />
                    <YAxis
                      stroke="#475569"
                      tick={{ fill: '#94A3B8', fontSize: 9, fontFamily: 'JetBrains Mono' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#070F1E',
                        border: '1px solid #22385A',
                        borderRadius: '8px',
                        fontSize: '11px',
                        fontFamily: 'JetBrains Mono',
                      }}
                    />
                    {(apsMode === 'raw_uncorrected' || apsMode === 'compare') && (
                      <Line
                        type="monotone"
                        dataKey="rawUnwrappedMm"
                        name="Raw (Before APS)"
                        stroke="#F97316"
                        strokeDasharray={apsMode === 'compare' ? '3 3' : undefined}
                        strokeWidth={apsMode === 'compare' ? 1.4 : 2}
                        dot={false}
                      />
                    )}
                    {(apsMode === 'aps_on' || apsMode === 'compare') && (
                      <Line
                        type="monotone"
                        dataKey="losMm"
                        name={`LOS (${activeStageDef.shortLabel})`}
                        stroke="#22D3EE"
                        strokeWidth={2.2}
                        dot={false}
                      />
                    )}
                    {apsMode === 'aps_on' && (
                      <Line
                        type="monotone"
                        dataKey="linearTrendLosMm"
                        name="Linear Fit"
                        stroke="#2DD4BF"
                        strokeDasharray="4 4"
                        strokeWidth={1.3}
                        dot={false}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Station Quick Selector & Instant Actions */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <MapPin className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-cyan-400" />
                <select
                  aria-label="Focus Persistent Scatterer"
                  value={activePoint.id}
                  onChange={(e) => {
                    const pt = activeRegion.points.find((p) => p.id === e.target.value);
                    if (pt) handleZoomToStation(pt);
                  }}
                  className="w-full truncate rounded-lg border border-[#22385A] bg-[#070E1C] py-1.5 pl-8 pr-2 text-[11px] text-slate-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
                >
                  {(filteredPoints.length > 0 ? filteredPoints : activeRegion.points).map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.id} — {pt.name} ({pt.velocityLosMmYr.toFixed(1)} mm/yr · {pt.infrastructureRisk})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => onSetReferencePoint(activePoint.id)}
                title="Lock as Bedrock Reference Point"
                className="inline-flex items-center gap-1 rounded-lg border border-[#22385A] bg-[#0B1629] px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 hover:border-emerald-400 cursor-pointer whitespace-nowrap"
              >
                <Crosshair className="h-3 w-3" />
                Ref
              </button>

              <button
                type="button"
                onClick={() => onSelectStation(activePoint.id, 'deformation')}
                title="Open Quantitative Decomposition Plots"
                className="inline-flex items-center gap-1 rounded-lg border border-[#22385A] bg-[#0B1629] px-2.5 py-1.5 text-[11px] font-medium text-cyan-200 hover:border-cyan-400 cursor-pointer whitespace-nowrap"
              >
                <Activity className="h-3 w-3" />
                Plots
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
