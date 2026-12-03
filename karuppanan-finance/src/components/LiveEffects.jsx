import React, { useEffect, useRef, useState } from 'react';
import { formatMoney } from '../lib/format';

export function AnimatedNumber({ value, format = (v) => String(Math.round(v)), duration = 450 }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    const startVal = currentRef.current;
    const diff = target - startVal;
    if (Math.abs(diff) < 0.01) {
      currentRef.current = target;
      const id = requestAnimationFrame(() => setDisplay(target));
      return () => cancelAnimationFrame(id);
    }

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now) => {
      const elapsed = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const next = startVal + diff * eased;
      currentRef.current = next;
      setDisplay(next);
      if (elapsed < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration]);

  return <>{format(display)}</>;
}

export function ProgressRing({ percent = 0, size = 84, strokeWidth = 7 }) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 drop-shadow-[0_0_14px_rgba(16,185,129,0.45)]">
        <defs>
          <linearGradient id="kfRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6ee7b7" />
            <stop offset="55%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#14b8a6" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="url(#kfRingGrad)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 650ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-base font-black text-white tabular-nums leading-none">
          <AnimatedNumber value={clamped} format={(v) => `${Math.round(v)}%`} />
        </span>
      </div>
    </div>
  );
}

export function SpotlightCard({ children, className = '' }) {
  const [pos, setPos] = useState({ x: 50, y: 20, active: false });

  const handleMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    setPos({ x, y, active: true });
  };

  return (
    <div
      onMouseMove={handleMove}
      onMouseLeave={() => setPos((p) => ({ ...p, active: false }))}
      onTouchMove={handleMove}
      onTouchEnd={() => setPos((p) => ({ ...p, active: false }))}
      className={`relative overflow-hidden ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: pos.active ? 1 : 0.45,
          background: `radial-gradient(360px circle at ${pos.x}% ${pos.y}%, rgba(52, 211, 153, 0.18), transparent 65%)`
        }}
      />
      {children}
    </div>
  );
}

export function SparklineWave({ values = [] }) {
  const pts = values.length >= 2 ? values : [1, 3, 2, 5, 4, 6, 5];
  const max = Math.max(1, ...pts);
  const w = 260;
  const h = 44;
  const coords = pts.map((v, i) => {
    const x = (i / (pts.length - 1)) * w;
    const y = h - 6 - (v / max) * (h - 14);
    return [x, y];
  });
  const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${w},${h} L0,${h} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-11 overflow-visible pointer-events-none" aria-hidden="true">
      <defs>
        <linearGradient id="kfWaveFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(52,211,153,0.38)" />
          <stop offset="100%" stopColor="rgba(52,211,153,0)" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#kfWaveFill)" />
      <path d={line} fill="none" stroke="rgba(110,231,183,0.7)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {coords.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.4" fill="#6ee7b7" opacity="0.8" />
      ))}
    </svg>
  );
}

// Minimalist institutional fintech flow particles (subtle currency glyphs + rising light streaks)
const FLOW_NODES = [
  { left: '6%', kind: 'glyph', dur: '19s', delay: '-3s', drift: '14px', opacity: 0.16 },
  { left: '14%', kind: 'streak', dur: '14s', delay: '-8s', drift: '4px', opacity: 0.22 },
  { left: '23%', kind: 'glyph', dur: '21s', delay: '-13s', drift: '-12px', opacity: 0.14 },
  { left: '32%', kind: 'dot', dur: '16s', delay: '-5s', drift: '10px', opacity: 0.2 },
  { left: '41%', kind: 'streak', dur: '15s', delay: '-11s', drift: '-6px', opacity: 0.2 },
  { left: '51%', kind: 'glyph', dur: '20s', delay: '-2s', drift: '12px', opacity: 0.15 },
  { left: '60%', kind: 'dot', dur: '13.5s', delay: '-7s', drift: '-10px', opacity: 0.22 },
  { left: '69%', kind: 'streak', dur: '17s', delay: '-14s', drift: '6px', opacity: 0.18 },
  { left: '78%', kind: 'glyph', dur: '18.5s', delay: '-9s', drift: '-14px', opacity: 0.16 },
  { left: '87%', kind: 'streak', dur: '14.5s', delay: '-4s', drift: '8px', opacity: 0.2 },
  { left: '94%', kind: 'glyph', dur: '22s', delay: '-16s', drift: '-10px', opacity: 0.14 }
];

export function FloatingMoneyLayer() {
  return (
    <div aria-hidden="true" className="fixed inset-0 overflow-hidden pointer-events-none z-0 select-none">
      {FLOW_NODES.map((p, idx) => (
        <div
          key={idx}
          className="animate-money-float absolute top-0"
          style={{
            left: p.left,
            '--dur': p.dur,
            '--delay': p.delay,
            '--drift-x': p.drift,
            '--max-opacity': p.opacity
          }}
        >
          {p.kind === 'glyph' ? (
            <div className="w-7 h-7 rounded-full border border-emerald-600/35 bg-emerald-500/5 backdrop-blur-[1px] flex items-center justify-center text-[11px] font-bold text-emerald-700">
              ₹
            </div>
          ) : p.kind === 'streak' ? (
            <div className="w-px h-10 bg-gradient-to-t from-transparent via-emerald-500/60 to-transparent" />
          ) : (
            <div className="w-2 h-2 rounded-full bg-emerald-500/50 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
          )}
        </div>
      ))}
    </div>
  );
}

const PULSE_PARTICLES = [
  { bx: '-90px', by: '-130px', type: 'glyph' },
  { bx: '-55px', by: '-170px', type: 'dot' },
  { bx: '-22px', by: '-190px', type: 'glyph' },
  { bx: '24px', by: '-185px', type: 'dot' },
  { bx: '60px', by: '-165px', type: 'glyph' },
  { bx: '92px', by: '-125px', type: 'dot' },
  { bx: '-38px', by: '-115px', type: 'dot' },
  { bx: '40px', by: '-118px', type: 'glyph' }
];

export function MoneyBurstLayer({ bursts = [] }) {
  if (!bursts.length) return null;
  return (
    <div aria-hidden="true" className="fixed inset-0 overflow-hidden pointer-events-none z-50 select-none">
      {bursts.map((burst) => (
        <div key={burst.id} className="fixed bottom-24 left-1/2 -translate-x-1/2">
          <div className="animate-sonar-pulse absolute left-0 top-0 w-16 h-16 rounded-full border-2 border-emerald-400/70" />
          {Number(burst.amount) > 0 && (
            <div className="animate-float-label absolute left-0 -top-6 whitespace-nowrap px-4 py-1.5 rounded-full bg-slate-900/95 text-emerald-300 font-black text-sm shadow-2xl border border-emerald-400/40 backdrop-blur-md">
              +{formatMoney(burst.amount)}
            </div>
          )}
          {PULSE_PARTICLES.map((v, i) => (
            <div
              key={i}
              className="animate-money-burst absolute left-0 top-0"
              style={{
                '--bx': v.bx,
                '--by': v.by,
                animationDelay: `${i * 35}ms`
              }}
            >
              {v.type === 'glyph' ? (
                <div className="w-6 h-6 rounded-full bg-slate-900/90 border border-emerald-400/60 text-emerald-300 shadow-md flex items-center justify-center text-[11px] font-bold">
                  ₹
                </div>
              ) : (
                <div className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]" />
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
