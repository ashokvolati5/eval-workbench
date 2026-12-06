import { create } from 'zustand';
import { anthropicVariants, groqVariants, sampleCases, SAMPLE_RUBRIC } from '../demo/sample';
import { estimateRun } from '../engine/estimate';
import type { Fixture } from '../demo/fixture';
import { replayFixture } from '../demo/replay';
import { SimulatedProvider } from '../demo/simulated';
import { DEFAULT_PRICES } from '../engine/pricing';
import type { Provider } from '../engine/provider';
import { runExperiment, type RunEvent } from '../engine/runner';
import { costUSD } from '../engine/stats';
import type { PriceTable, ProviderId, Run, Task, TestCase, Variant } from '../engine/types';
import { usd } from '../ui/format';

export type Step = 'home' | 'setup' | 'race' | 'results';

export interface Lane {
  done: number;
  errors: number;
  /** Streamed text of the most recently started call in this lane. */
  text: string;
  /** Test case whose tokens are currently shown, so concurrent calls do not interleave. */
  active?: string;
}

export interface Live {
  lanes: Record<string, Lane>;
  done: number;
  total: number;
  cost: number;
  startedAt: number;
}

interface State {
  step: Step;
  apiKey: string;
  provider: ProviderId;
  /** Hard limit in USD for one live run. Runs that could exceed it do not start. */
  spendCap: number;
  simulated: boolean;
  task: Task;
  variants: Variant[];
  useJudge: boolean;
  rubricText: string;
  prices: PriceTable;
  live: Live;
  run: Run | null;
  /** Task snapshot used for the finished run, so the results never drift from what was run. */
  ranTask: Task | null;
  /** Where the shown run came from, so every screen can label it honestly. */
  ranSource: 'simulated' | 'recorded' | 'live';
  ranRecordedAt: string | null;
  partial: boolean;
  error: string | null;

  go: (step: Step) => void;
  setApiKey: (k: string) => void;
  setProvider: (p: ProviderId) => void;
  setSpendCap: (n: number) => void;
  setSimulated: (b: boolean) => void;
  patchTask: (p: Partial<Task>) => void;
  setCases: (cases: TestCase[]) => void;
  patchVariant: (id: string, p: Partial<Variant>) => void;
  addVariant: (from?: Variant) => void;
  removeVariant: (id: string) => void;
  setUseJudge: (b: boolean) => void;
  setRubricText: (t: string) => void;
  loadSample: () => void;
  startRun: () => Promise<void>;
  startReplay: (fixture: Fixture) => Promise<void>;
  cancelRun: () => void;
}

const emptyLive = (): Live => ({ lanes: {}, done: 0, total: 0, cost: 0, startedAt: 0 });

const JUDGE_DEFAULT: Record<ProviderId, string> = { anthropic: 'claude-sonnet-5-5', groq: 'openai/gpt-oss-120b' };
const variantsFor = (p: ProviderId) => (p === 'groq' ? groqVariants() : anthropicVariants());

const initialTask = (): Task => ({
  id: 'task-1',
  name: 'Support ticket triage',
  cases: sampleCases(),
  judgeModel: JUDGE_DEFAULT.anthropic,
  monthlyVolume: 100_000,
  qualityFloor: 4,
});

let controller: AbortController | null = null;
let counter = 0;
const pending = new Map<string, string>();
let frame = 0;
let capHit = false;

