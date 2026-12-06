import { describe, expect, it } from 'vitest';
import { DEFAULT_PRICES } from '../engine/pricing';
import { paretoFrontier, recommend, summarizeRun } from '../engine/recommend';
import { runExperiment } from '../engine/runner';
import type { Task } from '../engine/types';
import { sampleCases, sampleVariants, SAMPLE_RUBRIC } from './sample';
import { SimulatedProvider } from './simulated';

describe('simulated demo run', () => {
  const task: Task = {
    id: 't',
    name: 'Triage',
    cases: sampleCases(),
    rubric: { criteria: SAMPLE_RUBRIC.split('\n') },
    judgeModel: 'claude-sonnet-5-5',
    monthlyVolume: 100_000,
    qualityFloor: 4,
  };

  it('is deterministic and yields a sensible, differentiated result', async () => {
    const go = () => runExperiment({ task, variants: sampleVariants(), provider: new SimulatedProvider(0), concurrency: 6 });
    const a = await go();
    const b = await go();
    expect(a.cells.map((c) => c.output)).toEqual(b.cells.map((c) => c.output));
    expect(a.cells).toHaveLength(48);
    expect(a.cells.every((c) => c.status === 'ok' && c.judgeScore !== undefined)).toBe(true);

    const s = summarizeRun(a, task, DEFAULT_PRICES);
    const by = Object.fromEntries(s.map((x) => [x.variantId, x]));
    // Bigger models cost more and answer slower.
    expect(by.v1.costPerRequest).toBeLessThan(by.v3.costPerRequest);
    expect(by.v3.costPerRequest).toBeLessThan(by.v4.costPerRequest);
    expect(by.v1.latencyP50).toBeLessThan(by.v4.latencyP50);
    // The terse prompt should not beat the few-shot prompt on the same model.
    expect(by.v1.quality).toBeLessThanOrEqual(by.v2.quality);
    // There is a real trade-off to show: more than one point on the frontier.
    const frontier = paretoFrontier(s.map((x) => ({ id: x.variantId, quality: x.quality, cost: x.costPer1k })));
    expect(frontier.length).toBeGreaterThan(1);
    expect(recommend(s, 4).variantId).not.toBeNull();
    console.log(s.map((x) => `${x.label}: q=${x.quality.toFixed(2)} p95=${Math.round(x.latencyP95)}ms $/1k=${x.costPer1k.toFixed(3)}`).join('\n'));
  });

  it('stops promptly when cancelled', async () => {
    const ac = new AbortController();
    const slow = new SimulatedProvider(5);
    const p = runExperiment({ task, variants: sampleVariants(), provider: slow, signal: ac.signal, concurrency: 2 });
    setTimeout(() => ac.abort(), 20);
    const run = await p;
    expect(run.cells.length).toBeLessThan(48);
  });
});
