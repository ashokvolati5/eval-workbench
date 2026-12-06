import type { Cell, Run, Task, Usage, Variant } from '../engine/types';

/**
 * A recorded run, saved from a live session and replayed as the no-key demo.
 * It holds the task, variants and results only. It never contains an API key.
 */
export interface Fixture {
  version: 1;
  recordedAt: string;
  task: Task;
  variants: Variant[];
  cells: Cell[];
  judgeUsage: Usage;
}

export function makeFixture(run: Run, task: Task, recordedAt = new Date().toISOString()): Fixture {
  return { version: 1, recordedAt, task, variants: run.variants, cells: run.cells, judgeUsage: run.judgeUsage };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Validate untrusted JSON before replaying it. Throws a readable error on any problem. */
export function parseFixture(raw: unknown): Fixture {
  const fail = (why: string): never => {
    throw new Error(`Invalid demo fixture: ${why}`);
  };
  if (!isObj(raw) || raw.version !== 1) return fail('unsupported version');
  if (!isStr(raw.recordedAt)) return fail('missing recordedAt');
  const { task, variants, cells } = raw;
  if (!isObj(task) || !Array.isArray(task.cases) || task.cases.length === 0) return fail('task has no test cases');
  if (!Array.isArray(variants) || variants.length === 0 || variants.length > 4) return fail('expected 1 to 4 variants');
  if (!Array.isArray(cells)) return fail('missing cells');

  const caseIds = new Set<string>();
  for (const c of task.cases) {
    if (!isObj(c) || !isStr(c.id) || !isObj(c.vars)) return fail('malformed test case');
    caseIds.add(c.id);
  }
  const variantIds = new Set<string>();
  for (const v of variants) {
    if (!isObj(v) || !isStr(v.id) || !isStr(v.label) || !isStr(v.model) || !isStr(v.template)) return fail('malformed variant');
    variantIds.add(v.id);
  }
  for (const c of cells) {
    if (
      !isObj(c) ||
      !isStr(c.variantId) ||
      !isStr(c.caseId) ||
      !variantIds.has(c.variantId) ||
      !caseIds.has(c.caseId) ||
      !isStr(c.output) ||
      (c.status !== 'ok' && c.status !== 'error') ||
      !isNum(c.latencyMs) ||
      !isNum(c.ttftMs) ||
      !isNum(c.inputTokens) ||
      !isNum(c.outputTokens)
    ) {
      return fail('malformed result cell');
    }
  }
  if (!isObj(raw.judgeUsage) || !isNum(raw.judgeUsage.inputTokens) || !isNum(raw.judgeUsage.outputTokens)) return fail('missing judge usage');
  return raw as unknown as Fixture;
}

/** Fetch the bundled demo recording, or null when there is none. */
export async function loadDemoFixture(): Promise<Fixture | null> {
  try {
    const res = await fetch('/demo-fixture.json', { cache: 'no-cache' });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
    return parseFixture(await res.json());
  } catch {
    return null;
  }
}
