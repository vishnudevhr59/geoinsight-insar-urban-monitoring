import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PROVENANCE_LABELS, RegionDataset } from '../../types/insar';
import { velocityColorHex, velocitySeverityLabel } from '../../utils/mintpyParser';

interface DeformationAnalysisModuleProps {
  region: RegionDataset;
  selectedStationId: string | null;
}

const SERIES_COLORS = ['#22D3EE', '#10B981', '#F59E0B', '#F43F5E', '#A78BFA'];

type MetricView = 'vertical' | 'los' | 'both_primary';

export const DeformationAnalysisModule: React.FC<DeformationAnalysisModuleProps> = ({
  region,
  selectedStationId,
}) => {
  const sortedStations = useMemo(
    () => [...region.points].sort((a, b) => a.velocityVerticalMmYr - b.velocityVerticalMmYr),
    [region.points]
  );

  const [comparedIds, setComparedIds] = useState<string[]>(() =>
    sortedStations.slice(0, 3).map((s) => s.id)
  );
  const [metricView, setMetricView] = useState<MetricView>('vertical');
  const [showRawAtmospheric, setShowRawAtmospheric] = useState(false);

  // Sync default stations when region or selectedStationId changes
  useEffect(() => {
    const defaultIds = sortedStations.slice(0, 3).map((s) => s.id);
    if (selectedStationId && region.points.some((p) => p.id === selectedStationId)) {
      const merged = [selectedStationId, ...defaultIds.filter((id) => id !== selectedStationId)].slice(0, 3);
      setComparedIds(merged);
    } else {
      setComparedIds(defaultIds);
    }
  }, [region.id, selectedStationId, sortedStations, region.points]);

  const toggleStation = (id: string) => {
    setComparedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      if (prev.length >= 5) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const selectedPoints = useMemo(
    () =>
      comparedIds
        .map((id) => region.points.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p)),
    [comparedIds, region.points]
  );

  const primaryPoint = selectedPoints[0] ?? sortedStations[0];

  // Build unified Recharts time-series matrix
  const chartData = useMemo(() => {
    if (!primaryPoint) return [];
    return primaryPoint.timeSeries.map((sample, epochIdx) => {
      const row: Record<string, string | number> = {
        date: sample.date.slice(0, 7),
        fullDate: sample.date,
      };
      if (metricView === 'both_primary') {
        row['Vertical (mm)'] = sample.verticalMm;
        row['Line-of-Sight (mm)'] = sample.losMm;
        if (showRawAtmospheric) {
          row['Raw Pre-ERA5 (mm)'] = sample.rawUnwrappedMm;
        }
      } else {
        selectedPoints.forEach((pt) => {
          const ep = pt.timeSeries[epochIdx];
          if (ep) {
            row[pt.id] = metricView === 'vertical' ? ep.verticalMm : ep.losMm;
          }
        });
        if (showRawAtmospheric) {
          row['Raw Pre-ERA5 (Primary)'] = sample.rawUnwrappedMm;
        }
      }
      return row;
    });
  }, [primaryPoint, selectedPoints, metricView, showRawAtmospheric]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#192840] bg-[#0A1322] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="font-mono text-xs text-cyan-400">
            {PROVENANCE_LABELS[region.provenance].label} · Incidence θ = {region.incidenceAngleDeg}° (cos θ = {Math.cos((region.incidenceAngleDeg * Math.PI) / 180).toFixed(3)})
          </div>
          <h1 className="mt-1 font-display text-xl font-bold text-slate-50">
            Deformation Time-Series &amp; Multi-Station Comparison
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-[#192840] bg-[#060B14] p-1">
            {[
              { id: 'vertical', label: 'Vertical Displacement' },
              { id: 'los', label: 'Line-of-Sight (LOS)' },
              { id: 'both_primary', label: 'Vertical vs. LOS' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMetricView(tab.id as MetricView)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  metricView === tab.id
                    ? 'bg-[#15243D] text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={showRawAtmospheric}
              onChange={(e) => setShowRawAtmospheric(e.target.checked)}
              className="h-3.5 w-3.5 accent-emerald-400 cursor-pointer"
            />
            Overlay Pre-ERA5 Atmospheric Signal
          </label>
        </div>
      </div>

      {/* Main Layout: Multi-Point Selector + Time-Series Graph */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 4 Cols: Monitoring Point Picker */}
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5 xl:col-span-4">
          <div className="flex items-center justify-between border-b border-[#162338] pb-3 mb-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Compare Monitoring Points
              </h2>
              <p className="text-[11px] text-slate-400">Select up to 5 stations simultaneously</p>
            </div>
            <span className="font-mono text-xs text-cyan-400">{comparedIds.length}/5 active</span>
          </div>

          <div className="max-h-[400px] overflow-y-auto space-y-1.5 pr-1">
            {sortedStations.map((pt) => {
              const selectedIdx = comparedIds.indexOf(pt.id);
              const isSelected = selectedIdx !== -1;
              const swatchColor = isSelected ? SERIES_COLORS[selectedIdx % SERIES_COLORS.length] : undefined;

              return (
                <button
                  key={pt.id}
                  type="button"
                  onClick={() => toggleStation(pt.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-cyan-500/50 bg-[#122138] text-slate-50'
                      : 'border-transparent bg-[#070E1A] text-slate-300 hover:border-[#1E3250]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: swatchColor ?? '#334155' }}
                    />
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-medium truncate">
                        {pt.id} · {pt.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {pt.district} · γ={pt.temporalCoherence.toFixed(2)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs shrink-0 tabular-nums">
                    <div style={{ color: velocityColorHex(pt.velocityVerticalMmYr) }}>
                      {pt.velocityVerticalMmYr.toFixed(1)}
                    </div>
                    <div className="text-[10px] text-slate-500">mm/yr</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 8 Cols: Interactive Displacement Time-Series Chart */}
        <div className="space-y-6 xl:col-span-8">
          <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-100">
                  {metricView === 'vertical'
                    ? 'Cumulative Vertical Displacement Over Time (mm)'
                    : metricView === 'los'
                      ? 'Cumulative Line-of-Sight (LOS) Displacement Over Time (mm)'
                      : `Vertical vs. LOS Decomposition — ${primaryPoint?.id} (${primaryPoint?.name})`}
                </h2>
                <p className="text-xs text-slate-400">
                  Referenced to {region.referencePointId} · Baseline epoch {region.monitoringStart} = 0.0 mm
                </p>
              </div>
            </div>

            <div className="h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 18, left: 4, bottom: 8 }}>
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
                  <Legend wrapperStyle={{ fontSize: '12px', fontFamily: 'JetBrains Mono' }} />

                  {metricView === 'both_primary' ? (
                    <>
                      <Line
                        type="monotone"
                        dataKey="Vertical (mm)"
                        stroke="#22D3EE"
                        strokeWidth={2.4}
                        dot={{ r: 2.5 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="Line-of-Sight (mm)"
                        stroke="#10B981"
                        strokeWidth={2.2}
                        dot={{ r: 2 }}
                      />
                      {showRawAtmospheric && (
                        <Line
                          type="monotone"
                          dataKey="Raw Pre-ERA5 (mm)"
                          stroke="#94A3B8"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                          dot={false}
                        />
                      )}
                    </>
                  ) : (
                    <>
                      {selectedPoints.map((pt, idx) => (
                        <Line
                          key={pt.id}
                          type="monotone"
                          dataKey={pt.id}
                          name={`${pt.id} (${pt.district})`}
                          stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                          strokeWidth={2.2}
                          dot={{ r: 2.2 }}
                          activeDot={{ r: 5 }}
                        />
                      ))}
                      {showRawAtmospheric && (
                        <Line
                          type="monotone"
                          dataKey="Raw Pre-ERA5 (Primary)"
                          stroke="#64748B"
                          strokeDasharray="4 4"
                          strokeWidth={1.5}
                          dot={false}
                        />
                      )}
                    </>
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Quantitative Comparison Table */}
          <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6">
            <h3 className="font-display text-sm font-semibold text-slate-100 pb-3 border-b border-[#162338]">
              Selected Stations Quantitative Comparison
            </h3>
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#162338] text-slate-400">
                    <th className="py-2.5 pr-3 font-medium">Station</th>
                    <th className="py-2.5 px-2 text-right font-medium">Vertical Vel</th>
                    <th className="py-2.5 px-2 text-right font-medium">LOS Vel</th>
                    <th className="py-2.5 px-2 text-right font-medium">Cum. Vert.</th>
                    <th className="py-2.5 px-2 text-right font-medium">Seasonal ±</th>
                    <th className="py-2.5 px-2 text-right font-medium">Coherence</th>
                    <th className="py-2.5 pl-2 text-right font-medium">Severity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#121F33] font-mono tabular-nums">
                  {selectedPoints.map((pt, idx) => (
                    <tr key={pt.id} className="hover:bg-[#0F1B30]">
                      <td className="py-2.5 pr-3 font-sans">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                          />
                          <div>
                            <span className="font-mono text-cyan-300">{pt.id}</span>{' '}
                            <span className="text-slate-200">{pt.name}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-100">
                        {pt.velocityVerticalMmYr.toFixed(1)} mm/yr
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-300">
                        {pt.velocityLosMmYr.toFixed(1)} mm/yr
                      </td>
                      <td className="py-2.5 px-2 text-right text-rose-300">
                        {pt.cumulativeVerticalMm.toFixed(1)} mm
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-300">
                        ±{pt.seasonalAmplitudeMm.toFixed(1)} mm
                      </td>
                      <td className="py-2.5 px-2 text-right text-emerald-300">
                        {pt.temporalCoherence.toFixed(3)}
                      </td>
                      <td
                        className="py-2.5 pl-2 text-right font-sans"
                        style={{ color: velocityColorHex(pt.velocityVerticalMmYr) }}
                      >
                        {velocitySeverityLabel(pt.velocityVerticalMmYr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
