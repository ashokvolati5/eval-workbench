import { describe, expect, it } from 'vitest';
import { parseJudgeResponse, buildJudgePrompt } from './judge';
import { ProviderError, type CompletionRequest, type CompletionResult, type Provider } from './provider';
import { cellScore, paretoFrontier, recommend, summarizeRun, type VariantSummary } from './recommend';
import { runExperiment } from './runner';
import { scoreOutput } from './scorers';
import { costUSD, mean, monthlyCost, percentile } from './stats';
import { extractVars, missingVars, renderTemplate } from './template';
import { DEFAULT_PRICES } from './pricing';
import type { Task, Variant } from './types';

describe('template', () => {
  it('extracts and renders variables', () => {
    expect(extractVars('Hi {{name}}, {{ topic }} and {{name}}')).toEqual(['name', 'topic']);
    expect(renderTemplate('Hi {{name}}!', { name: 'Ash' })).toBe('Hi Ash!');
    expect(renderTemplate('Hi {{name}}!', {})).toBe('Hi !');
    expect(missingVars('{{a}} {{b}}', { a: '1' })).toEqual(['b']);
  });
});

describe('scorers', () => {
  it('contains is case and whitespace insensitive', () => {
    expect(scoreOutput('The category is  BILLING.', { id: '1', vars: {}, expected: 'billing' })).toEqual({ passed: true });
    expect(scoreOutput('bug', { id: '1', vars: {}, expected: 'billing' })).toEqual({ passed: false });
  });
  it('exact requires a full match', () => {
    const tc = { id: '1', vars: {}, expected: 'billing', match: 'exact' as const };
    expect(scoreOutput(' Billing ', tc)).toEqual({ passed: true });
    expect(scoreOutput('billing issue', tc)).toEqual({ passed: false });
  });
  it('regex wins over expected and invalid regex fails safely', () => {
    expect(scoreOutput('order 42', { id: '1', vars: {}, pattern: '\\d+', expected: 'nope' })).toEqual({ passed: true });
    expect(scoreOutput('x', { id: '1', vars: {}, pattern: '(' })).toEqual({ passed: false });
  });
  it('returns undefined without an expectation', () => {
    expect(scoreOutput('x', { id: '1', vars: {} })).toBeUndefined();
  });
});

describe('stats', () => {
  it('computes mean, percentiles and cost', () => {
    expect(mean([1, 2, 3])).toBe(2);
    expect(percentile([10, 20, 30, 40], 50)).toBe(25);
    expect(percentile([10, 20, 30, 40], 100)).toBe(40);
    expect(percentile([], 50)).toBeNaN();
    const haiku = DEFAULT_PRICES['claude-haiku-5-5'];
    expect(costUSD({ inputTokens: 1_000_000, outputTokens: 1_000_000 }, haiku)).toBeCloseTo(0.6, 10);
    expect(monthlyCost(0.002, 100_000)).toBeCloseTo(200, 10);
  });
});

describe('judge', () => {
  it('parses valid verdicts, even with surrounding text', () => {
    expect(parseJudgeResponse('Sure: {"score": 4, "reason": "Good tone."} done')).toEqual({ score: 4, reason: 'Good tone.' });
  });
  it('rejects invalid scores and malformed JSON', () => {
    expect(parseJudgeResponse('{"score": 7, "reason": "x"}')).toBeNull();
    expect(parseJudgeResponse('{"score": 3.5}')).toBeNull();
    expect(parseJudgeResponse('no json')).toBeNull();
    expect(parseJudgeResponse('{bad json}')).toBeNull();
  });
  it('never leaks variant identity into the prompt', () => {
    const p = buildJudgePrompt({ criteria: ['Polite'] }, 'ticket', 'reply');
    expect(p).toContain('1. Polite');
    expect(p).not.toMatch(/haiku|sonnet|opus/i);
  });
});

const summary = (over: Partial<VariantSummary>): VariantSummary => ({
  variantId: 'v',
  label: 'V',
  model: 'm',
  quality: 4,
  passRate: 1,
  latencyP50: 100,
  latencyP95: 200,
  ttftP50: 50,
  meanInputTokens: 100,
  meanOutputTokens: 50,
  costPerRequest: 0.001,
  costPer1k: 1,
  monthlyCost: 100,
  okCells: 10,
  errorCells: 0,
  ...over,
});

describe('recommendation', () => {
  it('builds the pareto frontier', () => {
    const f = paretoFrontier([
      { id: 'cheap', quality: 3, cost: 1 },
      { id: 'best', quality: 5, cost: 10 },
      { id: 'dominated', quality: 3, cost: 5 },
      { id: 'mid', quality: 4, cost: 4 },
    ]);
    expect(f.sort()).toEqual(['best', 'cheap', 'mid']);
  });
  it('picks the cheapest variant above the floor, ties on p95', () => {
    const r = recommend(
      [
        summary({ variantId: 'a', label: 'A', quality: 4.5, costPerRequest: 0.01 }),
        summary({ variantId: 'b', label: 'B', quality: 4.1, costPerRequest: 0.002, latencyP95: 300 }),
        summary({ variantId: 'c', label: 'C', quality: 4.2, costPerRequest: 0.002, latencyP95: 150 }),
        summary({ variantId: 'd', label: 'D', quality: 2, costPerRequest: 0.0001 }),
      ],
      4,
    );
    expect(r).toMatchObject({ variantId: 'c', metFloor: true });
  });
  it('falls back to highest quality when the floor is not met', () => {
    const r = recommend([summary({ variantId: 'a', quality: 3 }), summary({ variantId: 'b', quality: 3.4 })], 4.5);
    expect(r).toMatchObject({ variantId: 'b', metFloor: false });
  });
  it('averages deterministic and judge scores per cell', () => {
    const base = { variantId: 'v', caseId: 'c', output: '', inputTokens: 0, outputTokens: 0, latencyMs: 0, ttftMs: 0, status: 'ok' as const };
    expect(cellScore({ ...base, passed: true, judgeScore: 3 })).toBe(4);
    expect(cellScore({ ...base, passed: false })).toBe(1);
    expect(cellScore(base)).toBeUndefined();
  });
});

