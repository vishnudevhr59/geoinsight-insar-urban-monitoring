import React, { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ASSET_IMAGES,
  computeRegionSummary,
  INSAR_WORKFLOW_STAGES,
} from '../../data/regions';
import {
  AiHotspotAnalysisResult,
  MintPyBackendStatus,
  MintPyConfig,
  PROVENANCE_LABELS,
  RegionDataset,
} from '../../types/insar';

interface ReportGeneratorModuleProps {
  region: RegionDataset;
  mintpyConfig: MintPyConfig;
  backendStatus: MintPyBackendStatus;
  aiResult: AiHotspotAnalysisResult | null;
}

export const ReportGeneratorModule: React.FC<ReportGeneratorModuleProps> = ({
  region,
  mintpyConfig,
  backendStatus,
  aiResult,
}) => {
  const [projectTitle, setProjectTitle] = useState(
    `InSAR Urban Deformation Assessment — ${region.city}`
  );
  const [investigator, setInvestigator] = useState('Remote Sensing & Geodesy Research Lab');
  const [notes, setNotes] = useState(
    'Prepared using the MintPy Small Baseline Subset (SBAS) workflow framework inside GEOINSIGHT AI.'
  );

  const summary = useMemo(() => computeRegionSummary(region), [region]);
  const provenance = PROVENANCE_LABELS[region.provenance];

  const topStations = useMemo(
    () =>
      [...region.points]
        .sort((a, b) => a.velocityVerticalMmYr - b.velocityVerticalMmYr)
        .slice(0, 6),
    [region.points]
  );

  const chartSeries = useMemo(() => {
    const primary = topStations[0];
    if (!primary) return [];
    return primary.timeSeries.map((ep, idx) => ({
      date: ep.date.slice(0, 7),
      [topStations[0]?.id ?? 'S1']: ep.verticalMm,
      [topStations[1]?.id ?? 'S2']: topStations[1]?.timeSeries[idx]?.verticalMm ?? 0,
      [topStations[2]?.id ?? 'S3']: topStations[2]?.timeSeries[idx]?.verticalMm ?? 0,
    }));
  }, [topStations]);

  const handleExportCSV = () => {
    const epochHeaders = region.points[0]?.timeSeries.map((s) => `vert_${s.date}_mm`) ?? [];
    const header = [
      'station_id',
      'name',
      'district',
      'land_use',
      'lat',
      'lng',
      'velocity_vertical_mm_yr',
      'velocity_los_mm_yr',
      'cumulative_vertical_mm',
      'temporal_coherence',
      'data_provenance',
      ...epochHeaders,
    ];

    const rows = region.points.map((pt) => [
      pt.id,
      `"${pt.name.replace(/"/g, '""')}"`,
      `"${pt.district.replace(/"/g, '""')}"`,
      `"${pt.landUse}"`,
      pt.lat.toFixed(5),
      pt.lng.toFixed(5),
      pt.velocityVerticalMmYr.toFixed(2),
      pt.velocityLosMmYr.toFixed(2),
      pt.cumulativeVerticalMm.toFixed(2),
      pt.temporalCoherence.toFixed(3),
      `"${provenance.label}"`,
      ...pt.timeSeries.map((ep) => ep.verticalMm.toFixed(2)),
    ]);

    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `geoinsight_${region.id}_deformation_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPDF = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 42;
    let y = 48;

    // Header Title Block
    doc.setFillColor(10, 19, 34);
    doc.rect(0, 0, 595, 92, 'F');
    doc.setTextColor(34, 211, 238);
    doc.setFontSize(10);
    doc.text('GEOINSIGHT AI — SATELLITE-BASED URBAN DEFORMATION INTELLIGENCE', margin, 32);
    doc.setTextColor(248, 250, 252);
    doc.setFontSize(16);
    doc.text(projectTitle || `InSAR Report: ${region.name}`, margin, 56);
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(9);
    doc.text(
      `Investigator: ${investigator}  |  Generated: ${new Date().toISOString().slice(0, 10)}  |  Provenance: ${provenance.label}`,
      margin,
      76
    );

    y = 116;

    // 1. Project & Geographical Coverage
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(12);
    doc.text('1. Geographical Area & Dataset Provenance', margin, y);
    y += 14;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      headStyles: { fillColor: [15, 29, 52], textColor: [241, 245, 249], fontSize: 9 },
      bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
      head: [['Parameter', 'Value', 'Parameter', 'Value']],
      body: [
        ['Target Region', `${region.name} (${region.country})`, 'Data Provenance', provenance.label],
        ['Satellite Source', region.satelliteSource, 'Orbit / Track', region.orbitTrack],
        ['Monitored Area', `${region.monitoredAreaKm2} km²`, 'Observation Points', `${region.points.length} PS/SBAS`],
        ['Monitoring Window', `${region.monitoringStart} to ${region.monitoringEnd}`, 'Incidence Angle', `${region.incidenceAngleDeg}°`],
        ['Max Cumulative Disp.', `${summary.maxCumulativeMm.toFixed(1)} mm`, 'Avg Vertical Vel.', `${summary.avgVelocityMmYr.toFixed(1)} mm/yr`],
        ['Processing Runtime', backendStatus.mode === 'live_mintpy' ? 'Live Python MintPy' : 'Demonstration Mode', 'Reference Point', region.referencePointId],
      ],
    });

    y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 140;
    y += 22;

    // 2. MintPy Configuration & Processing Workflow
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('2. MintPy Processing Workflow & Parameters', margin, y);
    y += 14;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'striped',
      headStyles: { fillColor: [15, 29, 52], fontSize: 8.5 },
      bodyStyles: { fontSize: 8 },
      head: [['Stage', 'MintPy Module', 'Key Parameter / Quality Criterion']],
      body: INSAR_WORKFLOW_STAGES.map((st) => [
        `${st.step}. ${st.title}`,
        st.mintpyModule,
        st.step === 4
          ? `Troposphere: ${mintpyConfig.troposphericMethod}, Deramp: ${mintpyConfig.deramp}`
          : st.step === 5
            ? `Weight: ${mintpyConfig.inversionWeight}, Min Coherence: ${mintpyConfig.coherenceThreshold.toFixed(2)}`
            : st.qualityMetric,
      ]),
    });

    y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 180;
    y += 22;

    if (y > 680) {
      doc.addPage();
      y = 48;
    }

    // 3. Hotspot & Top Station Measurements
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('3. Identified Deformation Hotspots & Peak Stations', margin, y);
    y += 14;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      headStyles: { fillColor: [15, 29, 52], fontSize: 8.5 },
      bodyStyles: { fontSize: 8 },
      head: [['Station ID', 'Location', 'Vertical (mm/yr)', 'LOS (mm/yr)', 'Cumulative (mm)', 'Coherence']],
      body: topStations.map((pt) => [
        pt.id,
        `${pt.name} (${pt.district})`,
        pt.velocityVerticalMmYr.toFixed(1),
        pt.velocityLosMmYr.toFixed(1),
        pt.cumulativeVerticalMm.toFixed(1),
        pt.temporalCoherence.toFixed(3),
      ]),
    });

    y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 140;
    y += 24;

    if (y > 640) {
      doc.addPage();
      y = 48;
    }

    // 4. Key Findings & Optional AI Interpretation
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('4. Key Findings & Analytical Synthesis', margin, y);
    y += 16;

    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    const findingText = aiResult
      ? `[AI-GENERATED INTERPRETATION — ${aiResult.modelUsed}] ${aiResult.analysis.executiveSummary} Trend Assessment: ${aiResult.analysis.trendAnalysis}`
      : `Peak subsidence in ${region.name} reaches ${summary.maxSubsidenceVelMmYr.toFixed(1)} mm/yr (${summary.maxCumulativeMm.toFixed(1)} mm cumulative vertical displacement) at ${topStations[0]?.id ?? 'N/A'}. ${region.hotspots.length} spatial hotspot zones were identified across ${region.monitoredAreaKm2} km². Investigator notes: ${notes}`;

    const wrappedFindings = doc.splitTextToSize(findingText, 510);
    doc.text(wrappedFindings, margin, y);
    y += wrappedFindings.length * 12 + 18;

    // 5. Limitations
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('5. Scientific Limitations & Provenance Disclosure', margin, y);
    y += 16;

    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const limits = [
      `• Data Provenance: This report uses "${provenance.label}". Demonstration datasets are modelled for scientific evaluation and are not claimed as live MintPy-processed satellite observations unless a connected Python MintPy server executed the inversion.`,
      '• Single-Track LOS Geometry: Vertical displacement projection assumes negligible horizontal ground motion (v_vert = v_LOS / cos θ). Full 2D/3D decomposition requires combining ascending and descending SAR tracks.',
      '• Non-Predictive Disclaimer: Satellite InSAR surface motion observations and AI-generated interpretations indicate spatial monitoring priorities only and do NOT constitute definitive predictions of structural failure.',
    ];

    limits.forEach((line) => {
      const lines = doc.splitTextToSize(line, 510);
      doc.text(lines, margin, y);
      y += lines.length * 11 + 6;
    });

    doc.save(`geoinsight_${region.id}_scientific_report.pdf`);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Report Configuration & Export Bar */}
      <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="font-mono text-xs text-cyan-400">
              Scientific Publication Export · {provenance.label}
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-50">
              Technical Report Generation &amp; Export
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Compile project metadata, MintPy workflow settings, hotspot maps, time-series findings, and limitations into PDF or CSV.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleExportPDF}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 cursor-pointer whitespace-nowrap"
            >
              <FileText className="h-4 w-4" />
              Export PDF Report
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-2 rounded-lg border border-[#243959] bg-[#0D182C] px-4 py-2.5 text-xs font-medium text-emerald-300 hover:border-emerald-400 cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Export CSV Matrix
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 pt-3 border-t border-[#162338] md:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="rpt-title" className="text-xs text-slate-400">
              Report Title
            </label>
            <input
              id="rpt-title"
              type="text"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="rpt-author" className="text-xs text-slate-400">
              Researcher / Organization
            </label>
            <input
              id="rpt-author"
              type="text"
              value={investigator}
              onChange={(e) => setInvestigator(e.target.value)}
              className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="rpt-notes" className="text-xs text-slate-400">
              Study Notes
            </label>
            <input
              id="rpt-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-[#243959] bg-[#060B14] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Live Scientific Report Document Preview */}
      <article className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 lg:p-8 space-y-8">
        {/* Document Header */}
        <header className="border-b border-[#162338] pb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="font-mono text-xs text-cyan-400">
              GEOINSIGHT AI TECHNICAL REPORT · {new Date().toISOString().slice(0, 10)}
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-50">{projectTitle}</h2>
            <div className="mt-1 text-xs text-slate-400">
              Prepared by {investigator} · Data Provenance: <span className="text-amber-300 font-mono">{provenance.label}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleExportPDF}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF
          </button>
        </header>

        {/* Section 1 & 2: Area & Dataset Info */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              01. Project &amp; Geographical Area Summary
            </h3>
            <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
              <dt className="text-slate-400">Study Region</dt>
              <dd className="font-mono text-slate-200">{region.name}</dd>
              <dt className="text-slate-400">Monitored Coverage</dt>
              <dd className="font-mono text-slate-200">{region.monitoredAreaKm2} km²</dd>
              <dt className="text-slate-400">Satellite Sensor</dt>
              <dd className="font-mono text-slate-200">{region.satelliteSource}</dd>
              <dt className="text-slate-400">Observation Window</dt>
              <dd className="font-mono text-slate-200">{region.monitoringStart} to {region.monitoringEnd}</dd>
              <dt className="text-slate-400">Peak Displacement</dt>
              <dd className="font-mono text-rose-400">{summary.maxCumulativeMm.toFixed(1)} mm ({summary.maxSubsidenceVelMmYr.toFixed(1)} mm/yr)</dd>
              <dt className="text-slate-400">MintPy Runtime</dt>
              <dd className="font-mono text-amber-300">
                {backendStatus.mode === 'live_mintpy' ? 'Connected Python MintPy' : 'Demonstration Mode'}
              </dd>
            </dl>
          </div>

          {/* Deformation Map Snapshot Reference */}
          <div className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              02. Illustrative Interferometric Fringe Reference
            </h3>
            <div className="relative h-44 overflow-hidden rounded-lg border border-[#192840]">
              <img
                src={ASSET_IMAGES.interferogram}
                alt="InSAR deformation fringe reference preview"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover opacity-85"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#060B14]/90 to-transparent px-3 py-2 font-mono text-[11px] text-slate-200">
                Reference Point: {region.referencePointId} · Troposphere: {mintpyConfig.troposphericMethod} · Min γ: {mintpyConfig.coherenceThreshold.toFixed(2)}
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Time-Series Chart */}
        <div className="space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            03. Peak Station Time-Series Trajectories (Top 3 Subsiding Scatterers)
          </h3>
          <div className="h-56 w-full rounded-lg border border-[#16243B] bg-[#060C17] p-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartSeries} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#182840" />
                <XAxis dataKey="date" stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }} />
                <YAxis stroke="#64748B" tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }} unit=" mm" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1424',
                    border: '1px solid #1E3250',
                    borderRadius: '6px',
                    fontSize: '11px',
                  }}
                />
                {topStations[0] && <Line type="monotone" dataKey={topStations[0].id} stroke="#F43F5E" strokeWidth={2} dot={false} />}
                {topStations[1] && <Line type="monotone" dataKey={topStations[1].id} stroke="#F59E0B" strokeWidth={2} dot={false} />}
                {topStations[2] && <Line type="monotone" dataKey={topStations[2].id} stroke="#22D3EE" strokeWidth={2} dot={false} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Section 4 & 5: Key Findings + Scientific Limitations */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 border-t border-[#162338] pt-6">
          <div className="space-y-2.5 text-xs leading-relaxed text-slate-300">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              04. Key Findings {aiResult ? '(Includes AI-Generated Interpretation)' : ''}
            </h3>
            {aiResult ? (
              <>
                <div className="font-mono text-[11px] text-sky-300">
                  AI-Generated Interpretation · {new Date(aiResult.generatedAt).toLocaleDateString()}
                </div>
                <p>{aiResult.analysis.executiveSummary}</p>
                <p className="text-slate-400">{aiResult.analysis.trendAnalysis}</p>
              </>
            ) : (
              <>
                <p>
                  Across {region.points.length} coherent observation scatterers in {region.name},
                  mean vertical velocity is {summary.avgVelocityMmYr.toFixed(1)} mm/yr with maximum
                  cumulative subsidence of {summary.maxCumulativeMm.toFixed(1)} mm recorded at{' '}
                  {topStations[0]?.id ?? 'N/A'} ({topStations[0]?.name ?? ''}).
                </p>
                <p className="text-slate-400">{notes}</p>
              </>
            )}
          </div>

          <div className="space-y-2.5 text-xs leading-relaxed text-slate-400">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              05. Methodological Limitations &amp; Disclaimers
            </h3>
            <ul className="space-y-1.5 list-disc pl-4">
              <li>
                Dataset provenance is strictly classified as <strong className="text-slate-200">{provenance.label}</strong>;
                live MintPy execution is only attributed when connected to an active Python MintPy backend.
              </li>
              <li>
                Vertical displacement projections from single-orbit LOS observations assume negligible horizontal tectonic or lateral slope creep.
              </li>
              <li>
                Temporal decorrelation over vegetated or rapidly redeveloped parcels degrades phase unwrapping reliability when γ &lt; 0.65.
              </li>
              <li>
                Deformation measurements and AI interpretations do not represent definitive predictions of structural failure and require ground-truth geotechnical verification.
              </li>
            </ul>
          </div>
        </div>
      </article>
    </div>
  );
};
