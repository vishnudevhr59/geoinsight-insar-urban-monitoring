import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Compass,
  GitCommitHorizontal,
  Layers,
  MapPin,
  Mountain,
  Radio,
  ShieldAlert,
} from 'lucide-react';
import {
  MintPyStageIndex,
  ModuleId,
  PROVENANCE_LABELS,
  RegionDataset,
  SensorMissionPreset,
} from '../../types/insar';
import {
  applyMintPyStageToRegion,
  computeInverseVelocityAnalysis,
  computeResidualPhaseRmsByEpoch,
  computeSarGeometryAndPenetration,
  INVERSE_VELOCITY_WARDS,
  MINTPY_10_PIPELINE_STEPS,
  MINTPY_CORRECTION_STAGES,
  SAR_BAND_SPECS,
  SarBandId,
  TERRAIN_MEDIA,
  TerrainMediumId,
} from '../../utils/iirsLevel3Physics';

interface IirsLevel3LabModuleProps {
  baseRegion: RegionDataset; // Mission-projected, stage-5 reference region
  activeMission: SensorMissionPreset;
  selectedStationId: string | null;
  mintpyStage: MintPyStageIndex;
  onChangeMintPyStage: (stage: MintPyStageIndex) => void;
  onSelectRegion: (regionId: string) => void;
  onSelectStation: (stationId: string) => void;
  onNavigate: (module: ModuleId) => void;
}

type LabTab = 'mintpy-stepper' | 'inverse-velocity' | 'sar-geometry';

const TERRAIN_SLOPE_PRESETS = [
  { label: 'Bengaluru Urban (2°)', slope: 2 },
  { label: 'Mumbai Coastal (12°)', slope: 12 },
  { label: 'Joshimath MCT (34°)', slope: 34 },
  { label: 'Himalayan Gorge (48°)', slope: 48 },
];