class MockProvider implements Provider {
  calls = 0;
  constructor(private readonly handler: (req: CompletionRequest, call: number) => CompletionResult | Error) {}
  async complete(req: CompletionRequest): Promise<CompletionResult> {
    const result = this.handler(req, ++this.calls);
    if (result instanceof Error) throw result;
    req.onDelta?.(result.text);
    return result;
  }
}

const ok = (text: string): CompletionResult => ({ text, inputTokens: 100, outputTokens: 10, ttftMs: 20, latencyMs: 100 });

const variants: Variant[] = [
  { id: 'v1', label: 'Terse', model: 'claude-haiku-5-5', template: 'Classify: {{msg}}', temperature: 0, maxTokens: 50 },
  { id: 'v2', label: 'Fewshot', model: 'claude-sonnet-5-5', template: 'Classify well: {{msg}}', temperature: 0, maxTokens: 50 },
];

const task: Task = {
  id: 't1',
  name: 'Triage',
  judgeModel: 'claude-sonnet-5-5',
  monthlyVolume: 100_000,
  qualityFloor: 4,
  cases: [
    { id: 'c1', vars: { msg: 'I was charged twice' }, expected: 'billing' },
    { id: 'c2', vars: { msg: 'App crashes on launch' }, expected: 'bug' },
  ],
};

describe('runner', () => {
  const sleep = async () => {};

  it('runs every variant against every case and scores deterministically', async () => {
    const provider = new MockProvider((req) => ok(req.prompt.includes('charged') ? 'billing' : 'bug'));
    const run = await runExperiment({ task, variants, provider, sleep });
    expect(run.cells).toHaveLength(4);
    expect(run.cells.every((c) => c.passed === true)).toBe(true);
    const summaries = summarizeRun(run, task, DEFAULT_PRICES);
    expect(summaries[0].quality).toBe(5);
    expect(summaries[0].costPerRequest).toBeLessThan(summaries[1].costPerRequest);
    expect(recommend(summaries, 4).variantId).toBe('v1');
  });

  it('retries retryable errors then succeeds', async () => {
    const provider = new MockProvider((_, call) => (call < 3 ? new ProviderError('rate limited', 429) : ok('billing')));
    const run = await runExperiment({
      task: { ...task, cases: [task.cases[0]] },
      variants: [variants[0]],
      provider,
      sleep,
    });
    expect(provider.calls).toBe(3);
    expect(run.cells[0].status).toBe('ok');
  });

  it('isolates failures to the cell and does not retry client errors', async () => {
    const provider = new MockProvider((req) => (req.prompt.includes('crashes') ? new ProviderError('bad request', 400) : ok('billing')));
    const run = await runExperiment({ task, variants: [variants[0]], provider, sleep });
    const failed = run.cells.find((c) => c.caseId === 'c2');
    expect(failed).toMatchObject({ status: 'error', error: 'bad request' });
    expect(run.cells.find((c) => c.caseId === 'c1')?.status).toBe('ok');
    expect(provider.calls).toBe(2);
  });

  it('scores with the judge and bills judge usage separately', async () => {
    const provider = new MockProvider((req) =>
      req.temperature === 0 && req.maxTokens === 300 ? ok('{"score": 4, "reason": "Solid."}') : ok('billing'),
    );
    const run = await runExperiment({
      task: { ...task, rubric: { criteria: ['Correct category'] }, cases: [task.cases[0]] },
      variants: [variants[0]],
      provider,
      sleep,
    });
    expect(run.cells[0]).toMatchObject({ judgeScore: 4, judgeReason: 'Solid.' });
    expect(run.judgeUsage.inputTokens).toBe(100);
    expect(cellScore(run.cells[0])).toBe(4.5);
  });

  it('leaves a cell unscored when the judge returns invalid JSON twice', async () => {
    const provider = new MockProvider((req) => (req.maxTokens === 300 ? ok('not json') : ok('billing')));
    const run = await runExperiment({
      task: { ...task, rubric: { criteria: ['x'] }, cases: [task.cases[0]] },
      variants: [variants[0]],
      provider,
      sleep,
    });
    expect(run.cells[0].judgeScore).toBeUndefined();
  });

  it('stops starting new work when aborted', async () => {
    const ac = new AbortController();
    const provider = new MockProvider(() => {
      ac.abort();
      return ok('billing');
    });
    const run = await runExperiment({ task, variants, provider, sleep, concurrency: 1, signal: ac.signal });
    expect(run.cells.length).toBeLessThan(4);
  });
});