export const useStore = create<State>((set, get) => {
  /** Streamed text is flushed once per animation frame so four lanes stay at 60 fps. */
  const flush = () => {
    frame = 0;
    if (pending.size === 0) return;
    const updates = new Map(pending);
    pending.clear();
    set((s) => {
      const lanes = { ...s.live.lanes };
      for (const [id, text] of updates) {
        const lane = lanes[id] ?? { done: 0, errors: 0, text: '' };
        lanes[id] = { ...lane, text: (lane.text + text).slice(-220) };
      }
      return { live: { ...s.live, lanes } };
    });
  };

  const onEvent = (e: RunEvent) => {
    if (e.type === 'delta') {
      if (get().live.lanes[e.variantId]?.active !== e.caseId) return;
      pending.set(e.variantId, (pending.get(e.variantId) ?? '') + e.text);
      if (!frame) frame = requestAnimationFrame(flush);
    } else if (e.type === 'cell-start') {
      pending.delete(e.variantId);
      set((s) => {
        const lane = s.live.lanes[e.variantId] ?? { done: 0, errors: 0, text: '' };
        return { live: { ...s.live, lanes: { ...s.live.lanes, [e.variantId]: { ...lane, active: e.caseId, text: '' } } } };
      });
    } else if (e.type === 'cell-done') {
      set((s) => {
        const v = s.variants.find((x) => x.id === e.cell.variantId);
        const price = v ? s.prices[v.model] : undefined;
        const add = price
          ? costUSD({ inputTokens: e.cell.inputTokens, outputTokens: e.cell.outputTokens }, price)
          : 0;
        const lane = s.live.lanes[e.cell.variantId] ?? { done: 0, errors: 0, text: '' };
        const cost = s.live.cost + add;
        if (s.ranSource === 'live' && cost > s.spendCap && !capHit) {
          capHit = true;
          controller?.abort();
        }
        return {
          live: {
            ...s.live,
            cost,
            lanes: {
              ...s.live.lanes,
              [e.cell.variantId]: {
                ...lane,
                done: lane.done + 1,
                errors: lane.errors + (e.cell.status === 'error' ? 1 : 0),
              },
            },
          },
        };
      });
    } else if (e.type === 'progress') {
      set((s) => ({ live: { ...s.live, done: e.done, total: e.total } }));
    }
  };

  return {
    step: 'home',
    apiKey: '',
    provider: 'anthropic',
    spendCap: 1,
    simulated: true,
    task: initialTask(),
    variants: anthropicVariants(),
    useJudge: true,
    rubricText: SAMPLE_RUBRIC,
    prices: DEFAULT_PRICES,
    live: emptyLive(),
    run: null,
    ranTask: null,
    ranSource: 'simulated',
    ranRecordedAt: null,
    partial: false,
    error: null,

    go: (step) => set({ step }),
    setApiKey: (apiKey) => set({ apiKey }),
    setSpendCap: (n) => set({ spendCap: Number.isFinite(n) && n > 0 ? n : 0 }),
    setProvider: (provider) =>
      set((s) => ({
        provider,
        // A key only works with the provider it came from, and model IDs differ.
        apiKey: '',
        variants: variantsFor(provider),
        task: { ...s.task, judgeModel: JUDGE_DEFAULT[provider] },
      })),
    setSimulated: (simulated) => set({ simulated }),
    patchTask: (p) => set((s) => ({ task: { ...s.task, ...p } })),
    setCases: (cases) => set((s) => ({ task: { ...s.task, cases } })),
    patchVariant: (id, p) => set((s) => ({ variants: s.variants.map((v) => (v.id === id ? { ...v, ...p } : v)) })),
    addVariant: (from) =>
      set((s) => {
        if (s.variants.length >= 4) return s;
        const base = from ?? s.variants[s.variants.length - 1];
        const copy: Variant = { ...base, id: `v-${Date.now()}-${++counter}`, label: `${base.label} copy` };
        return { variants: [...s.variants, copy] };
      }),
    removeVariant: (id) => set((s) => ({ variants: s.variants.filter((v) => v.id !== id) })),
    setUseJudge: (useJudge) => set({ useJudge }),
    setRubricText: (rubricText) => set({ rubricText }),

    loadSample: () =>
      set({
        task: initialTask(),
        variants: variantsFor(get().provider),
        useJudge: true,
        rubricText: SAMPLE_RUBRIC,
      }),

    cancelRun: () => controller?.abort(),

    startRun: async () => {
      const s = get();
      const criteria = s.rubricText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const task: Task = { ...s.task, rubric: s.useJudge && criteria.length ? { criteria } : undefined };
      const variants = s.variants.map((v) => ({ ...v }));
      const simulated = s.simulated;

      // Spend guard: refuse to start a live run that could cost more than the cap.
      if (!simulated) {
        const est = estimateRun(task, variants, s.prices);
        if (est.costHigh > s.spendCap) {
          set({
            error: `This run could cost up to ${usd(est.costHigh)}, above your ${usd(s.spendCap)} cap. Raise the cap or trim cases or variants.`,
          });
          return;
        }
      }

      // SDKs are only downloaded for live runs.
      const provider: Provider = simulated
        ? new SimulatedProvider()
        : s.provider === 'groq'
          ? new (await import('../engine/groq')).GroqProvider(s.apiKey.trim())
          : new (await import('../engine/anthropic')).AnthropicProvider(s.apiKey.trim());

      controller = new AbortController();
      const signal = controller.signal;
      pending.clear();
      capHit = false;
      set({
        step: 'race',
        error: null,
        run: null,
        partial: false,
        ranSource: simulated ? 'simulated' : 'live',
        ranRecordedAt: null,
        live: {
          lanes: Object.fromEntries(variants.map((v) => [v.id, { done: 0, errors: 0, text: '' }])),
          done: 0,
          total: variants.length * task.cases.length,
          cost: 0,
          startedAt: Date.now(),
        },
      });

      try {
        const run = await runExperiment({ task, variants, provider, signal, concurrency: simulated ? 6 : 4, onEvent });
        if (frame) cancelAnimationFrame(frame);
        flush();
        if (signal.aborted && run.cells.length === 0) {
          set({ step: 'setup' });
          return;
        }
        set({
          run,
          ranTask: task,
          partial: signal.aborted,
          step: 'results',
          error: capHit ? `Stopped at your ${usd(s.spendCap)} spend cap, so these results are partial.` : null,
        });
      } catch (err) {
        set({ step: 'setup', error: err instanceof Error ? err.message : String(err) });
      }
    },

    startReplay: async (fx) => {
      const criteria = fx.task.rubric?.criteria ?? [];
      controller = new AbortController();
      const signal = controller.signal;
      pending.clear();
      set({
        step: 'race',
        error: null,
        run: null,
        partial: false,
        ranSource: 'recorded',
        ranRecordedAt: fx.recordedAt,
        task: { ...fx.task, rubric: undefined },
        variants: fx.variants.map((v) => ({ ...v })),
        useJudge: criteria.length > 0,
        rubricText: criteria.join('\n'),
        live: {
          lanes: Object.fromEntries(fx.variants.map((v) => [v.id, { done: 0, errors: 0, text: '' }])),
          done: 0,
          total: fx.cells.length,
          cost: 0,
          startedAt: Date.now(),
        },
      });
      try {
        const run = await replayFixture(fx, { signal, onEvent });
        if (frame) cancelAnimationFrame(frame);
        flush();
        if (signal.aborted && run.cells.length === 0) {
          set({ step: 'home' });
          return;
        }
        set({ run, ranTask: fx.task, partial: signal.aborted, step: 'results' });
      } catch (err) {
        set({ step: 'home', error: err instanceof Error ? err.message : String(err) });
      }
    },
  };
});
