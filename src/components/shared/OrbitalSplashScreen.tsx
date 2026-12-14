import React, { useEffect, useRef, useState } from 'react';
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
    label: 'Bhoonidhi / IMGEOS Granule Index & NISAR v1.4.0',
    detail: 'L/S-Band · EOS-04',
  },
  {
    code: '[2/4]',
    label: 'ISCE2 / SAC INDUS Coregistration & Wrapped Stack',
    detail: '24 Epochs · 57 Pairs',
  },
  {
    code: '[3/4]',
    label: 'MintPy smallbaselineApp.py + MOSDAC/PyAPS APS',
    detail: 'T_int · ERA5 Delay',
  },
  {
    code: '[4/4]',
    label: '4-Corridor PS-InSAR Deformation Canvas Ready',
    detail: 'BLR · JSM · NGB · JHR',
  },
];

export const OrbitalSplashScreen: React.FC<OrbitalSplashScreenProps> = ({
  backendStatus,
  onEnterWorkbench,
}) => {
  const [completedStep, setCompletedStep] = useState<number>(0);
  const [progressPct, setProgressPct] = useState<number>(14);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Live animated SAR satellite sweeping an interferometric rainbow fringe beam over a terrain grid
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let t = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const drawFrame = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // Perspective terrain grid cleanly anchored in the lower horizon
      const horizonY = h * 0.56;
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.12)';
      ctx.lineWidth = 1;

      const cols = 20;
      for (let i = -cols; i <= cols; i++) {
        const bx = w * 0.5 + i * (w / 14);
        const tx = w * 0.5 + i * (w / 44);
        ctx.beginPath();
        ctx.moveTo(tx, horizonY);
        ctx.lineTo(bx, h);
        ctx.stroke();
      }
      for (let r = 0; r < 12; r++) {
        const frac = Math.pow((r + ((t * 0.3) % 1)) / 12, 1.85);
        const y = horizonY + frac * (h - horizonY);
        ctx.strokeStyle = `rgba(34, 211, 238, ${0.05 + frac * 0.12})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();

      // Keep orbital SAR satellite in the open side corridors (left/right of center card)
      const sideSwing = Math.sin(t * 0.45);
      const satX = w * (0.5 + sideSwing * 0.38);
      const satY = Math.max(66, h * 0.12) + Math.cos(t * 0.45) * 10;

      const footCenterX = w * (0.5 + sideSwing * 0.34);
      const footY = h * 0.84;
      const swathHalfW = Math.min(220, w * 0.18);

      // Interferometric rainbow fringe beam cone
      const beamGrad = ctx.createLinearGradient(satX, satY, footCenterX, footY);
      beamGrad.addColorStop(0, 'rgba(34, 211, 238, 0.24)');
      beamGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.09)');
      beamGrad.addColorStop(0.8, 'rgba(244, 63, 94, 0.09)');
      beamGrad.addColorStop(1, 'rgba(250, 204, 21, 0.18)');

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(satX, satY + 6);
      ctx.lineTo(footCenterX - swathHalfW, footY);
      ctx.lineTo(footCenterX + swathHalfW, footY);
      ctx.closePath();
      ctx.fillStyle = beamGrad;
      ctx.fill();

      // Concentric rainbow interferometric phase fringe contours on the lower swath
      const fringeColors = ['#E11D48', '#F97316', '#FACC15', '#2DD4BF', '#22D3EE', '#A855F7'];
      for (let k = 0; k < 6; k++) {
        const phaseR = ((k * 34 + t * 44) % 204) + 18;
        ctx.beginPath();
        ctx.ellipse(footCenterX, footY - 8, phaseR * 1.3, phaseR * 0.3, 0, 0, Math.PI * 2);
        ctx.strokeStyle = fringeColors[k % fringeColors.length];
        ctx.globalAlpha = Math.max(0.06, 0.48 - phaseR / 360);
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();

      // Crisp SAR Satellite silhouette (solar wings + bus + NISAR reflector)
      ctx.save();
      ctx.translate(satX, satY);
      ctx.rotate(Math.cos(t * 0.45) * 0.06);
      ctx.fillStyle = '#0EA5E9';
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 1;
      ctx.fillRect(-38, -3.5, 25, 7);
      ctx.strokeRect(-38, -3.5, 25, 7);
      ctx.fillRect(13, -3.5, 25, 7);
      ctx.strokeRect(13, -3.5, 25, 7);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(-9, -6, 18, 12);
      ctx.beginPath();
      ctx.arc(0, 14, 7, Math.PI, 0, false);
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();

      // Soft dark protective vignette behind the center column so text never competes with beam
      const centerVignette = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.12,
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.55
      );
      centerVignette.addColorStop(0, 'rgba(5, 9, 20, 0.62)');
      centerVignette.addColorStop(0.65, 'rgba(5, 9, 20, 0.25)');
      centerVignette.addColorStop(1, 'rgba(5, 9, 20, 0)');
      ctx.fillStyle = centerVignette;
      ctx.fillRect(0, 0, w, h);

      if (!prefersReducedMotion) {
        t += 0.016;
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  useEffect(() => {
    const timers: number[] = [];

    timers.push(
      window.setTimeout(() => {
        setCompletedStep(1);
        setProgressPct(34);
      }, 480)
    );
    timers.push(
      window.setTimeout(() => {
        setCompletedStep(2);
        setProgressPct(64);
      }, 1050)
    );
    timers.push(
      window.setTimeout(() => {
        setCompletedStep(3);
        setProgressPct(88);
      }, 1680)
    );
    timers.push(
      window.setTimeout(() => {
        setCompletedStep(4);
        setProgressPct(100);
      }, 2250)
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
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[1000] overflow-hidden bg-[#050914] text-slate-100 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="GEOINSIGHT AI Orbital Mission Boot Screen"
    >
      {/* Backdrop Layer: High-Res Orbital Artwork + Deep Space Navy Scrim */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <img
          src={SPLASH_ARTWORK_URL}
          alt="Orbital SAR satellite scanning terrain grid with interferometric phase fringes"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-30"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(5, 9, 20, 0.5) 0%, rgba(5, 9, 20, 0.86) 62%, rgba(5, 9, 20, 0.98) 100%)',
          }}
        />
      </div>

      {/* Procedural Canvas Layer */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 z-[1] h-full w-full"
        aria-hidden="true"
      />

      {/* Non-Overlapping Responsive Scrollable Shell */}
      <div className="relative z-10 h-full w-full overflow-y-auto">
        <div className="flex min-h-full w-full flex-col justify-between gap-6 px-5 py-4 sm:px-10 sm:py-6">
        {/* Top Orbital Header */}
        <header className="flex w-full items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 min-w-0 font-mono text-[11px] tracking-wider text-slate-300/90">
            <Radio className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span className="truncate">ISRO BHOONIDHI · NASA-ISRO NISAR · EOS-04</span>
            <span className="hidden lg:inline text-slate-600 shrink-0">·</span>
            <span className="hidden lg:inline text-cyan-300/90 shrink-0">
              ISCE2 + MINTPY + SAC INDUS/MIDAS
            </span>
          </div>

          <button
            type="button"
            onClick={onEnterWorkbench}
            className="shrink-0 font-mono text-[11px] tracking-wider text-slate-400 transition-colors hover:text-cyan-300 cursor-pointer whitespace-nowrap"
          >
            SKIP INTRO [ESC]
          </button>
        </header>

        {/* Centerpiece Dark-Glass Reveal Card */}
        <main className="mx-auto my-auto flex w-full max-w-2xl flex-col items-center text-center shrink-0">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="mb-3.5 flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full border border-cyan-400/55 bg-[#070E1C]/92 shadow-[0_0_32px_rgba(34,211,238,0.28)]"
          >
            <Orbit className="h-7 w-7 sm:h-8 sm:w-8 text-cyan-300" />
          </motion.div>

          <motion.div
            initial={{ y: 10, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="space-y-1.5"
          >
            <h1 className="font-display text-3xl font-extrabold tracking-[0.11em] text-white sm:text-4xl md:text-5xl">
              GEOINSIGHT <span className="text-cyan-400">AI</span>
            </h1>
            <p className="mx-auto max-w-xl font-mono text-[11px] sm:text-xs tracking-wide text-cyan-100/85">
              Satellite InSAR &amp; Urban Deformation Intelligence · Bhoonidhi / NISAR / MintPy Workbench
            </p>
          </motion.div>

          {/* 4-Stage ISCE2 + MintPy + Bhoonidhi Pipeline Check */}
          <motion.div
            initial={{ y: 14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.16 }}
            className="mt-5 w-full max-w-xl rounded-2xl border border-[#22385A]/90 bg-[#060C18]/92 p-4 sm:p-5 text-left shadow-[0_24px_64px_rgba(0,0,0,0.78)] backdrop-blur-md"
          >
            <div className="mb-2.5 flex items-center justify-between gap-3 font-mono text-[11px]">
              <span className="text-cyan-300 font-semibold tracking-wide truncate">
                ISCE2 + MINTPY + BHOONIDHI PIPELINE CHECK
              </span>
              <span className="tabular-nums text-slate-300 shrink-0">{progressPct}%</span>
            </div>

            <div className="mb-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#111E33]">
              <div
                className="h-full rounded-full transition-all duration-500 ease-out"
                style={{
                  width: `${progressPct}%`,
                  background:
                    'linear-gradient(90deg, #E11D48 0%, #F59E0B 34%, #22D3EE 72%, #10B981 100%)',
                }}
              />
            </div>

            <div className="space-y-1.5 font-mono text-[11px] sm:text-xs">
              {BOOT_SEQUENCE.map((stage, idx) => {
                const stepNumber = idx + 1;
                const isDone = completedStep >= stepNumber;
                const isActive = completedStep === idx && !isBootComplete;
                return (
                  <div
                    key={stage.code}
                    className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 transition-colors ${
                      isDone
                        ? 'bg-emerald-500/10 text-slate-100'
                        : isActive
                          ? 'bg-cyan-500/12 text-cyan-200'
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
                    <span className="hidden sm:inline shrink-0 text-[10px] text-slate-400 whitespace-nowrap">
                      {stage.detail}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-col items-center gap-3 sm:flex-row sm:justify-between border-t border-[#182A44] pt-3.5">
              <div className="font-mono text-[11px] text-slate-400 text-center sm:text-left">
                Engine:{' '}
                <span
                  className={
                    backendStatus.mode === 'live_mintpy' ? 'text-emerald-400' : 'text-amber-300'
                  }
                >
                  {backendStatus.mode === 'live_mintpy'
                    ? 'Connected Python MintPy'
                    : 'Real-Time Scientific Simulation'}
                </span>
              </div>

              <button
                type="button"
                onClick={onEnterWorkbench}
                className={`group inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 font-display text-xs font-bold tracking-wider uppercase transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isBootComplete
                    ? 'bg-cyan-400 text-slate-950 shadow-[0_0_28px_rgba(34,211,238,0.45)] hover:bg-cyan-300'
                    : 'border border-cyan-400/50 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-400 hover:text-slate-950'
                }`}
              >
                <span>ENTER ORBITAL WORKBENCH</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </motion.div>
        </main>

        {/* Bottom Footer */}
        <footer className="flex w-full flex-wrap items-center justify-between gap-2 font-mono text-[10px] sm:text-[11px] text-slate-400 shrink-0">
          <span>HTML5 CANVAS INSAR ENGINE · ZERO EXTERNAL TILE DEPENDENCIES</span>
          <span className="text-slate-500">
            Non-predictive scientific monitoring workbench · Click top-left logo to replay intro
          </span>
        </footer>
        </div>
      </div>
    </motion.div>
  );
};
