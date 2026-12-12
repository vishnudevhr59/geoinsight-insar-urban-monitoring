import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { computeRegionSummary } from '../../data/regions';
import {
  AiHotspotAnalysisResult,
  PROVENANCE_LABELS,
  RegionDataset,
} from '../../types/insar';

interface AiHotspotModuleProps {
  region: RegionDataset;
  cachedResult: AiHotspotAnalysisResult | null;
  onAnalysisComplete: (regionId: string, result: AiHotspotAnalysisResult) => void;
}

const PRESET_QUESTIONS = [
  'Prioritize monitoring zones with accelerating subsidence and differential settlement gradients.',
  'Assess coastal flood exposure implications relative to current subsidence velocities.',
  'Identify stations where low temporal coherence or seasonal aquifer rebound requires field GNSS validation.',
];

export const AiHotspotModule: React.FC<AiHotspotModuleProps> = ({
  region,
  cachedResult,
  onAnalysisComplete,
}) => {
  const [focusQuestion, setFocusQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const summaryStats = useMemo(() => computeRegionSummary(region), [region]);

  const handleRunAnalysis = async (customPrompt?: string) => {
    setLoading(true);
    setErrorMsg(null);
    const activeQuestion = (customPrompt ?? focusQuestion).trim();

    try {
      const sortedPts = [...region.points]
        .sort((a, b) => a.velocityVerticalMmYr - b.velocityVerticalMmYr)
        .slice(0, 12)
        .map((p) => ({
          id: p.id,
          name: p.name,
          district: p.district,
          landUse: p.landUse,
          velocityVerticalMmYr: p.velocityVerticalMmYr,
          velocityLosMmYr: p.velocityLosMmYr,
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
          dataProvenance: PROVENANCE_LABELS[region.provenance].label,
          satelliteSource: region.satelliteSource,
          monitoringPeriod: `${region.monitoringStart} to ${region.monitoringEnd}`,
          summaryStats,
          topStations: sortedPts,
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
          : 'Unable to complete AI hotspot analysis. Please try again.'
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
      {/* AI Analysis Control Header */}
      <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="text-sky-300 font-semibold">AI-Generated Interpretation Module</span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">Input Data: {PROVENANCE_LABELS[region.provenance].label}</span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">{region.points.length} Observation Points</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-50">
              AI-Assisted Hotspot &amp; Anomaly Intelligence
            </h1>
            <p className="max-w-3xl text-sm text-slate-300 leading-relaxed">
              Synthesize spatial hotspot drivers, temporal trend inflections, coherence anomalies,
              and calibrated monitoring priority indicators for <strong className="text-slate-100">{region.name}</strong>.
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleRunAnalysis()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? 'Analyzing Telemetry...' : cachedResult ? 'Re-Run AI Analysis' : 'Generate AI Hotspot Analysis'}
          </button>
        </div>

        {/* Optional Research Focus Input */}
        <div className="space-y-2.5 pt-2 border-t border-[#162338]">
          <label htmlFor="ai-focus-question" className="block text-xs font-medium text-slate-300">
            Optional Analytical Focus Question
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="ai-focus-question"
              type="text"
              value={focusQuestion}
              onChange={(e) => setFocusQuestion(e.target.value)}
              placeholder="e.g., Compare differential settlement gradients along transit corridors vs. coastal fill..."
              className="flex-1 rounded-lg border border-[#243959] bg-[#060B14] px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleRunAnalysis(focusQuestion)}
              disabled={loading || !focusQuestion.trim()}
              className="rounded-lg border border-[#243959] bg-[#0D182C] px-4 py-2 text-xs font-medium text-cyan-200 hover:border-cyan-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              Analyze Custom Query
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] text-slate-500">Presets:</span>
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
        </div>

        {/* Permanent Scientific Guardrail Disclaimer */}
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/8 p-3.5 text-xs text-amber-200/95">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p className="leading-relaxed">
            <strong className="font-semibold text-amber-300">Scientific Interpretation Notice:</strong>{' '}
            Satellite InSAR displacement observations and AI-generated interpretations identify
            surface motion patterns for remote sensing prioritization only. They do{' '}
            <strong>not</strong> constitute definitive predictions of structural failure and must
            be validated with in-situ geotechnical instrumentation (GNSS leveling, inclinometers,
            piezometers, and structural engineering inspections).
          </p>
        </div>
      </section>

      {/* Error State (Transparent — Never Masked) */}
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-5 text-xs text-rose-200 flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-rose-300">AI Analysis Request Failed</div>
            <p className="leading-relaxed">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-8 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
          <div className="font-display text-sm font-semibold text-slate-100">
            Running AI Geospatial Synthesis on {region.name}
          </div>
          <p className="text-xs text-slate-400 max-w-md">
            Evaluating {region.points.length} observation points, {region.hotspots.length} spatial hotspots,
            coherence reliability, and multi-year velocity trajectories...
          </p>
        </div>
      )}

      {/* Empty Initial State */}
      {!loading && !cachedResult && !errorMsg && (
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-10 text-center space-y-3">
          <Sparkles className="mx-auto h-7 w-7 text-cyan-400" />
          <h2 className="font-display text-base font-semibold text-slate-100">
            Ready to Generate AI-Assisted Hotspot Report
          </h2>
          <p className="mx-auto max-w-lg text-xs text-slate-400 leading-relaxed">
            Click &quot;Generate AI Hotspot Analysis&quot; to analyze the current {region.city} observation stack
            for hotspot drivers, acceleration anomalies, historical trend shifts, and calibrated
            monitoring priority indicators.
          </p>
        </div>
      )}

      {/* Structured AI Output */}
      {!loading && cachedResult && (
        <div className="space-y-6">
          {/* Executive Synthesis */}
          <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#162338] pb-3">
              <div className="font-mono text-xs text-sky-300 font-semibold">
                {cachedResult.provenanceLabel} · Source: {cachedResult.sourceDatasetProvenance}
              </div>
              <div className="font-mono text-[11px] text-slate-400">
                Generated {new Date(cachedResult.generatedAt).toLocaleString()}
              </div>
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-50">
              Executive Geophysical Assessment
            </h2>
            <p className="text-sm leading-relaxed text-slate-200">
              {cachedResult.analysis.executiveSummary}
            </p>
          </section>

          {/* Hotspot Identification Findings */}
          <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-100 border-b border-[#162338] pb-3">
              Deformation Hotspot Identification &amp; Driver Explanations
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
                    <span className={`font-mono text-xs font-medium ${priorityColor(item.monitoringPriority)}`}>
                      {item.monitoringPriority}
                    </span>
                  </div>
                  <div className="font-mono text-xs text-cyan-300">{item.velocitySummary}</div>
                  <div className="text-xs text-slate-300">
                    <span className="text-slate-400 font-medium">Probable Driver:</span>{' '}
                    {item.probableGeophysicalDriver}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-400">{item.explanation}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Trend Analysis + Historical Comparison + Risk Indicators */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="space-y-6 xl:col-span-7">
              <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-4">
                <h2 className="font-display text-base font-semibold text-slate-100 border-b border-[#162338] pb-3">
                  Temporal Trend &amp; Historical Comparison
                </h2>
                <div className="space-y-3 text-xs leading-relaxed text-slate-300">
                  <div>
                    <div className="font-mono text-cyan-400 mb-1">Time-Series Trend Dynamics</div>
                    <p>{cachedResult.analysis.trendAnalysis}</p>
                  </div>
                  <div className="pt-2 border-t border-[#162338]">
                    <div className="font-mono text-emerald-400 mb-1">Historical Change Comparison</div>
                    <p>{cachedResult.analysis.historicalComparisonSummary}</p>
                  </div>
                </div>
              </div>

              {/* Detected Anomalies */}
              <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-3">
                <h2 className="font-display text-base font-semibold text-slate-100 border-b border-[#162338] pb-3">
                  Detected Station Anomalies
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

            {/* Right 5 Cols: Calibrated Risk Indicators & Field Validation */}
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
                  Recommended Ground-Truth Validation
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
