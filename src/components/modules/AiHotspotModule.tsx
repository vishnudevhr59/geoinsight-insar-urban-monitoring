import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  Layers,
  Loader2,
  Mountain,
  ShieldAlert,
  Sparkles,
  Waves,
  Building2,
} from 'lucide-react';
import { computeRegionSummary } from '../../data/regions';
import {
  AiHotspotAnalysisResult,
  PROVENANCE_LABELS,
  RegionDataset,
  SensorMissionPreset,
} from '../../types/insar';
import { riskClassColor } from '../../utils/mintpyParser';

interface AiHotspotModuleProps {
  region: RegionDataset;
  activeMission: SensorMissionPreset;
  selectedZoneName: string;
  onSelectZoneName: (zoneName: string) => void;
  cachedResult: AiHotspotAnalysisResult | null;
  onAnalysisComplete: (regionId: string, result: AiHotspotAnalysisResult) => void;
}

const PRESET_QUESTIONS = [
  'Correlate peak LOS subsidence velocities with groundwater extraction vs. metro/urban construction load.',
  'Assess Himalayan thrust fault / slope instability risk and prioritize continuous GNSS & inclinometer sites.',
  'Evaluate seasonal monsoon aquifer rebound amplitude and APS correction reliability across critical scatterers.',
];

