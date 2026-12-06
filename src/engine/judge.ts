import type { Rubric } from './types';

export interface JudgeVerdict {
  score: number;
  reason: string;
}

export const JUDGE_SYSTEM =
  'You are a strict, impartial evaluator. You score a response against a rubric. ' +
  'You do not know which system produced the response. Reply with JSON only.';

/** Build the blinded judge prompt. Variant identity is never included. */
export function buildJudgePrompt(rubric: Rubric, input: string, output: string): string {
  const criteria = rubric.criteria.map((c, i) => `${i + 1}. ${c}`).join('\n');
  return [
    'Score the RESPONSE to the INPUT against the rubric.',
    '',
    'Rubric:',
    criteria,
    '',
    'Scale: 1 = fails the rubric, 3 = partly meets it, 5 = fully meets it.',
    '',
    `INPUT:\n${input}`,
    '',
    `RESPONSE:\n${output}`,
    '',
    'Reply with only a JSON object: {"score": <integer 1-5>, "reason": "<one sentence>"}',
  ].join('\n');
}

/** Parse the judge reply. Returns null when it is not a valid verdict. */
export function parseJudgeResponse(text: string): JudgeVerdict | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const raw = JSON.parse(text.slice(start, end + 1)) as { score?: unknown; reason?: unknown };
    const score = typeof raw.score === 'number' ? raw.score : Number(raw.score);
    if (!Number.isInteger(score) || score < 1 || score > 5) return null;
    return { score, reason: typeof raw.reason === 'string' ? raw.reason.trim() : '' };
  } catch {
    return null;
  }
}
