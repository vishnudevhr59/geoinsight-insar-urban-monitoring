import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Mountain,
  ShieldAlert,
  Sparkles,
  Waves,
  X,
} from 'lucide-react';
import { computeRegionSummary } from '../../data/regions';
import {
  AiHotspotAnalysisResult,
  ModuleId,
  PROVENANCE_LABELS,
  RegionDataset,
  SensorMissionPreset,
} from '../../types/insar';
import { riskClassColor } from '../../utils/mintpyParser';

interface AiAnalystDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  region: RegionDataset;
  activeMission: SensorMissionPreset;
  selectedZoneName: string;
  onSelectZoneName: (zoneName: string) => void;
  cachedResult: AiHotspotAnalysisResult | null;
  onAnalysisComplete: (regionId: string, result: AiHotspotAnalysisResult) => void;
  onOpenFullBriefing: (module: ModuleId) => void;
}

export const AiAnalystDrawer: React.FC<AiAnalystDrawerProps> = ({
  isOpen,
  onClose,
  region,
  activeMission,
  selectedZoneName,
  onSelectZoneName,
  cachedResult,
  onAnalysisComplete,
  onOpenFullBriefing,
}) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const summaryStats = useMemo(() => computeRegionSummary(region), [region]);
  const fullBasinLabel = `Full Study Basin — ${region.name}`;

  const zoneOptions = useMemo(() => {
    const base = [fullBasinLabel, ...region.hotspots.map((hs) => hs.name)];
    if (selectedZoneName && !base.includes(selectedZoneName)) {
      base.push(selectedZoneName);
    }
    return base;
  }, [fullBasinLabel, region.hotspots, selectedZoneName]);

  const effectiveZoneName = selectedZoneName || fullBasinLabel;

  const matchedHotspot = useMemo(
    () => region.hotspots.find((hs) => hs.name === effectiveZoneName) ?? null,
    [region.hotspots, effectiveZoneName]
  );

  const prioritizedStations = useMemo(() => {
    const copy = [...region.points];
    if (matchedHotspot?.correlatedStationIds?.length) {
      const idSet = new Set(matchedHotspot.correlatedStationIds);
      copy.sort((a, b) => {
        const aIn = idSet.has(a.id) ? 0 : 1;
        const bIn = idSet.has(b.id) ? 0 : 1;
        if (aIn !== bIn) return aIn - bIn;
        return a.velocityVerticalMmYr - b.velocityVerticalMmYr;
      });
    } else {
      copy.sort((a, b) => a.velocityVerticalMmYr - b.velocityVerticalMmYr);
    }
    return copy;
  }, [region.points, matchedHotspot]);

  const triggerDownload = (blob: Blob, filename: string, msg: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setExportNotice(msg);
    window.setTimeout(() => setExportNotice(null), 3200);
  };

  const handleExportCSV = () => {
    const correlatedIds = new Set(matchedHotspot?.correlatedStationIds ?? []);
    const header = [
      'station_id',
      'station_name',
      'district',
      'lat',
      'lng',
      'in_focused_zone',
      'velocity_los_mm_yr',
      'velocity_vertical_mm_yr',
      'velocity_uncertainty_sigma_mm_yr',
      'elevation_residual_m',
      'temporal_coherence',
      'infrastructure_risk',
      'infrastructure_asset',
      'primary_mechanism',
      'sensor_mission',
      'data_provenance',
      'ai_report_reference_id',
    ];
    const rows = prioritizedStations.map((pt) => [
      pt.id,
      `"${pt.name.replace(/"/g, '""')}"`,
      `"${pt.district.replace(/"/g, '""')}"`,
      pt.lat.toFixed(5),
      pt.lng.toFixed(5),
      matchedHotspot ? (correlatedIds.has(pt.id) ? 'true' : 'false') : 'true',
      pt.velocityLosMmYr.toFixed(2),
      pt.velocityVerticalMmYr.toFixed(2),
      pt.velocityUncertaintyMmYr.toFixed(2),
      pt.elevationResidualM.toFixed(2),
      pt.temporalCoherence.toFixed(3),
      pt.infrastructureRisk,
      `"${pt.infrastructureAsset.replace(/"/g, '""')}"`,
      `"${pt.primaryMechanism}"`,
      `"${activeMission.name}"`,
      `"${PROVENANCE_LABELS[region.provenance].label}"`,
      `"${cachedResult?.analysis.reportReferenceId ?? 'UNGENERATED'}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    triggerDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `geoinsight_${region.id}_${activeMission.id}_summary.csv`,
      `Exported CSV (${prioritizedStations.length} PS points)`
    );
  };

  const handleExportGeoJSON = () => {
    const features = [
      ...prioritizedStations.map((pt) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [Number(pt.lng.toFixed(6)), Number(pt.lat.toFixed(6)), pt.elevationM],
        },
        properties: {
          featureType: 'persistent_scatterer',
          stationId: pt.id,
          name: pt.name,
          velocityLosMmYr: pt.velocityLosMmYr,
          velocityVerticalMmYr: pt.velocityVerticalMmYr,
          velocityUncertaintyMmYr: pt.velocityUncertaintyMmYr,
          elevationResidualM: pt.elevationResidualM,
          temporalCoherence: pt.temporalCoherence,
          infrastructureRisk: pt.infrastructureRisk,
          infrastructureAsset: pt.infrastructureAsset,
          primaryMechanism: pt.primaryMechanism,
        },
      })),
      ...region.hotspots.map((hs) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [Number(hs.lng.toFixed(6)), Number(hs.lat.toFixed(6))],
        },
        properties: {
          featureType: 'deformation_hotspot',
          hotspotId: hs.id,
          name: hs.name,
          radiusMeters: hs.radiusMeters,
          maxVelocityMmYr: hs.maxVelocityMmYr,
          infrastructureRisk: hs.infrastructureRisk,
          geophysicalContext: hs.geophysicalContext,
        },
      })),
    ];

    const payload = {
      type: 'FeatureCollection',
      metadata: {
        platform: 'GEOINSIGHT AI — ISRO EOS-04 / NISAR Workbench',
        region: region.name,
        targetZoneName: effectiveZoneName,
        sensorMission: activeMission.name,
        dataProvenance: PROVENANCE_LABELS[region.provenance].label,
        exportedAt: new Date().toISOString(),
        isroNdmaBriefing: cachedResult
          ? {
              reportReferenceId: cachedResult.analysis.reportReferenceId,
              executiveSummary: cachedResult.analysis.executiveSummary,
              geophysicalCorrelations: cachedResult.analysis.geophysicalCorrelations,
              ndmaActionPlan: cachedResult.analysis.ndmaActionPlan,
              scientificDisclaimer: cachedResult.analysis.scientificDisclaimer,
            }
          : null,
      },
      features,
    };

    triggerDownload(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/geo+json;charset=utf-8' }),
      `geoinsight_${region.id}_${activeMission.id}_summary.geojson`,
      `Exported GeoJSON (${features.length} features)`
    );
  };

  const handleGenerateBriefing = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const topStations = prioritizedStations.slice(0, 12).map((p) => ({
        id: p.id,
        name: p.name,
        district: p.district,
        landUse: p.landUse,
        velocityVerticalMmYr: p.velocityVerticalMmYr,
        velocityLosMmYr: p.velocityLosMmYr,
        velocityUncertaintyMmYr: p.velocityUncertaintyMmYr,
        elevationResidualM: p.elevationResidualM,
        infrastructureRisk: p.infrastructureRisk,
        infrastructureAsset: p.infrastructureAsset,
        primaryMechanism: p.primaryMechanism,
        cumulativeVerticalMm: p.cumulativeVerticalMm,
        temporalCoherence: p.temporalCoherence,
        seasonalAmplitudeMm: p.seasonalAmplitudeMm,
        accelerationMmYr2: p.accelerationMmYr2,
        anomalyFlag: p.anomalyFlag ?? 'None',
      }));

      const res = await fetch('/api/ai/hotspot-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          regionName: `${region.name} (${region.city}, ${region.country})`,
          targetZoneName: effectiveZoneName,
          sensorMissionName: `${activeMission.name} (${activeMission.band}, λ = ${activeMission.wavelengthCm} cm)`,
          dataProvenance: PROVENANCE_LABELS[region.provenance].label,
          satelliteSource: region.satelliteSource,
          monitoringPeriod: `${region.monitoringStart} to ${region.monitoringEnd}`,
          summaryStats,
          topStations,
          hotspots: region.hotspots,
        }),
      });

      const data = (await res.json()) as AiHotspotAnalysisResult & {
        error?: string;
        hint?: string;
      };
      if (!res.ok) {
        throw new Error(
          [data.error, data.hint].filter(Boolean).join(' ') || `Request failed (HTTP ${res.status})`
        );
      }

      onAnalysisComplete(region.id, data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate AI briefing.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-40 flex justify-end">
          {/* Scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#040810]/65 backdrop-blur-[2px]"
            aria-hidden="true"
          />

          {/* Slide-Over Glass Panel */}
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            aria-label="ISRO / NDMA AI Deformation Analyst"
            className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[#1E3352] bg-[#070E1B]/95 shadow-[-24px_0_64px_rgba(0,0,0,0.65)] backdrop-blur-xl"
          >
            {/* Sticky Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#182944] px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <span className="font-semibold text-cyan-300">ISRO / NDMA AI DEFORMATION ANALYST</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-amber-300">{PROVENANCE_LABELS[region.provenance].short}</span>
                </div>
                <h2 className="mt-0.5 font-display text-lg font-bold text-slate-50 truncate">
                  {region.city} Geophysical Risk Briefing
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close AI Deformation Analyst"
                className="rounded-lg border border-[#1E3250] bg-[#0B1528] p-1.5 text-slate-400 transition-colors hover:border-cyan-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Target Zone Selector + Action Row */}
              <div className="rounded-xl border border-[#192B47] bg-[#091223] p-4 space-y-3">
                <div className="space-y-1">
                  <label htmlFor="drawer-zone-select" className="block text-[11px] font-medium text-slate-400">
                    Focused Deformation Zone / Corridor
                  </label>
                  <select
                    id="drawer-zone-select"
                    value={effectiveZoneName}
                    onChange={(e) => onSelectZoneName(e.target.value)}
                    className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
                  >
                    {zoneOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateBriefing}
                    disabled={loading}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2.5 text-xs font-bold text-slate-950 transition-colors hover:bg-cyan-300 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    {loading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {loading
                      ? 'Synthesizing Briefing...'
                      : cachedResult
                        ? 'Refresh ISRO/NDMA Briefing'
                        : 'Generate ISRO/NDMA Briefing'}
                  </button>

                  <button
                    type="button"
                    onClick={handleExportGeoJSON}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#243959] bg-[#0C172B] px-3 py-2.5 text-xs font-medium text-cyan-200 hover:border-cyan-400 cursor-pointer whitespace-nowrap"
                  >
                    <FileJson className="h-3.5 w-3.5" />
                    GeoJSON
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCSV}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#243959] bg-[#0C172B] px-3 py-2.5 text-xs font-medium text-emerald-300 hover:border-emerald-400 cursor-pointer whitespace-nowrap"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    CSV
                  </button>
                </div>

                {exportNotice && (
                  <div className="flex items-center gap-2 font-mono text-[11px] text-emerald-300">
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    <span>{exportNotice}</span>
                  </div>
                )}
              </div>

              {/* Error State */}
              {errorMsg && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/35 p-3.5 text-xs text-rose-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <p className="leading-relaxed">{errorMsg}</p>
                </div>
              )}

              {/* Loading State */}
              {loading && (
                <div className="rounded-xl border border-[#192B47] bg-[#091223] p-8 text-center space-y-2.5">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-cyan-400" />
                  <div className="font-display text-xs font-semibold text-slate-100">
                    Evaluating {activeMission.shortName} PS-InSAR Telemetry...
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Correlating subsidence velocities, seasonal monsoon rebound, and structural corridors.
                  </p>
                </div>
              )}

              {/* Empty Prompt State */}
              {!loading && !cachedResult && !errorMsg && (
                <div className="rounded-xl border border-[#192B47] bg-[#091223] p-6 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                    <Sparkles className="h-4 w-4" />
                    <span>Instant Geophysical Correlation Ready</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">
                    Generate a structured ISRO/NDMA-style Technical Assessment for{' '}
                    <strong className="text-slate-100">{effectiveZoneName}</strong> using{' '}
                    <span className="font-mono text-cyan-300">{activeMission.shortName}</span>{' '}
                    ({region.points.length} PS scatterers, peak{' '}
                    <span className="font-mono text-rose-400">
                      {summaryStats.maxSubsidenceLosVelMmYr.toFixed(1)} mm/yr LOS
                    </span>
                    ).
                  </p>
                  <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px] tabular-nums">
                    <div className="rounded-lg border border-[#16243B] bg-[#060C18] p-2.5">
                      <div className="text-slate-400">Critical PS</div>
                      <div className="mt-0.5 text-sm font-bold text-rose-400">
                        {summaryStats.criticalCount}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#16243B] bg-[#060C18] p-2.5">
                      <div className="text-slate-400">Moderate PS</div>
                      <div className="mt-0.5 text-sm font-bold text-amber-300">
                        {summaryStats.moderateCount}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#16243B] bg-[#060C18] p-2.5">
                      <div className="text-slate-400">Mean γ</div>
                      <div className="mt-0.5 text-sm font-bold text-emerald-400">
                        {summaryStats.meanCoherence.toFixed(2)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Rendered Briefing Inside Slide-Over */}
              {!loading && cachedResult && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#1A2E4B] bg-[#091223] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="font-semibold text-cyan-300">
                        {cachedResult.analysis.reportReferenceId}
                      </span>
                      <span className="text-sky-300">{cachedResult.provenanceLabel}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-200">
                      {cachedResult.analysis.executiveSummary}
                    </p>
                  </div>

                  {/* 3-Driver Geophysical Correlations */}
                  <div className="space-y-2.5">
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Geophysical Driver Correlations
                    </div>
                    <div className="rounded-xl border border-[#16253D] bg-[#081020] p-3.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                        <Waves className="h-3.5 w-3.5" />
                        Groundwater Extraction &amp; Aquifer Drawdown
                      </div>
                      <p className="text-xs leading-relaxed text-slate-300">
                        {cachedResult.analysis.geophysicalCorrelations.groundwaterExtraction}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#16253D] bg-[#081020] p-3.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                        <Building2 className="h-3.5 w-3.5" />
                        Urban Construction &amp; Tunneling Load
                      </div>
                      <p className="text-xs leading-relaxed text-slate-300">
                        {cachedResult.analysis.geophysicalCorrelations.urbanConstructionLoad}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#16253D] bg-[#081020] p-3.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                        <Mountain className="h-3.5 w-3.5" />
                        Fault Lines &amp; Slope Tectonics
                      </div>
                      <p className="text-xs leading-relaxed text-slate-300">
                        {cachedResult.analysis.geophysicalCorrelations.faultAndSlopeTectonics}
                      </p>
                    </div>
                  </div>

                  {/* Flagged Zones Summary */}
                  <div className="space-y-2">
                    <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Zone Risk Classification
                    </div>
                    {cachedResult.analysis.hotspotFindings.slice(0, 3).map((hf, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-[#16253D] bg-[#081020] p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-100">{hf.zoneName}</span>
                          <span
                            className="font-mono font-semibold"
                            style={{
                              color:
                                hf.infrastructureRisk === 'Critical'
                                  ? '#F43F5E'
                                  : hf.infrastructureRisk === 'Moderate'
                                    ? '#F59E0B'
                                    : '#10B981',
                            }}
                          >
                            {hf.infrastructureRisk}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-cyan-300 tabular-nums">
                          {hf.velocitySummary}
                        </div>
                        <p className="text-[11px] leading-relaxed text-slate-400">
                          {hf.explanation}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Immediate NDMA Instrumentation Checklist */}
                  <div className="rounded-xl border border-[#16253D] bg-[#081020] p-3.5 space-y-2">
                    <div className="font-mono text-[11px] font-semibold text-emerald-400">
                      NDMA Priority Instrumentation &amp; Validation
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {cachedResult.analysis.ndmaActionPlan.immediateInstrumentation
                        .slice(0, 3)
                        .map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2 leading-snug">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{item}</span>
                          </li>
                        ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* Scientific Non-Predictive Guardrail */}
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/8 p-3 text-[11px] text-amber-200/90">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <p className="leading-relaxed">
                  AI-generated interpretations prioritize geotechnical monitoring zones only and do{' '}
                  <strong>not</strong> constitute definitive predictions of structural failure.
                </p>
              </div>
            </div>

            {/* Footer Link to Full Archival Module 06 */}
            <div className="flex items-center justify-between border-t border-[#182944] px-5 py-3.5">
              <span className="font-mono text-[11px] text-slate-400">
                Sensor: <span className="text-cyan-300">{activeMission.shortName}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullBriefing('ai-hotspot');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer whitespace-nowrap"
              >
                <span>Open Full Briefing Page</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
