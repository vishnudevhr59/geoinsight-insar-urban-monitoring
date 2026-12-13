import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Columns2,
  Crosshair,
  Database,
  Filter,
  FlaskConical,
  GripVertical,
  Minus,
  Navigation,
  Plus,
  Satellite,
  Sliders,
  Sparkles,
  Waves,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { REGION_INDIAN_EO_LAYERS } from '../../data/indianEoCatalog';
import { SENSOR_MISSION_PRESETS } from '../../data/missions';
import {
  MintPyStageIndex,
  ModuleId,
  ObservationPoint,
  PROVENANCE_LABELS,
  RegionDataset,
  RiskFilterOption,
  SensorMissionId,
  SensorMissionPreset,
  SwipeLayerType,
} from '../../types/insar';
import {
  computeGnssValidationStats,
  generateAmbientClutterPixels,
  interferometricColorHex,
} from '../../utils/geophysicalVv';
import {
  computeInverseVelocityAnalysis,
  computeResidualPhaseRmsByEpoch,
  INVERSE_VELOCITY_WARDS,
  MINTPY_CORRECTION_STAGES,
} from '../../utils/iirsLevel3Physics';
import { riskClassColor } from '../../utils/mintpyParser';

export const SWIPE_LAYER_LABELS: Record<SwipeLayerType, string> = {
  sar_amplitude: 'SAR Backscatter (VV/HV)',
  wrapped_phase: 'Wrapped Phase (-π to +π)',
  los_velocity: 'Unwrapped LOS Velocity (mm/yr)',
  coherence: 'Temporal Coherence (γ)',
};

const SITE_PRESETS: Array<{
  regionId: string;
  label: string;
  coords: string;
  tag: string;
}> = [
  {
    regionId: 'bengaluru-metro-aquifer',
    label: 'Bengaluru Urban',
    coords: '12.97°N, 77.59°E',
    tag: 'Metro ZOI · -18.6 mm/yr',
  },
  {
    regionId: 'joshimath-himalayan-slope',
    label: 'Joshimath Slope',
    coords: '30.56°N, 79.56°E',
    tag: 'Pekamarwadi · -53.6 mm/yr',
  },
  {
    regionId: 'nagapattinam-brahmaputra-floodplain',
    label: 'Nagapattinam / Brahmaputra',
    coords: '10.77°N, 79.84°E',
    tag: 'MIDAS C3/T3 · M-Delta',
  },
  {
    regionId: 'jharia-coalfield',
    label: 'Jharia Coalfield',
    coords: '23.75°N, 86.42°E',
    tag: 'Mining Bowl · -48.6 mm/yr',
  },
];

const EOS05_TRIGGER_SUMMARIES: Record<string, { status: string; detail: string; cadence: string }> = {
  'bengaluru-metro-aquifer': {
    status: 'GEO WATCH · METRO TBM ZOI',
    detail: 'EOS-05 30-min optical/SWIR cue tracking Bellandur–Pink Line surface waterlogging & dewatering shifts.',
    cadence: 'Last GEO Pass: 14 min ago',
  },
  'joshimath-himalayan-slope': {
    status: 'RAPID SLOPE TRIGGER ARMED',
    detail: 'EOS-05 sub-daily fissure & Alaknanda cloud-break monitor fused with Pekamarwadi -53.6 mm/yr LOS creep.',
    cadence: 'Last GEO Pass: 08 min ago',
  },
  'nagapattinam-brahmaputra-floodplain': {
    status: 'FLOODPLAIN SURGE ALERT READY',
    detail: 'EOS-05 continuous Bay of Bengal storm-surge imaging cued with NISAR S-Band L2-GCOV M-Delta masks.',
    cadence: 'Last GEO Pass: 11 min ago',
  },
  'jharia-coalfield': {
    status: 'THERMAL & CRACK CUE ACTIVE',
    detail: 'EOS-05 SWIR coal-seam thermal spike & fissure expansion trigger synced to Bastacolla mining bowl.',
    cadence: 'Last GEO Pass: 19 min ago',
  },
};

interface PixelProbe {
  lat: number;
  lng: number;
  velMmYr: number;
  sigmaMmYr: number;
  phaseRad: number;
  coherence: number;
  backscatterDb: number;
  masked: boolean;
  screenX: number;
  screenY: number;
}

interface SatelliteMapModuleProps {
  regions: RegionDataset[];
  baseRegion: RegionDataset;
  activeRegion: RegionDataset;
  activeMission: SensorMissionPreset;
  selectedStationId: string | null;
  coherenceMask: number;
  mintpyStage: MintPyStageIndex;
  showMosdacPwv: boolean;
  showBhuvanVedas: boolean;
  onChangeCoherenceMask: (gamma: number) => void;
  onToggleMosdacPwv: () => void;
  onToggleBhuvanVedas: () => void;
  onSelectRegion: (regionId: string) => void;
  onSelectMission: (missionId: SensorMissionId) => void;
  onSelectStation: (stationId: string, navigateTo?: ModuleId) => void;
  onSetReferencePoint: (stationId: string) => void;
  onChangeMintPyStage: (stage: MintPyStageIndex) => void;
  onOpenAiDrawer: (zoneName?: string, stationId?: string) => void;
  onOpenVvDrawer: () => void;
  onOpenEoDrawer: () => void;
  onOpenLevel3Lab: () => void;
}

type DockChartTab = 'los' | 'rms_mad' | 'inv_vel' | 'gnss';

