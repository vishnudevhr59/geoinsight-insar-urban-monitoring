import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Check, Loader2, Orbit, Radio } from 'lucide-react';
import { MintPyBackendStatus } from '../../types/insar';

interface OrbitalSplashScreenProps {
  backendStatus: MintPyBackendStatus;
  onEnterWorkbench: () => void;
}

const SPLASH_ARTWORK_URL =
  '/src/assets/images/orbital_sar_bengaluru_splash_1797080535636.jpg';

const BOOT_SEQUENCE = [
  {
    code: '[1/4]',
    label: 'Loading SLC Interferogram Stack...',
    detail: 'EOS-04 C-Band · NISAR L/S-Band',
  },
  {
    code: '[2/4]',
    label: 'Unwrapping Phase & APS Tropospheric Correction...',
    detail: 'PyAPS ERA5 · Bridging + Phase Closure',
  },
  {
    code: '[3/4]',
    label: 'Computing PS-InSAR LOS Velocity...',
    detail: 'Weighted LS Inversion · ±σ & DEM Δz',
  },
  {
    code: '[4/4]',
    label: 'Urban Risk Grid Ready',
    detail: 'Bengaluru · Joshimath · Mumbai Active',
  },
];

export const OrbitalSplashScreen: React.FC<OrbitalSplashScreenProps> = ({
  backendStatus,
  onEnterWorkbench,
}) => {
  const [completedStep, setCompletedStep] = useState<number>(0);
  const [progressPct, setProgressPct] = useState<number>(12);

  useEffect(() => {
    const timers: number[] = [];

    timers.push(
      window.setTimeout(() => {
        setCompletedStep(1);
        setProgressPct(34);
      }, 550)
    );
    timers.push(
      window.setTimeout(() => {
        setCompletedStep(2);
        setProgressPct(64);
      }, 1220)
    );
    timers.push(
      window.setTimeout(() => {
        setCompletedStep(3);
        setProgressPct(88);
      }, 1880)
    );
    timers.push(
      window.setTimeout(() => {
        setCompletedStep(4);
        setProgressPct(100);
      }, 2480)
    );

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        onEnterWorkbench();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onEnterWorkbench]);

  const isBootComplete = completedStep >= 4;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#060A12] text-slate-100 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="GEOINSIGHT AI Orbital Mission Boot Screen"
    >
      {/* Full-Viewport High-Res Orbital SAR Bengaluru Interferogram Backdrop */}
      <motion.div
        initial={{ scale: 1.08, opacity: 0.6 }}
        animate={{ scale: 1.01, opacity: 1 }}
        transition={{ duration: 3.2, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute inset-0"
      >
        <img
          src={SPLASH_ARTWORK_URL}
          alt="Orbital SAR satellite scanning night-lit Bengaluru urban grid with interferometric phase fringes"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-75"
        />
        {/* Deep Space-Navy Cinematic Vignette preserving satellite + glowing fringes */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(6, 10, 18, 0.56) 0%, rgba(6, 10, 18, 0.72) 52%, rgba(6, 10, 18, 0.94) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(6, 10, 18, 0.76) 0%, rgba(6, 10, 18, 0.18) 38%, rgba(6, 10, 18, 0.42) 70%, rgba(6, 10, 18, 0.94) 100%)',
          }}
        />
      </motion.div>

      {/* Animated Orbital SAR Scan-Line Sweep */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="orbital-swath-line h-24 w-full bg-gradient-to-b from-transparent via-cyan-400/18 to-transparent border-b border-cyan-300/45 shadow-[0_0_24px_rgba(34,211,238,0.35)]" />
      </div>

      {/* Subtle Orbital Telemetry Corner Reticles */}
      <header className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
        <div className="flex items-center gap-2.5 font-mono text-[11px] tracking-wider text-slate-300/90">
          <Radio className="h-3.5 w-3.5 text-cyan-400" />
          <span>ISRO EOS-04 / NISAR WORKBENCH</span>
          <span className="hidden sm:inline text-slate-600">·</span>
          <span className="hidden sm:inline text-cyan-300/90">BENGALURU SWATH 12.9716°N 77.5946°E</span>
        </div>

        <button
          type="button"
          onClick={onEnterWorkbench}
          className="font-mono text-[11px] tracking-wider text-slate-400 transition-colors hover:text-cyan-300 cursor-pointer whitespace-nowrap"
        >
          SKIP INTRO [ESC]
        </button>
      </header>

      {/* Centerpiece Dark-Glass Reveal Card */}
      <main className="relative z-10 mx-auto flex w-full max-w-2xl flex-col items-center px-5 text-center">
        {/* Animated GEOINSIGHT AI Crest with Synthetic-Aperture Radar Waves */}
        <motion.div
          initial={{ scale: 0.84, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="relative mb-6 flex h-24 w-24 items-center justify-center"
        >
          <span
            className="sar-wave-ring pointer-events-none absolute inset-0 rounded-full border border-cyan-400/65"
            aria-hidden="true"
          />
          <span
            className="sar-wave-ring-delay-1 pointer-events-none absolute inset-0 rounded-full border border-fuchsia-400/45"
            aria-hidden="true"
          />
          <span
            className="sar-wave-ring-delay-2 pointer-events-none absolute inset-0 rounded-full border border-emerald-400/45"
            aria-hidden="true"
          />
          <div className="relative flex h-20 w-20 items-center justify-center rounded-full border border-cyan-400/55 bg-[#070E1C]/85 shadow-[0_0_40px_rgba(34,211,238,0.28)] backdrop-blur-md">
            <Orbit className="h-9 w-9 text-cyan-300" />
          </div>
        </motion.div>

        {/* Crest Typography */}
        <motion.div
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.65, delay: 0.12 }}
          className="space-y-2.5"
        >
          <h1 className="font-display text-4xl font-extrabold tracking-[0.14em] text-white sm:text-5xl md:text-6xl drop-shadow-[0_4px_24px_rgba(6,10,18,0.9)]">
            GEOINSIGHT <span className="text-cyan-400">AI</span>
          </h1>
          <p className="mx-auto max-w-xl font-mono text-xs tracking-wide text-cyan-100/90 sm:text-sm">
            ISRO EOS-04 / NISAR Interferometric Ground Deformation Intelligence
          </p>
        </motion.div>

        {/* 2.5s MintPy Pipeline Boot Sequence Glass Panel */}
        <motion.div
          initial={{ y: 18, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.65, delay: 0.24 }}
          className="mt-7 w-full max-w-xl rounded-2xl border border-[#243A5E]/85 bg-[#060C18]/78 p-5 text-left shadow-[0_24px_64px_rgba(0,0,0,0.65)] backdrop-blur-xl"
        >
          <div className="mb-3 flex items-center justify-between font-mono text-[11px]">
            <span className="text-cyan-300 font-semibold tracking-wide">
              MINTPY PIPELINE BOOT SEQUENCE
            </span>
            <span className="tabular-nums text-slate-300">{progressPct}%</span>
          </div>

          {/* Slim Interferometric Progress Bar */}
          <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-[#111E33]">
            <div
              className="h-full rounded-full transition-all duration-500 ease-out"
              style={{
                width: `${progressPct}%`,
                background:
                  'linear-gradient(90deg, #E11D48 0%, #F59E0B 34%, #22D3EE 72%, #10B981 100%)',
              }}
            />
          </div>

          <div className="space-y-2 font-mono text-xs">
            {BOOT_SEQUENCE.map((stage, idx) => {
              const stepNumber = idx + 1;
              const isDone = completedStep >= stepNumber;
              const isActive = completedStep === idx && !isBootComplete;
              return (
                <div
                  key={stage.code}
                  className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 transition-colors ${
                    isDone
                      ? 'bg-emerald-500/8 text-slate-100'
                      : isActive
                        ? 'bg-cyan-500/10 text-cyan-200'
                        : 'text-slate-500'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isDone ? (
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : isActive ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-cyan-400" />
                    ) : (
                      <span className="inline-block h-3.5 w-3.5 shrink-0 text-center text-slate-600">
                        ·
                      </span>
                    )}
                    <span className="font-semibold text-cyan-400/90 shrink-0">{stage.code}</span>
                    <span className="truncate">{stage.label}</span>
                  </div>
                  <span className="hidden sm:inline shrink-0 text-[10px] text-slate-400">
                    {stage.detail}
                  </span>
                </div>
              );
            })}
          </div>

          {/* CTA Button Row */}
          <div className="mt-5 flex flex-col items-center gap-3 sm:flex-row sm:justify-between border-t border-[#182A44] pt-4">
            <div className="font-mono text-[11px] text-slate-400">
              Runtime:{' '}
              <span
                className={
                  backendStatus.mode === 'live_mintpy' ? 'text-emerald-400' : 'text-amber-300'
                }
              >
                {backendStatus.mode === 'live_mintpy'
                  ? 'Connected Python MintPy'
                  : 'Demonstration Dataset Mode'}
              </span>
            </div>

            <button
              type="button"
              onClick={onEnterWorkbench}
              className={`group inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 font-display text-xs font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap ${
                isBootComplete
                  ? 'bg-cyan-400 text-slate-950 shadow-[0_0_32px_rgba(34,211,238,0.45)] hover:bg-cyan-300'
                  : 'border border-cyan-400/50 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-400 hover:text-slate-950'
              }`}
            >
              <span>ENTER ORBITAL WORKBENCH</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </motion.div>
      </main>

      {/* Bottom Orbital Status Strip */}
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-6 py-4 font-mono text-[11px] text-slate-400 sm:px-10">
        <span>MINTPY SBAS / PS-INSAR · PHASE FRINGE TELEMETRY</span>
        <span className="text-slate-500">
          Non-predictive scientific monitoring workbench · Click top-left logo to replay intro
        </span>
      </footer>
    </motion.div>
  );
};
