import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Box,
  CalendarClock,
  Cpu,
  Database,
  FileText,
  GitBranch,
  Globe,
  LayoutDashboard,
  Menu,
  Orbit,
  Sparkles,
  X,
} from 'lucide-react';
import { INITIAL_REGIONS } from './data/regions';
import {
  AiHotspotAnalysisResult,
  MintPyBackendStatus,
  MintPyConfig,
  MintPyRunResult,
  ModuleId,
  PROVENANCE_LABELS,
  RegionDataset,
} from './types/insar';
import { DashboardModule } from './components/modules/DashboardModule';
import { SatelliteMapModule } from './components/modules/SatelliteMapModule';
import { WorkflowModule } from './components/modules/WorkflowModule';
import { MintPyCenterModule } from './components/modules/MintPyCenterModule';
import { DeformationAnalysisModule } from './components/modules/DeformationAnalysisModule';
import { AiHotspotModule } from './components/modules/AiHotspotModule';
import { Urban3DModule } from './components/modules/Urban3DModule';
import { HistoricalComparisonModule } from './components/modules/HistoricalComparisonModule';
import { ReportGeneratorModule } from './components/modules/ReportGeneratorModule';
import { DatasetManagerModule } from './components/modules/DatasetManagerModule';

const STORAGE_KEY_UPLOADS = 'geoinsight_uploaded_datasets_v1';

const NAV_ITEMS: Array<{
  id: ModuleId;
  code: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', code: '01', label: 'Main Dashboard', icon: LayoutDashboard },
  { id: 'map', code: '02', label: 'Interactive Satellite Map', icon: Globe },
  { id: 'workflow', code: '03', label: 'InSAR Workflow', icon: GitBranch },
  { id: 'mintpy', code: '04', label: 'MintPy Processing Center', icon: Cpu },
  { id: 'deformation', code: '05', label: 'Deformation Analysis', icon: Activity },
  { id: 'ai-hotspot', code: '06', label: 'AI Hotspot Analysis', icon: Sparkles },
  { id: 'urban-3d', code: '07', label: '3D Urban Visualization', icon: Box },
  { id: 'historical', code: '08', label: 'Historical Comparison', icon: CalendarClock },
  { id: 'reports', code: '09', label: 'Report Generation', icon: FileText },
  { id: 'datasets', code: '10', label: 'Dataset Management', icon: Database },
];

