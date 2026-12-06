import type { ModelPrice, Usage } from './types';

export function mean(values: number[]): number {
  return values.length === 0 ? NaN : values.reduce((a, b) => a + b, 0) / values.length;
}

/** Percentile with linear interpolation (p in 0-100). */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/** Cost in USD of one call: tokens times per-million prices. */
export function costUSD(usage: Usage, price: ModelPrice): number {
  return (usage.inputTokens * price.input + usage.outputTokens * price.output) / 1_000_000;
}

/** Projected monthly spend from mean cost per request. */
export function monthlyCost(costPerRequest: number, monthlyVolume: number): number {
  return costPerRequest * monthlyVolume;
}
