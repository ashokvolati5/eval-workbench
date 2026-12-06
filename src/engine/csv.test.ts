import { describe, expect, it } from 'vitest';
import { casesFromCSV, parseCSV } from './csv';
import { estimateRun } from './estimate';
import { DEFAULT_PRICES } from './pricing';
import type { Variant } from './types';

describe('csv', () => {
  it('parses quotes, escaped quotes and embedded newlines', () => {
    expect(parseCSV('a,b\n"x, y","say ""hi"""\n"line1\nline2",z')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['line1\nline2', 'z'],
    ]);
  });

  it('maps columns to variables and scoring fields', () => {
    const r = casesFromCSV('ticket,expected,match\nCharged twice,billing,exact\nApp crashes,bug,');
    expect(r.vars).toEqual(['ticket']);
    expect(r.cases).toHaveLength(2);
    expect(r.cases[0]).toMatchObject({ vars: { ticket: 'Charged twice' }, expected: 'billing', match: 'exact' });
    expect(r.cases[1].match).toBeUndefined();
  });

  it('rejects rows without values and reports bad input', () => {
    const r = casesFromCSV('ticket,expected\n,billing\nok,bug');
    expect(r.cases).toHaveLength(1);
    expect(r.rejected).toBe(1);
    expect(casesFromCSV('only header').error).toBeTruthy();
    expect(casesFromCSV('expected\nx').error).toBeTruthy();
  });
});

describe('estimate', () => {
  const variants: Variant[] = [
    { id: 'a', label: 'A', model: 'claude-haiku-5-5', template: 'x'.repeat(400), temperature: 0, maxTokens: 100 },
  ];
  it('counts calls, brackets cost, and adds judge calls', () => {
    const task = { cases: [{ id: '1', vars: {} }, { id: '2', vars: {} }], judgeModel: 'claude-haiku-5-5' };
    const e = estimateRun(task, variants, DEFAULT_PRICES);
    expect(e.calls).toBe(2);
    expect(e.judgeCalls).toBe(0);
    expect(e.inputTokens).toBe(200);
    expect(e.costHigh).toBeGreaterThan(e.costLow);
    const withJudge = estimateRun({ ...task, rubric: { criteria: ['x'] } }, variants, DEFAULT_PRICES);
    expect(withJudge.judgeCalls).toBe(2);
    expect(withJudge.costLow).toBeGreaterThan(e.costLow);
  });
});
