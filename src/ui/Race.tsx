import { motion } from 'framer-motion';
import { Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStore } from '../state/store';
import { AnimatedNumber } from './AnimatedNumber';
import { usd } from './format';
import { Mark, variantStyle } from './shapes';

function useElapsed(startedAt: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);
  return Math.max(0, now - startedAt) / 1000;
}

export function Race() {
  const { variants, task, live, ranSource, cancelRun } = useStore();
  const elapsed = useElapsed(live.startedAt);
  const perLane = task.cases.length;

  return (
    <div className="flex flex-col gap-6">
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)]/90 px-5 py-4 backdrop-blur">
        <Stat label="Elapsed" value={`${elapsed.toFixed(1)}s`} />
        <Stat label="Completed" value={`${live.done} / ${live.total}`} />
        <div>
          <div className="text-xs uppercase tracking-[0.12em] text-[var(--muted)]">Spend so far</div>
          <div className="text-xl font-semibold">
            <AnimatedNumber value={live.cost} format={usd} />
          </div>
        </div>
        {ranSource !== 'live' && (
          <span className="rounded-full border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)]">
            {ranSource === 'recorded' ? 'Replaying a recorded run, no API calls' : 'Simulated, no API calls'}
          </span>
        )}
        <button
          type="button"
          onClick={cancelRun}
          className="ml-auto inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--line)] px-3 text-sm transition-colors hover:bg-[var(--surface-2)]"
        >
          <Square size={13} aria-hidden /> Cancel
        </button>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {live.done} of {live.total} calls complete
      </p>

      <div className="flex flex-col gap-4">
        {variants.map((v, i) => {
          const lane = live.lanes[v.id] ?? { done: 0, errors: 0, text: '' };
          const st = variantStyle(i);
          const finished = lane.done >= perLane;
          return (
            <section
              key={v.id}
              aria-label={v.label}
              className="rounded-2xl border border-[var(--line)] bg-[var(--surface)]/85 p-5"
            >
              <div className="mb-3 flex items-center gap-3">
                <Mark shape={st.shape} color={st.color} size={16} />
                <h2 className="text-sm font-semibold">{v.label}</h2>
                <span className="num text-xs text-[var(--muted)]">{v.model}</span>
                <span className="num ml-auto text-xs text-[var(--muted)]">
                  {lane.done}/{perLane}
                  {lane.errors > 0 && <span className="ml-2 text-[var(--v4)]">{lane.errors} failed</span>}
                </span>
                {finished && (
                  <motion.span
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 18 }}
                    className="rounded-full px-2 py-0.5 text-xs font-medium text-[var(--accent-ink)]"
                    style={{ background: st.color }}
                  >
                    Done
                  </motion.span>
                )}
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]" role="progressbar" aria-valuemin={0} aria-valuemax={perLane} aria-valuenow={lane.done} aria-label={`${v.label} progress`}>
                <motion.div className="h-full rounded-full" style={{ background: st.color }} animate={{ width: `${(lane.done / perLane) * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 22 }} />
              </div>
              <pre className="num mt-3 h-14 overflow-hidden whitespace-pre-wrap break-words text-[12px] leading-snug text-[var(--muted)]" aria-hidden>
                {lane.text.trimStart() || (finished ? '' : 'Waiting for first tokens…')}
                {!finished && <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-[var(--muted)] align-middle" />}
              </pre>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-[0.12em] text-[var(--muted)]">{label}</div>
      <div className="num text-xl font-semibold">{value}</div>
    </div>
  );
}
