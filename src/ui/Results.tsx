import { AnimatePresence, motion } from 'framer-motion';
import { Download, Pencil, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { makeFixture } from '../demo/fixture';
import { cellScore, paretoFrontier, recommend, summarizeRun, type VariantSummary } from '../engine/recommend';
import { costUSD } from '../engine/stats';
import { renderTemplate } from '../engine/template';
import type { Cell, Run, Task } from '../engine/types';
import { useStore } from '../state/store';
import { Pareto } from './Pareto';
import { AnimatedNumber } from './AnimatedNumber';
import { download, ms, pct, score, usd } from './format';
import { Mark, variantStyle } from './shapes';

const card = 'rounded-2xl border border-[var(--line)] bg-[var(--surface)]/85 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]';
const ghost =
  'inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--line)] px-3 text-sm transition-colors hover:bg-[var(--surface-2)]';

function tint(s: number | undefined, errored: boolean): string {
  if (errored) return 'color-mix(in srgb, var(--bad) 22%, transparent)';
  if (s === undefined) return 'var(--surface-2)';
  const c = s >= 4 ? 'var(--good)' : s >= 3 ? 'var(--warn)' : 'var(--bad)';
  const strength = Math.round(14 + ((Math.min(5, Math.max(1, s)) - 1) / 4) * 26);
  return `color-mix(in srgb, ${c} ${strength}%, transparent)`;
}

function exportCSV(run: Run, task: Task, summaries: VariantSummary[], prices: ReturnType<typeof useStore.getState>['prices']) {
  const esc = (v: string | number | boolean | undefined) => {
    const s = v === undefined ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ['case', 'variant', 'model', 'score', 'passed', 'judge_score', 'judge_reason', 'latency_ms', 'ttft_ms', 'input_tokens', 'output_tokens', 'cost_usd', 'status', 'output'];
  const rows = run.cells.map((c) => {
    const v = run.variants.find((x) => x.id === c.variantId);
    const price = v ? prices[v.model] : undefined;
    const cost = price ? costUSD({ inputTokens: c.inputTokens, outputTokens: c.outputTokens }, price) : '';
    return [c.caseId, v?.label, v?.model, cellScore(c), c.passed, c.judgeScore, c.judgeReason, Math.round(c.latencyMs), Math.round(c.ttftMs), c.inputTokens, c.outputTokens, cost, c.status, c.output].map(esc).join(',');
  });
  download(`${task.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'results'}.csv`, [head.join(','), ...rows].join('\n'), 'text/csv');
  void summaries;
}

export function Results() {
  const { run, ranTask, ranSource, ranRecordedAt, partial, error, prices, task, patchTask, go } = useStore();
  const [open, setOpen] = useState<{ caseId: string; variantId: string } | null>(null);

  const summaries = useMemo(() => (run ? summarizeRun(run, { monthlyVolume: task.monthlyVolume }, prices) : []), [run, task.monthlyVolume, prices]);
  const rec = useMemo(() => recommend(summaries, task.qualityFloor), [summaries, task.qualityFloor]);
  const frontier = useMemo(() => paretoFrontier(summaries.map((s) => ({ id: s.variantId, quality: s.quality, cost: s.costPer1k }))), [summaries]);
  const cells = useMemo(() => new Map((run?.cells ?? []).map((c) => [`${c.variantId}|${c.caseId}`, c])), [run]);

  if (!run || !ranTask) return null;

  const winner = summaries.find((s) => s.variantId === rec.variantId);
  const passing = summaries.filter((s) => s.quality >= task.qualityFloor && Number.isFinite(s.monthlyCost));
  const priciest = passing.length > 1 ? passing.reduce((a, b) => (b.monthlyCost > a.monthlyCost ? b : a)) : undefined;
  const savings = winner && priciest && priciest.variantId !== winner.variantId ? priciest.monthlyCost - winner.monthlyCost : 0;

  const runCost = run.cells.reduce((sum, c) => {
    const v = run.variants.find((x) => x.id === c.variantId);
    const p = v ? prices[v.model] : undefined;
    return sum + (p ? costUSD({ inputTokens: c.inputTokens, outputTokens: c.outputTokens }, p) : 0);
  }, 0);
  const judgeCost = prices[ranTask.judgeModel] ? costUSD(run.judgeUsage, prices[ranTask.judgeModel]) : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{ranTask.name}</h1>
        {ranSource === 'simulated' && <span className="rounded-full border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)]">Simulated run, synthetic outputs</span>}
        {ranSource === 'recorded' && (
          <span className="rounded-full border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)]">
            Recorded run, {ranRecordedAt ? new Date(ranRecordedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : 'saved earlier'}
          </span>
        )}
        {partial && <span className="rounded-full border border-[var(--warn)]/50 px-2.5 py-1 text-xs text-[var(--warn)]">{error ?? 'Cancelled, partial results'}</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" className={ghost} onClick={() => go('setup')}><Pencil size={14} aria-hidden /> Edit and re-run</button>
          <button type="button" className={ghost} onClick={() => download('eval-results.json', JSON.stringify({ task: ranTask, run, summaries, recommendation: rec }, null, 2), 'application/json')}><Download size={14} aria-hidden /> JSON</button>
          <button type="button" className={ghost} onClick={() => exportCSV(run, ranTask, summaries, prices)}><Download size={14} aria-hidden /> CSV</button>
          {ranSource === 'live' && !partial && run.cells.some((c) => c.status === 'ok') && (
            <button
              type="button"
              className={ghost}
              title="Download this run as demo-fixture.json. Commit it to public/ to make it the no-key demo."
              onClick={() => download('demo-fixture.json', JSON.stringify(makeFixture(run, ranTask), null, 2), 'application/json')}
            >
              <Download size={14} aria-hidden /> Save as demo fixture
            </button>
          )}
        </div>
      </div>

      {/* Verdict */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        aria-labelledby="verdict-h"
        className="relative overflow-hidden rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8"
      >
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[var(--glow)] blur-3xl" />
        <div className="relative grid gap-8 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <p className="mb-2 text-xs uppercase tracking-[0.14em] text-[var(--muted)]">Verdict</p>
            <h2 id="verdict-h" className="text-3xl font-semibold leading-tight tracking-[-0.02em] sm:text-4xl">
              {winner ? <>Ship <span className="text-[var(--accent)]">{winner.label}</span></> : 'No clear winner'}
            </h2>
            <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-[var(--muted)]">{rec.reason}</p>
            {run.cells.length > 0 && run.cells.every((c) => c.status === 'error') && (
              <p role="alert" className="mt-2 max-w-lg text-sm text-[var(--bad)]">Every call failed: {run.cells[0].error ?? 'unknown error'}</p>
            )}
            {winner && (
              <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
                <Metric label="Quality" value={<AnimatedNumber value={winner.quality} format={(n) => n.toFixed(2)} />} />
                <Metric label="p95 latency" value={ms(winner.latencyP95)} />
                <Metric label="Per 1,000 requests" value={<AnimatedNumber value={winner.costPer1k} format={usd} />} />
                <Metric label="Per month" value={<AnimatedNumber value={winner.monthlyCost} format={usd} />} />
              </dl>
            )}
            {savings > 0 && priciest && (
              <p className="mt-5 text-sm">
                <span className="num font-semibold text-[var(--good)]">{usd(savings)}</span>{' '}
                <span className="text-[var(--muted)]">less per month than {priciest.label}, which also clears the floor.</span>
              </p>
            )}
          </div>

          <div className="flex flex-col gap-5 rounded-2xl border border-[var(--line)] bg-[var(--surface-2)]/60 p-5">
            <div>
              <label htmlFor="r-floor" className="mb-2 flex items-center justify-between text-sm">
                <span>Quality floor</span>
                <span className="num font-semibold">{task.qualityFloor.toFixed(1)}</span>
              </label>
              <input id="r-floor" type="range" min={1} max={5} step={0.1} value={task.qualityFloor} onChange={(e) => patchTask({ qualityFloor: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
            </div>
            <div>
              <label htmlFor="r-vol" className="mb-2 block text-sm">Requests per month</label>
              <input id="r-vol" type="number" min={1} value={task.monthlyVolume} onChange={(e) => patchTask({ monthlyVolume: Math.max(1, Number(e.target.value) || 1) })} className="num w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none" />
            </div>
            <p className="text-xs text-[var(--muted)]">
              This run cost <span className="num">{usd(runCost)}</span> plus <span className="num">{usd(judgeCost)}</span> for the judge{ranSource === 'simulated' ? ' (what it would cost live)' : ''}.
            </p>
          </div>
        </div>
      </motion.section>

      {/* Scorecards */}
      <section aria-label="Variant scorecards" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaries.map((s, i) => {
          const st = variantStyle(i);
          const isRec = s.variantId === rec.variantId;
          return (
            <motion.article
              key={s.variantId}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 * i, type: 'spring', stiffness: 140, damping: 20 }}
              className={`${card} ${isRec ? 'border-[var(--accent)]' : ''}`}
            >
              <header className="mb-4 flex items-center gap-2">
                <Mark shape={st.shape} color={st.color} size={16} />
                <h3 className="truncate text-sm font-semibold">{s.label}</h3>
                {isRec && <span className="ml-auto rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-ink)]">Pick</span>}
              </header>
              <div className="num mb-1 text-3xl font-semibold">{score(s.quality)}</div>
              <div className="mb-4 text-xs text-[var(--muted)]">mean quality, {pct(s.passRate)} score 4 or higher</div>
              <dl className="grid grid-cols-2 gap-y-2 text-sm">
                <dt className="text-[var(--muted)]">p50 latency</dt><dd className="num text-right">{ms(s.latencyP50)}</dd>
                <dt className="text-[var(--muted)]">p95 latency</dt><dd className="num text-right">{ms(s.latencyP95)}</dd>
                <dt className="text-[var(--muted)]">Per 1,000</dt><dd className="num text-right">{usd(s.costPer1k)}</dd>
                <dt className="text-[var(--muted)]">Per month</dt><dd className="num text-right">{usd(s.monthlyCost)}</dd>
                {s.errorCells > 0 && (<><dt className="text-[var(--bad)]">Failed calls</dt><dd className="num text-right text-[var(--bad)]">{s.errorCells}</dd></>)}
              </dl>
            </motion.article>
          );
        })}
      </section>

      {/* Pareto */}
      <section className={card} aria-labelledby="pareto-h">
        <h2 id="pareto-h" className="mb-3 text-base font-semibold tracking-tight">Quality versus cost</h2>
        <Pareto summaries={summaries} frontier={frontier} recommendedId={rec.variantId} floor={task.qualityFloor} onFloor={(v) => patchTask({ qualityFloor: v })} />
      </section>

      {/* Matrix */}
      <section className={card} aria-labelledby="matrix-h">
        <h2 id="matrix-h" className="mb-1 text-base font-semibold tracking-tight">Every result</h2>
        <p className="mb-4 text-xs text-[var(--muted)]">Select a cell to read the full output and the judge's reasoning.</p>
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-1 text-sm">
            <thead>
              <tr>
                <th scope="col" className="w-12 text-left text-xs font-normal text-[var(--muted)]">Case</th>
                <th scope="col" className="text-left text-xs font-normal text-[var(--muted)]">Input</th>
                {run.variants.map((v, i) => (
                  <th key={v.id} scope="col" className="px-1 text-xs font-medium sm:min-w-24">
                    <span className="inline-flex items-center gap-1.5">
                      <Mark shape={variantStyle(i).shape} color={variantStyle(i).color} size={12} />
                      <span className="sr-only sm:not-sr-only">{v.label}</span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ranTask.cases.map((c, row) => (
                <tr key={c.id}>
                  <th scope="row" className="num text-left text-xs font-normal text-[var(--muted)]">{row + 1}</th>
                  <td className="max-w-[6.5rem] truncate pr-2 text-[var(--muted)] sm:max-w-[16rem]" title={Object.values(c.vars).join(' · ')}>{Object.values(c.vars).join(' · ')}</td>
                  {run.variants.map((v, col) => {
                    const cell = cells.get(`${v.id}|${c.id}`);
                    const s = cell ? cellScore(cell) : undefined;
                    return (
                      <td key={v.id} className="p-0">
                        <motion.button
                          type="button"
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ delay: Math.min(0.6, row * 0.03 + col * 0.02) }}
                          disabled={!cell}
                          onClick={() => setOpen({ caseId: c.id, variantId: v.id })}
                          aria-label={`${v.label}, case ${row + 1}: ${cell?.status === 'error' ? 'failed' : `score ${score(s)}`}`}
                          className="num grid h-9 w-full place-items-center rounded-md text-xs font-medium transition-transform hover:scale-[1.04] disabled:opacity-40"
                          style={{ background: tint(s, cell?.status === 'error') }}
                        >
                          {cell?.status === 'error' ? 'failed' : score(s)}
                        </motion.button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Drawer open={open} onClose={() => setOpen(null)} cells={cells} />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-[var(--muted)]">{label}</dt>
      <dd className="num mt-1 text-xl font-semibold">{value}</dd>
    </div>
  );
}

function Drawer({ open, onClose, cells }: { open: { caseId: string; variantId: string } | null; onClose: () => void; cells: Map<string, Cell> }) {
  const { run, ranTask, prices } = useStore();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const cell = open ? cells.get(`${open.variantId}|${open.caseId}`) : undefined;
  const variant = run?.variants.find((v) => v.id === open?.variantId);
  const tc = ranTask?.cases.find((c) => c.id === open?.caseId);
  const price = variant ? prices[variant.model] : undefined;

  return (
    <AnimatePresence>
      {open && cell && variant && tc && (
        <>
          <motion.div className="fixed inset-0 z-20 bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} aria-hidden />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={`${variant.label}, ${tc.id}`}
            className="fixed right-0 top-0 z-30 flex h-full w-[min(34rem,100%)] flex-col gap-5 overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-6"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 34 }}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">{variant.label}</h2>
              <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--surface-2)]"><X size={16} aria-hidden /></button>
            </div>
            <Block title="Input">{Object.entries(tc.vars).map(([k, v]) => `${k}: ${v}`).join('\n')}</Block>
            <Block title="Prompt sent">{renderTemplate(variant.template, tc.vars)}</Block>
            <Block title="Output">{cell.status === 'error' ? `Failed: ${cell.error ?? 'unknown error'}` : cell.output}</Block>
            {(cell.judgeScore !== undefined || cell.passed !== undefined) && (
              <div className="rounded-xl border border-[var(--line)] p-3 text-sm">
                {cell.passed !== undefined && <p>Automatic check: <strong>{cell.passed ? 'passed' : 'failed'}</strong></p>}
                {cell.judgeScore !== undefined && (<p className="mt-1">Judge: <strong className="num">{cell.judgeScore}/5</strong> <span className="text-[var(--muted)]">{cell.judgeReason}</span></p>)}
              </div>
            )}
            <dl className="num grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-[var(--muted)]">Latency</dt><dd className="text-right">{ms(cell.latencyMs)}</dd>
              <dt className="text-[var(--muted)]">Time to first token</dt><dd className="text-right">{ms(cell.ttftMs)}</dd>
              <dt className="text-[var(--muted)]">Tokens in / out</dt><dd className="text-right">{cell.inputTokens} / {cell.outputTokens}</dd>
              <dt className="text-[var(--muted)]">Cost</dt><dd className="text-right">{price ? usd(costUSD({ inputTokens: cell.inputTokens, outputTokens: cell.outputTokens }, price)) : '—'}</dd>
            </dl>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function Block({ title, children }: { title: string; children: string }) {
  return (
    <div>
      <h3 className="mb-1.5 text-xs font-medium uppercase tracking-[0.12em] text-[var(--muted)]">{title}</h3>
      <pre className="num max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/60 p-3 text-[12px] leading-relaxed">{children}</pre>
    </div>
  );
}