export const IirsLevel3LabModule: React.FC<IirsLevel3LabModuleProps> = ({
  baseRegion,
  activeMission,
  selectedStationId,
  mintpyStage,
  onChangeMintPyStage,
  onSelectRegion,
  onSelectStation,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<LabTab>('mintpy-stepper');
  const [selectedWardId, setSelectedWardId] = useState<string>(INVERSE_VELOCITY_WARDS[0].id);

  // SAR Viewing Geometry & Multi-Band Penetration Lab controls
  const [bandId, setBandId] = useState<SarBandId>('c-band');
  const [incidenceDeg, setIncidenceDeg] = useState<number>(36);
  const [slopeDeg, setSlopeDeg] = useState<number>(34);
  const [mediumId, setMediumId] = useState<TerrainMediumId>('moist-urban');

  // 1. MintPy Stage & Residual Phase RMS Computation
  const stagedRegion = useMemo(
    () => applyMintPyStageToRegion(baseRegion, mintpyStage),
    [baseRegion, mintpyStage]
  );

  const rmsResult = useMemo(
    () => computeResidualPhaseRmsByEpoch(baseRegion, mintpyStage),
    [baseRegion, mintpyStage]
  );

  const activeStageDef = MINTPY_CORRECTION_STAGES[mintpyStage];

  const activeBaseStation = useMemo(() => {
    if (selectedStationId) {
      const found = baseRegion.points.find((p) => p.id === selectedStationId);
      if (found) return found;
    }
    return [...baseRegion.points].sort((a, b) => a.velocityVerticalMmYr - b.velocityVerticalMmYr)[0];
  }, [baseRegion.points, selectedStationId]);

  const activeStagedStation = useMemo(() => {
    if (!activeBaseStation) return undefined;
    return stagedRegion.points.find((p) => p.id === activeBaseStation.id) ?? stagedRegion.points[0];
  }, [stagedRegion.points, activeBaseStation]);

  const stageSeriesComparison = useMemo(() => {
    if (!activeBaseStation || !activeStagedStation) return [];
    return activeBaseStation.timeSeries.map((ep, idx) => ({
      date: ep.date.slice(0, 7),
      stagedLosMm: activeStagedStation.timeSeries[idx]?.losMm ?? ep.losMm,
      finalCorrectedMm: ep.losMm,
    }));
  }, [activeBaseStation, activeStagedStation]);

  // 2. Inverse-Velocity Ward Computation
  const activeWard = useMemo(
    () => INVERSE_VELOCITY_WARDS.find((w) => w.id === selectedWardId) ?? INVERSE_VELOCITY_WARDS[0],
    [selectedWardId]
  );
  const invVelAnalysis = useMemo(() => computeInverseVelocityAnalysis(activeWard), [activeWard]);

  // 3. SAR Viewing Geometry & Skin Depth Computation
  const sarGeo = useMemo(
    () => computeSarGeometryAndPenetration(bandId, incidenceDeg, slopeDeg, mediumId),
    [bandId, incidenceDeg, slopeDeg, mediumId]
  );

  // Compute SVG ray & slope geometry coordinates dynamically
  const svgGeo = useMemo(() => {
    const thetaRad = (incidenceDeg * Math.PI) / 180;
    const slopeRad = (slopeDeg * Math.PI) / 180;
    const baseY = 178;
    const peakX = 215;
    const ridgeHeight = Math.max(12, Math.min(82, Math.tan(slopeRad) * 95));
    const peakY = baseY - ridgeHeight;
    const leftFootX = peakX - 95;
    const rightFootX = peakX + 95;

    // Satellite placed along incidence angle vector from peak
    const satDist = 148;
    const satX = Math.max(28, peakX - Math.sin(thetaRad) * satDist);
    const satY = Math.max(18, peakY - Math.cos(thetaRad) * satDist);

    // Shadow boundary ray grazing peak onto back-slope / flat ground
    const shadowRayLength = 155;
    const shadowEndX = peakX + Math.sin(thetaRad) * shadowRayLength;
    const shadowEndY = Math.min(baseY, peakY + Math.cos(thetaRad) * shadowRayLength);

    return {
      baseY,
      peakX,
      peakY,
      leftFootX,
      rightFootX,
      satX,
      satY,
      shadowEndX,
      shadowEndY,
    };
  }, [incidenceDeg, slopeDeg]);

  return (
    <div className="space-y-6 pb-12">
      {/* Level 3 Header Banner & Sub-Module Navigation */}
      <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="font-semibold text-cyan-300">
                LEVEL 3 · IIRS-ISRO QUANTITATIVE SAR &amp; MINTPY WORKBENCH
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-emerald-400">{activeMission.shortName}</span>
              <span className="text-slate-600">·</span>
              <span className="text-amber-300">{PROVENANCE_LABELS[baseRegion.provenance].label}</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-50">
              MintPy 10-Stage Pipeline, Inverse-Velocity Warning &amp; SAR Geometry Lab
            </h1>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('map')}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25 cursor-pointer whitespace-nowrap shrink-0"
          >
            <MapPin className="h-3.5 w-3.5 text-cyan-400" />
            Inspect Live Stage on Orbital Map
          </button>
        </div>

        {/* 3 Lab Module Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[#162338] pt-4">
          {(
            [
              {
                id: 'mintpy-stepper',
                label: '1. MintPy 10-Stage Stepper & 3×MAD RMS',
                icon: GitCommitHorizontal,
              },
              {
                id: 'inverse-velocity',
                label: '2. Inverse-Velocity (1/v) Early Warning',
                icon: Mountain,
              },
              {
                id: 'sar-geometry',
                label: '3. SAR Geometry & Multi-Band Penetration',
                icon: Compass,
              },
            ] as Array<{
              id: LabTab;
              label: string;
              icon: React.ComponentType<{ className?: string }>;
            }>
          ).map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'border-cyan-400/70 bg-cyan-500/18 text-cyan-100'
                    : 'border-[#1E314D] bg-[#060C18] text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isSelected ? 'text-cyan-400' : 'text-slate-500'}`} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* TAB 1: INTERACTIVE MINTPY 10-STAGE PIPELINE STEPPER & 3xMAD RMS       */}
      {/* ===================================================================== */}
      {activeTab === 'mintpy-stepper' && (
        <div className="space-y-6">
          {/* Interactive Cumulative Stage Stepper */}
          <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-[#162338] pb-3.5">
              <div>
                <div className="font-mono text-[11px] text-cyan-400">
                  MINTPY smallbaselineApp.py · CUMULATIVE PHASE CORRECTION STEPPER
                </div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Toggle Cumulative Corrections (Live Sync with Deformation Map &amp; Time-Series)
                </h2>
              </div>
              <div className="font-mono text-xs text-emerald-300 tabular-nums">
                Active: Stage {mintpyStage + 1} / 6 · {activeStageDef.smallbaselineSteps}
              </div>
            </div>

            {/* 6 Interactive Cumulative Correction Buttons */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-6">
              {MINTPY_CORRECTION_STAGES.map((stage) => {
                const isCurrent = mintpyStage === stage.index;
                const isApplied = stage.index <= mintpyStage;
                return (
                  <button
                    key={stage.index}
                    type="button"
                    onClick={() => onChangeMintPyStage(stage.index)}
                    className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      isCurrent
                        ? 'border-cyan-400 bg-cyan-500/18 shadow-[0_0_24px_rgba(34,211,238,0.16)]'
                        : isApplied
                          ? 'border-emerald-500/40 bg-emerald-500/8 hover:border-cyan-400/50'
                          : 'border-[#1B2C47] bg-[#060C18] opacity-75 hover:opacity-100 hover:border-[#2B4369]'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className={isCurrent ? 'text-cyan-300 font-bold' : isApplied ? 'text-emerald-400' : 'text-slate-500'}>
                        {stage.smallbaselineSteps}
                      </span>
                      {isApplied && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                    </div>
                    <div className="mt-1.5 font-display text-xs font-semibold text-slate-100 leading-snug">
                      {stage.label}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-slate-400 line-clamp-2">
                      {stage.removedArtifact}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Full 10-Stage smallbaselineApp.py Pipeline Progress Bar */}
            <div className="rounded-xl border border-[#16253E] bg-[#060C18] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-cyan-300 font-semibold">
                  smallbaselineApp.py Execution Trace: {activeStageDef.cliCommand}
                </span>
                <span className="text-slate-400">{activeStageDef.description}</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5 lg:grid-cols-10">
                {MINTPY_10_PIPELINE_STEPS.map((st) => {
                  const done = st.stageIndex <= mintpyStage;
                  return (
                    <button
                      key={st.stepNum}
                      type="button"
                      onClick={() => onChangeMintPyStage(st.stageIndex)}
                      className={`rounded-md border px-2 py-1.5 text-left font-mono transition-colors cursor-pointer ${
                        done
                          ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200'
                          : 'border-[#182840] bg-[#091223] text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      <div className="text-[9px] font-bold">STEP {String(st.stepNum).padStart(2, '0')}</div>
                      <div className="truncate text-[10px] text-slate-200">{st.name}</div>
                      <div className="truncate text-[9px] text-slate-400">{st.script}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Per-Acquisition Residual Phase RMS (mm) + 3xMAD Outlier Threshold & Live Time-Series */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Left 7 Cols: Residual Phase RMS Bar Chart with 3xMAD Threshold */}
            <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-4 xl:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#162338] pb-3">
                <div>
                  <div className="font-mono text-[11px] text-cyan-400">
                    ACQUISITION QUALITY DIAGNOSTIC · {baseRegion.city.toUpperCase()}
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    Per-Acquisition Residual Phase RMS (mm) &amp; 3 × MAD Outlier Threshold
                  </h3>
                </div>
                <div className="font-mono text-xs tabular-nums">
                  <span className="text-slate-400">Outliers: </span>
                  <span className={rmsResult.outlierCount > 0 ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
                    {rmsResult.outlierCount} / {rmsResult.epochs.length}
                  </span>
                </div>
              </div>

              {/* RMS Statistical Readout Row */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono tabular-nums">
                <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-2.5">
                  <div className="text-[10px] text-slate-400">Mean Phase RMS</div>
                  <div className="mt-0.5 text-base font-bold text-cyan-300">
                    {rmsResult.meanRmsMm.toFixed(2)} mm
                  </div>
                </div>
                <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-2.5">
                  <div className="text-[10px] text-slate-400">Median RMS</div>
                  <div className="mt-0.5 text-base font-bold text-slate-100">
                    {rmsResult.medianRmsMm.toFixed(2)} mm
                  </div>
                </div>
                <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-2.5">
                  <div className="text-[10px] text-slate-400">Scaled MAD</div>
                  <div className="mt-0.5 text-base font-bold text-amber-300">
                    ±{rmsResult.madMm.toFixed(2)} mm
                  </div>
                </div>
                <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-2.5">
                  <div className="text-[10px] text-slate-400">3 × MAD Cutoff</div>
                  <div className="mt-0.5 text-base font-bold text-rose-400">
                    {rmsResult.threshold3MadMm.toFixed(2)} mm
                  </div>
                </div>
              </div>

              <div className="h-64 w-full rounded-lg border border-[#16253E] bg-[#050A14] p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rmsResult.epochs} margin={{ top: 14, right: 16, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#16243A" />
                    <XAxis
                      dataKey="date"
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                      minTickGap={22}
                    />
                    <YAxis
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                      unit=" mm"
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
                    <ReferenceLine
                      y={rmsResult.threshold3MadMm}
                      stroke="#F43F5E"
                      strokeDasharray="6 4"
                      strokeWidth={1.8}
                      label={{
                        value: `3×MAD (${rmsResult.threshold3MadMm} mm)`,
                        position: 'insideTopRight',
                        fill: '#FDA4AF',
                        fontSize: 10,
                        fontFamily: 'JetBrains Mono',
                      }}
                    />
                    <Bar dataKey="rmsMm" name="Epoch Residual RMS (mm)" radius={[3, 3, 0, 0]}>
                      {rmsResult.epochs.map((ep, idx) => (
                        <Cell key={idx} fill={ep.isOutlier ? '#F43F5E' : '#22D3EE'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Epochs exceeding <span className="font-mono text-rose-300">Median + 3 × MAD</span> are flagged in crimson as noisy acquisitions (monsoon wet-delay spikes or unwrapping residuals) for exclusion prior to final MintPy velocity inversion.
              </p>
            </section>

            {/* Right 5 Cols: Live Stage Effect on Selected Station Time-Series */}
            <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-4 xl:col-span-5">
              <div className="flex items-start justify-between gap-2 border-b border-[#162338] pb-3">
                <div>
                  <div className="font-mono text-[11px] text-emerald-400">
                    STAGE IMPACT ON PS TRAJECTORY
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    Current Stage vs. Final DEM-Corrected LOS
                  </h3>
                </div>
                <select
                  aria-label="Select PS station for stage comparison"
                  value={activeBaseStation?.id ?? ''}
                  onChange={(e) => onSelectStation(e.target.value)}
                  className="max-w-[165px] truncate rounded-lg border border-[#243959] bg-[#060C18] px-2.5 py-1 text-[11px] text-slate-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
                >
                  {baseRegion.points.map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.id} — {pt.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="h-64 w-full rounded-lg border border-[#16253E] bg-[#050A14] p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={stageSeriesComparison} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#16243A" />
                    <XAxis
                      dataKey="date"
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                      minTickGap={22}
                    />
                    <YAxis
                      stroke="#64748B"
                      tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                      unit=" mm"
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
                    <Line
                      type="monotone"
                      dataKey="finalCorrectedMm"
                      name="Final Corrected (Stage 6)"
                      stroke="#10B981"
                      strokeDasharray="4 4"
                      strokeWidth={1.6}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="stagedLosMm"
                      name={`Active: ${activeStageDef.shortLabel}`}
                      stroke="#22D3EE"
                      strokeWidth={2.2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-3 text-xs space-y-1 font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Apparent LOS Velocity (Stage {mintpyStage + 1})</span>
                  <span className="text-cyan-300 font-semibold">
                    {activeStagedStation?.velocityLosMmYr.toFixed(1) ?? '0.0'} mm/yr
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Calibrated LOS Velocity (Stage 6)</span>
                  <span className="text-emerald-400 font-semibold">
                    {activeBaseStation?.velocityLosMmYr.toFixed(1) ?? '0.0'} mm/yr
                  </span>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: INVERSE-VELOCITY (1/v) SLOPE-FAILURE EARLY WARNING & WARDS     */}
      {/* ===================================================================== */}
      {activeTab === 'inverse-velocity' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between border-b border-[#162338] pb-4">
              <div>
                <div className="font-mono text-[11px] text-rose-400 font-semibold">
                  IIRS-ISRO HIMALAYAN &amp; URBAN CORRIDOR KINEMATICS · FUKUZONO (1985) 1/v METHOD
                </div>
                <h2 className="mt-0.5 font-display text-lg font-bold text-slate-50">
                  Inverse-Velocity (1/v) Slope-Failure Early Warning &amp; Ward Inspector
                </h2>
                <p className="mt-1 max-w-3xl text-xs text-slate-400 leading-relaxed">
                  Tracks accelerating deformation corridors by plotting inverse velocity (<span className="font-mono text-slate-200">1/v</span> in days/mm) against time and linearly extrapolating <span className="font-mono text-rose-300">1/v → 0</span> to flag potential onset windows for geotechnical intervention.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSelectRegion(activeWard.regionId);
                  onNavigate('map');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer whitespace-nowrap shrink-0"
              >
                <MapPin className="h-3.5 w-3.5" />
                Fly to {activeWard.cityLabel.split(',')[0]} on Map
              </button>
            </div>

            {/* Ward / Corridor Preset Selector */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {INVERSE_VELOCITY_WARDS.map((ward) => {
                const isSelected = ward.id === activeWard.id;
                return (
                  <button
                    key={ward.id}
                    type="button"
                    onClick={() => setSelectedWardId(ward.id)}
                    className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-rose-400/75 bg-rose-500/12'
                        : 'border-[#1B2C47] bg-[#060C18] hover:border-cyan-400/50'
                    }`}
                  >
                    <div className="font-mono text-[10px] text-slate-400">{ward.corridorType}</div>
                    <div className="mt-1 font-display text-xs font-semibold text-slate-100 leading-snug">
                      {ward.name}
                    </div>
                    <div
                      className={`mt-1.5 font-mono text-[10px] font-semibold ${
                        ward.alertStatus === 'Accelerating Creep'
                          ? 'text-rose-400'
                          : ward.alertStatus === 'Elevated Watch'
                            ? 'text-amber-300'
                            : 'text-cyan-300'
                      }`}
                    >
                      {ward.alertStatus}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Ward KPI Strip */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 font-mono tabular-nums">
              <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-3.5">
                <div className="text-[10px] text-slate-400">Extrapolated Onset Window (1/v → 0)</div>
                <div className="mt-1 text-lg font-bold text-rose-400">
                  {invVelAnalysis.daysToOnsetMin !== null && invVelAnalysis.daysToOnsetMax !== null
                    ? `+${invVelAnalysis.daysToOnsetMin} to +${invVelAnalysis.daysToOnsetMax} days`
                    : 'Non-Critical / Asymptotic'}
                </div>
                <div className="text-[10px] text-slate-500">
                  Intercept T_f ≈ Day {invVelAnalysis.estimatedOnsetDay ?? 'N/A'} (from D+{invVelAnalysis.currentDay})
                </div>
              </div>

              <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-3.5">
                <div className="text-[10px] text-slate-400">Latest Inverse Velocity (1/v)</div>
                <div className="mt-1 text-lg font-bold text-cyan-300">
                  {invVelAnalysis.currentInvVelDaysPerMm.toFixed(2)}{' '}
                  <span className="text-xs font-normal text-slate-400">days/mm</span>
                </div>
                <div className="text-[10px] text-slate-500">
                  Slope d(1/v)/dt = {invVelAnalysis.regressionSlope.toFixed(4)}
                </div>
              </div>

              <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-3.5">
                <div className="text-[10px] text-slate-400">Instantaneous Creep Rate (v)</div>
                <div className="mt-1 text-lg font-bold text-amber-300">
                  {(invVelAnalysis.currentVelocityMmDay * 365.25).toFixed(1)}{' '}
                  <span className="text-xs font-normal text-slate-400">mm/yr eq.</span>
                </div>
                <div className="text-[10px] text-slate-500">
                  {invVelAnalysis.currentVelocityMmDay.toFixed(3)} mm/day
                </div>
              </div>

              <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-3.5">
                <div className="text-[10px] text-slate-400">Linear Fit Quality (R²)</div>
                <div className="mt-1 text-lg font-bold text-emerald-400">
                  {invVelAnalysis.regressionR2.toFixed(3)}
                </div>
                <div className="text-[10px] text-slate-500">Station: {activeWard.stationRef}</div>
              </div>
            </div>

            {/* Dual Plots: 1/v Extrapolation + Cumulative Accelerating Displacement */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="space-y-2 xl:col-span-7">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-cyan-300 font-semibold">
                    Inverse-Velocity (1/v in days/mm) &amp; Linear Extrapolation to Zero
                  </span>
                  <span className="text-rose-300">1/v → 0 Onset Intercept</span>
                </div>
                <div className="h-72 w-full rounded-lg border border-[#16253E] bg-[#050A14] p-2.5">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={invVelAnalysis.samples}
                      margin={{ top: 12, right: 20, left: -6, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#16243A" />
                      <XAxis
                        dataKey="label"
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                        minTickGap={18}
                      />
                      <YAxis
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                        unit=" d/mm"
                        domain={[0, 'auto']}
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
                      <ReferenceLine y={0} stroke="#F43F5E" strokeWidth={1.5} />
                      <ReferenceLine
                        x={`D+${invVelAnalysis.currentDay}`}
                        stroke="#38BDF8"
                        strokeDasharray="4 4"
                        label={{
                          value: 'Latest SAR Pass',
                          position: 'insideTopLeft',
                          fill: '#7DD3FC',
                          fontSize: 10,
                          fontFamily: 'JetBrains Mono',
                        }}
                      />
                      <Line
                        type="linear"
                        dataKey="extrapolatedLine"
                        name="Linear Extrapolation (1/v → 0)"
                        stroke="#F43F5E"
                        strokeDasharray="6 4"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Scatter
                        dataKey="inverseVelocityDaysPerMm"
                        name="Observed 1/v (days/mm)"
                        fill="#22D3EE"
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-2 xl:col-span-5">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-amber-300 font-semibold">
                    Observed Cumulative Displacement (mm)
                  </span>
                  <span className="text-slate-400">Accelerating Phase</span>
                </div>
                <div className="h-72 w-full rounded-lg border border-[#16253E] bg-[#050A14] p-2.5">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={invVelAnalysis.samples.filter((s) => s.cumulativeDispMm !== null)}
                      margin={{ top: 12, right: 16, left: -10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#16243A" />
                      <XAxis
                        dataKey="label"
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                        minTickGap={18}
                      />
                      <YAxis
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                        unit=" mm"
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
                      <Line
                        type="monotone"
                        dataKey="cumulativeDispMm"
                        name="Cumulative LOS Disp (mm)"
                        stroke="#F59E0B"
                        strokeWidth={2.2}
                        dot={{ r: 2.5, fill: '#F59E0B' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Ward Context + Mandatory Non-Predictive Guardrail */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-3.5 text-xs text-slate-300 space-y-1">
                <div className="font-mono text-[11px] font-semibold text-cyan-300">
                  Ward Geotechnical Setting — {activeWard.name}
                </div>
                <p className="leading-relaxed">{activeWard.geotechnicalSetting}</p>
              </div>
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/8 p-3.5 text-xs text-amber-200/95">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <p className="leading-relaxed">
                  <strong className="font-semibold text-amber-300">Non-Predictive Scientific Notice:</strong>{' '}
                  Inverse-velocity (<span className="font-mono">1/v → 0</span>) extrapolations model kinematic acceleration trends for research and NDMA early-warning prioritization only. They do <strong>not</strong> constitute deterministic predictions of slope collapse or structural failure and require real-time piezometer, inclinometer, and borehole validation.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: SAR VIEWING GEOMETRY & MULTI-BAND PENETRATION LAB              */}
      {/* ===================================================================== */}
      {activeTab === 'sar-geometry' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Left 5 Cols: Interactive Controls */}
            <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-5 xl:col-span-5">
              <div className="border-b border-[#162338] pb-3">
                <div className="font-mono text-[11px] text-cyan-400">
                  SIDE-LOOKING RADAR PHYSICS SIMULATOR
                </div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  Viewing Geometry &amp; Multi-Band Parameters
                </h2>
              </div>

              {/* Radar Band Selector */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-300">Radar Frequency Band</div>
                <div className="grid grid-cols-2 gap-2">
                  {SAR_BAND_SPECS.map((b) => {
                    const selected = b.id === bandId;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setBandId(b.id)}
                        className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-cyan-400 bg-cyan-500/15 text-slate-50'
                            : 'border-[#1B2C47] bg-[#060C18] text-slate-300 hover:border-[#2C456E]'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-xs font-semibold">
                          <span>{b.name}</span>
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: b.color }} />
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                          {b.frequencyGhz} GHz · BW {b.pulseBandwidthMhz} MHz
                        </div>
                        <div className="mt-0.5 truncate text-[10px] text-slate-500">{b.missions}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Look / Incidence Angle Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-300">Look / Incidence Angle (θ)</span>
                  <span className="font-mono font-bold text-cyan-300 tabular-nums">{incidenceDeg}°</span>
                </div>
                <input
                  type="range"
                  aria-label="Look incidence angle in degrees"
                  min={20}
                  max={60}
                  step={1}
                  value={incidenceDeg}
                  onChange={(e) => setIncidenceDeg(Number(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
                <div className="flex justify-between font-mono text-[10px] text-slate-500">
                  <span>20° (Steep Look)</span>
                  <span>38° (NISAR/EOS-04)</span>
                  <span>60° (Shallow Look)</span>
                </div>
              </div>

              {/* Terrain Slope Angle Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-300">Terrain Slope Angle (θ_s)</span>
                  <span className="font-mono font-bold text-amber-300 tabular-nums">{slopeDeg}°</span>
                </div>
                <input
                  type="range"
                  aria-label="Terrain slope angle in degrees"
                  min={0}
                  max={50}
                  step={1}
                  value={slopeDeg}
                  onChange={(e) => setSlopeDeg(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {TERRAIN_SLOPE_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setSlopeDeg(p.slope)}
                      className={`rounded-md border px-2 py-1 font-mono text-[10px] cursor-pointer whitespace-nowrap ${
                        slopeDeg === p.slope
                          ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                          : 'border-[#1B2C47] bg-[#060C18] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Surface Dielectric / Canopy Medium Selector */}
              <div className="space-y-1.5">
                <label htmlFor="sar-medium-select" className="block text-xs font-medium text-slate-300">
                  Soil Moisture / Canopy Dielectric Medium
                </label>
                <select
                  id="sar-medium-select"
                  value={mediumId}
                  onChange={(e) => setMediumId(e.target.value as TerrainMediumId)}
                  className="w-full rounded-lg border border-[#243959] bg-[#060C18] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
                >
                  {TERRAIN_MEDIA.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} (ε&apos;={m.epsReal}, ε&apos;&apos;={m.epsImag})
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {/* Right 7 Cols: Live Geometry Diagram + Formula Outputs + Skin Depth Chart */}
            <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-5 xl:col-span-7">
              {/* Formula & Geometric Distortion Metrics */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 font-mono tabular-nums">
                <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-3">
                  <div className="text-[10px] text-slate-400">Ground Range Res GR_r</div>
                  <div className="mt-1 text-lg font-bold text-cyan-300">
                    {sarGeo.slopeGroundRangeResM !== null
                      ? `${sarGeo.slopeGroundRangeResM.toFixed(2)} m`
                      : 'LAYOVER ∞'}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Flat GR: {sarGeo.flatGroundRangeResM} m · SR: {sarGeo.slantRangeResM} m
                  </div>
                </div>

                <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-3">
                  <div className="text-[10px] text-slate-400">Facing-Slope Distortion</div>
                  <div
                    className={`mt-1 text-sm font-bold ${
                      sarGeo.facingDistortion === 'Layover Inversion'
                        ? 'text-rose-400'
                        : sarGeo.facingDistortion === 'Severe Foreshortening'
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                    }`}
                  >
                    {sarGeo.facingDistortion}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Compression: {(sarGeo.foreshorteningRatio * 100).toFixed(0)}% · Back: {sarGeo.backSlopeStatus.split(' ')[0]}
                  </div>
                </div>

                <div className="rounded-lg border border-[#16253E] bg-[#060C18] p-3">
                  <div className="text-[10px] text-slate-400">Skin Depth (δ_p)</div>
                  <div className="mt-1 text-lg font-bold text-emerald-400">
                    {sarGeo.skinDepthCm >= 100
                      ? `${(sarGeo.skinDepthCm / 100).toFixed(2)} m`
                      : `${sarGeo.skinDepthCm.toFixed(1)} cm`}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    λ = {sarGeo.band.wavelengthCm} cm · {sarGeo.band.shortName}
                  </div>
                </div>
              </div>

              {/* Live Mathematical Formula Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1E3352] bg-[#050A14] px-3.5 py-2.5 font-mono text-xs">
                <span className="text-cyan-300">
                  GR<sub className="text-[9px]">r</sub> = (c · τ) / [2 · sin(θ − θ<sub className="text-[9px]">s</sub>)]
                </span>
                <span className="text-slate-400 tabular-nums">
                  θ = {incidenceDeg}°, θ_s = {slopeDeg}° · Shadow limit: θ_s &gt; {sarGeo.criticalShadowSlopeDeg}°
                </span>
              </div>

              {/* Live Dynamic Side-Looking SAR Geometry SVG Diagram */}
              <div className="rounded-xl border border-[#16253E] bg-[#050A14] p-3">
                <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] text-slate-400">
                  <span>SIDE-LOOKING SAR RELIEF DISTORTION GEOMETRY</span>
                  <span>
                    Back-Slope:{' '}
                    <strong
                      className={
                        sarGeo.backSlopeStatus.includes('Shadow')
                          ? 'text-rose-400'
                          : 'text-emerald-400'
                      }
                    >
                      {sarGeo.backSlopeStatus}
                    </strong>
                  </span>
                </div>
                <svg
                  viewBox="0 0 430 205"
                  className="h-48 w-full"
                  role="img"
                  aria-label="Interactive SAR viewing geometry and slope relief distortion diagram"
                >
                  {/* Ground Datum */}
                  <line x1="16" y1={svgGeo.baseY} x2="414" y2={svgGeo.baseY} stroke="#334155" strokeWidth="1.5" />

                  {/* Terrain Ridge Polygon */}
                  <polygon
                    points={`${svgGeo.leftFootX},${svgGeo.baseY} ${svgGeo.peakX},${svgGeo.peakY} ${svgGeo.rightFootX},${svgGeo.baseY}`}
                    fill={
                      sarGeo.facingDistortion === 'Layover Inversion'
                        ? 'rgba(244, 63, 94, 0.22)'
                        : 'rgba(34, 211, 238, 0.14)'
                    }
                    stroke="#64748B"
                    strokeWidth="1.5"
                  />

                  {/* Highlight Facing Slope */}
                  <line
                    x1={svgGeo.leftFootX}
                    y1={svgGeo.baseY}
                    x2={svgGeo.peakX}
                    y2={svgGeo.peakY}
                    stroke={
                      sarGeo.facingDistortion === 'Layover Inversion'
                        ? '#F43F5E'
                        : sarGeo.facingDistortion === 'Severe Foreshortening'
                          ? '#F59E0B'
                          : '#22D3EE'
                    }
                    strokeWidth="3"
                  />

                  {/* Highlight Back Slope (Radar Shadow if slope > 90 - theta) */}
                  <line
                    x1={svgGeo.peakX}
                    y1={svgGeo.peakY}
                    x2={svgGeo.rightFootX}
                    y2={svgGeo.baseY}
                    stroke={sarGeo.backSlopeStatus.includes('Shadow') ? '#E11D48' : '#10B981'}
                    strokeWidth="3"
                    strokeDasharray={sarGeo.backSlopeStatus.includes('Shadow') ? '5 3' : undefined}
                  />

                  {/* Radar Shadow Zone Shading */}
                  {sarGeo.backSlopeStatus.includes('Shadow') && (
                    <polygon
                      points={`${svgGeo.peakX},${svgGeo.peakY} ${svgGeo.rightFootX},${svgGeo.baseY} ${Math.min(410, svgGeo.shadowEndX)},${svgGeo.baseY}`}
                      fill="rgba(225, 29, 72, 0.24)"
                    />
                  )}

                  {/* Vertical Nadir Reference Line at Satellite */}
                  <line
                    x1={svgGeo.satX}
                    y1={svgGeo.satY}
                    x2={svgGeo.satX}
                    y2={svgGeo.baseY}
                    stroke="#475569"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />

                  {/* SAR Slant-Range Beam Rays */}
                  <line
                    x1={svgGeo.satX}
                    y1={svgGeo.satY}
                    x2={svgGeo.leftFootX}
                    y2={svgGeo.baseY}
                    stroke={sarGeo.band.color}
                    strokeOpacity="0.45"
                    strokeDasharray="4 4"
                    strokeWidth="1.4"
                  />
                  <line
                    x1={svgGeo.satX}
                    y1={svgGeo.satY}
                    x2={svgGeo.peakX}
                    y2={svgGeo.peakY}
                    stroke={sarGeo.band.color}
                    strokeWidth="2.2"
                  />
                  <line
                    x1={svgGeo.peakX}
                    y1={svgGeo.peakY}
                    x2={Math.min(410, svgGeo.shadowEndX)}
                    y2={svgGeo.shadowEndY}
                    stroke={sarGeo.backSlopeStatus.includes('Shadow') ? '#F43F5E' : '#38BDF8'}
                    strokeDasharray="3 3"
                    strokeOpacity="0.65"
                    strokeWidth="1.2"
                  />

                  {/* Orbital SAR Platform Node */}
                  <circle cx={svgGeo.satX} cy={svgGeo.satY} r="7" fill="#0A1322" stroke={sarGeo.band.color} strokeWidth="2.2" />
                  <text
                    x={svgGeo.satX + 12}
                    y={svgGeo.satY + 4}
                    fill="#E2E8F0"
                    fontSize="10"
                    fontFamily="JetBrains Mono"
                  >
                    SAR ({sarGeo.band.shortName}) · θ={incidenceDeg}°
                  </text>

                  {/* Slope & Zone Labels */}
                  <text x={svgGeo.peakX - 36} y={svgGeo.peakY - 8} fill="#CBD5E1" fontSize="9.5" fontFamily="JetBrains Mono">
                    Slope θ_s={slopeDeg}°
                  </text>
                  <text x="20" y="196" fill="#94A3B8" fontSize="9.5" fontFamily="JetBrains Mono">
                    Near Range
                  </text>
                  <text x="352" y="196" fill="#94A3B8" fontSize="9.5" fontFamily="JetBrains Mono">
                    Far Range
                  </text>
                </svg>
              </div>

              {/* 4-Band Skin Depth Comparison Chart */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-emerald-400 font-semibold">
                    Multi-Band Soil / Canopy Skin Depth (δ_p, cm)
                  </span>
                  <span className="text-slate-400">{sarGeo.medium.label}</span>
                </div>
                <div className="h-44 w-full rounded-lg border border-[#16253E] bg-[#050A14] p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={sarGeo.bandSkinDepthComparison}
                      margin={{ top: 8, right: 16, left: -8, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#16243A" />
                      <XAxis
                        dataKey="label"
                        stroke="#64748B"
                        tick={{ fill: '#CBD5E1', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                      />
                      <YAxis
                        stroke="#64748B"
                        tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                        unit=" cm"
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
                      <Bar dataKey="skinDepthCm" name="Skin Depth δ_p (cm)" radius={[4, 4, 0, 0]}>
                        {sarGeo.bandSkinDepthComparison.map((item) => (
                          <Cell
                            key={item.bandId}
                            fill={item.color}
                            fillOpacity={item.bandId === bandId ? 1 : 0.45}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