export const AiHotspotModule: React.FC<AiHotspotModuleProps> = ({
  region,
  activeMission,
  selectedZoneName,
  onSelectZoneName,
  cachedResult,
  onAnalysisComplete,
}) => {
  const [focusQuestion, setFocusQuestion] = useState('');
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

  const triggerDownload = (blob: Blob, filename: string, label: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setExportNotice(label);
    window.setTimeout(() => setExportNotice(null), 3500);
  };

  const handleExportSummaryCSV = () => {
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
      'cumulative_los_mm',
      'cumulative_vertical_mm',
      'temporal_coherence',
      'elevation_residual_m',
      'seasonal_amplitude_mm',
      'acceleration_mm_yr2',
      'infrastructure_risk',
      'infrastructure_asset',
      'primary_mechanism',
      'anomaly_flag',
      'sensor_mission',
      'wavelength_cm',
      'incidence_deg',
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
      pt.cumulativeLosMm.toFixed(2),
      pt.cumulativeVerticalMm.toFixed(2),
      pt.temporalCoherence.toFixed(3),
      pt.elevationResidualM.toFixed(2),
      pt.seasonalAmplitudeMm.toFixed(2),
      pt.accelerationMmYr2.toFixed(2),
      pt.infrastructureRisk,
      `"${pt.infrastructureAsset.replace(/"/g, '""')}"`,
      `"${pt.primaryMechanism}"`,
      `"${pt.anomalyFlag ?? 'None'}"`,
      `"${activeMission.name}"`,
      activeMission.wavelengthCm.toFixed(2),
      activeMission.nominalIncidenceDeg.toFixed(1),
      `"${PROVENANCE_LABELS[region.provenance].label}"`,
      `"${cachedResult?.analysis.reportReferenceId ?? 'UNGENERATED'}"`,
    ]);

    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerDownload(
      blob,
      `geoinsight_${region.id}_${activeMission.id}_deformation_summary.csv`,
      `Exported CSV summary (${prioritizedStations.length} PS stations)`
    );
  };

  const handleExportSummaryGeoJSON = () => {
    const correlatedIds = new Set(matchedHotspot?.correlatedStationIds ?? []);

    const stationFeatures = prioritizedStations.map((pt) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [Number(pt.lng.toFixed(6)), Number(pt.lat.toFixed(6)), pt.elevationM],
      },
      properties: {
        featureType: 'persistent_scatterer',
        stationId: pt.id,
        name: pt.name,
        district: pt.district,
        landUse: pt.landUse,
        inFocusedZone: matchedHotspot ? correlatedIds.has(pt.id) : true,
        velocityLosMmYr: pt.velocityLosMmYr,
        velocityVerticalMmYr: pt.velocityVerticalMmYr,
        velocityUncertaintyMmYr: pt.velocityUncertaintyMmYr,
        cumulativeLosMm: pt.cumulativeLosMm,
        cumulativeVerticalMm: pt.cumulativeVerticalMm,
        temporalCoherence: pt.temporalCoherence,
        elevationResidualM: pt.elevationResidualM,
        seasonalAmplitudeMm: pt.seasonalAmplitudeMm,
        accelerationMmYr2: pt.accelerationMmYr2,
        infrastructureRisk: pt.infrastructureRisk,
        infrastructureAsset: pt.infrastructureAsset,
        primaryMechanism: pt.primaryMechanism,
        anomalyFlag: pt.anomalyFlag ?? null,
        isReferencePoint: Boolean(pt.isReferencePoint),
      },
    }));

    const hotspotFeatures = region.hotspots.map((hs) => ({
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
        maxCumulativeMm: hs.maxCumulativeMm,
        affectedAreaKm2: hs.affectedAreaKm2,
        priority: hs.priority,
        infrastructureRisk: hs.infrastructureRisk,
        geophysicalContext: hs.geophysicalContext,
        correlatedStationIds: hs.correlatedStationIds ?? [],
      },
    }));

    const geojson = {
      type: 'FeatureCollection',
      name: `GEOINSIGHT_AI_${region.id}_${activeMission.id}`,
      metadata: {
        platform: 'GEOINSIGHT AI — ISRO EOS-04 / NISAR InSAR Workbench',
        exportedAt: new Date().toISOString(),
        regionId: region.id,
        regionName: region.name,
        city: region.city,
        country: region.country,
        targetZoneName: effectiveZoneName,
        dataProvenance: PROVENANCE_LABELS[region.provenance].label,
        sensorMission: {
          id: activeMission.id,
          name: activeMission.name,
          agency: activeMission.agency,
          band: activeMission.band,
          wavelengthCm: activeMission.wavelengthCm,
          incidenceAngleDeg: activeMission.nominalIncidenceDeg,
          repeatCycleDays: activeMission.repeatCycleDays,
        },
        summaryMetrics: summaryStats,
        isroNdmaBriefing: cachedResult
          ? {
              provenanceLabel: cachedResult.provenanceLabel,
              generatedAt: cachedResult.generatedAt,
              reportReferenceId: cachedResult.analysis.reportReferenceId,
              briefingClassification: cachedResult.analysis.briefingClassification,
              executiveSummary: cachedResult.analysis.executiveSummary,
              geophysicalCorrelations: cachedResult.analysis.geophysicalCorrelations,
              ndmaActionPlan: cachedResult.analysis.ndmaActionPlan,
              scientificDisclaimer: cachedResult.analysis.scientificDisclaimer,
            }
          : null,
      },
      features: [...stationFeatures, ...hotspotFeatures],
    };

    const blob = new Blob([JSON.stringify(geojson, null, 2)], {
      type: 'application/geo+json;charset=utf-8',
    });
    triggerDownload(
      blob,
      `geoinsight_${region.id}_${activeMission.id}_deformation_summary.geojson`,
      `Exported GeoJSON (${stationFeatures.length} PS points + ${hotspotFeatures.length} hotspots)`
    );
  };

  const handleRunAnalysis = async (customPrompt?: string) => {
    setLoading(true);
    setErrorMsg(null);
    const activeQuestion = (customPrompt ?? focusQuestion).trim();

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
        cumulativeLosMm: p.cumulativeLosMm,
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
          sensorMissionName: `${activeMission.name} (${activeMission.band}, λ = ${activeMission.wavelengthCm} cm, θ = ${activeMission.nominalIncidenceDeg}°)`,
          dataProvenance: PROVENANCE_LABELS[region.provenance].label,
          satelliteSource: region.satelliteSource,
          monitoringPeriod: `${region.monitoringStart} to ${region.monitoringEnd}`,
          summaryStats,
          topStations,
          hotspots: region.hotspots,
          focusQuestion: activeQuestion || undefined,
        }),
      });

      const payload = (await res.json()) as AiHotspotAnalysisResult & {
        error?: string;
        hint?: string;
      };

      if (!res.ok) {
        throw new Error(
          [payload.error, payload.hint].filter(Boolean).join(' ') ||
            `Request failed with HTTP ${res.status}`
        );
      }

      onAnalysisComplete(region.id, payload);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to complete ISRO/NDMA AI briefing request. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const priorityColor = (level: string) => {
    const lower = level.toLowerCase();
    if (lower.includes('high') || lower.includes('severe') || lower.includes('critical')) {
      return 'text-rose-400';
    }
    if (lower.includes('elevated') || lower.includes('moderate')) {
      return 'text-amber-300';
    }
    return 'text-emerald-400';
  };

  return (
    <div className="space-y-6 pb-12">
      {/* ISRO / NDMA Briefing Control Header */}
      <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="text-sky-300 font-semibold">ISRO / NDMA Technical Briefing Engine</span>
              <span className="text-slate-600">·</span>
              <span className="text-cyan-400">{activeMission.shortName}</span>
              <span className="text-slate-600">·</span>
              <span className="text-amber-300">{PROVENANCE_LABELS[region.provenance].label}</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-50">
              AI Geophysical &amp; Disaster-Management Briefing
            </h1>
            <p className="max-w-3xl text-sm text-slate-300 leading-relaxed">
              Generate an ISRO/NDMA-style Technical Assessment Report correlating PS-InSAR/SBAS subsidence
              velocities (<span className="font-mono text-slate-200">mm/yr ± σ</span>) with groundwater
              extraction, urban construction loads, and geological fault lines, with one-click structured export.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportSummaryCSV}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#243959] bg-[#0D182C] px-3.5 py-2.5 text-xs font-medium text-emerald-300 transition-colors hover:border-emerald-400 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleExportSummaryGeoJSON}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#243959] bg-[#0D182C] px-3.5 py-2.5 text-xs font-medium text-cyan-200 transition-colors hover:border-cyan-400 cursor-pointer whitespace-nowrap"
            >
              <FileJson className="h-3.5 w-3.5" />
              Export GeoJSON
            </button>
            <button
              type="button"
              onClick={() => handleRunAnalysis()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {loading
                ? 'Generating Briefing...'
                : cachedResult
                  ? 'Regenerate ISRO/NDMA Briefing'
                  : 'Generate ISRO/NDMA Briefing'}
            </button>
          </div>
        </div>

        {exportNotice && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 font-mono text-xs text-emerald-300">
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>{exportNotice}</span>
          </div>
        )}

        {/* Zone Selector & Engineering Focus Query */}
        <div className="grid grid-cols-1 gap-4 pt-3 border-t border-[#162338] lg:grid-cols-12">
          <div className="space-y-1.5 lg:col-span-5">
            <label htmlFor="ai-zone-select" className="block text-xs font-medium text-slate-300">
              Target Deformation Zone / Hotspot Focus
            </label>
            <select
              id="ai-zone-select"
              value={effectiveZoneName}
              onChange={(e) => onSelectZoneName(e.target.value)}
              className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3.5 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              {zoneOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
            {matchedHotspot && (
              <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                Peak: <span className="text-rose-400">{matchedHotspot.maxVelocityMmYr.toFixed(1)} mm/yr</span> · Area:{' '}
                {matchedHotspot.affectedAreaKm2} km² · Risk:{' '}
                <span style={{ color: riskClassColor(matchedHotspot.infrastructureRisk) }}>
                  {matchedHotspot.infrastructureRisk}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-1.5 lg:col-span-7">
            <label htmlFor="ai-focus-question" className="block text-xs font-medium text-slate-300">
              Optional Geophysical / Disaster-Management Inquiry
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="ai-focus-question"
                type="text"
                value={focusQuestion}
                onChange={(e) => setFocusQuestion(e.target.value)}
                placeholder="e.g., Evaluate dewatering impact near metro tunnel vs. seasonal Bellandur aquifer rebound..."
                className="flex-1 rounded-lg border border-[#243959] bg-[#060B14] px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleRunAnalysis(focusQuestion)}
                disabled={loading || !focusQuestion.trim()}
                className="rounded-lg border border-[#243959] bg-[#0D182C] px-4 py-2 text-xs font-medium text-cyan-200 hover:border-cyan-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Analyze Inquiry
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-slate-500">Engineering Prompts:</span>
          {PRESET_QUESTIONS.map((q, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setFocusQuestion(q);
                handleRunAnalysis(q);
              }}
              disabled={loading}
              className="rounded-md border border-[#1B2C47] bg-[#070E1A] px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-500/50 hover:text-cyan-200 transition-colors cursor-pointer text-left"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Permanent Scientific Guardrail Disclaimer */}
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/8 p-3.5 text-xs text-amber-200/95">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-amber-300">Scientific Governance Notice:</strong>{' '}
            Satellite InSAR observations and AI-generated ISRO/NDMA-style briefings prioritize zones for
            geotechnical investigation only. They do <strong>not</strong> constitute definitive predictions
            of structural failure or landslide collapse and require validation via continuous GNSS/CORS,
            piezometers, inclinometers, and on-site engineering inspection.
          </p>
        </div>
      </section>

      {/* Error State (Transparent — Never Masked) */}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-5 text-xs text-rose-200 flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-rose-300">ISRO / NDMA Briefing Generation Failed</div>
            <p className="leading-relaxed">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-10 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
          <div className="font-display text-sm font-semibold text-slate-100">
            Synthesizing ISRO / NDMA Technical Assessment Report
          </div>
          <p className="text-xs text-slate-400 max-w-lg">
            Correlating {activeMission.shortName} PS-InSAR velocity (<span className="font-mono">mm/yr ± σ</span>),
            DEM elevation residuals, seasonal monsoon oscillation, and infrastructure risk across{' '}
            <span className="text-slate-200">{effectiveZoneName}</span>...
          </p>
        </div>
      )}

      {/* Empty Initial State */}
      {!loading && !cachedResult && !errorMsg && (
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-10 text-center space-y-3">
          <Sparkles className="mx-auto h-7 w-7 text-cyan-400" />
          <h2 className="font-display text-base font-semibold text-slate-100">
            Ready to Compile ISRO / NDMA Technical Assessment Briefing
          </h2>
          <p className="mx-auto max-w-xl text-xs text-slate-400 leading-relaxed">
            Select a deformation zone above and click &quot;Generate ISRO/NDMA Briefing&quot; to produce
            a structured correlation report covering groundwater extraction, urban construction load,
            fault/slope tectonics, and NDMA engineering action items for <span className="text-slate-200">{region.name}</span>.
            You can also export structured CSV or GeoJSON summaries directly at any time.
          </p>
        </div>
      )}

      {/* Structured ISRO / NDMA Technical Assessment Report */}
      {!loading && cachedResult && (
        <div className="space-y-6">
          {/* Official Report Header & Executive Synthesis */}
          <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-4">
            <div className="flex flex-col gap-3 border-b border-[#162338] pb-4 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  <span className="font-semibold text-cyan-300">
                    {cachedResult.analysis.reportReferenceId}
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-sky-300 font-semibold">{cachedResult.provenanceLabel}</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-amber-300">{cachedResult.analysis.briefingClassification}</span>
                </div>
                <div className="font-mono text-[11px] text-slate-400">
                  Zone: {cachedResult.targetZoneName} · Sensor: {cachedResult.sensorMissionName} · Input:{' '}
                  {cachedResult.sourceDatasetProvenance}
                </div>
              </div>
              <div className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                Issued {new Date(cachedResult.generatedAt).toLocaleString()}
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg font-semibold text-slate-50">
                01. Executive Geophysical Assessment
              </h2>
              <p className="text-sm leading-relaxed text-slate-200">
                {cachedResult.analysis.executiveSummary}
              </p>
            </div>
          </section>

          {/* 3-Column Geophysical Correlation Matrix */}
          <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#162338] pb-3">
              <h2 className="font-display text-base font-semibold text-slate-100">
                02. Geophysical Driver Correlation Matrix
              </h2>
              <span className="font-mono text-[11px] text-slate-400">
                Aquifer · Construction Load · Fault &amp; Slope Tectonics
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-lg border border-[#16243B] bg-[#070E1A] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                  <Waves className="h-4 w-4 shrink-0 text-cyan-400" />
                  <span>Groundwater Extraction &amp; Aquifer Drawdown</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  {cachedResult.analysis.geophysicalCorrelations.groundwaterExtraction}
                </p>
              </div>

              <div className="rounded-lg border border-[#16243B] bg-[#070E1A] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <Building2 className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>Urban Construction &amp; Tunneling Load</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  {cachedResult.analysis.geophysicalCorrelations.urbanConstructionLoad}
                </p>
              </div>

              <div className="rounded-lg border border-[#16243B] bg-[#070E1A] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
                  <Mountain className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>Fault Lines &amp; Slope Tectonics</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-300">
                  {cachedResult.analysis.geophysicalCorrelations.faultAndSlopeTectonics}
                </p>
              </div>
            </div>
          </section>

          {/* Hotspot Identification Findings */}
          <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-100 border-b border-[#162338] pb-3">
              03. Deformation Zone Risk Classification &amp; Driver Findings
            </h2>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {cachedResult.analysis.hotspotFindings.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-[#16243B] bg-[#070E1A] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-slate-100">
                      {item.zoneName}
                    </h3>
                    <div className="font-mono text-xs tabular-nums">
                      <span className={`font-semibold ${priorityColor(item.infrastructureRisk)}`}>
                        {item.infrastructureRisk}
                      </span>
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span className={priorityColor(item.monitoringPriority)}>
                        {item.monitoringPriority}
                      </span>
                    </div>
                  </div>
                  <div className="font-mono text-xs text-cyan-300 tabular-nums">
                    {item.velocitySummary}
                  </div>
                  <div className="text-xs text-slate-300">
                    <span className="text-slate-400 font-medium">Probable Driver:</span>{' '}
                    {item.probableGeophysicalDriver}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-400">{item.explanation}</p>
                </div>
              ))}
            </div>
          </section>

          {/* NDMA Disaster-Management Action Plan */}
          <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#162338] pb-3">
              <h2 className="font-display text-base font-semibold text-slate-100">
                04. NDMA-Aligned Engineering &amp; Disaster-Management Action Plan
              </h2>
              <span className="font-mono text-[11px] text-emerald-400">
                Field Instrumentation · Audits · Orbital Tasking
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-lg border border-[#16243B] bg-[#070E1A] p-4 space-y-2.5">
                <div className="font-mono text-xs font-semibold text-rose-400">
                  A. Immediate Instrumentation
                </div>
                <ul className="space-y-2 text-xs text-slate-300">
                  {cachedResult.analysis.ndmaActionPlan.immediateInstrumentation.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-[#16243B] bg-[#070E1A] p-4 space-y-2.5">
                <div className="font-mono text-xs font-semibold text-amber-300">
                  B. Geotechnical &amp; Civic Engineering Audits
                </div>
                <ul className="space-y-2 text-xs text-slate-300">
                  {cachedResult.analysis.ndmaActionPlan.engineeringAudits.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-[#16243B] bg-[#070E1A] p-4 space-y-2.5">
                <div className="font-mono text-xs font-semibold text-cyan-300">
                  C. Long-Term Orbital Radar Monitoring
                </div>
                <ul className="space-y-2 text-xs text-slate-300">
                  {cachedResult.analysis.ndmaActionPlan.longTermRadarMonitoring.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Trend Analysis + Anomalies + Priority Indicators */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="space-y-6 xl:col-span-7">
              <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-4">
                <h2 className="font-display text-base font-semibold text-slate-100 border-b border-[#162338] pb-3">
                  05. Temporal Trend Decomposition &amp; Historical Change
                </h2>
                <div className="space-y-3 text-xs leading-relaxed text-slate-300">
                  <div>
                    <div className="font-mono text-cyan-400 mb-1">Linear vs. Seasonal Dynamics</div>
                    <p>{cachedResult.analysis.trendAnalysis}</p>
                  </div>
                  <div className="pt-2 border-t border-[#162338]">
                    <div className="font-mono text-emerald-400 mb-1">Multi-Year Historical Comparison</div>
                    <p>{cachedResult.analysis.historicalComparisonSummary}</p>
                  </div>
                </div>
              </div>

              {/* Detected Station Anomalies */}
              <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-3">
                <h2 className="font-display text-base font-semibold text-slate-100 border-b border-[#162338] pb-3">
                  06. Flagged Persistent Scatterer (PS) Anomalies
                </h2>
                <div className="divide-y divide-[#152236]">
                  {cachedResult.analysis.anomalies.map((an, idx) => (
                    <div key={idx} className="py-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-cyan-300">
                          {an.stationId} · {an.anomalyType}
                        </span>
                        <span className={`font-mono ${priorityColor(an.severity)}`}>
                          {an.severity}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{an.interpretation}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 5 Cols: Priority Indicators & Ground-Truth Validation */}
            <div className="space-y-6 xl:col-span-5">
              <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-3">
                <h2 className="font-display text-base font-semibold text-slate-100 border-b border-[#162338] pb-3">
                  Monitoring Priority Indicators
                </h2>
                <div className="divide-y divide-[#152236]">
                  {cachedResult.analysis.riskIndicators.map((ri, idx) => (
                    <div key={idx} className="py-3 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-200">{ri.indicator}</span>
                        <span className={`font-mono font-semibold ${priorityColor(ri.level)}`}>
                          {ri.level}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{ri.rationale}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-3">
                <h2 className="font-display text-base font-semibold text-slate-100 border-b border-[#162338] pb-3">
                  Ground-Truth Validation Checklist
                </h2>
                <ul className="space-y-2.5 text-xs text-slate-300">
                  {cachedResult.analysis.recommendedValidation.map((rec, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
                <p className="pt-3 border-t border-[#162338] text-[11px] text-slate-500 leading-relaxed">
                  {cachedResult.analysis.scientificDisclaimer}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
