import React, { useMemo, useState } from 'react';
import { InterferogramPair } from '../../types/insar';

interface SbasBaselineNetworkChartProps {
  interferograms: InterferogramPair[];
  coherenceThreshold: number;
  bandLabel: string;
}

function coherenceStroke(gamma: number): string {
  if (gamma >= 0.82) return '#10B981'; // high coherence emerald
  if (gamma >= 0.7) return '#22D3EE'; // good coherence cyan
  if (gamma >= 0.55) return '#F59E0B'; // marginal coherence amber
  return '#EF4444'; // low coherence crimson
}

export const SbasBaselineNetworkChart: React.FC<SbasBaselineNetworkChartProps> = ({
  interferograms,
  coherenceThreshold,
  bandLabel,
}) => {
  const [hoveredPair, setHoveredPair] = useState<InterferogramPair | null>(null);

  const { nodes, minTime, maxTime, minB, maxB, acceptedCount } = useMemo(() => {
    const nodeMap = new Map<string, { date: string; time: number; bperp: number }>();
    let minBVal = -140;
    let maxBVal = 140;

    interferograms.forEach((p) => {
      const t1 = new Date(p.date1).getTime();
      const t2 = new Date(p.date2).getTime();
      if (!nodeMap.has(p.date1)) nodeMap.set(p.date1, { date: p.date1, time: t1, bperp: p.bperp1M });
      if (!nodeMap.has(p.date2)) nodeMap.set(p.date2, { date: p.date2, time: t2, bperp: p.bperp2M });
      minBVal = Math.min(minBVal, p.bperp1M, p.bperp2M);
      maxBVal = Math.max(maxBVal, p.bperp1M, p.bperp2M);
    });

    const nodeList = Array.from(nodeMap.values()).sort((a, b) => a.time - b.time);
    const minT = nodeList[0]?.time ?? 0;
    const maxT = nodeList[nodeList.length - 1]?.time ?? 1;
    const accepted = interferograms.filter((p) => p.meanCoherence >= coherenceThreshold).length;

    return {
      nodes: nodeList,
      minTime: minT,
      maxTime: Math.max(minT + 1, maxT),
      minB: Math.floor((minBVal - 20) / 25) * 25,
      maxB: Math.ceil((maxBVal + 20) / 25) * 25,
      acceptedCount: accepted,
    };
  }, [interferograms, coherenceThreshold]);

  const width = 760;
  const height = 270;
  const padL = 56;
  const padR = 24;
  const padT = 22;
  const padB = 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const scaleX = (timeMs: number) =>
    padL + ((timeMs - minTime) / (maxTime - minTime)) * plotW;
  const scaleY = (bperp: number) =>
    padT + ((maxB - bperp) / Math.max(1, maxB - minB)) * plotH;

  const yTicks = useMemo(() => {
    const step = (maxB - minB) / 4;
    return [0, 1, 2, 3, 4].map((i) => Math.round(minB + step * i));
  }, [minB, maxB]);

  const xTickNodes = useMemo(() => {
    if (nodes.length <= 6) return nodes;
    const stride = Math.ceil(nodes.length / 6);
    return nodes.filter((_, idx) => idx % stride === 0 || idx === nodes.length - 1);
  }, [nodes]);

  const activePair = hoveredPair ?? interferograms[0] ?? null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-mono text-slate-400">
          SBAS Network: <span className="text-slate-100">{interferograms.length} pairs</span>
          <span className="mx-1.5 text-slate-600">·</span>
          <span className="text-emerald-400">{acceptedCount} retained</span> (γ &ge; {coherenceThreshold.toFixed(2)})
          <span className="mx-1.5 text-slate-600">·</span>
          <span className="text-cyan-300">{bandLabel}</span>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-xs bg-[#10B981]" /> γ &ge; 0.82
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-xs bg-[#22D3EE]" /> 0.70–0.82
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-xs bg-[#F59E0B]" /> 0.55–0.70
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-xs bg-[#EF4444]" /> &lt; 0.55
          </span>
        </div>
      </div>

      <div className="rounded-lg border border-[#16243B] bg-[#060C16] p-3 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[540px] h-auto select-none"
          role="img"
          aria-label="Perpendicular baseline versus acquisition date SBAS interferogram network graph"
        >
          {/* Horizontal B_perp Grid Lines */}
          {yTicks.map((val) => {
            const y = scaleY(val);
            return (
              <g key={val}>
                <line
                  x1={padL}
                  x2={width - padR}
                  y1={y}
                  y2={y}
                  stroke={val === 0 ? '#274063' : '#132238'}
                  strokeDasharray={val === 0 ? '4 4' : undefined}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#94A3B8"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {val} m
                </text>
              </g>
            );
          })}

          {/* Axis Labels */}
          <text
            x={14}
            y={padT + plotH / 2}
            transform={`rotate(-90 14 ${padT + plotH / 2})`}
            textAnchor="middle"
            fill="#64748B"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
          >
            Perpendicular Baseline B⊥ (m)
          </text>

          {/* Interferogram Edges */}
          {interferograms.map((pair) => {
            const x1 = scaleX(new Date(pair.date1).getTime());
            const y1 = scaleY(pair.bperp1M);
            const x2 = scaleX(new Date(pair.date2).getTime());
            const y2 = scaleY(pair.bperp2M);
            const passes = pair.meanCoherence >= coherenceThreshold;
            const isHovered = hoveredPair?.id === pair.id;
            return (
              <line
                key={pair.id}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={coherenceStroke(pair.meanCoherence)}
                strokeWidth={isHovered ? 3 : passes ? 1.5 : 1}
                strokeOpacity={isHovered ? 1 : passes ? 0.78 : 0.22}
                strokeDasharray={passes ? undefined : '3 3'}
                className="cursor-pointer transition-opacity"
                onMouseEnter={() => setHoveredPair(pair)}
                onClick={() => setHoveredPair(pair)}
              />
            );
          })}

          {/* Acquisition Epoch Nodes */}
          {nodes.map((node) => {
            const cx = scaleX(node.time);
            const cy = scaleY(node.bperp);
            const isEndpoint =
              activePair && (activePair.date1 === node.date || activePair.date2 === node.date);
            return (
              <circle
                key={node.date}
                cx={cx}
                cy={cy}
                r={isEndpoint ? 4.8 : 3.2}
                fill={isEndpoint ? '#F8FAFC' : '#0EA5E9'}
                stroke="#060C16"
                strokeWidth={1.2}
              />
            );
          })}

          {/* X-Axis Epoch Date Ticks */}
          {xTickNodes.map((node) => {
            const x = scaleX(node.time);
            return (
              <text
                key={node.date}
                x={x}
                y={height - 10}
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {node.date.slice(0, 7)}
              </text>
            );
          })}
        </svg>
      </div>

      {/* Selected Interferogram Pair Readout */}
      {activePair && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#16243B] bg-[#070E1A] px-3.5 py-2 font-mono text-[11px] text-slate-300 tabular-nums">
          <span>
            Pair <strong className="text-cyan-300">{activePair.id}</strong>: {activePair.date1} &rarr;{' '}
            {activePair.date2}
          </span>
          <span className="flex flex-wrap items-center gap-3">
            <span>ΔB⊥ = {activePair.deltaBperpM.toFixed(1)} m</span>
            <span>Δt = {activePair.temporalBaselineDays} d</span>
            <span style={{ color: coherenceStroke(activePair.meanCoherence) }}>
              γ = {activePair.meanCoherence.toFixed(3)}
            </span>
            <span
              className={
                activePair.meanCoherence >= coherenceThreshold
                  ? 'text-emerald-400'
                  : 'text-rose-400'
              }
            >
              {activePair.meanCoherence >= coherenceThreshold ? 'Retained' : 'Masked'}
            </span>
          </span>
        </div>
      )}
    </div>
  );
};
