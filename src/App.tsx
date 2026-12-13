import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  Activity,
  Box,
  CalendarClock,
  Compass,
  Cpu,
  Database,
  FileText,
  FlaskConical,
  GitBranch,
  Globe,
  LayoutDashboard,
  Menu,
  Orbit,
  Satellite,
  Sparkles,
  X,
} from 'lucide-react';
import { BhoonidhiGranule } from './data/indianEoCatalog';
import {
  applyMissionGeometryToRegion,
  getMissionById,
  SENSOR_MISSION_PRESETS,
} from './data/missions';
import { INITIAL_REGIONS } from './data/regions';
import {
  AiHotspotAnalysisResult,
  MintPyBackendStatus,
  MintPyConfig,
  MintPyRunResult,
  MintPyStageIndex,
  ModuleId,
  PROVENANCE_LABELS,
  RegionDataset,
  SensorMissionId,
} from './types/insar';
import { applyMintPyStageToRegion } from './utils/iirsLevel3Physics';
import { DashboardModule } from './components/modules/DashboardModule';
import { SatelliteMapModule } from './components/modules/SatelliteMapModule';
import { WorkflowModule } from './components/modules/WorkflowModule';
import { MintPyCenterModule } from './components/modules/MintPyCenterModule';
import { DeformationAnalysisModule } from './components/modules/DeformationAnalysisModule';
import { AiHotspotModule } from './components/modules/AiHotspotModule';
import { GeophysicalVvModule } from './components/modules/GeophysicalVvModule';
import { IirsLevel3LabModule } from './components/modules/IirsLevel3LabModule';
import { IndianEoHubModule } from './components/modules/IndianEoHubModule';
import { Urban3DModule } from './components/modules/Urban3DModule';
import { HistoricalComparisonModule } from './components/modules/HistoricalComparisonModule';
import { ReportGeneratorModule } from './components/modules/ReportGeneratorModule';
import { DatasetManagerModule } from './components/modules/DatasetManagerModule';
import { OrbitalSplashScreen } from './components/shared/OrbitalSplashScreen';
import { AiAnalystDrawer } from './components/shared/AiAnalystDrawer';
import { GeophysicalVvDrawer } from './components/shared/GeophysicalVvDrawer';
import { IndianEoDrawer } from './components/shared/IndianEoDrawer';

const STORAGE_KEY_UPLOADS = 'geoinsight_uploaded_datasets_v1';

const NAV_ITEMS: Array<{
  id: ModuleId;
  code: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'map', code: '01', label: 'Orbital Map Workbench', icon: Globe },
  { id: 'dashboard', code: '02', label: 'Mission Dashboard', icon: LayoutDashboard },
  { id: 'indian-eo', code: '03', label: 'ISRO Bhoonidhi & EO Hub', icon: Satellite },
  { id: 'iirs-level3', code: '04', label: 'IIRS-ISRO SAR Lab (L3)', icon: Compass },
  { id: 'geophysical-vv', code: '05', label: 'Geophysical V&V & Physics', icon: FlaskConical },
  { id: 'deformation', code: '06', label: 'Deformation Analysis', icon: Activity },
  { id: 'ai-hotspot', code: '07', label: 'ISRO/NDMA AI Briefing', icon: Sparkles },
  { id: 'mintpy', code: '08', label: 'MintPy Processing Center', icon: Cpu },
  { id: 'workflow', code: '09', label: 'InSAR Workflow', icon: GitBranch },
  { id: 'urban-3d', code: '10', label: '3D Extruded Mesh', icon: Box },
  { id: 'historical', code: '11', label: 'Historical Comparison', icon: CalendarClock },
  { id: 'reports', code: '12', label: 'Report Generation', icon: FileText },
  { id: 'datasets', code: '13', label: 'Dataset Management', icon: Database },
];

