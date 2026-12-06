import { pool, type RunEvent } from '../engine/runner';
import type { Cell, Run } from '../engine/types';
import type { Fixture } from './fixture';
import { sleep } from './sleep';

export interface ReplayOptions {
  /** Real milliseconds slept per recorded millisecond. */
  speed?: number;
  concurrency?: number;
  signal?: AbortSignal;
  onEvent?: (e: RunEvent) => void;
}

/**
 * Plays a recorded run through the same event interface as a live run, so the
 * UI has one code path. Recorded timings are kept in the results; only the
 * on-screen playback is sped up.
 */
export async function replayFixture(fx: Fixture, opts: ReplayOptions = {}): Promise<Run> {
  const { speed = 0.5, concurrency = 6, signal, onEvent } = opts;
  const done: Cell[] = [];
  let finished = 0;

  await pool(
    fx.cells,
    concurrency,
    async (cell) => {
      try {
        onEvent?.({ type: 'cell-start', variantId: cell.variantId, caseId: cell.caseId });
        if (cell.status === 'ok' && cell.output) {
          const chunks = cell.output.match(/[\s\S]{1,9}/g) ?? [cell.output];
          await sleep(cell.ttftMs * speed, signal);
          const gap = (Math.max(0, cell.latencyMs - cell.ttftMs) * speed) / chunks.length;
          for (const text of chunks) {
            onEvent?.({ type: 'delta', variantId: cell.variantId, caseId: cell.caseId, text });
            await sleep(gap, signal);
          }
        } else {
          await sleep(200 * speed, signal);
        }
        done.push(cell);
        onEvent?.({ type: 'cell-done', cell });
        onEvent?.({ type: 'progress', done: ++finished, total: fx.cells.length });
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) throw err;
      }
    },
    signal,
  );

  return {
    id: `replay-${fx.recordedAt}`,
    taskId: fx.task.id,
    startedAt: Date.parse(fx.recordedAt) || Date.now(),
    variants: fx.variants,
    cells: done,
    judgeUsage: fx.judgeUsage,
  };
}
