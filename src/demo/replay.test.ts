import { describe, expect, it } from 'vitest';
import type { RunEvent } from '../engine/runner';
import type { Cell, Run, Task, Variant } from '../engine/types';
import { makeFixture, parseFixture } from './fixture';
import { replayFixture } from './replay';

const variants: Variant[] = [{ id: 'v1', label: 'A', model: 'claude-haiku-5-5', template: '{{q}}', temperature: 0, maxTokens: 50 }];
const task: Task = {
  id: 't',
  name: 'T',
  cases: [{ id: 'c1', vars: { q: 'hi' } }, { id: 'c2', vars: { q: 'yo' } }],
  judgeModel: 'claude-haiku-5-5',
  monthlyVolume: 1000,
  qualityFloor: 4,
};
const cell = (caseId: string, output: string): Cell => ({
  variantId: 'v1', caseId, output, inputTokens: 10, outputTokens: 5, latencyMs: 400, ttftMs: 100, status: 'ok', judgeScore: 4,
});
const run: Run = {
  id: 'r', taskId: 't', startedAt: 1, variants,
  cells: [cell('c1', 'Hello there, friend'), cell('c2', 'Yo')],
  judgeUsage: { inputTokens: 5, outputTokens: 5 },
};

describe('fixture', () => {
  it('round-trips and never carries a key', () => {
    const json = JSON.stringify(makeFixture(run, task, '2026-12-05T00:00:00.000Z'));
    expect(json).not.toMatch(/sk-ant|apiKey/i);
    expect(parseFixture(JSON.parse(json)).cells).toHaveLength(2);
  });

  it('rejects malformed input', () => {
    const good = JSON.parse(JSON.stringify(makeFixture(run, task)));
    expect(() => parseFixture(null)).toThrow(/Invalid demo fixture/);
    expect(() => parseFixture({ ...good, version: 2 })).toThrow(/version/);
    expect(() => parseFixture({ ...good, cells: [{ ...good.cells[0], caseId: 'nope' }] })).toThrow(/result cell/);
    expect(() => parseFixture({ ...good, variants: [] })).toThrow(/variants/);
  });
});

describe('replay', () => {
  it('emits the same events as a live run and returns the recorded results', async () => {
    const events: RunEvent[] = [];
    const out = await replayFixture(makeFixture(run, task), { speed: 0, concurrency: 1, onEvent: (e) => events.push(e) });
    expect(out.cells).toHaveLength(2);
    expect(out.cells[0].latencyMs).toBe(400);
    const streamed = events.filter((e) => e.type === 'delta').map((e) => (e as Extract<RunEvent, { type: 'delta' }>).text).join('');
    expect(streamed).toBe('Hello there, friendYo');
    expect(events.filter((e) => e.type === 'progress').at(-1)).toMatchObject({ done: 2, total: 2 });
  });

  it('stops when cancelled', async () => {
    const ac = new AbortController();
    const p = replayFixture(makeFixture(run, task), { speed: 20, concurrency: 1, signal: ac.signal });
    setTimeout(() => ac.abort(), 10);
    expect((await p).cells.length).toBeLessThan(2);
  });
});
