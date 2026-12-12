import React, { useMemo } from 'react';
import {
  ArrowRight,
  Compass,
  Cpu,
  Layers,
  MapPin,
  Radio,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SENSOR_MISSION_PRESETS } from '../../data/missions';
import { ASSET_IMAGES, computeRegionSummary } from '../../data/regions';
import {
  MintPyBackendStatus,
  ModuleId,
  PROVENANCE_LABELS,
  RegionDataset,
  SensorMissionId,
  SensorMissionPreset,
} from '../../types/insar';
import {
  riskClassColor,
  velocityColorHex,
  velocitySeverityLabel,
} from '../../utils/mintpyParser';

interface DashboardModuleProps {
  regions: RegionDataset[];
  region: RegionDataset;
  activeMission: SensorMissionPreset;
  backendStatus: MintPyBackendStatus;
  onSelectRegion: (regionId: string) => void;
  onSelectMission: (missionId: SensorMissionId) => void;
  onNavigate: (module: ModuleId) => void;
  onSelectStation: (stationId: string, navigateTo?: ModuleId) => void;
  onLaunchZoneBriefing: (zoneName: string, stationId?: string, navigateTo?: ModuleId) => void;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  regions,
  region,
  activeMission,
  backendStatus,
  onSelectRegion,
  onSelectMission,
  onNavigate,
  onSelectStation,
  onLaunchZoneBriefing,
}) => {
  const summary = useMemo(() => computeRegionSummary(region), [region]);
  const provenanceInfo = PROVENANCE_LABELS[region.provenance];

  const sortedBySubsidence = useMemo(
    () => [...region.points].sort((a, b) => a.velocityVerticalMmYr - b.velocityVerticalMmYr),
    [region.points]
  );

  const velocityChartData = useMemo(
    () =>
      sortedBySubsidence.slice(0, 10).map((p) => ({
        id: p.id,
        name: p.name,
        velocity: p.velocityVerticalMmYr,
        coherence: p.temporalCoherence,
      })),
    [sortedBySubsidence]
  );

  const indianBenchmarkIds = [
    'bengaluru-metro-aquifer',
    'joshimath-himalayan-slope',
    'mumbai-coastal-subsidence',
  ];

  return (
    <div className="space-y-6 pb-12">
      {/* Orbital SAR Hero Overview */}
      <section className="relative overflow-hidden rounded-xl border border-[#1B2B44] bg-[#091221]">
        <img
          src={ASSET_IMAGES.satelliteBackdrop}
          alt="Nadir Synthetic Aperture Radar urban backscatter imagery"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#060B14] via-[#060B14]/88 to-[#060B14]/55"
          aria-hidden="true"
        />
        <div
          className="radar-scan-line pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-transparent via-cyan-400/12 to-transparent"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col gap-6 p-6 lg:flex-row lg:items-end lg:justify-between lg:p-8">
          <div className="max-w-3xl space-y-3">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-cyan-300/90">
              <span>{provenanceInfo.label}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-emerald-300">{activeMission.name}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-slate-400">{region.orbitTrack}</span>
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
              {region.name}
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
              {region.geologicalSummary}
            </p>

            {/* Quick Indian Regional Study Presets */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="font-mono text-[11px] text-slate-400 mr-1">Study Presets:</span>
              {regions
                .filter((r) => indianBenchmarkIds.includes(r.id))
                .map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onSelectRegion(r.id)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      r.id === region.id
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-[#243959] bg-[#091221]/85 text-slate-300 hover:border-cyan-500/60'
                    }`}
                  >
                    {r.city}
                  </button>
                ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="h-4 w-4" />
              PS-InSAR Map
            </button>
            <button
              type="button"
              onClick={() => onNavigate('deformation')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#243959] bg-[#0D182C]/90 px-4 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:border-cyan-500/60 hover:text-cyan-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Cpu className="h-4 w-4 text-cyan-400" />
              LOS &amp; Coherence
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ai-hotspot')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#243959] bg-[#0D182C]/90 px-4 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:border-emerald-500/60 hover:text-emerald-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-emerald-400" />
              ISRO/NDMA Briefing
            </button>
          </div>
        </div>
      </section>

      {/* Satellite & Sensor Mission Configuration Strip */}
      <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-cyan-400 shrink-0" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                SAR Satellite &amp; Sensor Mission Configuration
              </h2>
              <p className="text-xs text-slate-400">
                Switch radar payload to recompute LOS incidence geometry, λ/2 fringe cycle, and coherence retention.
              </p>
            </div>
          </div>

          <div className="inline-flex flex-wrap rounded-lg border border-[#192840] bg-[#060B14] p-1 gap-1">
            {SENSOR_MISSION_PRESETS.map((mission) => (
              <button
                key={mission.id}
                type="button"
                onClick={() => onSelectMission(mission.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  activeMission.id === mission.id
                    ? 'bg-[#15243D] text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {mission.shortName}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-[#162338] pt-3.5 text-xs sm:grid-cols-3 lg:grid-cols-6 font-mono tabular-nums">
          <div>
            <div className="font-sans text-[11px] text-slate-400">Mission / Agency</div>
            <div className="mt-0.5 text-slate-100">{activeMission.agency}</div>
          </div>
          <div>
            <div className="font-sans text-[11px] text-slate-400">Band / Frequency</div>
            <div className="mt-0.5 text-cyan-300">
              {activeMission.band} ({activeMission.frequencyGhz} GHz)
            </div>
          </div>
          <div>
            <div className="font-sans text-[11px] text-slate-400">Wavelength (λ)</div>
            <div className="mt-0.5 text-slate-100">{activeMission.wavelengthCm} cm</div>
          </div>
          <div>
            <div className="font-sans text-[11px] text-slate-400">1 Fringe (λ/2)</div>
            <div className="mt-0.5 text-emerald-300">{activeMission.halfWavelengthFringeCm} cm LOS</div>
          </div>
          <div>
            <div className="font-sans text-[11px] text-slate-400">Repeat / Swath</div>
            <div className="mt-0.5 text-slate-100">
              {activeMission.repeatCycleDays} d / {activeMission.swathWidthKm} km
            </div>
          </div>
          <div>
            <div className="font-sans text-[11px] text-slate-400">Nominal Incidence</div>
            <div className="mt-0.5 text-slate-100">θ = {activeMission.nominalIncidenceDeg}°</div>
          </div>
        </div>
      </section>

      {/* Primary KPI Grid — 6 Required Dashboard Metrics */}
      <section aria-label="Key deformation indicators" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
          <div className="text-xs font-medium text-slate-400">Selected Study Region</div>
          <div className="mt-2 font-display text-xl font-semibold text-slate-100">
            {region.city}, {region.country}
          </div>
          <div className="mt-2 flex items-center gap-2 font-mono text-xs text-slate-400">
            <span>{region.center[0].toFixed(4)}°N, {region.center[1].toFixed(4)}°E</span>
            <span aria-hidden="true">·</span>
            <span>Ref: {region.referencePointId}</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
          <div className="text-xs font-medium text-slate-400">Monitored Area &amp; Persistent Scatterers</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-slate-100 tabular-nums">
              {region.monitoredAreaKm2.toLocaleString()}
            </span>
            <span className="font-mono text-xs text-slate-400">km²</span>
            <span className="mx-1 text-slate-600">/</span>
            <span className="font-mono text-2xl font-semibold text-cyan-300 tabular-nums">
              {region.points.length}
            </span>
            <span className="font-mono text-xs text-slate-400">PS pts</span>
          </div>
          <div className="mt-2 font-mono text-xs text-slate-400">
            Mean γ = {summary.avgCoherence.toFixed(3)} · {summary.criticalCount} Critical Risk PS
          </div>
        </div>

        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
          <div className="text-xs font-medium text-slate-400">Maximum Cumulative Displacement</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-semibold text-rose-400 tabular-nums">
              {summary.maxCumulativeMm.toFixed(1)}
            </span>
            <span className="font-mono text-xs text-slate-400">mm vertical</span>
          </div>
          <div className="mt-2 font-mono text-xs text-slate-400">
            Peak: {summary.maxSubsidenceVelMmYr.toFixed(1)} ±{sortedBySubsidence[0]?.velocityUncertaintyMmYr.toFixed(1) ?? '1.5'} mm/yr ({sortedBySubsidence[0]?.id ?? 'N/A'})
          </div>
        </div>

        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
          <div className="text-xs font-medium text-slate-400">Average Deformation Velocity</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-2xl font-semibold text-amber-300 tabular-nums">
              {summary.avgVelocityMmYr.toFixed(1)}
            </span>
            <span className="font-mono text-xs text-slate-400">
              ±{summary.avgUncertaintyMmYr.toFixed(1)} mm/yr
            </span>
          </div>
          <div className="mt-2 font-mono text-xs text-slate-400">
            Mean 1-σ uncertainty across PS/SBAS network
          </div>
        </div>

        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
          <div className="text-xs font-medium text-slate-400">Monitoring Period &amp; Interferograms</div>
          <div className="mt-2 font-mono text-lg font-semibold text-slate-100 tabular-nums">
            {region.monitoringStart.slice(0, 7)} — {region.monitoringEnd.slice(0, 7)}
          </div>
          <div className="mt-2 font-mono text-xs text-slate-400">
            {region.epochCount} SAR epochs · {region.interferograms.length} SBAS pairs
          </div>
        </div>

        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
          <div className="text-xs font-medium text-slate-400">Processing &amp; Provenance Status</div>
          <div className="mt-2 font-display text-lg font-semibold text-emerald-300">
            {backendStatus.mode === 'live_mintpy' ? 'Live MintPy Connected' : region.processingStatus}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            {backendStatus.mode === 'live_mintpy'
              ? 'Executed via Python FastAPI MintPy backend.'
              : 'MintPy Python server offline — displaying clearly labelled demonstration data.'}
          </div>
        </div>
      </section>

      {/* Main Analytical Row: Hotspots + Velocity Profile */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#162338]">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Flagged Deformation Hotspots
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {region.hotspots.length} spatial subsidence zones in {region.city} ({provenanceInfo.short})
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('ai-hotspot')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer whitespace-nowrap"
              >
                ISRO/NDMA Assessment
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="divide-y divide-[#152236]">
              {region.hotspots.map((hs) => (
                <div
                  key={hs.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-semibold text-slate-100">
                        {hs.name}
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className={`font-mono text-xs font-medium ${riskClassColor(hs.infrastructureRisk)}`}>
                        {hs.infrastructureRisk} Risk
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-400">
                      {hs.geophysicalContext}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-slate-500">
                      <span>Zone Area: {hs.affectedAreaKm2} km²</span>
                      <span>·</span>
                      <span>{hs.lat.toFixed(4)}°N, {hs.lng.toFixed(4)}°E</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-row items-baseline gap-4 sm:flex-col sm:items-end sm:gap-1">
                    <div className="font-mono text-base font-semibold text-rose-400 tabular-nums">
                      {hs.maxVelocityMmYr.toFixed(1)} <span className="text-xs text-slate-400">mm/yr</span>
                    </div>
                    <div className="font-mono text-xs text-slate-400 tabular-nums">
                      {hs.maxCumulativeMm.toFixed(1)} mm cum.
                    </div>
                    <div className="mt-1 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const targetPt = hs.correlatedStationIds?.[0];
                          if (targetPt) onSelectStation(targetPt, 'map');
                          else onNavigate('map');
                        }}
                        className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
                      >
                        <MapPin className="h-3 w-3" />
                        PS Inspector
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchZoneBriefing(hs.name, hs.correlatedStationIds?.[0], 'ai-hotspot')
                        }
                        className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
                      >
                        <Sparkles className="h-3 w-3" />
                        Briefing
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Velocity Profile Bar Chart */}
          <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Persistent Scatterer Vertical Velocity Profile
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Top 10 highest-magnitude monitoring points (mm/yr; click any bar to open LOS decomposition)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('deformation')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer whitespace-nowrap"
              >
                LOS &amp; Coherence Plots
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={velocityChartData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#182840" vertical={false} />
                  <XAxis
                    dataKey="id"
                    stroke="#64748B"
                    tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    axisLine={{ stroke: '#1E2E48' }}
                  />
                  <YAxis
                    stroke="#64748B"
                    tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                    axisLine={{ stroke: '#1E2E48' }}
                    unit=" mm"
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(34, 211, 238, 0.06)' }}
                    contentStyle={{
                      backgroundColor: '#0B1424',
                      border: '1px solid #1E3250',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#E2E8F0',
                    }}
                    formatter={(val: unknown) => [`${Number(val).toFixed(2)} mm/yr`, 'Vertical Velocity']}
                  />
                  <Bar
                    dataKey="velocity"
                    radius={[4, 4, 0, 0]}
                    onClick={(entry) => {
                      if (entry && typeof entry.id === 'string') {
                        onSelectStation(entry.id, 'deformation');
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {velocityChartData.map((entry) => (
                      <Cell key={entry.id} fill={velocityColorHex(entry.velocity)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Priority PS Table + 4-Tier Provenance Distinction */}
        <div className="space-y-6 xl:col-span-5">
          <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#162338]">
              <h2 className="font-display text-base font-semibold text-slate-100">
                Highest-Rate Persistent Scatterers
              </h2>
              <span className="font-mono text-xs text-slate-400">Click row to inspect</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#162338] text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Station</th>
                    <th className="py-2.5 px-2 text-right font-medium">Vel (±σ)</th>
                    <th className="py-2.5 pl-2 text-right font-medium">Risk Class</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#121F33]">
                  {sortedBySubsidence.slice(0, 7).map((pt) => (
                    <tr
                      key={pt.id}
                      onClick={() => onSelectStation(pt.id, 'deformation')}
                      className="cursor-pointer transition-colors hover:bg-[#101E35]"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-mono text-cyan-300">{pt.id}</div>
                        <div className="text-slate-300 truncate max-w-[170px]">{pt.name}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono font-medium text-slate-100 tabular-nums whitespace-nowrap">
                        {pt.velocityVerticalMmYr.toFixed(1)}{' '}
                        <span className="text-slate-400 font-normal">±{pt.velocityUncertaintyMmYr.toFixed(1)}</span>
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        <div className={`font-mono text-[11px] font-medium ${riskClassColor(pt.infrastructureRisk)}`}>
                          {pt.infrastructureRisk}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {velocitySeverityLabel(pt.velocityVerticalMmYr)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6">
            <div className="flex items-center gap-2 pb-3 border-b border-[#162338]">
              <ShieldAlert className="h-4 w-4 text-cyan-400 shrink-0" />
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Data Provenance &amp; Scientific Integrity
              </h2>
            </div>

            <dl className="mt-4 space-y-3.5 text-xs">
              <div>
                <dt className="font-mono font-medium text-emerald-400">
                  1. Actual Satellite Observations
                </dt>
                <dd className="mt-0.5 text-slate-400 leading-relaxed">
                  Only claimed when a live Python FastAPI + MintPy server executes real HDF5 NISAR, EOS-04, or Sentinel-1 inversions. Currently:{' '}
                  <span className="text-slate-200">
                    {backendStatus.mode === 'live_mintpy' ? 'Connected' : 'Not Connected'}
                  </span>
                  .
                </dd>
              </div>
              <div>
                <dt className="font-mono font-medium text-cyan-400">2. Uploaded Datasets</dt>
                <dd className="mt-0.5 text-slate-400 leading-relaxed">
                  User-supplied CSV, GeoJSON, or MintPy files validated locally and explicitly tagged as uploaded.
                </dd>
              </div>
              <div>
                <dt className="font-mono font-medium text-amber-300">3. Demonstration Datasets</dt>
                <dd className="mt-0.5 text-slate-400 leading-relaxed">
                  Scientifically calibrated Bengaluru, Joshimath, Mumbai, and global reference baselines for radar engineering workflows.
                </dd>
              </div>
              <div>
                <dt className="font-mono font-medium text-sky-300">4. AI-Generated Interpretations</dt>
                <dd className="mt-0.5 text-slate-400 leading-relaxed">
                  ISRO/NDMA-style Gemini technical briefings in Module 6. Never presented as definitive predictions of structural failure.
                </dd>
              </div>
            </dl>

            <div className="mt-5 pt-4 border-t border-[#162338] flex items-center justify-between">
              <span className="text-xs text-slate-400">Explore 3D terrain subsidence?</span>
              <button
                type="button"
                onClick={() => onNavigate('urban-3d')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5" />
                Launch 3D Urban View
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