const DEFAULT_MINTPY_CONFIG: MintPyConfig = {
  troposphericMethod: 'pyaps_ERA5',
  inversionWeight: 'var',
  unwrapCorrection: 'bridging+phase_closure',
  coherenceThreshold: 0.7,
  deramp: 'linear',
  topographicResidual: true,
  processingMode: 'SBAS',
};

const DEFAULT_BACKEND_STATUS: MintPyBackendStatus = {
  connected: false,
  mintpyInstalled: false,
  mode: 'demonstration',
  backendUrl: null,
  engine: 'Demonstration Mode (Checking MintPy Backend...)',
  message:
    'Checking optional Python MintPy backend status. Built-in datasets are clearly labelled Demonstration Data.',
};

function normalizeUploadedRegion(raw: RegionDataset): RegionDataset {
  const normalizedPoints = (raw.points ?? []).map((pt) => {
    const absVel = Math.abs(pt.velocityVerticalMmYr ?? 0);
    const inferredRisk =
      pt.infrastructureRisk ??
      (absVel >= 30 ? 'Critical' : absVel >= 12 ? 'Moderate' : 'Stable');
    const ts = (pt.timeSeries ?? []).map((ep, idx) => ({
      ...ep,
      linearTrendLosMm: ep.linearTrendLosMm ?? ep.losMm,
      seasonalLosMm: ep.seasonalLosMm ?? 0,
      modelFitLosMm: ep.modelFitLosMm ?? ep.losMm,
      perpendicularBaselineM: ep.perpendicularBaselineM ?? Math.round(Math.sin(idx * 0.9) * 85),
    }));
    return {
      ...pt,
      velocityUncertaintyMmYr: pt.velocityUncertaintyMmYr ?? 1.4,
      elevationResidualM: pt.elevationResidualM ?? 0.6,
      infrastructureRisk: inferredRisk,
      infrastructureAsset: pt.infrastructureAsset ?? `${pt.district} Urban Infrastructure`,
      primaryMechanism: pt.primaryMechanism ?? 'Groundwater Extraction',
      timeSeries: ts,
    };
  });

  const normalizedHotspots = (raw.hotspots ?? []).map((hs) => ({
    ...hs,
    infrastructureRisk:
      hs.infrastructureRisk ??
      (Math.abs(hs.maxVelocityMmYr) >= 30
        ? 'Critical'
        : Math.abs(hs.maxVelocityMmYr) >= 12
          ? 'Moderate'
          : 'Stable'),
  }));

  const refSeries = normalizedPoints[0]?.timeSeries ?? [];
  const interferograms =
    Array.isArray(raw.interferograms) && raw.interferograms.length > 0
      ? raw.interferograms
      : refSeries.slice(0, -1).map((ep, idx) => {
          const nextEp = refSeries[idx + 1];
          const dDays = Math.max(
            12,
            Math.round(
              (new Date(nextEp.date).getTime() - new Date(ep.date).getTime()) /
                (1000 * 60 * 60 * 24)
            )
          );
          const meanCoh = Number(((ep.coherence + nextEp.coherence) / 2).toFixed(3));
          return {
            id: `IFG-${idx + 1}`,
            date1: ep.date,
            date2: nextEp.date,
            idx1: idx,
            idx2: idx + 1,
            bperp1M: ep.perpendicularBaselineM,
            bperp2M: nextEp.perpendicularBaselineM,
            deltaBperpM: Number(
              Math.abs(nextEp.perpendicularBaselineM - ep.perpendicularBaselineM).toFixed(1)
            ),
            temporalBaselineDays: dDays,
            meanCoherence: meanCoh,
            networkAccepted: meanCoh >= 0.55,
          };
        });

  return {
    ...raw,
    defaultMissionId: raw.defaultMissionId ?? 'eos04-c',
    points: normalizedPoints,
    hotspots: normalizedHotspots,
    interferograms,
  };
}