const DEFAULT_MINTPY_CONFIG: MintPyConfig = {
  troposphericMethod: 'pyaps_ERA5',
  inversionWeight: 'var',
  unwrapCorrection: 'bridging+phase_closure',
  coherenceThreshold: 0.7,
  deramp: 'linear',
  topographicResidual: true,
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

function loadPersistedUploads(): RegionDataset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_UPLOADS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [regions, setRegions] = useState<RegionDataset[]>(() => [
    ...INITIAL_REGIONS,
    ...loadPersistedUploads(),
  ]);
  const [activeRegionId, setActiveRegionId] = useState<string>(INITIAL_REGIONS[0].id);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);

  const [mintpyConfig, setMintpyConfig] = useState<MintPyConfig>(DEFAULT_MINTPY_CONFIG);
  const [backendStatus, setBackendStatus] = useState<MintPyBackendStatus>(DEFAULT_BACKEND_STATUS);
  const [lastMintPyRun, setLastMintPyRun] = useState<MintPyRunResult | null>(null);
  const [aiResultsByRegion, setAiResultsByRegion] = useState<
    Record<string, AiHotspotAnalysisResult>
  >({});

  const activeRegion = useMemo(
    () => regions.find((r) => r.id === activeRegionId) ?? regions[0],
    [regions, activeRegionId]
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

  const handleSelectRegion = useCallback((regionId: string) => {
    setActiveRegionId(regionId);
    setSelectedStationId(null);
    setLastMintPyRun(null);
  }, []);

  const handleSelectStation = useCallback((stationId: string, navigateTo?: ModuleId) => {
    setSelectedStationId(stationId);
    if (navigateTo) {
      setActiveModule(navigateTo);
    }
  }, []);

  const handleSetReferencePoint = useCallback((stationId: string) => {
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
  }, [activeRegionId]);

  const handleUploadDataset = useCallback((dataset: RegionDataset) => {
    setRegions((prev) => {
      const next = [...prev, dataset];
      const uploadsOnly = next.filter((item) => item.provenance === 'uploaded');
      try {
        localStorage.setItem(STORAGE_KEY_UPLOADS, JSON.stringify(uploadsOnly));
      } catch {
        // Ignore storage quota errors cleanly
      }
      return next;
    });
    setActiveRegionId(dataset.id);
    setSelectedStationId(null);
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
        setSelectedStationId(null);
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

  return (
    <div className="min-h-screen bg-[#060B14] text-slate-100 flex">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#162338] bg-[#070D19] z-30">
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-[#162338]">
          <Orbit className="h-5 w-5 text-cyan-400 shrink-0" />
          <span className="font-display text-sm font-bold tracking-tight text-slate-50 whitespace-nowrap">
            GEOINSIGHT AI
          </span>
        </div>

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
          <div className="text-slate-500">MintPy SBAS Foundation</div>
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
              <div className="flex items-center gap-2.5">
                <Orbit className="h-5 w-5 text-cyan-400" />
                <span className="font-display text-sm font-bold text-slate-50">GEOINSIGHT AI</span>
              </div>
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
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#162338] bg-[#060B14]/95 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-md border border-[#1E2E48] p-2 text-slate-300 hover:border-cyan-400 cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="font-mono text-slate-500 hidden sm:inline">
                {activeNavMeta.code}
              </span>
              <span className="font-display text-sm font-semibold text-slate-100 truncate">
                {activeNavMeta.label}
              </span>
              <span className="text-slate-600 hidden md:inline" aria-hidden="true">/</span>
              <span className="font-mono text-xs text-slate-400 hidden md:inline truncate">
                {activeRegion.city} · {PROVENANCE_LABELS[activeRegion.provenance].short}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <select
              aria-label="Select study region"
              value={activeRegion.id}
              onChange={(e) => handleSelectRegion(e.target.value)}
              className="max-w-[180px] sm:max-w-[230px] truncate rounded-lg border border-[#243959] bg-[#0A1322] px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.city}, {r.country}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setActiveModule('reports')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Export Report
            </button>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {activeModule === 'dashboard' && (
            <DashboardModule
              region={activeRegion}
              backendStatus={backendStatus}
              onNavigate={setActiveModule}
              onSelectStation={handleSelectStation}
            />
          )}

          {activeModule === 'map' && (
            <SatelliteMapModule
              regions={regions}
              activeRegion={activeRegion}
              selectedStationId={selectedStationId}
              onSelectRegion={handleSelectRegion}
              onSelectStation={handleSelectStation}
              onSetReferencePoint={handleSetReferencePoint}
            />
          )}

          {activeModule === 'workflow' && <WorkflowModule region={activeRegion} />}

          {activeModule === 'mintpy' && (
            <MintPyCenterModule
              regions={regions}
              activeRegion={activeRegion}
              backendStatus={backendStatus}
              mintpyConfig={mintpyConfig}
              lastRun={lastMintPyRun}
              onSelectRegion={handleSelectRegion}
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
              selectedStationId={selectedStationId}
            />
          )}

          {activeModule === 'ai-hotspot' && (
            <AiHotspotModule
              region={activeRegion}
              cachedResult={aiResultsByRegion[activeRegion.id] ?? null}
              onAnalysisComplete={handleAiComplete}
            />
          )}

          {activeModule === 'urban-3d' && <Urban3DModule region={activeRegion} />}

          {activeModule === 'historical' && <HistoricalComparisonModule region={activeRegion} />}

          {activeModule === 'reports' && (
            <ReportGeneratorModule
              region={activeRegion}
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
