import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { getCachedStoreName } from '../utils/storeBrand';
import { TajBrandLogo } from './TajBrandLogo';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
}

const INTRO_DURATION_MS = 3200;
const EXIT_FADE_MS = 450;

export const IntroVideoOverlay: React.FC = () => {
  const { t, isRtl } = useLanguage();
  const [visible, setVisible] = useState(true);
  const [exiting, setExiting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [storeTitle, setStoreTitle] = useState(() => getCachedStoreName());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dismissedRef = useRef(false);

  useEffect(() => {
    const onBrandUpdated = (ev: Event) => {
      const next = (ev as CustomEvent<string>).detail;
      if (typeof next === 'string' && next.trim()) {
        setStoreTitle(next.trim());
      } else {
        setStoreTitle(getCachedStoreName());
      }
    };
    window.addEventListener('store-brand-updated', onBrandUpdated);
    return () => window.removeEventListener('store-brand-updated', onBrandUpdated);
  }, []);

  const dismissIntro = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setProgress(100);
    setExiting(true);
    window.setTimeout(() => {
      setVisible(false);
    }, EXIT_FADE_MS);
  }, []);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const duration = prefersReducedMotion ? 1100 : INTRO_DURATION_MS;
    const startTime = performance.now();
    let rafId = 0;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;

    const particles: Particle[] = Array.from({ length: 28 }, (_, idx) => {
      const angle = (idx / 28) * Math.PI * 2;
      const dist = 0.18 + (idx % 5) * 0.08;
      return {
        x: 0.5 + Math.cos(angle) * dist,
        y: 0.48 + Math.sin(angle) * dist,
        vx: Math.cos(angle) * 0.00018,
        vy: Math.sin(angle) * 0.00018 - 0.00008,
        radius: 1 + (idx % 3) * 0.85,
        alpha: 0.22 + (idx % 4) * 0.14,
      };
    });

    const syncCanvasSize = () => {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    syncCanvasSize();
    window.addEventListener('resize', syncCanvasSize);

    const drawFrame = (now: number) => {
      const elapsed = now - startTime;
      const tNorm = Math.min(elapsed / duration, 1);
      setProgress(Math.round(tNorm * 100));

      if (canvas && ctx && !prefersReducedMotion) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const cx = w / 2;
        const cy = h * 0.46;

        ctx.clearRect(0, 0, w, h);

        // Deep obsidian studio radial backdrop
        const bgGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.65);
        bgGrad.addColorStop(0, 'rgba(212, 175, 55, 0.14)');
        bgGrad.addColorStop(0.38, 'rgba(184, 134, 11, 0.05)');
        bgGrad.addColorStop(1, 'rgba(7, 7, 9, 0)');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Converging geometric gold circuit lines (0 -> 0.55)
        const lineProgress = Math.min(tNorm / 0.55, 1);
        const lineAlpha = tNorm < 0.7 ? 0.32 * lineProgress : Math.max(0, 0.32 * (1 - (tNorm - 0.7) / 0.3));
        if (lineAlpha > 0.01) {
          ctx.save();
          ctx.strokeStyle = `rgba(212, 175, 55, ${lineAlpha.toFixed(3)})`;
          ctx.lineWidth = 1;

          const span = Math.min(w, h) * 0.42;
          const offsets = [-68, -28, 28, 68];
          offsets.forEach((off) => {
            // Left & right horizontal trace beams converging to center
            const reach = span * lineProgress;
            ctx.beginPath();
            ctx.moveTo(cx - span, cy + off);
            ctx.lineTo(cx - span + reach * 0.72, cy + off);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(cx + span, cy + off);
            ctx.lineTo(cx + span - reach * 0.72, cy + off);
            ctx.stroke();
          });

          // Subtle expanding orbital ring around logo
          const ringRadius = 64 + tNorm * 58;
          ctx.beginPath();
          ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(212, 175, 55, ${(lineAlpha * 0.55).toFixed(3)})`;
          ctx.stroke();
          ctx.restore();
        }

        // Subtle drifting golden dust motes
        particles.forEach((p) => {
          p.x += p.vx;
          p.y += p.vy;
          const px = p.x * w;
          const py = p.y * h;
          const fade = Math.sin(tNorm * Math.PI);
          ctx.beginPath();
          ctx.arc(px, py, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(245, 215, 127, ${(p.alpha * fade).toFixed(3)})`;
          ctx.fill();
        });

        // Horizontal anamorphic gold light sweep around 35% - 68%
        if (tNorm > 0.32 && tNorm < 0.72) {
          const flareT = (tNorm - 0.32) / 0.4;
          const flareAlpha = Math.sin(flareT * Math.PI) * 0.45;
          const flareWidth = Math.min(w * 0.58, 420) * Math.sin(flareT * Math.PI);
          const flareGrad = ctx.createLinearGradient(cx - flareWidth, cy, cx + flareWidth, cy);
          flareGrad.addColorStop(0, 'rgba(212, 175, 55, 0)');
          flareGrad.addColorStop(0.5, `rgba(255, 243, 196, ${flareAlpha.toFixed(3)})`);
          flareGrad.addColorStop(1, 'rgba(212, 175, 55, 0)');
          ctx.fillStyle = flareGrad;
          ctx.fillRect(cx - flareWidth, cy - 1, flareWidth * 2, 2);
        }
      }

      if (tNorm < 1 && !dismissedRef.current) {
        rafId = requestAnimationFrame(drawFrame);
      } else if (!dismissedRef.current) {
        dismissIntro();
      }
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncCanvasSize);
    };
  }, [dismissIntro]);

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="فيديو المقدمة"
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`no-print fixed inset-0 z-[100] bg-[#070709] text-white flex flex-col items-center justify-center overflow-hidden select-none transition-all duration-500 ease-out ${
        exiting ? 'opacity-0 scale-[1.025] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* 60fps Cinematic Motion Canvas Backdrop */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      />

      {/* Centered Logo & Brand Reveal */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 -mt-6">
        <div className="relative flex items-center justify-center mb-6">
          <div
            aria-hidden="true"
            className="taj-intro-halo absolute -inset-6 rounded-full bg-[#D4AF37]/20 blur-2xl pointer-events-none"
          />
          <TajBrandLogo size="xl" animated />
        </div>

        <h1 className="taj-intro-title text-3xl sm:text-4xl lg:text-5xl font-bold font-display tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-[#FFF6D6] via-[#D4AF37] to-[#B8860B]">
          {storeTitle}
        </h1>

        <p className="taj-intro-subtitle mt-3 text-xs sm:text-sm font-medium text-zinc-300/90 tracking-wide">
          {t.introSubtitle}
        </p>
      </div>

      {/* Bottom Video Timeline Bar & Skip Action */}
      <div className="absolute bottom-0 inset-x-0 z-20 p-5 sm:p-7 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4 max-w-2xl w-full mx-auto">
          <span className="text-[11px] font-mono-num text-zinc-400 tabular-nums">
            {progress}%
          </span>

          <button
            type="button"
            onClick={dismissIntro}
            className="min-h-[44px] px-5 py-2 rounded-xl border border-[#D4AF37]/40 bg-[#121216]/90 hover:bg-[#D4AF37] text-[#D4AF37] hover:text-[#09090B] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.skipIntro}
          </button>
        </div>

        <div className="max-w-2xl w-full mx-auto h-1 rounded-full bg-zinc-800/90 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#B8860B] via-[#D4AF37] to-[#FFF0B8] transition-[width] duration-75 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
};
