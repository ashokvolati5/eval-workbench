import type { TestCase } from './types';

export interface ScoreResult {
  passed: boolean;
}

/**
 * Deterministic scorer. Returns undefined when the test case defines no
 * expectation, so the cell is scored only by the judge (if any).
 * An invalid regular expression counts as a failure rather than throwing.
 */
export function scoreOutput(output: string, tc: TestCase): ScoreResult | undefined {
  if (tc.pattern !== undefined && tc.pattern !== '') {
    try {
      return { passed: new RegExp(tc.pattern, 'i').test(output) };
    } catch {
      return { passed: false };
    }
  }
  if (tc.expected !== undefined && tc.expected !== '') {
    const a = normalize(output);
    const b = normalize(tc.expected);
    return { passed: tc.match === 'exact' ? a === b : a.includes(b) };
  }
  return undefined;
}

function normalize(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase();
}
