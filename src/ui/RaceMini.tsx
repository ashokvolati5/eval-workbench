import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { useEffect } from 'react';

interface Lane {
  label: string;
  color: string;
  shape: 'circle' | 'square' | 'diamond' | 'triangle';
  seconds: number;
  cost: number;
}

/** Illustrative only: relative speed and cost, not measured results. */
const LANES: Lane[] = [
  { label: 'Haiku · terse prompt', color: 'var(--v1)', shape: 'circle', seconds: 2.6, cost: 0.4 },
  { label: 'Haiku · few-shot', color: 'var(--v2)', shape: 'square', seconds: 3.3, cost: 0.9 },
  { label: 'Sonnet · few-shot', color: 'var(--v3)', shape: 'diamond', seconds: 4.4, cost: 4.2 },
  { label: 'Opus · few-shot', color: 'var(--v4)', shape: 'triangle', seconds: 5.6, cost: 8.1 },
];

function Mark({ shape, color }: { shape: Lane['shape']; color: string }) {
  const common = { fill: color, 'aria-hidden': true } as const;
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" className="shrink-0">
      {shape === 'circle' && <circle cx="7" cy="7" r="5.5" {...common} />}
      {shape === 'square' && <rect x="1.5" y="1.5" width="11" height="11" rx="2" {...common} />}
      {shape === 'diamond' && <path d="M7 0.8 13.2 7 7 13.2 0.8 7z" {...common} />}
      {shape === 'triangle' && <path d="M7 1.2 13 12.5H1z" {...common} />}
    </svg>
  );
}

function LaneRow({ lane, reduced }: { lane: Lane; reduced: boolean }) {
  const progress = useMotionValue(reduced ? 1 : 0);
  const width = useTransform(progress, (v) => `${v * 100}%`);
  const cost = useTransform(progress, (v) => `$${(v * lane.cost).toFixed(2)}`);

  useEffect(() => {
    if (reduced) return;
    const controls = animate(progress, [0, 1], {
      duration: lane.seconds,
      ease: [0.22, 0.8, 0.3, 1],
      repeat: Infinity,
      repeatDelay: 1.6,
    });
    return () => controls.stop();
  }, [lane.seconds, progress, reduced]);

  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 sm:grid-cols-[11rem_1fr_4.5rem]">
      <div className="flex items-center gap-2 text-sm text-[var(--text)]">
        <Mark shape={lane.shape} color={lane.color} />
        <span className="truncate">{lane.label}</span>
      </div>
      <motion.span className="num text-right text-sm text-[var(--muted)] sm:order-3">{cost}</motion.span>
      <div className="col-span-2 h-2 overflow-hidden rounded-full bg-[var(--surface-2)] sm:col-span-1">
        <motion.div className="h-full rounded-full" style={{ width, background: lane.color }} />
      </div>
    </div>
  );
}

export function RaceMini() {
  const reduced = useReducedMotion() ?? false;
  return (
    <section
      aria-label="Illustration of four variants racing"
      className="w-full rounded-2xl border border-[var(--line)] bg-[var(--surface)]/80 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] backdrop-blur sm:p-6"
    >
      <div className="mb-5 flex items-center justify-between text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
        <span>The race</span>
        <span className="rounded-full border border-[var(--line)] px-2 py-0.5 normal-case tracking-normal">
          Illustration, not measured data
        </span>
      </div>
      <div className="flex flex-col gap-5">
        {LANES.map((l) => (
          <LaneRow key={l.label} lane={l} reduced={reduced} />
        ))}
      </div>
    </section>
  );
}
