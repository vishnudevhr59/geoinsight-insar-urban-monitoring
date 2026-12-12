import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Loader2,
  Play,
  RotateCcw,
} from 'lucide-react';
import { ASSET_IMAGES, INSAR_WORKFLOW_STAGES } from '../../data/regions';
import { RegionDataset } from '../../types/insar';

interface WorkflowModuleProps {
  region: RegionDataset;
}

type StageStatus = 'completed' | 'running' | 'queued';

export const WorkflowModule: React.FC<WorkflowModuleProps> = ({ region }) => {
  const [selectedStep, setSelectedStep] = useState<number>(1);
  const [simulating, setSimulating] = useState(false);
  const [completedUpTo, setCompletedUpTo] = useState<number>(7);

  useEffect(() => {
    if (!simulating) return;
    if (completedUpTo >= 7) {
      setSimulating(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const next = completedUpTo + 1;
      setCompletedUpTo(next);
      setSelectedStep(next);
    }, 950);
    return () => window.clearTimeout(timer);
  }, [simulating, completedUpTo]);

  const handleRunWalkthrough = () => {
    setCompletedUpTo(0);
    setSelectedStep(1);
    setSimulating(true);
  };

  const handleReset = () => {
    setSimulating(false);
    setCompletedUpTo(7);
    setSelectedStep(1);
  };

  const getStageStatus = (step: number): StageStatus => {
    if (step <= completedUpTo) return 'completed';
    if (simulating && step === completedUpTo + 1) return 'running';
    return 'queued';
  };

  const activeStage =
    INSAR_WORKFLOW_STAGES.find((s) => s.step === selectedStep) ?? INSAR_WORKFLOW_STAGES[0];

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner with Sentinel-1 Orbital Visual */}
      <section className="relative overflow-hidden rounded-xl border border-[#192840] bg-[#0A1322]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="p-6 lg:col-span-7 lg:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-2.5">
              <div className="font-mono text-xs text-cyan-400">
                MintPy SBAS Processing Architecture · {region.satelliteSource}
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-50">
                End-to-End InSAR Processing Workflow
              </h1>
              <p className="text-sm leading-relaxed text-slate-300">
                Inspect all seven geophysical processing stages required to convert raw Sentinel-1
                Single Look Complex (SLC) radar acquisitions into calibrated millimeter-scale urban
                deformation time-series using the Miami InSAR Time-series software in Python (MintPy).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleRunWalkthrough}
                disabled={simulating}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {simulating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                {simulating ? `Simulating Stage ${Math.min(7, completedUpTo + 1)} of 7...` : 'Step Through 7-Stage Pipeline'}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#243959] bg-[#0D182C] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/60 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
                Show All Completed
              </button>
              <span className="font-mono text-xs text-slate-400">
                Active Stack: {region.epochCount} epochs / {region.interferogramCount} interferograms
              </span>
            </div>
          </div>

          <div className="relative min-h-[210px] lg:col-span-5 overflow-hidden border-t lg:border-t-0 lg:border-l border-[#192840]">
            <img
              src={ASSET_IMAGES.sarSensor}
              alt="Synthetic Aperture Radar earth observation satellite scanning an urban grid"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#060B14]/85 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-4 right-4 font-mono text-[11px] text-slate-200">
              C-Band λ = {region.wavelengthCm} cm · Incidence θ = {region.incidenceAngleDeg}° · {region.orbitTrack}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive 7-Stage Pipeline Selector + Scientific Deep-Dive */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 5 Cols: 7 Interactive Stage Steps */}
        <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-4 xl:col-span-5">
          <div className="px-2 pb-3 border-b border-[#162338] flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Processing Stages (1–7)
            </h2>
            <span className="font-mono text-xs text-slate-400">
              {completedUpTo}/7 Verified
            </span>
          </div>

          <div className="mt-2 space-y-1">
            {INSAR_WORKFLOW_STAGES.map((stage) => {
              const status = getStageStatus(stage.step);
              const isSelected = stage.step === selectedStep;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setSelectedStep(stage.step)}
                  className={`flex w-full items-start justify-between gap-3 rounded-lg px-3 py-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#13223A] text-slate-50 border border-cyan-500/40'
                      : 'border border-transparent text-slate-300 hover:bg-[#0E1A2D]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 shrink-0">
                      {status === 'completed' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : status === 'running' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                      ) : (
                        <Circle className="h-4 w-4 text-slate-600" />
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-medium">
                        {String(stage.step).padStart(2, '0')}. {stage.title}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {stage.mintpyModule}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[11px] shrink-0 ${
                      status === 'completed'
                        ? 'text-emerald-400'
                        : status === 'running'
                          ? 'text-cyan-300'
                          : 'text-slate-500'
                    }`}
                  >
                    {status === 'completed' ? 'Ready' : status === 'running' ? 'Running' : 'Queued'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 7 Cols: Stage Scientific Breakdown */}
        <div className="space-y-6 xl:col-span-7">
          <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#162338] pb-4">
              <div>
                <div className="font-mono text-xs text-cyan-400">
                  Stage {activeStage.step} of 7 · MintPy Module: {activeStage.mintpyModule}
                </div>
                <h2 className="mt-1 font-display text-xl font-semibold text-slate-50">
                  {activeStage.title}
                </h2>
              </div>
              <span className="font-mono text-xs text-emerald-400">
                Status: {getStageStatus(activeStage.step) === 'completed' ? 'Validated (Demo Pipeline)' : getStageStatus(activeStage.step)}
              </span>
            </div>

            <p className="text-sm leading-relaxed text-slate-300">
              {activeStage.scientificExplanation}
            </p>

            {/* Governing Equation */}
            <div className="rounded-lg border border-[#1C2F4C] bg-[#060C17] p-4">
              <div className="text-xs text-slate-400 mb-1.5">Governing Physical Formulation</div>
              <div className="font-mono text-sm text-cyan-300 overflow-x-auto">
                {activeStage.equation}
              </div>
            </div>

            {/* I/O & QA Metadata Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="border-t border-[#162338] pt-3">
                <div className="text-xs text-slate-400">Primary Input Product</div>
                <div className="mt-1 font-mono text-xs text-slate-200">{activeStage.inputProduct}</div>
              </div>
              <div className="border-t border-[#162338] pt-3">
                <div className="text-xs text-slate-400">Generated Output Product</div>
                <div className="mt-1 font-mono text-xs text-emerald-300">{activeStage.outputProduct}</div>
              </div>
              <div className="border-t border-[#162338] pt-3">
                <div className="text-xs text-slate-400">Quality Control Criterion</div>
                <div className="mt-1 font-mono text-xs text-slate-200">{activeStage.qualityMetric}</div>
              </div>
              <div className="border-t border-[#162338] pt-3">
                <div className="text-xs text-slate-400">Typical Workstation Runtime</div>
                <div className="mt-1 font-mono text-xs text-slate-200">{activeStage.typicalDuration}</div>
              </div>
            </div>
          </div>

          {/* Interferometric Phase Decomposition Reference */}
          <div className="rounded-xl border border-[#192840] bg-[#0A1322] p-6">
            <h3 className="font-display text-sm font-semibold text-slate-100 mb-3">
              Interferometric Phase Signal Decomposition (MintPy Error Budget)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
              {[
                { term: 'φ_def', name: 'Ground Motion', role: 'Target signal (mm/yr)', tone: 'text-cyan-300' },
                { term: 'φ_topo', name: 'DEM Residual', role: 'Removed via DEM + topo corr.', tone: 'text-slate-200' },
                { term: 'φ_atm', name: 'Troposphere', role: 'Mitigated via PyAPS ERA5', tone: 'text-emerald-300' },
                { term: 'φ_orb', name: 'Orbit Ramp', role: 'Removed via linear deramp', tone: 'text-amber-300' },
                { term: 'φ_noise', name: 'Decorrelation', role: 'Masked by γ_temp >= 0.70', tone: 'text-rose-300' },
              ].map((item) => (
                <div key={item.term} className="rounded-lg border border-[#16243B] bg-[#060C17] p-3">
                  <div className={`font-mono text-sm font-semibold ${item.tone}`}>{item.term}</div>
                  <div className="mt-1 font-medium text-slate-200">{item.name}</div>
                  <div className="mt-1 text-[11px] text-slate-400 leading-snug">{item.role}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