function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function wrappedPhaseRgb(phaseRad: number): [number, number, number] {
  const norm =
    ((((phaseRad + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI);
  const h = norm * 6;
  const f = h - Math.floor(h);
  const sector = Math.floor(h) % 6;
  switch (sector) {
    case 0:
      return [244, Math.round(63 + f * 145), 94];
    case 1:
      return [Math.round(250 - f * 180), Math.round(204 + f * 16), Math.round(21 + f * 140)];
    case 2:
      return [Math.round(45 - f * 11), Math.round(212 - f * 1), Math.round(191 + f * 47)];
    case 3:
      return [Math.round(34 + f * 65), Math.round(211 - f * 109), Math.round(238 + f * 3)];
    case 4:
      return [Math.round(99 + f * 133), Math.round(102 - f * 30), Math.round(241 - f * 88)];
    default:
      return [Math.round(232 + f * 12), Math.round(72 - f * 9), Math.round(153 - f * 59)];
  }
}

function losVelocityRgb(velMmYr: number): [number, number, number] {
  const clamped = Math.max(-55, Math.min(15, velMmYr));
  const t = (clamped + 55) / 70;
  const stops: Array<[number, [number, number, number]]> = [
    [0.0, [225, 29, 72]],
    [0.28, [249, 115, 22]],
    [0.54, [250, 204, 21]],
    [0.78, [45, 212, 191]],
    [0.9, [56, 189, 248]],
    [1.0, [99, 102, 241]],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (t >= t0 && t <= t1) {
      const k = (t - t0) / Math.max(1e-6, t1 - t0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * k),
        Math.round(c0[1] + (c1[1] - c0[1]) * k),
        Math.round(c0[2] + (c1[2] - c0[2]) * k),
      ];
    }
  }
  return stops[stops.length - 1][1];
}

function coherenceRgb(gamma: number): [number, number, number] {
  const g = Math.max(0.15, Math.min(0.98, gamma));
  const t = (g - 0.15) / 0.83;
  if (t < 0.45) {
    const k = t / 0.45;
    return [
      Math.round(14 + k * 24),
      Math.round(22 + k * 54),
      Math.round(40 + k * 70),
    ];
  }
  const k = (t - 0.45) / 0.55;
  return [
    Math.round(38 - k * 4),
    Math.round(76 + k * 146),
    Math.round(110 + k * 108),
  ];
}

export const SatelliteMapModule: React.FC<SatelliteMapModuleProps> = ({
  regions,
  baseRegion,
  activeRegion,
  activeMission,
  selectedStationId,
  coherenceMask,
  mintpyStage,
  showMosdacPwv,
  showBhuvanVedas,
  onChangeCoherenceMask,
  onToggleMosdacPwv,
  onToggleBhuvanVedas,
  onSelectRegion,
  onSelectMission,
  onSelectStation,
  onSetReferencePoint,
  onChangeMintPyStage,
  onOpenAiDrawer,
  onOpenVvDrawer,
  onOpenEoDrawer,
  onOpenLevel3Lab,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [viewMode, setViewMode] = useState<'2d' | 'iso3d'>('2d');
  const [swipeEnabled, setSwipeEnabled] = useState(true);
  const [swipeLeftLayer, setSwipeLeftLayer] = useState<SwipeLayerType>('sar_amplitude');
  const [swipeRightLayer, setSwipeRightLayer] = useState<SwipeLayerType>('wrapped_phase');
  const [swipePct, setSwipePct] = useState<number>(50);
  const [riskFilter, setRiskFilter] = useState<RiskFilterOption>('All');
  const [showHotspots, setShowHotspots] = useState(true);
  const [showPoints, setShowPoints] = useState(true);
  const [dockExpanded, setDockExpanded] = useState(true);
  const [dockTab, setDockTab] = useState<DockChartTab>('los');

  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isoExaggeration, setIsoExaggeration] = useState<number>(1.4);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 1000, h: 680 });
  const [hoverProbe, setHoverProbe] = useState<PixelProbe | null>(null);
  const [clickedProbe, setClickedProbe] = useState<PixelProbe | null>(null);

  const isPanningRef = useRef(false);
  const isDraggingSwipeRef = useRef(false);
  const pointerStartRef = useRef<{ x: number; y: number; panX: number; panY: number }>({
    x: 0,
    y: 0,
    panX: 0,
    panY: 0,
  });

  useEffect(() => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
    setClickedProbe(null);
  }, [activeRegion.id]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        setCanvasSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geoSpan = useMemo(() => {
    const lats = activeRegion.points.map((p) => p.lat);
    const lngs = activeRegion.points.map((p) => p.lng);
    const latRange = Math.max(0.032, Math.max(...lats) - Math.min(...lats));
    const lngRange = Math.max(0.036, Math.max(...lngs) - Math.min(...lngs));
    const baseSpan = Math.max(latRange, lngRange) * 1.48;
    return {
      centerLat: activeRegion.center[0],
      centerLng: activeRegion.center[1],
      degPerCanvasMin: baseSpan,
    };
  }, [activeRegion]);

  // 2D Projection helpers
  const latLngToScreen2D = useCallback(
    (lat: number, lng: number, w = canvasSize.w, h = canvasSize.h) => {
      const minDim = Math.min(w, h);
      const pxPerDeg = (minDim / geoSpan.degPerCanvasMin) * zoom;
      const cosLat = Math.cos((geoSpan.centerLat * Math.PI) / 180);
      const x = w * 0.5 + pan.x + (lng - geoSpan.centerLng) * pxPerDeg * cosLat;
      const y = h * 0.5 + pan.y - (lat - geoSpan.centerLat) * pxPerDeg;
      return { x, y, pxPerDeg };
    },
    [canvasSize.w, canvasSize.h, geoSpan, zoom, pan]
  );

  const screenToLatLng2D = useCallback(
    (x: number, y: number, w = canvasSize.w, h = canvasSize.h) => {
      const minDim = Math.min(w, h);
      const pxPerDeg = (minDim / geoSpan.degPerCanvasMin) * zoom;
      const cosLat = Math.cos((geoSpan.centerLat * Math.PI) / 180);
      const lng = geoSpan.centerLng + (x - w * 0.5 - pan.x) / (pxPerDeg * cosLat);
      const lat = geoSpan.centerLat - (y - h * 0.5 - pan.y) / pxPerDeg;
      return { lat, lng };
    },
    [canvasSize.w, canvasSize.h, geoSpan, zoom, pan]
  );

  // 3D Isometric Relief projection helpers (normalized u,v in [-1, 1] -> screen x,y)
  const latLngToIso = useCallback(
    (lat: number, lng: number, elevPx = 0, w = canvasSize.w, h = canvasSize.h) => {
      const halfSpan = geoSpan.degPerCanvasMin * 0.56;
      const cosLat = Math.cos((geoSpan.centerLat * Math.PI) / 180);
      const u = ((lng - geoSpan.centerLng) * cosLat) / halfSpan; // east-west [-1..1]
      const v = -(lat - geoSpan.centerLat) / halfSpan; // north-south [-1..1]
      const tileScale = Math.min(w, h) * 0.34 * zoom;
      const sx = w * 0.5 + pan.x + (u - v) * tileScale * 0.88;
      const sy = h * 0.54 + pan.y + (u + v) * tileScale * 0.44 - elevPx * zoom;
      return { x: sx, y: sy, u, v };
    },
    [canvasSize.w, canvasSize.h, geoSpan, zoom, pan]
  );

  const screenToLatLngIso = useCallback(
    (sx: number, sy: number, w = canvasSize.w, h = canvasSize.h) => {
      const halfSpan = geoSpan.degPerCanvasMin * 0.56;
      const cosLat = Math.cos((geoSpan.centerLat * Math.PI) / 180);
      const tileScale = Math.min(w, h) * 0.34 * zoom;
      const a = (sx - w * 0.5 - pan.x) / (tileScale * 0.88);
      const b = (sy - h * 0.54 - pan.y) / (tileScale * 0.44);
      const u = (a + b) * 0.5;
      const v = (b - a) * 0.5;
      const lng = geoSpan.centerLng + (u * halfSpan) / cosLat;
      const lat = geoSpan.centerLat - v * halfSpan;
      return { lat, lng };
    },
    [canvasSize.w, canvasSize.h, geoSpan, zoom, pan]
  );

  const clutterPixels = useMemo(() => generateAmbientClutterPixels(activeRegion), [activeRegion]);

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
      const found = filteredPoints.find((p) => p.id === selectedStationId);
      if (found) return found;
    }
    const pool = filteredPoints.length > 0 ? filteredPoints : activeRegion.points;
    return [...pool].sort((a, b) => a.velocityVerticalMmYr - b.velocityVerticalMmYr)[0];
  }, [activeRegion.points, filteredPoints, selectedStationId]);

  const eoLayers = REGION_INDIAN_EO_LAYERS[activeRegion.id];

  // Continuous geophysical field evaluator at any (lat, lng)
  const evaluateFieldAtLatLng = useCallback(
    (lat: number, lng: number, screenX = 0, screenY = 0): PixelProbe => {
      const dLat = lat - geoSpan.centerLat;
      const dLng = lng - geoSpan.centerLng;
      const lambdaMm = Math.max(30, activeMission.wavelengthCm * 10);

      let bowlVel = 0;
      let bowlCum = 0;
      let bowlEnv = 0;
      for (let i = 0; i < activeRegion.hotspots.length; i++) {
        const hs = activeRegion.hotspots[i];
        const rDeg = Math.max(0.006, (hs.radiusMeters / 111000) * 1.45);
        const dy = lat - hs.lat;
        const dx = lng - hs.lng;
        const g = Math.exp(-(dx * dx + dy * dy) / (2 * rDeg * rDeg));
        bowlEnv = Math.max(bowlEnv, g);
        bowlVel += hs.maxVelocityMmYr * g;
        bowlCum += hs.maxCumulativeMm * g;
      }

      let wSum = 0;
      let pVel = 0;
      let pCum = 0;
      let pCoh = 0;
      let pSig = 0;
      let minD2 = Infinity;
      const scaleD = geoSpan.degPerCanvasMin * 0.14;
      const eps2 = scaleD * scaleD * 0.25;

      for (let i = 0; i < activeRegion.points.length; i++) {
        const pt = activeRegion.points[i];
        const dy = lat - pt.lat;
        const dx = lng - pt.lng;
        const d2 = dx * dx + dy * dy;
        if (d2 < minD2) minD2 = d2;
        const w = 1 / (d2 + eps2);
        wSum += w;
        pVel += pt.velocityLosMmYr * w;
        pCum += pt.cumulativeLosMm * w;
        pCoh += pt.temporalCoherence * w;
        pSig += pt.velocityUncertaintyMmYr * w;
      }

      const idwVel = wSum > 0 ? pVel / wSum : 0;
      const idwCum = wSum > 0 ? pCum / wSum : 0;
      const idwCoh = wSum > 0 ? pCoh / wSum : 0.65;
      const idwSig = wSum > 0 ? pSig / wSum : 1.5;

      const stageNoiseFactor = [1.0, 0.72, 0.56, 0.32, 0.15, 0.0][mintpyStage] ?? 0;
      const atmWave =
        stageNoiseFactor > 0.2
          ? Math.sin(dLat * 75 + dLng * 55) * 9.5 * stageNoiseFactor +
            Math.cos(dLat * 45 - dLng * 82) * 5.2 * stageNoiseFactor
          : 0;
      const orbitalRamp =
        mintpyStage < 4 ? (dLat * 140 - dLng * 115) * (mintpyStage < 2 ? 0.55 : 0.35) : 0;
      const demRipple =
        mintpyStage < 5 ? Math.sin(dLat * 180) * Math.cos(dLng * 180) * 3.4 * (5 - mintpyStage) * 0.35 : 0;

      const velMmYr = Number(
        Math.max(-68, Math.min(24, bowlVel * 0.62 + idwVel * 0.58 + atmWave * 0.45 + orbitalRamp * 0.35)).toFixed(2)
      );
      const totalCum = bowlCum * 0.68 + idwCum * 0.52 + atmWave * 2.2 + orbitalRamp * 1.9 + demRipple;
      const phaseRad = -((4 * Math.PI) / lambdaMm) * totalCum;

      const proxUrban = Math.exp(-minD2 / (eps2 * 6.5));
      const vegWave =
        0.5 + 0.5 * Math.sin(lat * 210 + lng * 165) * Math.cos(lat * 140 - lng * 195);
      const coherence = Number(
        Math.max(
          0.18,
          Math.min(0.98, idwCoh * (0.48 + proxUrban * 0.56) - (1 - proxUrban) * vegWave * 0.34)
        ).toFixed(3)
      );

      const sigmaMmYr = Number(
        Math.max(0.7, idwSig * (1 + stageNoiseFactor * 1.6) * (1.35 - coherence * 0.45)).toFixed(2)
      );

      const speckle = (hash2d(Math.round(lat * 1400), Math.round(lng * 1400)) - 0.5) * 4.2;
      const backscatterDb = Number(
        Math.max(-22, Math.min(4, -15.5 + proxUrban * 14.5 + bowlEnv * 2.5 - (1 - coherence) * 5.5 + speckle)).toFixed(1)
      );

      return {
        lat,
        lng,
        velMmYr,
        sigmaMmYr,
        phaseRad: Number(phaseRad.toFixed(2)),
        coherence,
        backscatterDb,
        masked: coherence < coherenceMask,
        screenX,
        screenY,
      };
    },
    [activeRegion, activeMission.wavelengthCm, geoSpan, mintpyStage, coherenceMask]
  );

  // Full High-DPI HTML5 Canvas Render Pipeline (2D Swipe InSAR Mode + 3D Isometric Urban Subsidence Relief Mode)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { w, h } = canvasSize;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (viewMode === '2d') {
      // ==================== 2D HIGH-DPI SWIPE CURTAIN CANVAS ====================
      const scale = 4;
      const bw = Math.max(2, Math.ceil(w / scale));
      const bh = Math.max(2, Math.ceil(h / scale));
      const offscreen = document.createElement('canvas');
      offscreen.width = bw;
      offscreen.height = bh;
      const octx = offscreen.getContext('2d');
      if (!octx) return;

      const img = octx.createImageData(bw, bh);
      const data = img.data;
      const splitBufX = swipeEnabled ? Math.round((swipePct / 100) * bw) : bw + 1;

      for (let by = 0; by < bh; by++) {
        const sy = by * scale + scale * 0.5;
        for (let bx = 0; bx < bw; bx++) {
          const sx = bx * scale + scale * 0.5;
          const { lat, lng } = screenToLatLng2D(sx, sy, w, h);
          const field = evaluateFieldAtLatLng(lat, lng, sx, sy);
          const layerType = bx < splitBufX ? swipeLeftLayer : swipeRightLayer;

          let r = 7;
          let g = 13;
          let b = 24;

          const contourMod = Math.abs(Math.sin((lat * 260 + lng * 190) * Math.PI));
          const contourBoost = contourMod > 0.965 ? 16 : 0;

          if (layerType === 'sar_amplitude') {
            const normDb = Math.max(0, Math.min(1, (field.backscatterDb + 21) / 24));
            const speckle = (hash2d(bx * 1.3, by * 1.3) - 0.5) * 0.14;
            const lum = Math.max(0.05, Math.min(1, normDb + speckle));
            if (activeRegion.id === 'nagapattinam-brahmaputra-floodplain') {
              if (field.coherence > 0.85) {
                r = Math.round(45 + lum * 175);
                g = Math.round(28 + lum * 68);
                b = Math.round(52 + lum * 95);
              } else if (field.coherence > 0.55) {
                r = Math.round(18 + lum * 45);
                g = Math.round(48 + lum * 150);
                b = Math.round(42 + lum * 88);
              } else {
                r = Math.round(16 + lum * 36);
                g = Math.round(32 + lum * 82);
                b = Math.round(68 + lum * 155);
              }
            } else {
              r = Math.round(10 + lum * 155 + contourBoost * 0.4);
              g = Math.round(18 + lum * 172 + contourBoost * 0.7);
              b = Math.round(30 + lum * 192 + contourBoost);
            }
          } else if (layerType === 'wrapped_phase') {
            if (field.masked) {
              const hatch = (bx + by) % 2 === 0 ? 18 : 10;
              r = hatch;
              g = hatch + 6;
              b = hatch + 16;
            } else {
              const [pr, pg, pb] = wrappedPhaseRgb(field.phaseRad);
              const shade = 0.58 + Math.max(0, Math.min(0.42, (field.backscatterDb + 20) / 38));
              r = Math.round(pr * shade);
              g = Math.round(pg * shade);
              b = Math.round(pb * shade);
            }
          } else if (layerType === 'los_velocity') {
            if (field.masked) {
              const hatch = (bx + by) % 2 === 0 ? 16 : 9;
              r = hatch;
              g = hatch + 7;
              b = hatch + 16;
            } else {
              const [vr, vg, vb] = losVelocityRgb(field.velMmYr);
              const shade = 0.52 + Math.max(0, Math.min(0.48, (field.backscatterDb + 20) / 34));
              r = Math.round(vr * shade + contourBoost * 0.3);
              g = Math.round(vg * shade + contourBoost * 0.4);
              b = Math.round(vb * shade + contourBoost * 0.5);
            }
          } else {
            const [cr, cg, cb] = coherenceRgb(field.coherence);
            if (field.masked) {
              r = Math.round(cr * 0.35);
              g = Math.round(cg * 0.35);
              b = Math.round(cb * 0.45);
            } else {
              r = cr;
              g = cg;
              b = cb;
            }
          }

          const idx = (by * bw + bx) * 4;
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        }
      }

      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(offscreen, 0, 0, w, h);

      // Graticule
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.52)';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.lineWidth = 1;

      const topLeft = screenToLatLng2D(0, 0, w, h);
      const botRight = screenToLatLng2D(w, h, w, h);
      const degStep =
        geoSpan.degPerCanvasMin / zoom > 0.25
          ? 0.05
          : geoSpan.degPerCanvasMin / zoom > 0.08
            ? 0.02
            : 0.01;

      const startLat = Math.floor(botRight.lat / degStep) * degStep;
      for (let lat = startLat; lat <= topLeft.lat + degStep; lat += degStep) {
        const { y } = latLngToScreen2D(lat, geoSpan.centerLng, w, h);
        if (y < 20 || y > h - 20) continue;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
        ctx.fillText(`${lat.toFixed(2)}°N`, 8, y - 3);
      }

      const startLng = Math.floor(topLeft.lng / degStep) * degStep;
      for (let lng = startLng; lng <= botRight.lng + degStep; lng += degStep) {
        const { x } = latLngToScreen2D(geoSpan.centerLat, lng, w, h);
        if (x < 40 || x > w - 40) continue;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
        ctx.fillText(`${lng.toFixed(2)}°E`, x + 4, h - 8);
      }
      ctx.restore();

      // MOSDAC PWV Overlay Cells
      if (showMosdacPwv && eoLayers) {
        ctx.save();
        eoLayers.mosdacPwv.forEach((cell) => {
          const pt = latLngToScreen2D(cell.lat, cell.lng, w, h);
          const rPx = Math.max(24, (cell.radiusMeters / 111000) * pt.pxPerDeg);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, rPx, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(139, 92, 246, 0.16)';
          ctx.fill();
          ctx.setLineDash([6, 5]);
          ctx.strokeStyle = 'rgba(167, 139, 250, 0.85)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#DDD6FE';
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillText(
            `PWV ${cell.pwvMm.toFixed(1)}mm · ZWD ${cell.zenithWetDelayCm.toFixed(1)}cm`,
            pt.x - 62,
            pt.y - rPx + 14
          );
        });
        ctx.restore();
      }

      // Bhuvan / VEDAS / MIDAS Polygons & Polylines
      if (showBhuvanVedas && eoLayers) {
        ctx.save();
        eoLayers.polygons.forEach((poly) => {
          if (poly.coordinates.length < 3) return;
          ctx.beginPath();
          poly.coordinates.forEach(([lat, lng], idx) => {
            const p = latLngToScreen2D(lat, lng, w, h);
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.fillStyle = `${poly.fillColor}33`;
          ctx.fill();
          ctx.strokeStyle = poly.strokeColor;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          const cLat = poly.coordinates.reduce((a, c) => a + c[0], 0) / poly.coordinates.length;
          const cLng = poly.coordinates.reduce((a, c) => a + c[1], 0) / poly.coordinates.length;
          const cp = latLngToScreen2D(cLat, cLng, w, h);
          ctx.fillStyle = '#E2E8F0';
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillText(poly.name.split('—')[0].slice(0, 34), cp.x - 54, cp.y);
        });

        eoLayers.polylines.forEach((line) => {
          if (line.coordinates.length < 2) return;
          ctx.beginPath();
          line.coordinates.forEach(([lat, lng], idx) => {
            const p = latLngToScreen2D(lat, lng, w, h);
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.strokeStyle = line.color;
          ctx.lineWidth = 3;
          if (line.dashArray) ctx.setLineDash([8, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
        });
        ctx.restore();
      }

      // Hotspot Contours
      if (showHotspots) {
        ctx.save();
        filteredHotspots.forEach((hs) => {
          const p = latLngToScreen2D(hs.lat, hs.lng, w, h);
          const rPx = Math.max(18, (hs.radiusMeters / 111000) * p.pxPerDeg);
          const strokeColor =
            hs.infrastructureRisk === 'Critical'
              ? '#F43F5E'
              : hs.infrastructureRisk === 'Moderate'
                ? '#FACC15'
                : '#2DD4BF';
          ctx.beginPath();
          ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2);
          ctx.fillStyle = `${strokeColor}1A`;
          ctx.fill();
          ctx.setLineDash([7, 5]);
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.setLineDash([]);
        });
        ctx.restore();
      }

      // Clutter + Persistent Scatterer (PS) Markers
      if (showPoints) {
        ctx.save();
        visibleClutter.forEach((px) => {
          const p = latLngToScreen2D(px.lat, px.lng, w, h);
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3.8, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
          ctx.fill();
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = 1;
          ctx.stroke();
        });

        filteredPoints.forEach((pt) => {
          const p = latLngToScreen2D(pt.lat, pt.lng, w, h);
          const isRef = pt.id === activeRegion.referencePointId;
          const isSelected = activePoint?.id === pt.id;
          const fill = isRef ? '#2DD4BF' : interferometricColorHex(pt.velocityLosMmYr);

          if (isSelected) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(34, 211, 238, 0.18)';
            ctx.fill();
            ctx.strokeStyle = '#22D3EE';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(p.x, p.y, isSelected ? 7.5 : isRef ? 6.5 : 5.5, 0, Math.PI * 2);
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = isSelected ? '#FFFFFF' : '#050914';
          ctx.lineWidth = isSelected ? 2.4 : 1.5;
          ctx.stroke();

          if (isSelected || isRef || pt.infrastructureRisk === 'Critical') {
            ctx.fillStyle = isSelected ? '#FFFFFF' : '#CBD5E1';
            ctx.font = isSelected
              ? '700 10px "JetBrains Mono", monospace'
              : '500 9.5px "JetBrains Mono", monospace';
            ctx.fillText(`${pt.id} (${pt.velocityLosMmYr.toFixed(1)})`, p.x + 9, p.y + 3);
          }
        });
        ctx.restore();
      }

      if (clickedProbe) {
        const cp = latLngToScreen2D(clickedProbe.lat, clickedProbe.lng, w, h);
        ctx.save();
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cp.x - 11, cp.y);
        ctx.lineTo(cp.x + 11, cp.y);
        ctx.moveTo(cp.x, cp.y - 11);
        ctx.lineTo(cp.x, cp.y + 11);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // ==================== 3D ISOMETRIC URBAN SUBSIDENCE RELIEF MODE ====================
      const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      bgGrad.addColorStop(0, '#0B162B');
      bgGrad.addColorStop(1, '#040812');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const N = 26;
      const halfSpan = geoSpan.degPerCanvasMin * 0.56;
      const cosLat = Math.cos((geoSpan.centerLat * Math.PI) / 180);

      // Build isometric terrain grid vertices
      const grid: Array<
        Array<{ x: number; y: number; field: PixelProbe; elevPx: number }>
      > = [];

      for (let iy = 0; iy <= N; iy++) {
        const row: Array<{ x: number; y: number; field: PixelProbe; elevPx: number }> = [];
        const v = -1 + (2 * iy) / N;
        const lat = geoSpan.centerLat - v * halfSpan;
        for (let ix = 0; ix <= N; ix++) {
          const u = -1 + (2 * ix) / N;
          const lng = geoSpan.centerLng + (u * halfSpan) / cosLat;
          const field = evaluateFieldAtLatLng(lat, lng);
          // Subsidence creates depressed bowl relief; uplift raises gently
          const elevPx = field.velMmYr * 1.15 * isoExaggeration;
          const p = latLngToIso(lat, lng, elevPx, w, h);
          row.push({ x: p.x, y: p.y, field, elevPx });
        }
        grid.push(row);
      }

      // Draw shaded isometric base plinth skirt
      const skirtDepth = 36 * zoom;
      const cSW = grid[N][0];
      const cSE = grid[N][N];
      const cNE = grid[0][N];
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cSW.x, cSW.y);
      ctx.lineTo(cSE.x, cSE.y);
      ctx.lineTo(cSE.x, cSE.y + skirtDepth);
      ctx.lineTo(cSW.x, cSW.y + skirtDepth);
      ctx.closePath();
      ctx.fillStyle = '#091426';
      ctx.fill();
      ctx.strokeStyle = '#1E3352';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cSE.x, cSE.y);
      ctx.lineTo(cNE.x, cNE.y);
      ctx.lineTo(cNE.x, cNE.y + skirtDepth);
      ctx.lineTo(cSE.x, cSE.y + skirtDepth);
      ctx.closePath();
      ctx.fillStyle = '#070F1E';
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Draw isometric terrain relief quads back-to-front (painter's order)
      ctx.save();
      for (let iy = 0; iy < N; iy++) {
        for (let ix = 0; ix < N; ix++) {
          const p00 = grid[iy][ix];
          const p10 = grid[iy][ix + 1];
          const p11 = grid[iy + 1][ix + 1];
          const p01 = grid[iy + 1][ix];

          const avgVel = (p00.field.velMmYr + p10.field.velMmYr + p11.field.velMmYr + p01.field.velMmYr) * 0.25;
          const avgCoh = (p00.field.coherence + p10.field.coherence + p11.field.coherence + p01.field.coherence) * 0.25;
          const avgPhase = (p00.field.phaseRad + p10.field.phaseRad + p11.field.phaseRad + p01.field.phaseRad) * 0.25;
          const isMasked = avgCoh < coherenceMask;

          let rgb: [number, number, number];
          if (isMasked) {
            rgb = [14, 22, 36];
          } else if (swipeRightLayer === 'wrapped_phase') {
            rgb = wrappedPhaseRgb(avgPhase);
          } else if (swipeRightLayer === 'coherence') {
            rgb = coherenceRgb(avgCoh);
          } else {
            rgb = losVelocityRgb(avgVel);
          }

          // Directional hillshading based on local subsidence slope
          const slopeShade = Math.max(
            0.55,
            Math.min(1.22, 0.88 + (p10.elevPx - p01.elevPx) * 0.015)
          );
          const cr = Math.min(255, Math.round(rgb[0] * slopeShade));
          const cg = Math.min(255, Math.round(rgb[1] * slopeShade));
          const cb = Math.min(255, Math.round(rgb[2] * slopeShade));

          ctx.beginPath();
          ctx.moveTo(p00.x, p00.y);
          ctx.lineTo(p10.x, p10.y);
          ctx.lineTo(p11.x, p11.y);
          ctx.lineTo(p01.x, p01.y);
          ctx.closePath();
          ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
          ctx.fill();
          ctx.strokeStyle = isMasked ? 'rgba(30, 51, 82, 0.35)' : 'rgba(5, 9, 20, 0.28)';
          ctx.lineWidth = 0.7;
          ctx.stroke();

          // Extruded 3D Urban Building Prisms on high-coherence urban cells
          if (!isMasked && avgCoh >= 0.76 && (ix + iy) % 2 === 0 && hash2d(ix * 3.1, iy * 5.7) > 0.42) {
            const cx = (p00.x + p10.x + p11.x + p01.x) * 0.25;
            const cy = (p00.y + p10.y + p11.y + p01.y) * 0.25;
            const bw = 6.5 * zoom;
            const bh = (10 + hash2d(ix * 7.3, iy * 2.9) * 20) * zoom;
            // Left face
            ctx.beginPath();
            ctx.moveTo(cx - bw, cy);
            ctx.lineTo(cx, cy + bw * 0.5);
            ctx.lineTo(cx, cy + bw * 0.5 - bh);
            ctx.lineTo(cx - bw, cy - bh);
            ctx.closePath();
            ctx.fillStyle = `rgba(${Math.round(cr * 0.8)},${Math.round(cg * 0.8)},${Math.round(cb * 0.85)},0.82)`;
            ctx.fill();
            // Right face
            ctx.beginPath();
            ctx.moveTo(cx + bw, cy);
            ctx.lineTo(cx, cy + bw * 0.5);
            ctx.lineTo(cx, cy + bw * 0.5 - bh);
            ctx.lineTo(cx + bw, cy - bh);
            ctx.closePath();
            ctx.fillStyle = `rgba(${Math.round(cr * 0.55)},${Math.round(cg * 0.55)},${Math.round(cb * 0.65)},0.88)`;
            ctx.fill();
            // Roof
            ctx.beginPath();
            ctx.moveTo(cx, cy - bw * 0.5 - bh);
            ctx.lineTo(cx + bw, cy - bh);
            ctx.lineTo(cx, cy + bw * 0.5 - bh);
            ctx.lineTo(cx - bw, cy - bh);
            ctx.closePath();
            ctx.fillStyle = `rgba(${Math.min(255, cr + 35)},${Math.min(255, cg + 35)},${Math.min(255, cb + 35)},0.92)`;
            ctx.fill();
          }
        }
      }
      ctx.restore();

      // Bhuvan / VEDAS alignments draped onto 3D Isometric surface
      if (showBhuvanVedas && eoLayers) {
        ctx.save();
        eoLayers.polylines.forEach((line) => {
          if (line.coordinates.length < 2) return;
          ctx.beginPath();
          line.coordinates.forEach(([lat, lng], idx) => {
            const f = evaluateFieldAtLatLng(lat, lng);
            const p = latLngToIso(lat, lng, f.velMmYr * 1.15 * isoExaggeration + 3, w, h);
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.strokeStyle = line.color;
          ctx.lineWidth = 2.6;
          if (line.dashArray) ctx.setLineDash([7, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        });
        ctx.restore();
      }

      // Clickable 3D Elevated Persistent Scatterer (PS) Pins with vertical stalks
      if (showPoints) {
        ctx.save();
        filteredPoints.forEach((pt) => {
          const elevPx = pt.velocityLosMmYr * 1.15 * isoExaggeration;
          const base = latLngToIso(pt.lat, pt.lng, elevPx, w, h);
          const pinHeadY = base.y - 26 * zoom;
          const isRef = pt.id === activeRegion.referencePointId;
          const isSelected = activePoint?.id === pt.id;
          const fill = isRef ? '#2DD4BF' : interferometricColorHex(pt.velocityLosMmYr);

          // Ground anchor dot
          ctx.beginPath();
          ctx.arc(base.x, base.y, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();

          // Vertical pin stem
          ctx.beginPath();
          ctx.moveTo(base.x, base.y);
          ctx.lineTo(base.x, pinHeadY);
          ctx.strokeStyle = isSelected ? '#22D3EE' : 'rgba(226, 232, 240, 0.72)';
          ctx.lineWidth = isSelected ? 2.2 : 1.3;
          ctx.stroke();

          if (isSelected) {
            ctx.beginPath();
            ctx.arc(base.x, pinHeadY, 13, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
            ctx.fill();
            ctx.strokeStyle = '#22D3EE';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }

          // Pin head
          ctx.beginPath();
          ctx.arc(base.x, pinHeadY, isSelected ? 7 : 5.5, 0, Math.PI * 2);
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = isSelected ? '#FFFFFF' : '#050914';
          ctx.lineWidth = 1.8;
          ctx.stroke();

          if (isSelected || isRef || pt.infrastructureRisk === 'Critical') {
            ctx.fillStyle = isSelected ? '#FFFFFF' : '#E2E8F0';
            ctx.font = isSelected
              ? '700 10px "JetBrains Mono", monospace'
              : '500 9.5px "JetBrains Mono", monospace';
            ctx.fillText(`${pt.id} (${pt.velocityLosMmYr.toFixed(1)})`, base.x + 9, pinHeadY + 3);
          }
        });
        ctx.restore();
      }
    }

    // ==================== LIVE HOVER COORDINATE / VELOCITY CROSSHAIR (BOTH 2D & 3D ISO) ====================
    if (hoverProbe && hoverProbe.screenX > 12 && hoverProbe.screenY > 12) {
      const { screenX: hx, screenY: hy } = hoverProbe;
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(hx, 0);
      ctx.lineTo(hx, h);
      ctx.moveTo(0, hy);
      ctx.lineTo(w, hy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(hx, hy, 5, 0, Math.PI * 2);
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Compact floating HUD label anchored near cursor without clipping edges
      const line1 = `${hoverProbe.lat.toFixed(4)}°N, ${hoverProbe.lng.toFixed(4)}°E`;
      const line2 = hoverProbe.masked
        ? `MASKED · γ=${hoverProbe.coherence.toFixed(2)} (< ${coherenceMask.toFixed(2)})`
        : `${hoverProbe.velMmYr.toFixed(1)} ±${hoverProbe.sigmaMmYr.toFixed(1)} mm/yr · γ=${hoverProbe.coherence.toFixed(2)}`;
      const boxW = 212;
      const boxH = 38;
      const bx = hx + 16 + boxW > w - 12 ? hx - boxW - 14 : hx + 14;
      const by = hy - boxH - 12 < 12 ? hy + 14 : hy - boxH - 12;

      ctx.fillStyle = 'rgba(5, 9, 20, 0.92)';
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText(line1, bx + 8, by + 14);
      ctx.fillStyle = hoverProbe.masked ? '#F59E0B' : '#22D3EE';
      ctx.fillText(line2, bx + 8, by + 29);
      ctx.restore();
    }
  }, [
    viewMode,
    canvasSize,
    swipeEnabled,
    swipeLeftLayer,
    swipeRightLayer,
    swipePct,
    screenToLatLng2D,
    latLngToScreen2D,
    latLngToIso,
    evaluateFieldAtLatLng,
    geoSpan,
    zoom,
    isoExaggeration,
    showMosdacPwv,
    showBhuvanVedas,
    eoLayers,
    showHotspots,
    filteredHotspots,
    showPoints,
    visibleClutter,
    filteredPoints,
    activeRegion.id,
    activeRegion.referencePointId,
    activePoint?.id,
    clickedProbe,
    hoverProbe,
    coherenceMask,
  ]);

  // Global pointer listeners for drag swipe & canvas pan
  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      if (isDraggingSwipeRef.current && viewportRef.current) {
        const rect = viewportRef.current.getBoundingClientRect();
        const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
        setSwipePct(Math.max(6, Math.min(94, Number(pct.toFixed(1)))));
        return;
      }
      if (isPanningRef.current) {
        const dx = e.clientX - pointerStartRef.current.x;
        const dy = e.clientY - pointerStartRef.current.y;
        setPan({
          x: pointerStartRef.current.panX + dx,
          y: pointerStartRef.current.panY + dy,
        });
      }
    };
    const handleUp = () => {
      isDraggingSwipeRef.current = false;
      isPanningRef.current = false;
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isPanningRef.current = true;
    pointerStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDraggingSwipeRef.current || isPanningRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const { lat, lng } =
      viewMode === '2d' ? screenToLatLng2D(x, y) : screenToLatLngIso(x, y);
    setHoverProbe(evaluateFieldAtLatLng(lat, lng, x, y));
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const moved = Math.hypot(
      e.clientX - pointerStartRef.current.x,
      e.clientY - pointerStartRef.current.y
    );
    if (moved > 6) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    // Hit-test Persistent Scatterer (PS) pins in BOTH 2D and 3D Isometric modes
    let nearestPt: ObservationPoint | null = null;
    let bestDist = 22;
    filteredPoints.forEach((pt) => {
      const p =
        viewMode === '2d'
          ? latLngToScreen2D(pt.lat, pt.lng)
          : (() => {
              const b = latLngToIso(pt.lat, pt.lng, pt.velocityLosMmYr * 1.15 * isoExaggeration);
              return { x: b.x, y: b.y - 26 * zoom };
            })();
      const d = Math.hypot(p.x - clickX, p.y - clickY);
      if (d < bestDist) {
        bestDist = d;
        nearestPt = pt;
      }
    });

    if (nearestPt) {
      setClickedProbe(null);
      setDockExpanded(true);
      onSelectStation((nearestPt as ObservationPoint).id);
      return;
    }

    const { lat, lng } =
      viewMode === '2d' ? screenToLatLng2D(clickX, clickY) : screenToLatLngIso(clickX, clickY);
    const probe = evaluateFieldAtLatLng(lat, lng, clickX, clickY);
    setClickedProbe(probe);
    setDockExpanded(true);
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.14 : 0.88;
    setZoom((z) => Number(Math.max(0.65, Math.min(4.8, z * factor)).toFixed(2)));
  };

  // Synced Chart 1: LOS Displacement Time-Series
  const losChartData = useMemo(() => {
    if (!activePoint) return [];
    return activePoint.timeSeries.map((ep) => ({
      date: ep.date.slice(0, 7),
      losMm: ep.losMm,
      rawUnwrappedMm: ep.rawUnwrappedMm,
      linearTrendLosMm: ep.linearTrendLosMm,
    }));
  }, [activePoint]);

  // Synced Chart 2: Per-Acquisition Residual Phase RMS vs. 3 x MAD (updates live per MintPy stage!)
  const residualRmsData = useMemo(
    () => computeResidualPhaseRmsByEpoch(baseRegion, mintpyStage),
    [baseRegion, mintpyStage]
  );

  // Synced Chart 3: Inverse-Velocity (1/v -> 0) Slope-Failure Predictor
  const activeWard = useMemo(() => {
    return (
      INVERSE_VELOCITY_WARDS.find((w) => w.regionId === activeRegion.id) ??
      INVERSE_VELOCITY_WARDS[0]
    );
  }, [activeRegion.id]);

  const invVelAnalysis = useMemo(() => {
    const base = computeInverseVelocityAnalysis(activeWard);
    if (mintpyStage === 5) return base;
    const jitterScale = (5 - mintpyStage) * 0.22;
    return {
      ...base,
      samples: base.samples.map((s, idx) => ({
        ...s,
        inverseVelocityDaysPerMm:
          s.inverseVelocityDaysPerMm !== null
            ? Number(
                Math.max(
                  0.35,
                  s.inverseVelocityDaysPerMm + Math.sin(idx * 2.1 + mintpyStage) * jitterScale
                ).toFixed(2)
              )
            : null,
      })),
    };
  }, [activeWard, mintpyStage]);

  // Synced Chart 4: GNSS CORS Cross-Validation RMSE
  const gnssStats = useMemo(() => {
    if (!activePoint) return null;
    return computeGnssValidationStats(activePoint, activeMission, mintpyStage);
  }, [activePoint, activeMission, mintpyStage]);

  const activeStageDef = MINTPY_CORRECTION_STAGES[mintpyStage];
  const eos05Trigger =
    EOS05_TRIGGER_SUMMARIES[activeRegion.id] ?? EOS05_TRIGGER_SUMMARIES['bengaluru-metro-aquifer'];

  return (
    <div className="relative h-[calc(100vh-5.2rem)] min-h-[680px] w-full overflow-hidden rounded-xl border border-[#1B2E4B] bg-[#050914]">
      {/* 100% Native High-DPI HTML5 Geospatial InSAR & 3D Isometric Canvas */}
      <div ref={viewportRef} className="relative h-full w-full select-none">
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerLeave={() => setHoverProbe(null)}
          onPointerUp={handleCanvasPointerUp}
          onWheel={handleCanvasWheel}
          className="h-full w-full cursor-crosshair block"
        />

        {/* Draggable Vertical Before/After Swipe Curtain Divider (2D Mode) */}
        {swipeEnabled && viewMode === '2d' && (
          <div
            style={{ left: `${swipePct}%` }}
            onPointerDown={(e) => {
              e.stopPropagation();
              isDraggingSwipeRef.current = true;
            }}
            className="pointer-events-auto absolute inset-y-0 z-[350] -ml-[1px] w-[2px] bg-cyan-300 shadow-[0_0_18px_rgba(34,211,238,0.85)] cursor-ew-resize"
          >
            <div className="pointer-events-none absolute top-36 right-3 whitespace-nowrap rounded-md border border-cyan-400/50 bg-[#050914]/92 px-2 py-1 font-mono text-[10px] font-semibold text-cyan-200">
              ◄ {SWIPE_LAYER_LABELS[swipeLeftLayer]}
            </div>
            <div className="pointer-events-none absolute top-36 left-3 whitespace-nowrap rounded-md border border-amber-400/50 bg-[#050914]/92 px-2 py-1 font-mono text-[10px] font-semibold text-amber-200">
              {SWIPE_LAYER_LABELS[swipeRightLayer]} ►
            </div>

            <button
              type="button"
              aria-label="Drag vertical Before/After Swipe Curtain divider"
              onPointerDown={(e) => {
                e.stopPropagation();
                isDraggingSwipeRef.current = true;
              }}
              className="absolute top-1/2 left-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-cyan-300 bg-[#050914]/96 text-cyan-200 shadow-[0_0_24px_rgba(34,211,238,0.55)] hover:bg-cyan-400 hover:text-slate-950 transition-colors cursor-ew-resize"
            >
              <GripVertical className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* TOP-LEFT FLOATING HUD: 4 Indian Study Sites + Fleet + Swipe/Coherence + MintPy Stepper */}
      <div className="pointer-events-auto absolute top-3 left-3 z-[400] flex max-w-[calc(100%-25rem)] flex-col gap-1.5">
        {/* Row 1: 4 Indian Study Corridors + Indian EO Fleet Quick Switcher */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#22385A] bg-[#050914]/92 p-1.5 shadow-xl">
          {SITE_PRESETS.map((preset) => {
            const isSelected = activeRegion.id === preset.regionId;
            return (
              <button
                key={preset.regionId}
                type="button"
                onClick={() => onSelectRegion(preset.regionId)}
                className={`rounded-lg px-2.5 py-1 text-left transition-colors cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/65'
                    : 'border border-transparent text-slate-300 hover:bg-[#0E1A30] hover:text-white'
                }`}
              >
                <div className="font-display text-[11px] font-semibold leading-tight">
                  {preset.label}
                </div>
                <div className="font-mono text-[9px] text-slate-400 leading-tight">{preset.tag}</div>
              </button>
            );
          })}

          {regions.length > 4 && (
            <select
              aria-label="Additional study datasets"
              value={activeRegion.id}
              onChange={(e) => onSelectRegion(e.target.value)}
              className="rounded-lg border border-[#22385A] bg-[#070E1C] px-2 py-1 font-mono text-[10px] text-slate-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.city} ({PROVENANCE_LABELS[r.provenance].short})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Row 2: Multi-Sensor Indian Fleet + Swipe Curtain + Coherence Slider + Overlays */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#1E3352] bg-[#050914]/92 px-2.5 py-1.5 text-[10.5px] shadow-lg">
          <div className="inline-flex items-center gap-1">
            <Satellite className="h-3 w-3 text-cyan-400 shrink-0" />
            <select
              aria-label="Switch Indian EO satellite sensor"
              value={activeMission.id}
              onChange={(e) => onSelectMission(e.target.value as SensorMissionId)}
              className="rounded-md border border-cyan-500/40 bg-[#0A1527] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {SENSOR_MISSION_PRESETS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.shortName} ({m.band})
                </option>
              ))}
            </select>
          </div>

          <span className="text-slate-600">·</span>

          {viewMode === '2d' ? (
            <>
              <button
                type="button"
                onClick={() => setSwipeEnabled((s) => !s)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  swipeEnabled
                    ? 'bg-cyan-400 text-slate-950'
                    : 'border border-[#243B5E] bg-[#0B1629] text-cyan-200 hover:border-cyan-400'
                }`}
              >
                <Columns2 className="h-3 w-3" />
                Swipe {swipeEnabled ? 'ON' : 'OFF'}
              </button>

              <select
                aria-label="Swipe left layer"
                value={swipeLeftLayer}
                onChange={(e) => setSwipeLeftLayer(e.target.value as SwipeLayerType)}
                className="rounded-md border border-[#264066] bg-[#0B1629] px-1.5 py-0.5 font-mono text-[10px] text-cyan-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
              >
                {(Object.keys(SWIPE_LAYER_LABELS) as SwipeLayerType[]).map((k) => (
                  <option key={k} value={k}>
                    L: {SWIPE_LAYER_LABELS[k]}
                  </option>
                ))}
              </select>

              {swipeEnabled && (
                <select
                  aria-label="Swipe right layer"
                  value={swipeRightLayer}
                  onChange={(e) => setSwipeRightLayer(e.target.value as SwipeLayerType)}
                  className="rounded-md border border-[#264066] bg-[#0B1629] px-1.5 py-0.5 font-mono text-[10px] text-amber-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
                >
                  {(Object.keys(SWIPE_LAYER_LABELS) as SwipeLayerType[]).map((k) => (
                    <option key={k} value={k}>
                      R: {SWIPE_LAYER_LABELS[k]}
                    </option>
                  ))}
                </select>
              )}
            </>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <span className="font-mono text-[10px] text-cyan-300">Relief Depth:</span>
              <input
                type="range"
                aria-label="3D Isometric subsidence relief exaggeration"
                min={0.6}
                max={2.6}
                step={0.1}
                value={isoExaggeration}
                onChange={(e) => setIsoExaggeration(Number(e.target.value))}
                className="w-16 accent-cyan-400 cursor-pointer"
              />
              <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                {isoExaggeration.toFixed(1)}×
              </span>
            </div>
          )}

          <span className="text-slate-600">·</span>

          {/* Live Temporal Coherence Slider */}
          <div className="inline-flex items-center gap-1">
            <Sliders className="h-3 w-3 text-emerald-400 shrink-0" />
            <span className="font-mono text-[10px] text-emerald-300 tabular-nums whitespace-nowrap">
              γ ≥ {coherenceMask.toFixed(2)}
            </span>
            <input
              type="range"
              aria-label="Live Temporal Coherence Mask Threshold"
              min={0.2}
              max={0.95}
              step={0.01}
              value={coherenceMask}
              onChange={(e) => onChangeCoherenceMask(Number(e.target.value))}
              className="w-16 accent-emerald-400 cursor-pointer"
            />
          </div>

          <span className="text-slate-600">·</span>

          <div className="inline-flex items-center gap-1">
            <Filter className="h-3 w-3 text-amber-300 shrink-0" />
            <select
              aria-label="Filter infrastructure risk class"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as RiskFilterOption)}
              className="rounded-md border border-[#264066] bg-[#0B1629] px-1.5 py-0.5 font-mono text-[10px] text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              <option value="All">All Risk</option>
              <option value="Critical">Critical</option>
              <option value="Moderate">Moderate</option>
              <option value="Stable">Stable</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleBhuvanVedas}
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium transition-colors cursor-pointer whitespace-nowrap ${
              showBhuvanVedas
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Waves className="h-3 w-3" />
            Bhuvan
          </button>

          <button
            type="button"
            onClick={onToggleMosdacPwv}
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium transition-colors cursor-pointer whitespace-nowrap ${
              showMosdacPwv
                ? 'bg-violet-500/20 text-violet-200 border border-violet-400/45'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <CloudRain className="h-3 w-3" />
            MOSDAC
          </button>

          <button
            type="button"
            onClick={() => setShowHotspots((v) => !v)}
            className={`rounded-md px-1.5 py-0.5 font-medium cursor-pointer ${
              showHotspots ? 'text-cyan-200 bg-cyan-500/15' : 'text-slate-400'
            }`}
          >
            Bowls
          </button>
          <button
            type="button"
            onClick={() => setShowPoints((v) => !v)}
            className={`rounded-md px-1.5 py-0.5 font-medium cursor-pointer ${
              showPoints ? 'text-cyan-200 bg-cyan-500/15' : 'text-slate-400'
            }`}
          >
            PS ({filteredPoints.length})
          </button>
        </div>

        {/* Row 3: Clickable 6-Stage MintPy (smallbaselineApp.py) Correction Stepper */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#1E3352] bg-[#050914]/92 px-2.5 py-1.5 shadow-lg">
          <span className="font-mono text-[10px] font-semibold text-cyan-400 mr-1 whitespace-nowrap">
            MintPy:
          </span>
          {MINTPY_CORRECTION_STAGES.map((st) => {
            const isActive = mintpyStage === st.index;
            const isPassed = mintpyStage > st.index;
            return (
              <button
                key={st.index}
                type="button"
                onClick={() => onChangeMintPyStage(st.index)}
                title={`${st.label} — ${st.cliCommand}`}
                className={`rounded-md px-2 py-0.5 font-mono text-[10px] transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-cyan-400 text-slate-950 font-bold'
                    : isPassed
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                      : 'bg-[#0A1324] text-slate-400 border border-[#192A44] hover:text-slate-200'
                }`}
              >
                {st.index + 1}. {st.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* TOP-RIGHT FLOATING ACTION HUD: 2D / 3D Isometric Toggle + ISRO EO Hub + V&V Suite + AI Analyst + Zoom */}
      <div className="pointer-events-auto absolute top-3 right-3 z-[400] flex flex-col items-end gap-2">
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === '2d' ? 'iso3d' : '2d'))}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'iso3d'
                ? 'border-cyan-300 bg-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.4)]'
                : 'border-cyan-400/55 bg-[#050914]/92 text-cyan-200 hover:bg-cyan-500/18'
            }`}
          >
            <Box className="h-3.5 w-3.5" />
            {viewMode === 'iso3d' ? 'Exit 3D Relief' : '3D Isometric'}
          </button>

          <button
            type="button"
            onClick={onOpenEoDrawer}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/50 bg-[#050914]/92 px-3 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/18 cursor-pointer whitespace-nowrap"
          >
            <Database className="h-3.5 w-3.5 text-violet-300" />
            ISRO EO Hub
          </button>

          <button
            type="button"
            onClick={onOpenVvDrawer}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-[#050914]/92 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/18 cursor-pointer whitespace-nowrap"
          >
            <FlaskConical className="h-3.5 w-3.5 text-emerald-400" />
            Run SAR V&amp;V Suite
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenAiDrawer(
                activePoint ? `${activePoint.id} — ${activePoint.name}` : activeRegion.name,
                activePoint?.id
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Analyst
          </button>
        </div>

        {/* Zoom & Pan Reset Controls */}
        <div className="flex flex-col overflow-hidden rounded-lg border border-[#22385A] bg-[#050914]/92 shadow-lg">
          <button
            type="button"
            onClick={() => setZoom((z) => Number(Math.min(4.8, z * 1.25).toFixed(2)))}
            aria-label="Zoom in InSAR canvas"
            className="p-2 text-slate-300 hover:bg-[#11203A] hover:text-cyan-300 cursor-pointer border-b border-[#182944]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Number(Math.max(0.65, z * 0.8).toFixed(2)))}
            aria-label="Zoom out InSAR canvas"
            className="p-2 text-slate-300 hover:bg-[#11203A] hover:text-cyan-300 cursor-pointer border-b border-[#182944]"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1.0);
              setPan({ x: 0, y: 0 });
            }}
            aria-label="Recenter study site"
            title="Recenter study site"
            className="p-2 text-slate-300 hover:bg-[#11203A] hover:text-cyan-300 cursor-pointer"
          >
            <Navigation className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* BOTTOM-LEFT FLOATING HUD: EOS-05 Rapid Trigger + SAC MIDAS C3/T3 & M-Delta + Scale + Crosshair Telemetry */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[400] flex max-w-[395px] flex-col gap-2">
        {activeMission.id === 'eos05-geo' && (
          <div className="pointer-events-auto rounded-xl border border-amber-400/55 bg-[#050914]/94 p-3 shadow-xl space-y-1">
            <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
              <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                EOS-05 (GEO SEPT 2026) · {eos05Trigger.status}
              </span>
              <span className="text-slate-400 shrink-0">{eos05Trigger.cadence}</span>
            </div>
            <p className="text-[10.5px] leading-snug text-slate-300">{eos05Trigger.detail}</p>
          </div>
        )}

        {eoLayers?.mDeltaProfile && (
          <div className="pointer-events-auto rounded-xl border border-pink-400/45 bg-[#050914]/94 p-3 shadow-xl space-y-1.5">
            <div className="font-mono text-[10px] font-semibold text-pink-300">
              {eoLayers.mDeltaProfile.productCode}
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-sm bg-[#0F1B30]">
              <div
                style={{ width: `${eoLayers.mDeltaProfile.evenBouncePct}%` }}
                className="bg-rose-500"
                title="Even / Double Bounce (Urban)"
              />
              <div
                style={{ width: `${eoLayers.mDeltaProfile.volumeBouncePct}%` }}
                className="bg-emerald-400"
                title="Volume Bounce (Canopy/Floodplain)"
              />
              <div
                style={{ width: `${eoLayers.mDeltaProfile.oddBouncePct}%` }}
                className="bg-sky-400"
                title="Odd / Surface Bounce (Water/Paddy)"
              />
            </div>
            <div className="flex justify-between font-mono text-[9.5px] tabular-nums">
              <span className="text-rose-300">Double {eoLayers.mDeltaProfile.evenBouncePct}%</span>
              <span className="text-emerald-300">Volume {eoLayers.mDeltaProfile.volumeBouncePct}%</span>
              <span className="text-sky-300">Odd {eoLayers.mDeltaProfile.oddBouncePct}%</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1 border-t border-[#182944] pt-1 font-mono text-[9.5px] text-slate-300 tabular-nums">
              <span>
                T11:{eoLayers.mDeltaProfile.c3T3Matrix.t11Db}dB · T22:{eoLayers.mDeltaProfile.c3T3Matrix.t22Db}dB · T33:{eoLayers.mDeltaProfile.c3T3Matrix.t33Db}dB
              </span>
              <span className="text-cyan-300">
                H={eoLayers.mDeltaProfile.c3T3Matrix.entropyH} · ᾱ={eoLayers.mDeltaProfile.c3T3Matrix.meanAlphaDeg}°
              </span>
            </div>
          </div>
        )}

        <div className="pointer-events-auto rounded-xl border border-[#22385A] bg-[#050914]/94 p-3 shadow-xl">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-slate-300">
            <span className="font-semibold text-slate-100">
              {viewMode === 'iso3d' ? '3D Isometric Relief & Velocity Scale' : 'LOS Velocity & Phase Fringe Scale'}
            </span>
            <span className="text-cyan-300">
              {activeMission.shortName} · {zoom.toFixed(1)}×
            </span>
          </div>

          <div
            className="h-2.5 w-full rounded-sm border border-[#1E3352]"
            style={{
              background:
                'linear-gradient(90deg, #E11D48 0%, #F97316 26%, #FACC15 52%, #2DD4BF 76%, #38BDF8 89%, #6366F1 100%)',
            }}
          />

          <div className="mt-1 flex justify-between font-mono text-[10px] tabular-nums text-slate-300">
            <span className="text-rose-400">-55</span>
            <span>-35</span>
            <span>-15</span>
            <span className="text-teal-300">0</span>
            <span className="text-indigo-300">+15 mm/yr</span>
          </div>

          <div className="mt-2 border-t border-[#182944] pt-1.5 font-mono text-[10px] text-slate-300 tabular-nums">
            {hoverProbe ? (
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span>
                  {hoverProbe.lat.toFixed(4)}°N, {hoverProbe.lng.toFixed(4)}°E
                </span>
                <span className="text-cyan-300">
                  {hoverProbe.masked
                    ? `MASKED · γ=${hoverProbe.coherence.toFixed(2)}`
                    : `${hoverProbe.velMmYr.toFixed(1)} ±${hoverProbe.sigmaMmYr.toFixed(1)} mm/yr · γ=${hoverProbe.coherence.toFixed(2)}`}
                </span>
              </div>
            ) : (
              <div>
                Drag to pan · Scroll to zoom · Hover for crosshair · {maskedOutCount} masked
              </div>
            )}
          </div>
        </div>
      </div>

      {/* BOTTOM-RIGHT LIVE GEOPHYSICAL ANALYTICS DOCK (LOS + RMS vs 3xMAD + 1/v + GNSS CORS) */}
      <div className="pointer-events-auto absolute bottom-3 right-3 z-[400] w-[460px] max-w-[calc(100%-1.5rem)] rounded-xl border border-[#22385A] bg-[#050914]/94 shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-[#182944] px-3.5 py-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[10.5px]">
              <span className="font-semibold text-cyan-300">
                {clickedProbe
                  ? `Pixel (${clickedProbe.lat.toFixed(3)}°N, ${clickedProbe.lng.toFixed(3)}°E)`
                  : `PS ${activePoint?.id ?? '—'}`}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-emerald-300 tabular-nums">
                RMS {residualRmsData.meanRmsMm.toFixed(1)}mm · CORS {gnssStats ? `${gnssStats.velocityRmseMmYr.toFixed(2)}` : '—'}
              </span>
            </div>
            <div className="truncate font-display text-xs font-semibold text-slate-100">
              {clickedProbe
                ? `${clickedProbe.velMmYr.toFixed(1)} ±${clickedProbe.sigmaMmYr.toFixed(1)} mm/yr · γ=${clickedProbe.coherence} · ${clickedProbe.backscatterDb} dB`
                : activePoint?.name ?? activeRegion.name}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activePoint && !clickedProbe && (
              <span
                className={`font-mono text-[11px] font-bold tabular-nums ${riskClassColor(
                  activePoint.infrastructureRisk
                )}`}
              >
                {activePoint.velocityLosMmYr.toFixed(1)} ±{activePoint.velocityUncertaintyMmYr.toFixed(1)}
              </span>
            )}
            <button
              type="button"
              onClick={() => setDockExpanded((v) => !v)}
              aria-label={dockExpanded ? 'Collapse analytics dock' : 'Expand analytics dock'}
              className="rounded-md border border-[#1E3352] bg-[#0B1629] p-1 text-slate-300 hover:border-cyan-400 cursor-pointer"
            >
              {dockExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {dockExpanded && activePoint && (
          <div className="p-3 space-y-2.5">
            {/* 4-Tab Live Synced SVG Chart Switcher */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="inline-flex rounded-lg border border-[#1C2F4C] bg-[#081121] p-0.5 font-mono text-[9.5px]">
                {(
                  [
                    { id: 'los', label: 'LOS Series' },
                    { id: 'rms_mad', label: 'RMS vs 3×MAD' },
                    { id: 'inv_vel', label: '1/v Failure' },
                    { id: 'gnss', label: 'GNSS CORS' },
                  ] as Array<{ id: DockChartTab; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDockTab(t.id)}
                    className={`rounded-md px-2 py-1 transition-colors cursor-pointer whitespace-nowrap ${
                      dockTab === t.id
                        ? 'bg-cyan-400/20 text-cyan-200 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[9.5px] text-slate-400 truncate">
                S{mintpyStage + 1}: {activeStageDef.shortLabel}
              </span>
            </div>

            {/* TAB 1: LOS Displacement Time-Series */}
            {dockTab === 'los' && (
              <div className="h-36 w-full rounded-lg border border-[#16253E] bg-[#040811] p-1.5">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={losChartData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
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
                        fontSize: '10.5px',
                        fontFamily: 'JetBrains Mono',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="rawUnwrappedMm"
                      name="Raw Before APS (mm)"
                      stroke="#F97316"
                      strokeDasharray="3 3"
                      strokeWidth={1.3}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="losMm"
                      name={`Stage ${mintpyStage + 1} LOS (mm)`}
                      stroke="#22D3EE"
                      strokeWidth={2.2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* TAB 2: Residual Phase RMS vs. 3 x MAD Outlier Threshold */}
            {dockTab === 'rms_mad' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                  <span className="text-cyan-300">
                    Mean RMS: {residualRmsData.meanRmsMm.toFixed(2)} mm · 3×MAD: {residualRmsData.threshold3MadMm.toFixed(2)} mm
                  </span>
                  <span className={residualRmsData.outlierCount > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                    Outliers: {residualRmsData.outlierCount} epochs
                  </span>
                </div>
                <div className="h-32 w-full rounded-lg border border-[#16253E] bg-[#040811] p-1.5">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={residualRmsData.epochs}
                      margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
                    >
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
                          fontSize: '10.5px',
                          fontFamily: 'JetBrains Mono',
                        }}
                      />
                      <ReferenceLine
                        y={residualRmsData.threshold3MadMm}
                        stroke="#F43F5E"
                        strokeDasharray="4 3"
                        label={{
                          value: '3×MAD',
                          position: 'insideTopRight',
                          fill: '#FB7185',
                          fontSize: 9,
                          fontFamily: 'JetBrains Mono',
                        }}
                      />
                      <Bar dataKey="rmsMm" name="Residual Phase RMS (mm)" radius={[2, 2, 0, 0]}>
                        {residualRmsData.epochs.map((ep, idx) => (
                          <Cell
                            key={`rms-${idx}`}
                            fill={ep.isOutlier ? '#F43F5E' : '#22D3EE'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* TAB 3: Inverse-Velocity (1/v -> 0) Slope-Failure Predictor */}
            {dockTab === 'inv_vel' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[10px] text-slate-300 tabular-nums">
                  <span className="truncate">{activeWard.name}</span>
                  <span className="text-amber-300 shrink-0">
                    {invVelAnalysis.daysToOnsetMin !== null
                      ? `Window: +${invVelAnalysis.daysToOnsetMin}–${invVelAnalysis.daysToOnsetMax}d (R²=${invVelAnalysis.regressionR2})`
                      : `R²=${invVelAnalysis.regressionR2}`}
                  </span>
                </div>
                <div className="h-32 w-full rounded-lg border border-[#16253E] bg-[#040811] p-1.5">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={invVelAnalysis.samples}
                      margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#15243A" />
                      <XAxis
                        dataKey="label"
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
                          fontSize: '10.5px',
                          fontFamily: 'JetBrains Mono',
                        }}
                      />
                      <ReferenceLine y={0} stroke="#F43F5E" strokeDasharray="3 3" />
                      <Line
                        type="monotone"
                        dataKey="inverseVelocityDaysPerMm"
                        name="Observed 1/v (d/mm)"
                        stroke="#22D3EE"
                        strokeWidth={2}
                        dot={{ r: 2 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="extrapolatedLine"
                        name="Fukuzono Fit (1/v → 0)"
                        stroke="#F43F5E"
                        strokeDasharray="4 4"
                        strokeWidth={1.6}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* TAB 4: GNSS CORS Cross-Validation RMSE */}
            {dockTab === 'gnss' && gnssStats && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
                  <span className="text-cyan-300">
                    RMSE: {gnssStats.velocityRmseMmYr.toFixed(2)} mm/yr · MAE: {gnssStats.displacementMaeMm.toFixed(2)} mm
                  </span>
                  <span className="text-emerald-300">
                    R²={gnssStats.rSquared.toFixed(3)} · APS -{gnssStats.apsVarianceReductionPct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-32 w-full rounded-lg border border-[#16253E] bg-[#040811] p-1.5">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={gnssStats.samples} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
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
                          fontSize: '10.5px',
                          fontFamily: 'JetBrains Mono',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="psInSARLosMm"
                        name="MintPy PS-InSAR (mm)"
                        stroke="#22D3EE"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="gnssCorsLosMm"
                        name="GNSS CORS Ref (mm)"
                        stroke="#F59E0B"
                        strokeDasharray="4 3"
                        strokeWidth={1.8}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Station Selector + Reference + Lab Actions */}
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Select Persistent Scatterer"
                value={activePoint.id}
                onChange={(e) => {
                  setClickedProbe(null);
                  onSelectStation(e.target.value);
                }}
                className="flex-1 truncate rounded-lg border border-[#22385A] bg-[#070E1C] px-2.5 py-1.5 font-mono text-[10.5px] text-slate-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
              >
                {(filteredPoints.length > 0 ? filteredPoints : activeRegion.points).map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.id} — {pt.name} ({pt.velocityLosMmYr.toFixed(1)} ±{pt.velocityUncertaintyMmYr.toFixed(1)} mm/yr · γ={pt.temporalCoherence.toFixed(2)})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => onSetReferencePoint(activePoint.id)}
                title="Lock as Bedrock Reference"
                className="inline-flex items-center gap-1 rounded-lg border border-[#22385A] bg-[#0B1629] px-2 py-1.5 font-mono text-[10.5px] text-emerald-300 hover:border-emerald-400 cursor-pointer whitespace-nowrap"
              >
                <Crosshair className="h-3 w-3" />
                Ref
              </button>

              <button
                type="button"
                onClick={onOpenLevel3Lab}
                title="Open Full IIRS-ISRO SAR Lab"
                className="inline-flex items-center gap-1 rounded-lg border border-[#22385A] bg-[#0B1629] px-2 py-1.5 font-mono text-[10.5px] text-cyan-200 hover:border-cyan-400 cursor-pointer whitespace-nowrap"
              >
                <Activity className="h-3 w-3" />
                Lab
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
