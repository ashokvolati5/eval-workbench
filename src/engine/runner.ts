import { buildJudgePrompt, JUDGE_SYSTEM, parseJudgeResponse } from './judge';
import { ProviderError, type CompletionResult, type Provider } from './provider';
import { scoreOutput } from './scorers';
import { renderTemplate } from './template';
import type { Cell, Run, Task, Usage, Variant } from './types';

export type RunEvent =
  | { type: 'cell-start'; variantId: string; caseId: string }
  | { type: 'delta'; variantId: string; caseId: string; text: string }
  | { type: 'cell-done'; cell: Cell }
  | { type: 'cell-scored'; cell: Cell }
  | { type: 'progress'; done: number; total: number };

export interface RunOptions {
  task: Task;
  variants: Variant[];
  provider: Provider;
  /** Defaults to `provider`. */
  judgeProvider?: Provider;
  concurrency?: number;
  maxRetries?: number;
  /** Base delay for exponential backoff, in ms. */
  backoffMs?: number;
  signal?: AbortSignal;
  onEvent?: (e: RunEvent) => void;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Run `fn` over items with at most `limit` in flight. Stops starting new work when aborted. */
export async function pool<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length && !signal?.aborted) {
      const item = items[next++];
      await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
}

/** Retry retryable provider errors with exponential backoff. */
export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: { maxRetries: number; backoffMs: number; sleep: (ms: number) => Promise<void>; signal?: AbortSignal },
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const retryable = err instanceof ProviderError ? err.retryable : false;
      if (!retryable || attempt >= opts.maxRetries || opts.signal?.aborted) throw err;
      await opts.sleep(opts.backoffMs * 2 ** attempt);
    }
  }
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Run every variant against every test case, then score. Failures are isolated
 * per cell so one error never voids the run.
 */
export async function runExperiment(opts: RunOptions): Promise<Run> {
  const { task, variants, provider, signal, onEvent } = opts;
  const judgeProvider = opts.judgeProvider ?? provider;
  const concurrency = opts.concurrency ?? 4;
  const retry = {
    maxRetries: opts.maxRetries ?? 3,
    backoffMs: opts.backoffMs ?? 500,
    sleep: opts.sleep ?? defaultSleep,
    signal,
  };
  const now = opts.now ?? Date.now;

  const jobs = variants.flatMap((variant) => task.cases.map((tc) => ({ variant, tc })));
  const cells: Cell[] = [];
  const judgeUsage: Usage = { inputTokens: 0, outputTokens: 0 };
  let done = 0;
  const total = jobs.length;

  await pool(
    jobs,
    concurrency,
    async ({ variant, tc }) => {
      onEvent?.({ type: 'cell-start', variantId: variant.id, caseId: tc.id });
      const prompt = renderTemplate(variant.template, tc.vars);
      let cell: Cell;
      try {
        const res: CompletionResult = await withRetry(
          () =>
            provider.complete({
              model: variant.model,
              system: variant.system,
              prompt,
              temperature: variant.temperature,
              maxTokens: variant.maxTokens,
              signal,
              onDelta: (text) => onEvent?.({ type: 'delta', variantId: variant.id, caseId: tc.id, text }),
            }),
          retry,
        );
        cell = {
          variantId: variant.id,
          caseId: tc.id,
          output: res.text,
          inputTokens: res.inputTokens,
          outputTokens: res.outputTokens,
          latencyMs: res.latencyMs,
          ttftMs: res.ttftMs,
          status: 'ok',
        };
        const scored = scoreOutput(res.text, tc);
        if (scored) cell.passed = scored.passed;
      } catch (err) {
        cell = {
          variantId: variant.id,
          caseId: tc.id,
          output: '',
          inputTokens: 0,
          outputTokens: 0,
          latencyMs: 0,
          ttftMs: 0,
          status: 'error',
          error: errorMessage(err),
        };
      }
      cells.push(cell);
      onEvent?.({ type: 'cell-done', cell });
      onEvent?.({ type: 'progress', done: ++done, total });
    },
    signal,
  );

  if (task.rubric && !signal?.aborted) {
    const rubric = task.rubric;
    const byCase = new Map(task.cases.map((c) => [c.id, c]));
    await pool(
      cells.filter((c) => c.status === 'ok'),
      concurrency,
      async (cell) => {
        const tc = byCase.get(cell.caseId);
        if (!tc) return;
        const input = Object.entries(tc.vars)
          .map(([k, v]) => `${k}: ${v}`)
          .join('\n');
        const prompt = buildJudgePrompt(rubric, input, cell.output);
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await withRetry(
              () =>
                judgeProvider.complete({
                  model: task.judgeModel,
                  system: JUDGE_SYSTEM,
                  prompt,
                  temperature: 0,
                  maxTokens: 300,
                  signal,
                }),
              retry,
            );
            judgeUsage.inputTokens += res.inputTokens;
            judgeUsage.outputTokens += res.outputTokens;
            const verdict = parseJudgeResponse(res.text);
            if (verdict) {
              cell.judgeScore = verdict.score;
              cell.judgeReason = verdict.reason;
              break;
            }
          } catch {
            break;
          }
        }
        onEvent?.({ type: 'cell-scored', cell });
      },
      signal,
    );
  }

  return {
    id: `run-${now()}`,
    taskId: task.id,
    startedAt: now(),
    variants,
    cells,
    judgeUsage,
  };
}
