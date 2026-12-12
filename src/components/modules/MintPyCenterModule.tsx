import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileUp,
  Loader2,
  Play,
  RefreshCw,
  Server,
  Terminal,
} from 'lucide-react';
import { SENSOR_MISSION_PRESETS } from '../../data/missions';
import { ASSET_IMAGES } from '../../data/regions';
import {
  MintPyBackendStatus,
  MintPyConfig,
  MintPyRunResult,
  PROVENANCE_LABELS,
  RegionDataset,
  SensorMissionId,
  SensorMissionPreset,
} from '../../types/insar';
import { parseUploadedMintPyFile } from '../../utils/mintpyParser';

interface MintPyCenterModuleProps {
  regions: RegionDataset[];
  activeRegion: RegionDataset;
  activeMission: SensorMissionPreset;
  backendStatus: MintPyBackendStatus;
  mintpyConfig: MintPyConfig;
  lastRun: MintPyRunResult | null;
  onSelectRegion: (regionId: string) => void;
  onSelectMission: (missionId: SensorMissionId) => void;
  onUpdateConfig: (next: MintPyConfig) => void;
  onSetReferencePoint: (stationId: string) => void;
  onRunComplete: (result: MintPyRunResult) => void;
  onRefreshBackendStatus: () => Promise<void>;
  onUploadDataset: (dataset: RegionDataset) => void;
}

