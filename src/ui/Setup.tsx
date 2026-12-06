import { Copy, FileUp, Play, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { casesFromCSV } from '../engine/csv';
import { estimateRun } from '../engine/estimate';
import { PRICING_AS_OF } from '../engine/pricing';
import { extractVars, missingVars } from '../engine/template';
import { useStore } from '../state/store';
import { usd } from './format';
import { Mark, variantStyle } from './shapes';

const field =
  'w-full rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none';
const label = 'mb-1.5 block text-xs font-medium uppercase tracking-[0.12em] text-[var(--muted)]';
const card = 'rounded-2xl border border-[var(--line)] bg-[var(--surface)]/85 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]';
const ghost =
  'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]';

function CasesPanel() {
  const { task, setCases, loadSample } = useStore();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const apply = (csv: string) => {
    const r = casesFromCSV(csv);
    if (r.error) return setMsg(r.error);
    setCases(r.cases);
    setMsg(`Imported ${r.cases.length} test cases${r.rejected ? `, skipped ${r.rejected} rows` : ''}. Variables: ${r.vars.join(', ')}.`);
    setOpen(false);
    setText('');
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    file.text().then(apply, () => setMsg('Could not read that file.'));
  };

  const first = task.cases.slice(0, 4);
  return (
    <section className={card} aria-labelledby="cases-h">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id="cases-h" className="text-base font-semibold tracking-tight">
          Test cases <span className="num ml-1 text-sm font-normal text-[var(--muted)]">{task.cases.length}</span>
        </h2>
        <div className="flex items-center gap-1">
          <button type="button" className={ghost} onClick={loadSample}>
            Load sample tickets
          </button>
          <button type="button" className={ghost} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            <FileUp size={14} aria-hidden /> Import CSV
          </button>
        </div>
      </div>

      {open && (
        <div className="mb-4 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3">
          <p className="mb-2 text-xs text-[var(--muted)]">
            Paste CSV with a header row. Each column becomes a <code className="num">{'{{variable}}'}</code>. Optional columns:{' '}
            <code className="num">expected</code>, <code className="num">pattern</code>, <code className="num">match</code>.
          </p>
          <textarea
            className={`${field} num h-28`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'ticket,expected\n"I was charged twice",billing'}
            aria-label="CSV text"
          />
          <div className="mt-2 flex items-center gap-2">
            <button type="button" className="h-8 rounded-lg bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-ink)]" onClick={() => apply(text)}>
              Import
            </button>
            <label className={`${ghost} cursor-pointer`}>
              Choose file
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
          </div>
        </div>
      )}
      {msg && (
        <p role="status" className="mb-3 text-xs text-[var(--muted)]">
          {msg}
        </p>
      )}

      {task.cases.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">No test cases yet. Load the samples or import a CSV.</p>
      ) : (
        <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-xl border border-[var(--line)]">
          {first.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="num w-14 shrink-0 text-xs text-[var(--muted)]">{c.id.replace('case-', '#')}</span>
              <span className="truncate">{Object.values(c.vars).join(' · ')}</span>
              {(c.expected || c.pattern) && (
                <span className="num ml-auto shrink-0 rounded-md bg-[var(--surface-2)] px-1.5 py-0.5 text-[11px] text-[var(--muted)]">
                  {c.pattern ? 'regex' : c.match ?? 'contains'}
                </span>
              )}
            </li>
          ))}
          {task.cases.length > first.length && (
            <li className="px-3 py-2 text-xs text-[var(--muted)]">+ {task.cases.length - first.length} more</li>
          )}
        </ul>
      )}
    </section>
  );
}