function loadPersistedUploads(): RegionDataset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_UPLOADS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeUploadedRegion) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [activeModule, setActiveModule] = useState<ModuleId>('map');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [vvDrawerOpen, setVvDrawerOpen] = useState(false);
  const [eoDrawerOpen, setEoDrawerOpen] = useState(false);

  const [regions, setRegions] = useState<RegionDataset[]>(() => [
    ...INITIAL_REGIONS,
    ...loadPersistedUploads(),
  ]);
  const [activeRegionId, setActiveRegionId] = useState<string>(INITIAL_REGIONS[0].id);
  const [activeMissionId, setActiveMissionId] = useState<SensorMissionId>(
    INITIAL_REGIONS[0].defaultMissionId
  );
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);
  const [selectedBriefingZone, setSelectedBriefingZone] = useState<string>('');
  const [coherenceMask, setCoherenceMask] = useState<number>(0.55);
  const [mintpyStage, setMintpyStage] = useState<MintPyStageIndex>(5);
  const [showMosdacPwv, setShowMosdacPwv] = useState<boolean>(false);
  const [showBhuvanVedas, setShowBhuvanVedas] = useState<boolean>(true);
  const [stagedGranuleId, setStagedGranuleId] = useState<string | null>('BHN-01');

  const [mintpyConfig, setMintpyConfig] = useState<MintPyConfig>(DEFAULT_MINTPY_CONFIG);
  const [backendStatus, setBackendStatus] = useState<MintPyBackendStatus>(DEFAULT_BACKEND_STATUS);
  const [lastMintPyRun, setLastMintPyRun] = useState<MintPyRunResult | null>(null);
  const [aiResultsByRegion, setAiResultsByRegion] = useState<
    Record<string, AiHotspotAnalysisResult>
  >({});

  const rawActiveRegion = useMemo(
    () => regions.find((r) => r.id === activeRegionId) ?? regions[0],
    [regions, activeRegionId]
  );

  const activeMission = useMemo(() => getMissionById(activeMissionId), [activeMissionId]);

  const missionProjectedRegion = useMemo(
    () => applyMissionGeometryToRegion(rawActiveRegion, activeMission),
    [rawActiveRegion, activeMission]
  );

  // Live MintPy stage-transformed region for Orbital Map & Deformation Time-Series
  const activeRegion = useMemo(
    () => applyMintPyStageToRegion(missionProjectedRegion, mintpyStage),
    [missionProjectedRegion, mintpyStage]
  );

  const refreshBackendStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/mintpy/status');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as MintPyBackendStatus;
      setBackendStatus(data);
    } catch {
      setBackendStatus({
        connected: false,
        mintpyInstalled: false,
        mode: 'demonstration',
        backendUrl: null,
        engine: 'Demonstration Mode (Backend Status Unavailable)',
        message:
          'Operating in clearly labelled Demonstration Mode. Connect /backend/mintpy_server.py to run live MintPy inversions.',
      });
    }
  }, []);

  useEffect(() => {
    refreshBackendStatus();
  }, [refreshBackendStatus]);

  const handleSelectRegion = useCallback(
    (regionId: string) => {
      setActiveRegionId(regionId);
      setSelectedStationId(null);
      setSelectedBriefingZone('');
      setLastMintPyRun(null);
      const target = regions.find((r) => r.id === regionId);
      if (target?.defaultMissionId) {
        setActiveMissionId(target.defaultMissionId);
      }
    },
    [regions]
  );

  const handleSelectMission = useCallback((missionId: SensorMissionId) => {
    setActiveMissionId(missionId);
  }, []);

  const handleStageGranule = useCallback(
    (granule: BhoonidhiGranule, jumpToMap = false) => {
      setStagedGranuleId(granule.id);
      setActiveRegionId(granule.regionId);
      setActiveMissionId(granule.missionId);
      setSelectedStationId(null);
      setSelectedBriefingZone('');
      if (jumpToMap) {
        setActiveModule('map');
      }
    },
    []
  );

  const handleSelectStation = useCallback((stationId: string, navigateTo?: ModuleId) => {
    setSelectedStationId(stationId);
    if (navigateTo) {
      setActiveModule(navigateTo);
    }
  }, []);

  const handleLaunchZoneBriefing = useCallback(
    (zoneName: string, stationId?: string, navigateTo: ModuleId = 'ai-hotspot') => {
      setSelectedBriefingZone(zoneName);
      if (stationId) {
        setSelectedStationId(stationId);
      }
      setActiveModule(navigateTo);
    },
    []
  );

  const handleOpenAiDrawer = useCallback((zoneName?: string, stationId?: string) => {
    if (zoneName) setSelectedBriefingZone(zoneName);
    if (stationId) setSelectedStationId(stationId);
    setVvDrawerOpen(false);
    setEoDrawerOpen(false);
    setAiDrawerOpen(true);
  }, []);

  const handleOpenVvDrawer = useCallback(() => {
    setAiDrawerOpen(false);
    setEoDrawerOpen(false);
    setVvDrawerOpen(true);
  }, []);

  const handleOpenEoDrawer = useCallback(() => {
    setAiDrawerOpen(false);
    setVvDrawerOpen(false);
    setEoDrawerOpen(true);
  }, []);

  const handleSetReferencePoint = useCallback(
    (stationId: string) => {
      setRegions((prev) =>
        prev.map((r) =>
          r.id === activeRegionId
            ? {
                ...r,
                referencePointId: stationId,
                points: r.points.map((pt) => ({
                  ...pt,
                  isReferencePoint: pt.id === stationId,
                })),
              }
            : r
        )
      );
    },
    [activeRegionId]
  );

  const handleUploadDataset = useCallback((dataset: RegionDataset) => {
    const normalized = normalizeUploadedRegion(dataset);
    setRegions((prev) => {
      const next = [...prev, normalized];
      const uploadsOnly = next.filter((item) => item.provenance === 'uploaded');
      try {
        localStorage.setItem(STORAGE_KEY_UPLOADS, JSON.stringify(uploadsOnly));
      } catch {
        // Ignore storage quota errors cleanly
      }
      return next;
    });
    setActiveRegionId(normalized.id);
    setActiveMissionId(normalized.defaultMissionId);
    setSelectedStationId(null);
    setSelectedBriefingZone('');
    setLastMintPyRun(null);
  }, []);

  const handleDeleteDataset = useCallback(
    (regionId: string) => {
      setRegions((prev) => {
        const next = prev.filter((r) => r.id !== regionId);
        const uploadsOnly = next.filter((item) => item.provenance === 'uploaded');
        try {
          localStorage.setItem(STORAGE_KEY_UPLOADS, JSON.stringify(uploadsOnly));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
      if (activeRegionId === regionId) {
        setActiveRegionId(INITIAL_REGIONS[0].id);
        setActiveMissionId(INITIAL_REGIONS[0].defaultMissionId);
        setSelectedStationId(null);
        setSelectedBriefingZone('');
      }
    },
    [activeRegionId]
  );

  const handleAiComplete = useCallback(
    (regionId: string, result: AiHotspotAnalysisResult) => {
      setAiResultsByRegion((prev) => ({ ...prev, [regionId]: result }));
    },
    []
  );

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeModule) ?? NAV_ITEMS[0];

  const handleNavClick = (id: ModuleId) => {
    setActiveModule(id);
    setMobileNavOpen(false);
  };

  const isMapFullBleed = activeModule === 'map';

  return (
    <div className="min-h-screen bg-[#060A12] text-slate-100 flex">
      {/* Cinematic Auto-Boot & Replayable Orbital SAR Splash Screen (Preserved) */}
      <AnimatePresence>
        {showSplash && (
          <OrbitalSplashScreen
            backendStatus={backendStatus}
            onEnterWorkbench={() => setShowSplash(false)}
          />
        )}
      </AnimatePresence>

      {/* Slide-Over ISRO / NDMA AI Deformation Analyst Drawer */}
      <AiAnalystDrawer
        isOpen={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        region={missionProjectedRegion}
        activeMission={activeMission}
        selectedZoneName={selectedBriefingZone}
        onSelectZoneName={setSelectedBriefingZone}
        cachedResult={aiResultsByRegion[activeRegion.id] ?? null}
        onAnalysisComplete={handleAiComplete}
        onOpenFullBriefing={setActiveModule}
      />

      {/* Slide-Over Geophysical V&V & SAR Physics Drawer */}
      <GeophysicalVvDrawer
        isOpen={vvDrawerOpen}
        onClose={() => setVvDrawerOpen(false)}
        region={missionProjectedRegion}
        activeMission={activeMission}
        selectedStationId={selectedStationId}
        coherenceMask={coherenceMask}
        mintpyStage={mintpyStage}
        onChangeCoherenceMask={setCoherenceMask}
        onSelectMission={handleSelectMission}
        onSelectRegion={handleSelectRegion}
        onSelectStation={handleSelectStation}
        onOpenFullTab={setActiveModule}
      />

      {/* Slide-Over ISRO EO & Bhoonidhi Portals Drawer */}
      <IndianEoDrawer
        isOpen={eoDrawerOpen}
        onClose={() => setEoDrawerOpen(false)}
        activeRegion={missionProjectedRegion}
        activeMission={activeMission}
        stagedGranuleId={stagedGranuleId}
        showMosdacPwv={showMosdacPwv}
        showBhuvanVedas={showBhuvanVedas}
        onToggleMosdacPwv={() => setShowMosdacPwv((v) => !v)}
        onToggleBhuvanVedas={() => setShowBhuvanVedas((v) => !v)}
        onStageGranule={handleStageGranule}
        onOpenFullHub={setActiveModule}
      />

      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#162338] bg-[#070D19] z-30">
        <button
          type="button"
          onClick={() => setShowSplash(true)}
          title="Replay Orbital SAR Mission Intro"
          className="flex h-16 w-full items-center gap-2.5 px-5 border-b border-[#162338] text-left transition-colors hover:bg-[#0D182C] cursor-pointer"
        >
          <Orbit className="h-5 w-5 text-cyan-400 shrink-0" />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold tracking-tight text-slate-50 whitespace-nowrap">
              GEOINSIGHT AI
            </div>
            <div className="font-mono text-[10px] text-cyan-400/90 whitespace-nowrap">
              EOS-04 · NISAR · Replay Intro
            </div>
          </div>
        </button>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Platform modules">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#12223B] text-cyan-200'
                    : 'text-slate-400 hover:bg-[#0D1729] hover:text-slate-200'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-cyan-400' : 'text-slate-500'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#162338] p-4 space-y-1.5 text-[11px]">
          <div className="font-mono text-slate-400">Active Provenance</div>
          <div
            className={`font-mono font-medium ${
              activeRegion.provenance === 'uploaded'
                ? 'text-cyan-400'
                : activeRegion.provenance === 'actual_satellite'
                  ? 'text-emerald-400'
                  : 'text-amber-300'
            }`}
          >
            {PROVENANCE_LABELS[activeRegion.provenance].label}
          </div>
          <div className="font-mono text-slate-500">
            {activeMission.shortName} · MintPy Stage {mintpyStage + 1}/6
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative flex w-72 max-w-[85vw] flex-col bg-[#070D19] border-r border-[#162338] z-10">
            <div className="flex h-16 items-center justify-between px-5 border-b border-[#162338]">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setShowSplash(true);
                }}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <Orbit className="h-5 w-5 text-cyan-400" />
                <span className="font-display text-sm font-bold text-slate-50">GEOINSIGHT AI</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-medium cursor-pointer ${
                      isActive
                        ? 'bg-[#12223B] text-cyan-200'
                        : 'text-slate-400 hover:bg-[#0D1729] hover:text-slate-200'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-cyan-400' : 'text-slate-500'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Workspace Column */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[#162338] bg-[#060A12]/95 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-md border border-[#1E2E48] p-1.5 text-slate-300 hover:border-cyan-400 cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowSplash(true)}
              title="Replay Orbital SAR Splash Screen"
              className="lg:hidden inline-flex items-center gap-1.5 font-display text-xs font-bold text-cyan-300 cursor-pointer whitespace-nowrap"
            >
              <Orbit className="h-4 w-4 text-cyan-400" />
              GEOINSIGHT
            </button>

            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="font-mono text-slate-500 hidden sm:inline">
                {activeNavMeta.code}
              </span>
              <span className="font-display text-sm font-semibold text-slate-100 truncate">
                {activeNavMeta.label}
              </span>
              <span className="text-slate-600 hidden xl:inline" aria-hidden="true">/</span>
              <span className="font-mono text-xs text-slate-400 hidden xl:inline truncate">
                {activeRegion.city} · {activeMission.band} (λ={activeMission.wavelengthCm}cm)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Select SAR sensor mission"
              value={activeMissionId}
              onChange={(e) => handleSelectMission(e.target.value as SensorMissionId)}
              className="hidden md:block max-w-[165px] truncate rounded-lg border border-[#243959] bg-[#0A1322] px-2.5 py-1.5 font-mono text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {SENSOR_MISSION_PRESETS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.shortName} ({m.band})
                </option>
              ))}
            </select>

            <select
              aria-label="Select study region"
              value={activeRegion.id}
              onChange={(e) => handleSelectRegion(e.target.value)}
              className="max-w-[155px] sm:max-w-[200px] truncate rounded-lg border border-[#243959] bg-[#0A1322] px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.city}, {r.country}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleOpenEoDrawer}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/12 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/22 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Satellite className="h-3.5 w-3.5 text-cyan-400" />
              ISRO EO
            </button>

            <button
              type="button"
              onClick={handleOpenVvDrawer}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/12 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/22 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FlaskConical className="h-3.5 w-3.5 text-emerald-400" />
              V&amp;V Suite
            </button>

            <button
              type="button"
              onClick={() => handleOpenAiDrawer()}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-cyan-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Analyst
            </button>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main
          className={
            isMapFullBleed
              ? 'flex-1 p-3 w-full'
              : 'flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto'
          }
        >
          {activeModule === 'map' && (
            <SatelliteMapModule
              regions={regions}
              baseRegion={missionProjectedRegion}
              activeRegion={activeRegion}
              activeMission={activeMission}
              selectedStationId={selectedStationId}
              coherenceMask={coherenceMask}
              mintpyStage={mintpyStage}
              showMosdacPwv={showMosdacPwv}
              showBhuvanVedas={showBhuvanVedas}
              onChangeCoherenceMask={setCoherenceMask}
              onToggleMosdacPwv={() => setShowMosdacPwv((v) => !v)}
              onToggleBhuvanVedas={() => setShowBhuvanVedas((v) => !v)}
              onSelectRegion={handleSelectRegion}
              onSelectMission={handleSelectMission}
              onSelectStation={handleSelectStation}
              onSetReferencePoint={handleSetReferencePoint}
              onChangeMintPyStage={setMintpyStage}
              onOpenAiDrawer={handleOpenAiDrawer}
              onOpenVvDrawer={handleOpenVvDrawer}
              onOpenEoDrawer={handleOpenEoDrawer}
              onOpenLevel3Lab={() => setActiveModule('iirs-level3')}
            />
          )}

          {activeModule === 'indian-eo' && (
            <IndianEoHubModule
              activeRegion={missionProjectedRegion}
              activeMission={activeMission}
              stagedGranuleId={stagedGranuleId}
              showMosdacPwv={showMosdacPwv}
              showBhuvanVedas={showBhuvanVedas}
              onToggleMosdacPwv={() => setShowMosdacPwv((v) => !v)}
              onToggleBhuvanVedas={() => setShowBhuvanVedas((v) => !v)}
              onStageGranule={handleStageGranule}
              onNavigate={setActiveModule}
            />
          )}

          {activeModule === 'dashboard' && (
            <DashboardModule
              regions={regions}
              region={missionProjectedRegion}
              activeMission={activeMission}
              backendStatus={backendStatus}
              onSelectRegion={handleSelectRegion}
              onSelectMission={handleSelectMission}
              onNavigate={setActiveModule}
              onSelectStation={handleSelectStation}
              onLaunchZoneBriefing={handleLaunchZoneBriefing}
            />
          )}

          {activeModule === 'iirs-level3' && (
            <IirsLevel3LabModule
              baseRegion={missionProjectedRegion}
              activeMission={activeMission}
              selectedStationId={selectedStationId}
              mintpyStage={mintpyStage}
              onChangeMintPyStage={setMintpyStage}
              onSelectRegion={handleSelectRegion}
              onSelectStation={handleSelectStation}
              onNavigate={setActiveModule}
            />
          )}

          {activeModule === 'geophysical-vv' && (
            <GeophysicalVvModule
              region={missionProjectedRegion}
              activeMission={activeMission}
              selectedStationId={selectedStationId}
              coherenceMask={coherenceMask}
              mintpyStage={mintpyStage}
              onChangeCoherenceMask={setCoherenceMask}
              onSelectMission={handleSelectMission}
              onSelectRegion={handleSelectRegion}
              onSelectStation={handleSelectStation}
            />
          )}

          {activeModule === 'workflow' && <WorkflowModule region={missionProjectedRegion} />}

          {activeModule === 'mintpy' && (
            <MintPyCenterModule
              regions={regions}
              activeRegion={missionProjectedRegion}
              activeMission={activeMission}
              backendStatus={backendStatus}
              mintpyConfig={mintpyConfig}
              lastRun={lastMintPyRun}
              onSelectRegion={handleSelectRegion}
              onSelectMission={handleSelectMission}
              onUpdateConfig={setMintpyConfig}
              onSetReferencePoint={handleSetReferencePoint}
              onRunComplete={setLastMintPyRun}
              onRefreshBackendStatus={refreshBackendStatus}
              onUploadDataset={handleUploadDataset}
            />
          )}

          {activeModule === 'deformation' && (
            <DeformationAnalysisModule
              region={activeRegion}
              activeMission={activeMission}
              mintpyConfig={mintpyConfig}
              selectedStationId={selectedStationId}
              onSelectStation={handleSelectStation}
              onLaunchZoneBriefing={handleLaunchZoneBriefing}
            />
          )}

          {activeModule === 'ai-hotspot' && (
            <AiHotspotModule
              region={missionProjectedRegion}
              activeMission={activeMission}
              selectedZoneName={selectedBriefingZone}
              onSelectZoneName={setSelectedBriefingZone}
              cachedResult={aiResultsByRegion[activeRegion.id] ?? null}
              onAnalysisComplete={handleAiComplete}
            />
          )}

          {activeModule === 'urban-3d' && <Urban3DModule region={missionProjectedRegion} />}

          {activeModule === 'historical' && <HistoricalComparisonModule region={missionProjectedRegion} />}

          {activeModule === 'reports' && (
            <ReportGeneratorModule
              region={missionProjectedRegion}
              activeMission={activeMission}
              mintpyConfig={mintpyConfig}
              backendStatus={backendStatus}
              aiResult={aiResultsByRegion[activeRegion.id] ?? null}
            />
          )}

          {activeModule === 'datasets' && (
            <DatasetManagerModule
              regions={regions}
              activeRegionId={activeRegion.id}
              onSelectRegion={handleSelectRegion}
              onUploadDataset={handleUploadDataset}
              onDeleteDataset={handleDeleteDataset}
            />
          )}
        </main>
      </div>
    </div>
  );
}