export const MintPyCenterModule: React.FC<MintPyCenterModuleProps> = ({
  regions,
  activeRegion,
  activeMission,
  backendStatus,
  mintpyConfig,
  lastRun,
  onSelectRegion,
  onSelectMission,
  onUpdateConfig,
  onSetReferencePoint,
  onRunComplete,
  onRefreshBackendStatus,
  onUploadDataset,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [running, setRunning] = useState(false);
  const [checkingBackend, setCheckingBackend] = useState(false);
  const [copiedCfg, setCopiedCfg] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  const refPoint = useMemo(
    () =>
      activeRegion.points.find((p) => p.id === activeRegion.referencePointId) ??
      activeRegion.points[activeRegion.points.length - 1],
    [activeRegion]
  );

  const liveCfgPreview = useMemo(() => {
    if (lastRun?.cfgText) return lastRun.cfgText;
    return [
      `# MintPy smallbaselineApp.cfg (GEOINSIGHT AI — ISRO/NISAR Workbench)`,
      `# Target Region: ${activeRegion.name}`,
      `# Sensor Mission: ${activeMission.name} (λ = ${activeMission.wavelengthCm} cm) | Mode: ${mintpyConfig.processingMode}`,
      `mintpy.load.processor                 = ${activeMission.mintpyProcessor}`,
      `mintpy.network.coherenceBased         = yes`,
      `mintpy.network.minCoherence           = ${mintpyConfig.coherenceThreshold.toFixed(2)}`,
      `mintpy.reference.lalo                 = ${refPoint?.lat.toFixed(4) ?? '0.0000'}, ${refPoint?.lng.toFixed(4) ?? '0.0000'}`,
      `mintpy.unwrapError.method             = ${mintpyConfig.unwrapCorrection}`,
      `mintpy.networkInversion.weightFunc    = ${mintpyConfig.inversionWeight}`,
      `mintpy.networkInversion.minTempCoh    = ${mintpyConfig.coherenceThreshold.toFixed(2)}`,
      `mintpy.troposphericDelay.method       = ${mintpyConfig.troposphericMethod}`,
      `mintpy.deramp                         = ${mintpyConfig.deramp}`,
      `mintpy.topographicResidual            = ${mintpyConfig.topographicResidual ? 'yes' : 'no'}`,
      `mintpy.velocity.startDate             = auto`,
      `mintpy.velocity.endDate               = auto`,
    ].join('\n');
  }, [activeRegion.name, activeMission, lastRun?.cfgText, mintpyConfig, refPoint]);

  const handleRunPipeline = async () => {
    setRunning(true);
    try {
      const res = await fetch('/api/mintpy/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          regionId: activeRegion.id,
          regionName: activeRegion.name,
          datasetName: activeRegion.fileName,
          sensorMissionName: activeMission.name,
          mintpyProcessor: activeMission.mintpyProcessor,
          wavelengthCm: activeMission.wavelengthCm,
          referencePoint: {
            id: refPoint?.id ?? 'REF',
            lat: refPoint?.lat ?? activeRegion.center[0],
            lng: refPoint?.lng ?? activeRegion.center[1],
          },
          ...mintpyConfig,
        }),
      });
      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as MintPyRunResult;
      onRunComplete(data);
    } catch (err) {
      onRunComplete({
        mode: 'demonstration',
        executedByMintPy: false,
        runId: `ERR-${Date.now().toString(36).toUpperCase()}`,
        completedAt: new Date().toISOString(),
        cfgText: liveCfgPreview,
        logs: [
          `[ERROR] Failed to invoke /api/mintpy/run: ${err instanceof Error ? err.message : 'Unknown error'}`,
          `[INFO] Verify backend connectivity and try again.`,
        ],
      });
    } finally {
      setRunning(false);
    }
  };

  const handleCheckBackend = async () => {
    setCheckingBackend(true);
    await onRefreshBackendStatus();
    setCheckingBackend(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadNotice(null);

    const parsed = await parseUploadedMintPyFile(file);
    if (parsed.error) {
      setUploadNotice({ type: 'error', text: parsed.error });
    } else if (parsed.dataset) {
      onUploadDataset(parsed.dataset);
      setUploadNotice({
        type: 'success',
        text: `Loaded uploaded dataset "${parsed.dataset.name}" (${parsed.dataset.points.length} observation points). Active across all modules.`,
      });
    } else if (parsed.h5Metadata) {
      setUploadNotice({
        type: 'info',
        text: `${parsed.h5Metadata.fileName} (${parsed.h5Metadata.fileSizeMb} MB): ${parsed.h5Metadata.detectedHint}`,
      });
    } else if (parsed.cfgContent) {
      setUploadNotice({
        type: 'info',
        text: `Parsed MintPy configuration file "${file.name}" (${parsed.cfgContent.split('\n').length} lines).`,
      });
    }
    e.target.value = '';
  };

  const handleCopyCfg = () => {
    navigator.clipboard.writeText(liveCfgPreview);
    setCopiedCfg(true);
    window.setTimeout(() => setCopiedCfg(false), 1800);
  };

  const handleDownloadCfg = () => {
    const blob = new Blob([liveCfgPreview], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeRegion.id}_${activeMission.id}_smallbaselineApp.cfg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activePointCountAboveThresh = useMemo(
    () => activeRegion.points.filter((p) => p.temporalCoherence >= mintpyConfig.coherenceThreshold).length,
    [activeRegion.points, mintpyConfig.coherenceThreshold]
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Honest Backend Integration Status Banner */}
      <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <Server
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                backendStatus.mode === 'live_mintpy' ? 'text-emerald-400' : 'text-amber-400'
              }`}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span
                  className={
                    backendStatus.mode === 'live_mintpy'
                      ? 'text-emerald-400 font-semibold'
                      : 'text-amber-300 font-semibold'
                  }
                >
                  {backendStatus.mode === 'live_mintpy'
                    ? 'LIVE PYTHON MINTPY BACKEND CONNECTED'
                    : 'DEMONSTRATION MODE — PYTHON MINTPY BACKEND NOT CONNECTED'}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-400">
                  Processor: {activeMission.mintpyProcessor.toUpperCase()} · {activeMission.name}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                {backendStatus.message}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCheckBackend}
              disabled={checkingBackend}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#243959] bg-[#0D182C] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/60 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-cyan-400 ${checkingBackend ? 'animate-spin' : ''}`} />
              Check Backend
            </button>
            <button
              type="button"
              onClick={handleDownloadCfg}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#243959] bg-[#0D182C] px-3 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/60 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              Export .cfg
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 5 Cols: MintPy Parameter Workbench */}
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-5 xl:col-span-5">
          <div className="border-b border-[#162338] pb-3">
            <h2 className="font-display text-base font-semibold text-slate-100">
              PS-InSAR / SBAS MintPy Workbench
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Configure SAR sensor payload, APS tropospheric correction, and <code className="text-cyan-300">smallbaselineApp.py</code> inversion.
            </p>
          </div>

          {/* Sensor Mission & Processing Mode */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="mintpy-sensor" className="block text-xs font-medium text-slate-300">
                SAR Sensor Mission
              </label>
              <select
                id="mintpy-sensor"
                value={activeMission.id}
                onChange={(e) => onSelectMission(e.target.value as SensorMissionId)}
                className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
              >
                {SENSOR_MISSION_PRESETS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.shortName} ({m.band}, {m.wavelengthCm} cm)
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="mintpy-mode" className="block text-xs font-medium text-slate-300">
                Interferometric Mode
              </label>
              <select
                id="mintpy-mode"
                value={mintpyConfig.processingMode}
                onChange={(e) =>
                  onUpdateConfig({
                    ...mintpyConfig,
                    processingMode: e.target.value as MintPyConfig['processingMode'],
                  })
                }
                className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
              >
                <option value="SBAS">SBAS (Small Baseline Subset)</option>
                <option value="PS-InSAR">PS-InSAR (Persistent Scatterer)</option>
              </select>
            </div>
          </div>

          {/* Dataset Selector */}
          <div className="space-y-1.5">
            <label htmlFor="mintpy-dataset" className="block text-xs font-medium text-slate-300">
              Input SAR Stack Dataset
            </label>
            <select
              id="mintpy-dataset"
              value={activeRegion.id}
              onChange={(e) => onSelectRegion(e.target.value)}
              className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} [{PROVENANCE_LABELS[r.provenance].short}]
                </option>
              ))}
            </select>
          </div>

          {/* Reference Point Selector */}
          <div className="space-y-1.5">
            <label htmlFor="mintpy-ref-point" className="block text-xs font-medium text-slate-300">
              Bedrock Reference Point (<code className="text-slate-400">mintpy.reference.lalo</code>)
            </label>
            <select
              id="mintpy-ref-point"
              value={activeRegion.referencePointId}
              onChange={(e) => onSetReferencePoint(e.target.value)}
              className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {activeRegion.points.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.id} — {pt.name} (γ={pt.temporalCoherence.toFixed(2)}, {pt.lat.toFixed(3)}°, {pt.lng.toFixed(3)}°)
                </option>
              ))}
            </select>
          </div>

          {/* Tropospheric APS Correction */}
          <div className="space-y-1.5">
            <label htmlFor="mintpy-tropo" className="block text-xs font-medium text-slate-300">
              Atmospheric Phase Screen (APS) Correction
            </label>
            <select
              id="mintpy-tropo"
              value={mintpyConfig.troposphericMethod}
              onChange={(e) =>
                onUpdateConfig({
                  ...mintpyConfig,
                  troposphericMethod: e.target.value as MintPyConfig['troposphericMethod'],
                })
              }
              className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              <option value="pyaps_ERA5">PyAPS — ECMWF ERA5 Global Weather Model (Recommended)</option>
              <option value="gacos">GACOS — Generic Atmospheric Correction Online Service</option>
              <option value="height_correlation">Empirical Stratified Phase–Elevation Regression</option>
              <option value="none">Disabled (Raw Atmospheric Residual Retained)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="mintpy-weight" className="block text-xs font-medium text-slate-300">
                Network Inversion Weight
              </label>
              <select
                id="mintpy-weight"
                value={mintpyConfig.inversionWeight}
                onChange={(e) =>
                  onUpdateConfig({
                    ...mintpyConfig,
                    inversionWeight: e.target.value as MintPyConfig['inversionWeight'],
                  })
                }
                className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
              >
                <option value="var">var (Inverse Covariance)</option>
                <option value="L2">L2 (Coherence Squared)</option>
                <option value="fim">fim (Fisher Info Matrix)</option>
                <option value="no">no (Unweighted OLS)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="mintpy-unwrap" className="block text-xs font-medium text-slate-300">
                Unwrap Error Correction
              </label>
              <select
                id="mintpy-unwrap"
                value={mintpyConfig.unwrapCorrection}
                onChange={(e) =>
                  onUpdateConfig({
                    ...mintpyConfig,
                    unwrapCorrection: e.target.value as MintPyConfig['unwrapCorrection'],
                  })
                }
                className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
              >
                <option value="bridging+phase_closure">Bridging + Phase Closure</option>
                <option value="bridging">Connected Component Bridging</option>
                <option value="phase_closure">Triangular Phase Closure</option>
                <option value="no">None</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="mintpy-coherence" className="font-medium text-slate-300">
                Temporal Coherence Mask Threshold (γ_min)
              </label>
              <span className="font-mono text-cyan-300 tabular-nums">
                {mintpyConfig.coherenceThreshold.toFixed(2)} ({activePointCountAboveThresh}/{activeRegion.points.length} pts pass)
              </span>
            </div>
            <input
              id="mintpy-coherence"
              type="range"
              min={0.4}
              max={0.95}
              step={0.05}
              value={mintpyConfig.coherenceThreshold}
              onChange={(e) =>
                onUpdateConfig({ ...mintpyConfig, coherenceThreshold: Number(e.target.value) })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-center">
            <div className="space-y-1.5">
              <label htmlFor="mintpy-deramp" className="block text-xs font-medium text-slate-300">
                Phase Ramp Removal
              </label>
              <select
                id="mintpy-deramp"
                value={mintpyConfig.deramp}
                onChange={(e) =>
                  onUpdateConfig({
                    ...mintpyConfig,
                    deramp: e.target.value as MintPyConfig['deramp'],
                  })
                }
                className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
              >
                <option value="linear">Linear Ramp</option>
                <option value="quadratic">Quadratic Surface</option>
                <option value="no">None</option>
              </select>
            </div>

            <label className="mt-4 flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={mintpyConfig.topographicResidual}
                onChange={(e) =>
                  onUpdateConfig({ ...mintpyConfig, topographicResidual: e.target.checked })
                }
                className="h-4 w-4 rounded border-[#243959] accent-cyan-400 cursor-pointer"
              />
              Estimate DEM Elevation Residual (Δz)
            </label>
          </div>

          <div className="rounded-lg border border-dashed border-[#263C5E] bg-[#070E1A] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-200">
                Upload MintPy-Compatible Product
              </div>
              <span className="font-mono text-[11px] text-slate-400">.csv · .geojson · .h5 · .cfg</span>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.geojson,.json,.h5,.he5,.hdf5,.cfg,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#243959] bg-[#0D182C] px-3 py-2 text-xs font-medium text-cyan-200 hover:border-cyan-400 cursor-pointer"
            >
              <FileUp className="h-3.5 w-3.5" />
              Select MintPy Product File
            </button>
            {uploadNotice && (
              <div
                className={`text-xs leading-relaxed ${
                  uploadNotice.type === 'error'
                    ? 'text-rose-400'
                    : uploadNotice.type === 'success'
                      ? 'text-emerald-400'
                      : 'text-cyan-300'
                }`}
              >
                {uploadNotice.text}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleRunPipeline}
            disabled={running}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60 cursor-pointer"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {running
              ? 'Running Pipeline...'
              : backendStatus.mode === 'live_mintpy'
                ? 'Execute MintPy smallbaselineApp.py'
                : 'Run Pipeline (Demonstration Mode)'}
          </button>
        </div>

        {/* Right 7 Cols: Interferogram Visual + Processing Logs + Config Preview */}
        <div className="space-y-6 xl:col-span-7">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 rounded-xl border border-[#192840] bg-[#0A1322] overflow-hidden">
            <div className="relative md:col-span-5 min-h-[190px] bg-[#060B14]">
              <img
                src={ASSET_IMAGES.interferogram}
                alt="Illustrative wrapped InSAR interferogram phase fringe contours"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#060B14]/90 to-transparent p-3 font-mono text-[11px] text-slate-200">
                1 Fringe = {activeMission.halfWavelengthFringeCm} cm LOS ({activeMission.band})
              </div>
            </div>

            <div className="p-5 md:col-span-7 flex flex-col justify-between space-y-4">
              <div>
                <div className="font-mono text-xs text-cyan-400">
                  {lastRun
                    ? lastRun.executedByMintPy
                      ? `Live MintPy Run · ${lastRun.runId}`
                      : `Demonstration Trace · ${lastRun.runId}`
                    : `Ready · ${activeMission.shortName} (${mintpyConfig.processingMode})`}
                </div>
                <h3 className="mt-1 font-display text-base font-semibold text-slate-100">
                  Velocity Estimation &amp; Inversion Diagnostics
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="text-slate-400">Reference Anchor</div>
                  <div className="mt-0.5 font-mono text-emerald-300">
                    {refPoint?.id ?? 'N/A'} ({refPoint?.lat.toFixed(3)}°, {refPoint?.lng.toFixed(3)}°)
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Valid Scatterers</div>
                  <div className="mt-0.5 font-mono text-slate-100 tabular-nums">
                    {activePointCountAboveThresh} / {activeRegion.points.length} (γ &ge; {mintpyConfig.coherenceThreshold.toFixed(2)})
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Est. Velocity Uncertainty</div>
                  <div className="mt-0.5 font-mono text-cyan-300 tabular-nums">
                    ±{(lastRun?.metrics?.estimatedVelocityUncertaintyMmYr ?? (1.05 + (1 - mintpyConfig.coherenceThreshold) * 2.2)).toFixed(2)} mm/yr
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Sensor / Processor</div>
                  <div className="mt-0.5 font-mono text-amber-300">
                    {activeMission.band} / {activeMission.mintpyProcessor}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
            <div className="flex items-center justify-between border-b border-[#162338] pb-3 mb-3">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-cyan-400" />
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  MintPy Execution Logs
                </h3>
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                {lastRun ? `Completed ${new Date(lastRun.completedAt).toLocaleTimeString()}` : 'Awaiting Pipeline Run'}
              </span>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-lg border border-[#152236] bg-[#050911] p-4 font-mono text-xs leading-relaxed text-slate-300 space-y-1">
              {lastRun ? (
                lastRun.logs.map((line, i) => (
                  <div
                    key={i}
                    className={
                      line.includes('[ERROR]')
                        ? 'text-rose-400'
                        : line.includes('[COMPLETE]')
                          ? 'text-emerald-400'
                          : line.includes('[DEMONSTRATION MODE]')
                            ? 'text-amber-300'
                            : 'text-slate-300'
                    }
                  >
                    {line}
                  </div>
                ))
              ) : (
                <div className="text-slate-500">
                  Click &quot;Run Pipeline&quot; to validate your {activeMission.shortName} MintPy configuration and view step-by-step inversion logs.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#162338]">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Generated smallbaselineApp.cfg
              </h3>
              <button
                type="button"
                onClick={handleCopyCfg}
                className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                {copiedCfg ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCfg ? 'Copied' : 'Copy Config'}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-[#152236] bg-[#050911] p-4 font-mono text-xs text-cyan-200/90 leading-relaxed">
              {liveCfgPreview}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