function VariantCard({ index }: { index: number }) {
  const { variants, task, prices, provider, patchVariant, addVariant, removeVariant } = useStore();
  const v = variants[index];
  const st = variantStyle(index);
  const vars = extractVars(v.template);
  const missing = task.cases[0] ? missingVars(v.template, task.cases[0].vars) : [];

  return (
    <article className="flex min-w-[17rem] flex-1 flex-col gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/60 p-4" aria-label={`Variant ${index + 1}`}>
      <div className="flex items-center gap-2">
        <Mark shape={st.shape} color={st.color} />
        <input
          className="min-w-0 flex-1 bg-transparent text-sm font-semibold focus:outline-none"
          value={v.label}
          onChange={(e) => patchVariant(v.id, { label: e.target.value })}
          aria-label="Variant name"
        />
        <button type="button" className={ghost} onClick={() => addVariant(v)} disabled={variants.length >= 4} aria-label="Clone variant" title="Clone">
          <Copy size={14} aria-hidden />
        </button>
        <button type="button" className={ghost} onClick={() => removeVariant(v.id)} disabled={variants.length <= 1} aria-label="Remove variant" title="Remove">
          <Trash2 size={14} aria-hidden />
        </button>
      </div>

      <div>
        <label className={label} htmlFor={`m-${v.id}`}>Model</label>
        <select id={`m-${v.id}`} className={field} value={v.model} onChange={(e) => patchVariant(v.id, { model: e.target.value })}>
          {Object.entries(prices).filter(([, p]) => p.provider === provider).map(([id, p]) => (
            <option key={id} value={id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className={label} htmlFor={`t-${v.id}`}>Prompt</label>
        <textarea
          id={`t-${v.id}`}
          className={`${field} num h-44 resize-y text-[12px] leading-relaxed`}
          value={v.template}
          onChange={(e) => patchVariant(v.id, { template: e.target.value })}
          spellCheck={false}
        />
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)]">
          Variables:
          {vars.length === 0 && <span>none</span>}
          {vars.map((n) => (
            <code key={n} className={`num rounded px-1.5 py-0.5 ${missing.includes(n) ? 'bg-[color-mix(in_srgb,var(--v4)_25%,transparent)] text-[var(--text)]' : 'bg-[var(--surface-2)]'}`}>
              {n}
            </code>
          ))}
        </p>
        {missing.length > 0 && (
          <p role="alert" className="mt-1 text-xs text-[var(--v4)]">
            Test cases have no column named {missing.join(', ')}.
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={label} htmlFor={`temp-${v.id}`}>Temperature <span className="num normal-case tracking-normal">{v.temperature.toFixed(1)}</span></label>
          <input id={`temp-${v.id}`} type="range" min={0} max={1} step={0.1} value={v.temperature} onChange={(e) => patchVariant(v.id, { temperature: Number(e.target.value) })} className="w-full accent-[var(--accent)]" />
        </div>
        <div>
          <label className={label} htmlFor={`max-${v.id}`}>Max tokens</label>
          <input id={`max-${v.id}`} type="number" min={16} max={4096} className={`${field} num`} value={v.maxTokens} onChange={(e) => patchVariant(v.id, { maxTokens: Math.max(16, Math.min(4096, Number(e.target.value) || 16)) })} />
        </div>
      </div>
    </article>
  );
}

function RunPanel() {
  const s = useStore();
  const criteria = s.rubricText.split('\n').filter((l) => l.trim());
  const task = { ...s.task, rubric: s.useJudge && criteria.length ? { criteria } : undefined };
  const est = useMemo(() => estimateRun(task, s.variants, s.prices), [task, s.variants, s.prices]);
  const [armed, setArmed] = useState(false);

  const problems: string[] = [];
  if (s.variants.length < 2) problems.push('Add at least two variants to compare.');
  if (s.task.cases.length === 0) problems.push('Add at least one test case.');
  for (const v of s.variants) {
    const miss = s.task.cases[0] ? missingVars(v.template, s.task.cases[0].vars) : [];
    if (miss.length) problems.push(`${v.label}: unknown variable ${miss.join(', ')}.`);
  }
  if (!s.simulated && s.apiKey.trim().length < 20) problems.push(`Paste your ${s.provider === 'groq' ? 'Groq' : 'Anthropic'} API key, or use the simulated run.`);
  if (!s.simulated && s.spendCap <= 0) problems.push('Set a spend cap above $0.');
  if (!s.simulated && est.costHigh > s.spendCap) problems.push(`Worst case ${usd(est.costHigh)} is above your ${usd(s.spendCap)} cap. Raise the cap or trim cases or variants.`);

  return (
    <aside className={`${card} lg:sticky lg:top-6`} aria-labelledby="run-h">
      <h2 id="run-h" className="mb-4 text-base font-semibold tracking-tight">Run</h2>

      <fieldset className="mb-4">
        <legend className={label}>Mode</legend>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--surface-2)] p-1">
          {[
            { id: true, text: 'Simulated' },
            { id: false, text: 'Live' },
          ].map((o) => (
            <button
              key={String(o.id)}
              type="button"
              aria-pressed={s.simulated === o.id}
              onClick={() => s.setSimulated(o.id)}
              className={`h-8 rounded-md text-sm transition-colors ${s.simulated === o.id ? 'bg-[var(--surface)] font-medium shadow-sm' : 'text-[var(--muted)]'}`}
            >
              {o.text}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">
          {s.simulated
            ? 'No API calls. Outputs, timings and token counts are synthetic, so you can explore the app for free.'
            : `Calls the ${s.provider === 'groq' ? 'Groq' : 'Anthropic'} API from your browser with your key. Nothing goes through a server of ours.`}
        </p>
      </fieldset>

      {!s.simulated && (
        <>
          <fieldset className="mb-4">
            <legend className={label}>Provider</legend>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--surface-2)] p-1">
              {([['anthropic', 'Anthropic'], ['groq', 'Groq']] as const).map(([id, text]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={s.provider === id}
                  onClick={() => s.provider !== id && s.setProvider(id)}
                  className={`h-8 rounded-md text-sm transition-colors ${s.provider === id ? 'bg-[var(--surface)] font-medium shadow-sm' : 'text-[var(--muted)]'}`}
                >
                  {text}
                </button>
              ))}
            </div>
            {s.provider === 'groq' && (
              <p className="mt-2 text-xs text-[var(--muted)]">Open models on Groq. Its free tier works, but it is rate limited, so runs may be slower.</p>
            )}
          </fieldset>
          <div className="mb-4">
            <label className={label} htmlFor="key">API key</label>
            <input id="key" type="password" autoComplete="off" spellCheck={false} className={`${field} num`} value={s.apiKey} onChange={(e) => s.setApiKey(e.target.value)} placeholder={s.provider === 'groq' ? 'gsk_...' : 'sk-ant-...'} />
            <p className="mt-1.5 text-xs text-[var(--muted)]">Kept in memory only. Use a dedicated key with a low spend limit.</p>
          </div>
          <div className="mb-4">
            <label className={label} htmlFor="cap">Spend cap (USD)</label>
            <input id="cap" type="number" min="0" step="0.25" inputMode="decimal" className={`${field} num`} value={s.spendCap} onChange={(e) => s.setSpendCap(parseFloat(e.target.value))} />
            <p className="mt-1.5 text-xs text-[var(--muted)]">A run that could cost more than this will not start, and a running one stops if it passes it.</p>
          </div>
        </>
      )}

      <div className="mb-4 rounded-xl border border-[var(--line)] bg-[var(--surface-2)]/60 p-3">
        <div className="mb-2 text-xs uppercase tracking-[0.12em] text-[var(--muted)]">Before you run</div>
        <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
          <dt className="text-[var(--muted)]">Calls</dt>
          <dd className="num text-right">{est.calls}{est.judgeCalls ? ` + ${est.judgeCalls} judge` : ''}</dd>
          <dt className="text-[var(--muted)]">Input tokens</dt>
          <dd className="num text-right">~{est.inputTokens.toLocaleString('en-US')}</dd>
          <dt className="text-[var(--muted)]">{s.simulated ? 'Live cost would be' : 'Estimated cost'}</dt>
          <dd className="num text-right">{usd(est.costLow)} to {usd(est.costHigh)}</dd>
        </dl>
        <p className="mt-2 text-xs text-[var(--muted)]">Prices as of {PRICING_AS_OF}. Output length is unknown until run, so this is a range.</p>
      </div>

      {problems.length > 0 && (
        <ul className="mb-4 space-y-1 text-xs text-[var(--v4)]" role="alert">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {s.error && (
        <p role="alert" className="mb-4 rounded-lg border border-[var(--v4)]/40 p-2.5 text-xs text-[var(--v4)]">
          The last run stopped: {s.error}
        </p>
      )}

      <button
        type="button"
        disabled={problems.length > 0}
        onClick={() => {
          if (!s.simulated && !armed) {
            setArmed(true);
            return;
          }
          setArmed(false);
          void s.startRun();
        }}
        onBlur={() => setArmed(false)}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-sm font-medium text-[var(--accent-ink)] transition-transform enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Play size={15} aria-hidden />{' '}
        {!s.simulated && armed ? `Confirm: spend up to ${usd(est.costHigh)}` : s.simulated ? 'Start the race' : 'Start the live race'}
      </button>
    </aside>
  );
}

export function Setup() {
  const { task, patchTask, variants, addVariant, useJudge, setUseJudge, rubricText, setRubricText, prices, provider } = useStore();
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <section className={card} aria-labelledby="task-h">
          <h2 id="task-h" className="mb-4 text-base font-semibold tracking-tight">Task</h2>
          <label className={label} htmlFor="task-name">Name</label>
          <input id="task-name" className={field} value={task.name} onChange={(e) => patchTask({ name: e.target.value })} />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="vol">Requests per month</label>
              <input id="vol" type="number" min={1} className={`${field} num`} value={task.monthlyVolume} onChange={(e) => patchTask({ monthlyVolume: Math.max(1, Number(e.target.value) || 1) })} />
            </div>
            <div>
              <label className={label} htmlFor="floor">Quality floor <span className="num normal-case tracking-normal">{task.qualityFloor.toFixed(1)}</span></label>
              <input id="floor" type="range" min={1} max={5} step={0.1} value={task.qualityFloor} onChange={(e) => patchTask({ qualityFloor: Number(e.target.value) })} className="mt-2 w-full accent-[var(--accent)]" />
            </div>
          </div>
        </section>

        <CasesPanel />

        <section className={card} aria-labelledby="var-h">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="var-h" className="text-base font-semibold tracking-tight">Variants <span className="num ml-1 text-sm font-normal text-[var(--muted)]">{variants.length}</span></h2>
            <button type="button" className={ghost} onClick={() => addVariant()} disabled={variants.length >= 4}>
              <Plus size={14} aria-hidden /> Add variant
            </button>
          </div>
          <div className="flex flex-wrap gap-4">
            {variants.map((v, i) => (
              <VariantCard key={v.id} index={i} />
            ))}
          </div>
        </section>

        <section className={card} aria-labelledby="judge-h">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="judge-h" className="text-base font-semibold tracking-tight">AI judge</h2>
            <label className="flex items-center gap-2 text-sm text-[var(--muted)]">
              <input type="checkbox" checked={useJudge} onChange={(e) => setUseJudge(e.target.checked)} className="accent-[var(--accent)]" />
              Score with a rubric
            </label>
          </div>
          {useJudge && (
            <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
              <div>
                <label className={label} htmlFor="rubric">Rubric, one criterion per line</label>
                <textarea id="rubric" className={`${field} h-24`} value={rubricText} onChange={(e) => setRubricText(e.target.value)} />
                <p className="mt-1.5 text-xs text-[var(--muted)]">The judge never sees which variant wrote a response.</p>
              </div>
              <div>
                <label className={label} htmlFor="judge-model">Judge model</label>
                <select id="judge-model" className={field} value={task.judgeModel} onChange={(e) => patchTask({ judgeModel: e.target.value })}>
                  {Object.entries(prices).filter(([, p]) => p.provider === provider).map(([id, p]) => (
                    <option key={id} value={id}>{p.label}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </section>
      </div>
      <RunPanel />
    </div>
  );
}
