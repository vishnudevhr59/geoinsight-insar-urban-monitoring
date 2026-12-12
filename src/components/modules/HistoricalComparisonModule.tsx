import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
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
import { velocityColorHex } from '../../utils/mintpyParser';

interface HistoricalComparisonModuleProps {
  region: RegionDataset;
}

export const HistoricalComparisonModule: React.FC<HistoricalComparisonModuleProps> = ({
  region,
}) => {
  const epochDates = useMemo(
    () => region.points[0]?.timeSeries.map((s) => s.date) ?? [],
    [region]
  );

  const [earlierIdx, setEarlierIdx] = useState(2);
  const [latestIdx, setLatestIdx] = useState(Math.max(3, epochDates.length - 1));

  useEffect(() => {
    setEarlierIdx(Math.min(2, Math.max(0, epochDates.length - 2)));
    setLatestIdx(Math.max(1, epochDates.length - 1));
  }, [region.id, epochDates.length]);

  const safeEarlier = Math.min(earlierIdx, Math.max(0, latestIdx - 1));
  const safeLatest = Math.max(latestIdx, safeEarlier + 1);

  const earlierDate = epochDates[safeEarlier] ?? region.monitoringStart;
  const latestDate = epochDates[safeLatest] ?? region.monitoringEnd;

  const yearsBetween = useMemo(() => {
    const ms = new Date(latestDate).getTime() - new Date(earlierDate).getTime();
    return Math.max(0.1, ms / (365.25 * 24 * 3600 * 1000));
  }, [earlierDate, latestDate]);

  const comparisonRows = useMemo(() => {
    return region.points
      .map((pt) => {
        const s1 = pt.timeSeries[safeEarlier]?.verticalMm ?? 0;
        const s2 = pt.timeSeries[safeLatest]?.verticalMm ?? pt.cumulativeVerticalMm;
        const delta = Number((s2 - s1).toFixed(2));
        const intervalRate = Number((delta / yearsBetween).toFixed(2));
        return {
          id: pt.id,
          name: pt.name,
          district: pt.district,
          earlierMm: s1,
          latestMm: s2,
          deltaMm: delta,
          intervalRateMmYr: intervalRate,
          coherence: pt.temporalCoherence,
        };
      })
      .sort((a, b) => a.deltaMm - b.deltaMm);
  }, [region.points, safeEarlier, safeLatest, yearsBetween]);

  const summary = useMemo(() => {
    const count = comparisonRows.length || 1;
    const meanEarlier = comparisonRows.reduce((acc, r) => acc + r.earlierMm, 0) / count;
    const meanLatest = comparisonRows.reduce((acc, r) => acc + r.latestMm, 0) / count;
    const meanDelta = meanLatest - meanEarlier;
    const peak = comparisonRows[0];
    return {
      meanEarlier: meanEarlier.toFixed(1),
      meanLatest: meanLatest.toFixed(1),
      meanDelta: meanDelta.toFixed(1),
      peakStation: peak?.id ?? 'N/A',
      peakDelta: peak ? peak.deltaMm.toFixed(1) : '0.0',
    };
  }, [comparisonRows]);

  const peakStationSeries = useMemo(() => {
    const top = region.points.find((p) => p.id === comparisonRows[0]?.id) ?? region.points[0];
    if (!top) return [];
    return top.timeSeries.map((ep) => ({
      date: ep.date.slice(0, 7),
      fullDate: ep.date,
      verticalMm: ep.verticalMm,
    }));
  }, [region.points, comparisonRows]);

  return (
    <div className="space-y-6 pb-12">
      {/* Epoch Date Controls */}
      <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="font-mono text-xs text-cyan-400">
              {PROVENANCE_LABELS[region.provenance].label} · Span: {yearsBetween.toFixed(2)} years
            </div>
            <h1 className="mt-1 font-display text-xl font-bold text-slate-50">
              Historical Multi-Epoch Deformation Comparison
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Compare earlier SAR acquisition baselines against latest cumulative ground motion across {region.city}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="space-y-1">
              <label htmlFor="hist-t1" className="block text-[11px] font-mono text-slate-400">
                Earlier Epoch (T₁)
              </label>
              <select
                id="hist-t1"
                value={safeEarlier}
                onChange={(e) => setEarlierIdx(Number(e.target.value))}
                className="rounded-lg border border-[#243959] bg-[#060B14] px-3 py-1.5 font-mono text-xs text-cyan-300 focus:border-cyan-400 focus:outline-none cursor-pointer"
              >
                {epochDates.slice(0, Math.max(1, epochDates.length - 1)).map((d, i) => (
                  <option key={d} value={i}>
                    {d} (Epoch #{i + 1})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="hist-t2" className="block text-[11px] font-mono text-slate-400">
                Latest Epoch (T₂)
              </label>
              <select
                id="hist-t2"
                value={safeLatest}
                onChange={(e) => setLatestIdx(Number(e.target.value))}
                className="rounded-lg border border-[#243959] bg-[#060B14] px-3 py-1.5 font-mono text-xs text-emerald-300 focus:border-emerald-400 focus:outline-none cursor-pointer"
              >
                {epochDates.map((d, i) => (
                  <option key={d} value={i} disabled={i <= safeEarlier}>
                    {d} (Epoch #{i + 1})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* 4 Summary Comparison Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
          <div className="text-xs text-slate-400">Mean Displacement at T₁ ({earlierDate})</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-cyan-300 tabular-nums">
            {summary.meanEarlier} <span className="text-xs text-slate-400">mm</span>
          </div>
        </div>
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
          <div className="text-xs text-slate-400">Mean Displacement at T₂ ({latestDate})</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-emerald-300 tabular-nums">
            {summary.meanLatest} <span className="text-xs text-slate-400">mm</span>
          </div>
        </div>
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
          <div className="text-xs text-slate-400">Mean Cumulative Change (Δ T₂ − T₁)</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-amber-300 tabular-nums">
            {summary.meanDelta} <span className="text-xs text-slate-400">mm</span>
          </div>
        </div>
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-5">
          <div className="text-xs text-slate-400">Maximum Interval Subsidence</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-rose-400 tabular-nums">
            {summary.peakDelta} <span className="text-xs text-slate-400">mm</span>
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">Station {summary.peakStation}</div>
        </div>
      </div>

      {/* Side-by-Side Comparison Charts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 xl:col-span-7">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Earlier (T₁) vs. Latest (T₂) Cumulative Displacement
          </h2>
          <p className="mt-0.5 mb-4 text-xs text-slate-400">
            Top 8 stations by magnitude of differential change between {earlierDate} and {latestDate}
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonRows.slice(0, 8)}
                margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#182840" vertical={false} />
                <XAxis
                  dataKey="id"
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                />
                <YAxis
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  unit=" mm"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1424',
                    border: '1px solid #1E3250',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'JetBrains Mono' }} />
                <Bar dataKey="earlierMm" name={`Earlier (${earlierDate})`} fill="#22D3EE" radius={[3, 3, 0, 0]} />
                <Bar dataKey="latestMm" name={`Latest (${latestDate})`} fill="#F43F5E" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 xl:col-span-5">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Selected Window Trajectory ({summary.peakStation})
          </h2>
          <p className="mt-0.5 mb-4 text-xs text-slate-400">
            Vertical markers indicate selected comparison epochs T₁ and T₂
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={peakStationSeries} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#182840" />
                <XAxis
                  dataKey="date"
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 10, fontFamily: 'JetBrains Mono' }}
                />
                <YAxis
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  unit=" mm"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1424',
                    border: '1px solid #1E3250',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine x={earlierDate.slice(0, 7)} stroke="#22D3EE" strokeDasharray="4 4" label={{ value: 'T1', fill: '#22D3EE', fontSize: 11 }} />
                <ReferenceLine x={latestDate.slice(0, 7)} stroke="#10B981" strokeDasharray="4 4" label={{ value: 'T2', fill: '#10B981', fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="verticalMm"
                  name="Vertical Displacement (mm)"
                  stroke="#38BDF8"
                  strokeWidth={2.2}
                  dot={{ r: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Complete Epoch Delta Table */}
      <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6">
        <h3 className="font-display text-sm font-semibold text-slate-100 pb-3 border-b border-[#162338]">
          Station-by-Station Cumulative Change Matrix ({earlierDate} &rarr; {latestDate})
        </h3>
        <div className="overflow-x-auto mt-2">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#162338] text-slate-400">
                <th className="py-2.5 pr-3 font-medium">Station</th>
                <th className="py-2.5 px-2 font-medium">District</th>
                <th className="py-2.5 px-2 text-right font-medium">T₁ ({earlierDate})</th>
                <th className="py-2.5 px-2 text-right font-medium">T₂ ({latestDate})</th>
                <th className="py-2.5 px-2 text-right font-medium">Cumulative Δ</th>
                <th className="py-2.5 pl-2 text-right font-medium">Interval Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#121F33] font-mono tabular-nums">
              {comparisonRows.map((row) => (
                <tr key={row.id} className="hover:bg-[#0F1B30]">
                  <td className="py-2.5 pr-3 font-sans">
                    <span className="font-mono text-cyan-300">{row.id}</span>{' '}
                    <span className="text-slate-200">{row.name}</span>
                  </td>
                  <td className="py-2.5 px-2 font-sans text-slate-400">{row.district}</td>
                  <td className="py-2.5 px-2 text-right text-slate-300">{row.earlierMm.toFixed(1)} mm</td>
                  <td className="py-2.5 px-2 text-right text-slate-100">{row.latestMm.toFixed(1)} mm</td>
                  <td className="py-2.5 px-2 text-right font-semibold text-rose-300">
                    {row.deltaMm > 0 ? `+${row.deltaMm.toFixed(1)}` : row.deltaMm.toFixed(1)} mm
                  </td>
                  <td
                    className="py-2.5 pl-2 text-right"
                    style={{ color: velocityColorHex(row.intervalRateMmYr) }}
                  >
                    {row.intervalRateMmYr.toFixed(1)} mm/yr
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
