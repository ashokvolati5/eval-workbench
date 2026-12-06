import { create } from 'zustand';
import { sampleCases, sampleVariants, SAMPLE_RUBRIC } from '../demo/sample';
import type { Fixture } from '../demo/fixture';
import { replayFixture } from '../demo/replay';
import { SimulatedProvider } from '../demo/simulated';
import { DEFAULT_PRICES } from '../engine/pricing';
import type { Provider } from '../engine/provider';
import { runExperiment, type RunEvent } from '../engine/runner';
import { costUSD } from '../engine/stats';
import type { PriceTable, Run, Task, TestCase, Variant } from '../engine/types';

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

const initialTask = (): Task => ({
  id: 'task-1',
  name: 'Support ticket triage',
  cases: sampleCases(),
  judgeModel: 'claude-sonnet-5-5',
  monthlyVolume: 100_000,
  qualityFloor: 4,
});

let controller: AbortController | null = null;
let counter = 0;
const pending = new Map<string, string>();
let frame = 0;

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
        return {
          live: {
            ...s.live,
            cost: s.live.cost + add,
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
    simulated: true,
    task: initialTask(),
    variants: sampleVariants(),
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
        variants: sampleVariants(),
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
      // The SDK is only downloaded for live runs.
      const provider: Provider = simulated
        ? new SimulatedProvider()
        : new (await import('../engine/anthropic')).AnthropicProvider(s.apiKey.trim());

      controller = new AbortController();
      const signal = controller.signal;
      pending.clear();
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
        set({ run, ranTask: task, partial: signal.aborted, step: 'results' });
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
