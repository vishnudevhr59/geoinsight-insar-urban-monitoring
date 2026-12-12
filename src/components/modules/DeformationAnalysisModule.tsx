import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Sparkles } from 'lucide-react';
import {
  MintPyConfig,
  ModuleId,
  PROVENANCE_LABELS,
  RegionDataset,
  SensorMissionPreset,
} from '../../types/insar';
import {
  riskClassColor,
  velocityColorHex,
  velocitySeverityLabel,
} from '../../utils/mintpyParser';
import { SbasBaselineNetworkChart } from '../shared/SbasBaselineNetworkChart';

interface DeformationAnalysisModuleProps {
  region: RegionDataset;
  activeMission: SensorMissionPreset;
  mintpyConfig: MintPyConfig;
  selectedStationId: string | null;
  onSelectStation: (stationId: string) => void;
  onLaunchZoneBriefing: (zoneName: string, stationId?: string, navigateTo?: ModuleId) => void;
}

const SERIES_COLORS = ['#22D3EE', '#10B981', '#F59E0B', '#F43F5E', '#A78BFA'];

type AnalysisTab = 'decomposition' | 'coherence_network' | 'multi_compare';

export const DeformationAnalysisModule: React.FC<DeformationAnalysisModuleProps> = ({
  region,
  activeMission,
  mintpyConfig,
  selectedStationId,
  onSelectStation,
  onLaunchZoneBriefing,
}) => {
  const sortedStations = useMemo(
    () => [...region.points].sort((a, b) => a.velocityVerticalMmYr - b.velocityVerticalMmYr),
    [region.points]
  );

  const [analysisTab, setAnalysisTab] = useState<AnalysisTab>('decomposition');
  const [apsCorrectionEnabled, setApsCorrectionEnabled] = useState<boolean>(true);
  const [showApsResidualCurve, setShowApsResidualCurve] = useState<boolean>(false);
  const [comparedIds, setComparedIds] = useState<string[]>(() =>
    sortedStations.slice(0, 3).map((s) => s.id)
  );

  useEffect(() => {
    const defaultIds = sortedStations.slice(0, 3).map((s) => s.id);
    if (selectedStationId && region.points.some((p) => p.id === selectedStationId)) {
      setComparedIds([
        selectedStationId,
        ...defaultIds.filter((id) => id !== selectedStationId),
      ].slice(0, 3));
    } else {
      setComparedIds(defaultIds);
    }
  }, [region.id, selectedStationId, sortedStations, region.points]);

  const primaryPoint = useMemo(() => {
    if (selectedStationId) {
      const found = region.points.find((p) => p.id === selectedStationId);
      if (found) return found;
    }
    return sortedStations[0];
  }, [region.points, selectedStationId, sortedStations]);

  const toggleCompareStation = (id: string) => {
    onSelectStation(id);
    setComparedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 5) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  // (a) LOS Decomposition Time-Series Payload for Primary Persistent Scatterer
  const decompositionData = useMemo(() => {
    if (!primaryPoint) return [];
    return primaryPoint.timeSeries.map((ep) => ({
      date: ep.date.slice(0, 7),
      observedLos: apsCorrectionEnabled ? ep.losMm : ep.rawUnwrappedMm,
      linearTrend: ep.linearTrendLosMm,
      seasonalLinearFit: ep.modelFitLosMm,
      seasonalOnly: ep.seasonalLosMm,
      apsDelay: ep.atmosphericDelayMm,
      coherence: ep.coherence,
      bperp: ep.perpendicularBaselineM,
    }));
  }, [primaryPoint, apsCorrectionEnabled]);

  const apsRmsMm = useMemo(() => {
    if (!primaryPoint || primaryPoint.timeSeries.length === 0) return 0;
    const sumSq = primaryPoint.timeSeries.reduce(
      (acc, ep) => acc + ep.atmosphericDelayMm * ep.atmosphericDelayMm,
      0
    );
    return Number(Math.sqrt(sumSq / primaryPoint.timeSeries.length).toFixed(2));
  }, [primaryPoint]);

  // Multi-Station Comparison Payload
  const comparedPoints = useMemo(
    () =>
      comparedIds
        .map((id) => region.points.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [comparedIds, region.points]
  );

  const multiCompareData = useMemo(() => {
    if (!primaryPoint) return [];
    return primaryPoint.timeSeries.map((ep, idx) => {
      const row: Record<string, string | number> = { date: ep.date.slice(0, 7) };
      comparedPoints.forEach((pt) => {
        const sample = pt.timeSeries[idx];
        if (sample) {
          row[pt.id] = apsCorrectionEnabled ? sample.losMm : sample.rawUnwrappedMm;
        }
      });
      return row;
    });
  }, [primaryPoint, comparedPoints, apsCorrectionEnabled]);

  return (
    <div className="space-y-6 pb-12">
      {/* Top Quantitative Analytics Control Ribbon */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#192840] bg-[#0A1322] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-cyan-400">
            <span>{activeMission.name}</span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-300">
              λ = {activeMission.wavelengthCm} cm / θ = {activeMission.nominalIncidenceDeg}°
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-400">{PROVENANCE_LABELS[region.provenance].short}</span>
          </div>
          <h1 className="mt-1 font-display text-xl font-bold text-slate-50">
            Quantitative InSAR Time-Series &amp; Coherence Analytics
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* View Mode Segmented Tabs */}
          <div className="inline-flex rounded-lg border border-[#192840] bg-[#060B14] p-1">
            {[
              { id: 'decomposition', label: 'LOS Trend Decomposition' },
              { id: 'coherence_network', label: 'Coherence & B⊥ Network' },
              { id: 'multi_compare', label: 'Multi-PS Compare' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAnalysisTab(tab.id as AnalysisTab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  analysisTab === tab.id
                    ? 'bg-[#15243D] text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* (c) Atmospheric Phase Screen (APS) Tropospheric Correction Toggle */}
          <button
            type="button"
            onClick={() => setApsCorrectionEnabled((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-mono font-medium transition-colors whitespace-nowrap cursor-pointer ${
              apsCorrectionEnabled
                ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-300'
                : 'border-amber-500/50 bg-amber-500/12 text-amber-300'
            }`}
          >
            <span>APS Tropospheric Correction:</span>
            <strong>{apsCorrectionEnabled ? 'ON (ERA5)' : 'OFF (Raw)'}</strong>
          </button>
        </div>
      </div>

      {/* Main Split: Left PS Selector & Inspector + Right Geophysical Charts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 4 Cols: Persistent Scatterer (PS) Selector & Dedicated PS Inspector */}
        <div className="space-y-5 xl:col-span-4">
          {/* Interactive Persistent Scatterer (PS) Inspector Card */}
          {primaryPoint && (
            <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5 space-y-4">
              <div className="border-b border-[#162338] pb-3">
                <div className="flex items-center justify-between gap-2 font-mono text-xs">
                  <span className="text-cyan-400">Persistent Scatterer (PS) Inspector</span>
                  <span className={`font-semibold ${riskClassColor(primaryPoint.infrastructureRisk)}`}>
                    {primaryPoint.infrastructureRisk} Risk
                  </span>
                </div>
                <h2 className="mt-1 font-display text-base font-semibold text-slate-50">
                  {primaryPoint.id} — {primaryPoint.name}
                </h2>
                <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                  {primaryPoint.district} · {primaryPoint.lat.toFixed(4)}°N, {primaryPoint.lng.toFixed(4)}°E
                </div>
              </div>

              {/* Core Geophysical Metrics: Velocity, ±sigma, Elevation Residual, Coherence */}
              <div className="grid grid-cols-2 gap-3.5 text-xs">
                <div>
                  <div className="text-slate-400">LOS Velocity (±σ)</div>
                  <div
                    className="mt-0.5 font-mono text-lg font-semibold tabular-nums"
                    style={{ color: velocityColorHex(primaryPoint.velocityVerticalMmYr) }}
                  >
                    {primaryPoint.velocityLosMmYr.toFixed(1)}
                    <span className="text-xs text-slate-400 font-normal">
                      {' '}±{primaryPoint.velocityUncertaintyMmYr.toFixed(1)}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-slate-500">mm/yr (LOS)</div>
                </div>

                <div>
                  <div className="text-slate-400">Vertical Velocity</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-slate-100 tabular-nums">
                    {primaryPoint.velocityVerticalMmYr.toFixed(1)}
                    <span className="text-xs text-slate-400 font-normal"> mm/yr</span>
                  </div>
                  <div className="font-mono text-[10px] text-slate-500">
                    {velocitySeverityLabel(primaryPoint.velocityVerticalMmYr)}
                  </div>
                </div>

                <div>
                  <div className="text-slate-400">DEM Elevation Residual (Δz)</div>
                  <div className="mt-0.5 font-mono text-base font-semibold text-cyan-300 tabular-nums">
                    {primaryPoint.elevationResidualM > 0 ? '+' : ''}
                    {primaryPoint.elevationResidualM.toFixed(1)}{' '}
                    <span className="text-xs text-slate-400">m</span>
                  </div>
                </div>

                <div>
                  <div className="text-slate-400">Temporal Coherence (γ)</div>
                  <div className="mt-0.5 font-mono text-base font-semibold text-emerald-300 tabular-nums">
                    {primaryPoint.temporalCoherence.toFixed(3)}{' '}
                    <span className="text-xs text-slate-400">/ 1.00</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-[#162338] pt-3 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Infrastructure Asset</span>
                  <span className="text-right text-slate-200 font-medium">
                    {primaryPoint.infrastructureAsset}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Correlated Mechanism</span>
                  <span className="text-right font-mono text-cyan-300">
                    {primaryPoint.primaryMechanism}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Seasonal Sinusoidal Amp.</span>
                  <span className="text-right font-mono text-slate-200 tabular-nums">
                    ±{primaryPoint.seasonalAmplitudeMm.toFixed(1)} mm
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">APS Tropospheric RMS</span>
                  <span className="text-right font-mono text-amber-300 tabular-nums">
                    ±{apsRmsMm.toFixed(2)} mm ({mintpyConfig.troposphericMethod})
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onLaunchZoneBriefing(
                    `${primaryPoint.id} — ${primaryPoint.name} (${primaryPoint.district})`,
                    primaryPoint.id,
                    'ai-hotspot'
                  )
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-cyan-500/50 bg-cyan-500/12 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/20 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Generate ISRO/NDMA Briefing for Station
              </button>
            </div>
          )}

          {/* Persistent Scatterer Station List */}
          <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
            <div className="flex items-center justify-between border-b border-[#162338] pb-3 mb-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-100">
                  Persistent Scatterers (PS / SBAS)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Click any station to inspect velocity, ±σ, and Δz
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400">{region.points.length} pts</span>
            </div>

            <div className="max-h-[340px] overflow-y-auto space-y-1.5 pr-1">
              {sortedStations.map((pt) => {
                const isPrimary = primaryPoint?.id === pt.id;
                const compareIdx = comparedIds.indexOf(pt.id);
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => toggleCompareStation(pt.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                      isPrimary
                        ? 'border-cyan-400 bg-[#12223B] text-slate-50'
                        : compareIdx !== -1 && analysisTab === 'multi_compare'
                          ? 'border-cyan-500/40 bg-[#0D1A2F] text-slate-200'
                          : 'border-transparent bg-[#070E1A] text-slate-300 hover:border-[#1E3250]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-medium truncate">
                        {pt.id} · {pt.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                        <span className={riskClassColor(pt.infrastructureRisk)}>
                          {pt.infrastructureRisk}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">γ={pt.temporalCoherence.toFixed(2)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">±{pt.velocityUncertaintyMmYr.toFixed(1)}</span>
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs shrink-0 tabular-nums">
                      <div style={{ color: velocityColorHex(pt.velocityVerticalMmYr) }}>
                        {pt.velocityLosMmYr.toFixed(1)}
                      </div>
                      <div className="text-[10px] text-slate-500">mm/yr LOS</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right 8 Cols: Rigorous Geophysical Plots */}
        <div className="space-y-6 xl:col-span-8">
          {analysisTab === 'decomposition' && primaryPoint && (
            <>
              {/* Plot (a): LOS Cumulative Displacement + Linear & Seasonal Sinusoidal Decomposition */}
              <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-100">
                      LOS Cumulative Displacement &amp; Seasonal-Linear Decomposition — {primaryPoint.id}
                    </h2>
                    <p className="mt-0.5 font-mono text-xs text-slate-400">
                      d_LOS(t) = ({primaryPoint.velocityLosMmYr.toFixed(2)} ± {primaryPoint.velocityUncertaintyMmYr.toFixed(2)})·t +{' '}
                      {(primaryPoint.seasonalAmplitudeMm * Math.cos((activeMission.nominalIncidenceDeg * Math.PI) / 180)).toFixed(1)}·sin(2πt + φ)
                      {' · '}
                      {apsCorrectionEnabled ? 'APS Removed (ERA5)' : 'Uncorrected Raw Phase'}
                    </p>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={showApsResidualCurve}
                      onChange={(e) => setShowApsResidualCurve(e.target.checked)}
                      className="accent-amber-400 cursor-pointer"
                    />
                    Plot Removed APS Screen (mm)
                  </label>
                </div>

                <div className="h-[320px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={decompositionData}
                      margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#182840" />
                      <XAxis
                        dataKey="date"
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      />
                      <YAxis
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                        unit=" mm"
                      />
                      <ReferenceLine y={0} stroke="#334155" strokeDasharray="4 4" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B1424',
                          border: '1px solid #1E3250',
                          borderRadius: '8px',
                          fontSize: '12px',
                          color: '#E2E8F0',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'JetBrains Mono' }} />

                      <Line
                        type="monotone"
                        dataKey="linearTrend"
                        name="Linear Velocity Fit (mm/yr)"
                        stroke="#38BDF8"
                        strokeDasharray="6 4"
                        strokeWidth={1.8}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="seasonalLinearFit"
                        name="Linear + Seasonal Sinusoidal Model"
                        stroke="#10B981"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Scatter
                        dataKey="observedLos"
                        name={apsCorrectionEnabled ? 'Observed LOS (APS-Corrected)' : 'Observed LOS (Raw Pre-APS)'}
                        fill={apsCorrectionEnabled ? '#22D3EE' : '#F59E0B'}
                      />
                      {showApsResidualCurve && (
                        <Line
                          type="monotone"
                          dataKey="apsDelay"
                          name="Tropospheric APS Delay (mm)"
                          stroke="#F59E0B"
                          strokeWidth={1.5}
                          dot={false}
                        />
                      )}
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Sub-Plot: Isolated Seasonal Sinusoidal Harmonic & Tropospheric APS Screen */}
              <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Isolated Sinusoidal Seasonal Signal vs. Atmospheric Phase Screen (APS)
                    </h3>
                    <p className="text-xs text-slate-400">
                      Separates reversible monsoon aquifer elastic cycling from tropospheric water-vapor delay (mm)
                    </p>
                  </div>
                  <span className="font-mono text-xs text-amber-300">
                    APS RMS: ±{apsRmsMm.toFixed(2)} mm
                  </span>
                </div>

                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={decompositionData}
                      margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#182840" />
                      <XAxis
                        dataKey="date"
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                      />
                      <YAxis
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                        unit=" mm"
                      />
                      <ReferenceLine y={0} stroke="#334155" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B1424',
                          border: '1px solid #1E3250',
                          borderRadius: '8px',
                          fontSize: '11px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'JetBrains Mono' }} />
                      <Area
                        type="monotone"
                        dataKey="seasonalOnly"
                        name="Sinusoidal Seasonal Oscillation (mm)"
                        stroke="#10B981"
                        fill="#10B981"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="apsDelay"
                        name="Tropospheric APS Delay Removed (mm)"
                        stroke="#F59E0B"
                        fill="#F59E0B"
                        fillOpacity={0.1}
                        strokeWidth={1.6}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}

          {analysisTab === 'coherence_network' && primaryPoint && (
            <>
              {/* Plot (b): Temporal Coherence & Perpendicular Baseline SBAS Interferogram Network */}
              <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-100">
                    Interferogram Network: Perpendicular Baseline (B⊥) vs. Temporal Coherence (γ)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Hover or click any interferometric edge to inspect spatial baseline ΔB⊥, temporal baseline Δt, and mean coherence γ ∈ [0, 1].
                  </p>
                </div>

                <SbasBaselineNetworkChart
                  interferograms={region.interferograms}
                  coherenceThreshold={mintpyConfig.coherenceThreshold}
                  bandLabel={`${activeMission.shortName} (${activeMission.band})`}
                />
              </div>

              {/* Temporal Coherence Evolution Curve */}
              <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      Epoch Temporal Coherence Trajectory — {primaryPoint.id} ({primaryPoint.name})
                    </h3>
                    <p className="text-xs text-slate-400">
                      Coherence γ ∈ [0, 1] relative to MintPy masking threshold γ_min = {mintpyConfig.coherenceThreshold.toFixed(2)}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-emerald-300">
                    Mean γ = {primaryPoint.temporalCoherence.toFixed(3)}
                  </span>
                </div>

                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={decompositionData}
                      margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#182840" />
                      <XAxis
                        dataKey="date"
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                      />
                      <YAxis
                        domain={[0.35, 1]}
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                      />
                      <ReferenceLine
                        y={mintpyConfig.coherenceThreshold}
                        stroke="#F59E0B"
                        strokeDasharray="5 4"
                        label={{
                          value: `γ_min=${mintpyConfig.coherenceThreshold.toFixed(2)}`,
                          fill: '#F59E0B',
                          fontSize: 10,
                          position: 'insideTopRight',
                        }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B1424',
                          border: '1px solid #1E3250',
                          borderRadius: '8px',
                          fontSize: '11px',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="coherence"
                        name="Temporal Coherence (γ)"
                        stroke="#10B981"
                        strokeWidth={2.2}
                        dot={{ r: 2.5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}

          {analysisTab === 'multi_compare' && (
            <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-5">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Multi-Station LOS Cumulative Displacement Comparison (Up to 5 PS Targets)
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {apsCorrectionEnabled
                    ? 'Displaying APS-corrected Line-of-Sight displacement (mm)'
                    : 'Displaying raw pre-APS unwrapped Line-of-Sight displacement (mm)'}
                </p>
              </div>

              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={multiCompareData}
                    margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#182840" />
                    <XAxis
                      dataKey="date"
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    />
                    <YAxis
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                      unit=" mm"
                    />
                    <ReferenceLine y={0} stroke="#334155" strokeDasharray="4 4" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0B1424',
                        border: '1px solid #1E3250',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'JetBrains Mono' }} />
                    {comparedPoints.map((pt, idx) => (
                      <Line
                        key={pt.id}
                        type="monotone"
                        dataKey={pt.id}
                        name={`${pt.id} (${pt.district})`}
                        stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                        strokeWidth={2.2}
                        dot={{ r: 2 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto border-t border-[#162338] pt-4">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#162338] text-slate-400">
                      <th className="py-2 pr-3 font-medium">Station</th>
                      <th className="py-2 px-2 text-right font-medium">LOS Vel (±σ)</th>
                      <th className="py-2 px-2 text-right font-medium">Elev. Res. (Δz)</th>
                      <th className="py-2 px-2 text-right font-medium">Coherence (γ)</th>
                      <th className="py-2 pl-2 text-right font-medium">Infra Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#121F33] font-mono tabular-nums">
                    {comparedPoints.map((pt, idx) => (
                      <tr key={pt.id} className="hover:bg-[#0F1B30]">
                        <td className="py-2 pr-3 font-sans">
                          <span
                            className="inline-block h-2 w-2 rounded-xs mr-2"
                            style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                          />
                          <span className="font-mono text-cyan-300">{pt.id}</span>{' '}
                          <span className="text-slate-200">{pt.name}</span>
                        </td>
                        <td className="py-2 px-2 text-right text-slate-100">
                          {pt.velocityLosMmYr.toFixed(1)} ±{pt.velocityUncertaintyMmYr.toFixed(1)} mm/yr
                        </td>
                        <td className="py-2 px-2 text-right text-cyan-300">
                          {pt.elevationResidualM > 0 ? '+' : ''}
                          {pt.elevationResidualM.toFixed(1)} m
                        </td>
                        <td className="py-2 px-2 text-right text-emerald-300">
                          {pt.temporalCoherence.toFixed(3)}
                        </td>
                        <td className={`py-2 pl-2 text-right font-sans font-medium ${riskClassColor(pt.infrastructureRisk)}`}>
                          {pt.infrastructureRisk}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
