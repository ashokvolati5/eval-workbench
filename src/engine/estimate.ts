import { renderTemplate } from './template';
import type { PriceTable, Task, Variant } from './types';

export interface Estimate {
  calls: number;
  judgeCalls: number;
  inputTokens: number;
  outputTokensLow: number;
  outputTokensHigh: number;
  costLow: number;
  costHigh: number;
}

/** Rough token count: about four characters per token. */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4);

const JUDGE_OVERHEAD_TOKENS = 220;
const JUDGE_OUTPUT_TOKENS = 60;

/**
 * Pre-run cost range. Output is unknown before running, so the low end assumes
 * short answers (15% of max tokens) and the high end assumes the full limit.
 */
export function estimateRun(
  task: Pick<Task, 'cases' | 'rubric' | 'judgeModel'>,
  variants: Variant[],
  prices: PriceTable,
): Estimate {
  let inputTokens = 0;
  let outputTokensLow = 0;
  let outputTokensHigh = 0;
  let costLow = 0;
  let costHigh = 0;
  const price = (model: string) => prices[model] ?? { label: model, input: 0, output: 0 };

  for (const v of variants) {
    const p = price(v.model);
    for (const tc of task.cases) {
      const input = estimateTokens((v.system ?? '') + renderTemplate(v.template, tc.vars));
      const low = Math.ceil(v.maxTokens * 0.15);
      inputTokens += input;
      outputTokensLow += low;
      outputTokensHigh += v.maxTokens;
      costLow += (input * p.input + low * p.output) / 1e6;
      costHigh += (input * p.input + v.maxTokens * p.output) / 1e6;
    }
  }

  const judgeCalls = task.rubric ? variants.length * task.cases.length : 0;
  if (judgeCalls > 0) {
    const jp = price(task.judgeModel);
    const judgeInput = JUDGE_OVERHEAD_TOKENS + 150;
    const judgeCost = (judgeCalls * (judgeInput * jp.input + JUDGE_OUTPUT_TOKENS * jp.output)) / 1e6;
    costLow += judgeCost;
    costHigh += judgeCost;
    inputTokens += judgeCalls * judgeInput;
  }

  return {
    calls: variants.length * task.cases.length,
    judgeCalls,
    inputTokens,
    outputTokensLow,
    outputTokensHigh,
    costLow,
    costHigh,
  };
}
