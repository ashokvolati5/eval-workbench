import { costUSD, mean, monthlyCost, percentile } from './stats';
import type { Cell, PriceTable, Run, Task } from './types';

export interface VariantSummary {
  variantId: string;
  label: string;
  model: string;
  /** Mean quality, 1-5. NaN when nothing could be scored. */
  quality: number;
  /** Share of scored cells with a score of 4 or higher. */
  passRate: number;
  latencyP50: number;
  latencyP95: number;
  ttftP50: number;
  meanInputTokens: number;
  meanOutputTokens: number;
  costPerRequest: number;
  costPer1k: number;
  monthlyCost: number;
  okCells: number;
  errorCells: number;
}

/** One comparable 1-5 number per cell: deterministic pass maps to 5/1, judge score is used as-is. */
export function cellScore(cell: Cell): number | undefined {
  const parts: number[] = [];
  if (cell.passed !== undefined) parts.push(cell.passed ? 5 : 1);
  if (cell.judgeScore !== undefined) parts.push(cell.judgeScore);
  return parts.length ? mean(parts) : undefined;
}

export function summarizeRun(run: Run, task: Pick<Task, 'monthlyVolume'>, prices: PriceTable): VariantSummary[] {
  return run.variants.map((v) => {
    const cells = run.cells.filter((c) => c.variantId === v.id);
    const ok = cells.filter((c) => c.status === 'ok');
    const scores = ok.map(cellScore).filter((s): s is number => s !== undefined);
    const price = prices[v.model] ?? { label: v.model, input: 0, output: 0 };
    const perRequest = mean(ok.map((c) => costUSD({ inputTokens: c.inputTokens, outputTokens: c.outputTokens }, price)));
    return {
      variantId: v.id,
      label: v.label,
      model: v.model,
      quality: mean(scores),
      passRate: scores.length ? scores.filter((s) => s >= 4).length / scores.length : NaN,
      latencyP50: percentile(ok.map((c) => c.latencyMs), 50),
      latencyP95: percentile(ok.map((c) => c.latencyMs), 95),
      ttftP50: percentile(ok.map((c) => c.ttftMs), 50),
      meanInputTokens: mean(ok.map((c) => c.inputTokens)),
      meanOutputTokens: mean(ok.map((c) => c.outputTokens)),
      costPerRequest: perRequest,
      costPer1k: perRequest * 1000,
      monthlyCost: monthlyCost(perRequest, task.monthlyVolume),
      okCells: ok.length,
      errorCells: cells.length - ok.length,
    };
  });
}

export interface Point {
  id: string;
  quality: number;
  cost: number;
}

/** Ids of points not beaten on both quality (higher) and cost (lower) by any other point. */
export function paretoFrontier(points: Point[]): string[] {
  return points
    .filter((p) => !Number.isNaN(p.quality) && !Number.isNaN(p.cost))
    .filter(
      (p) =>
        !points.some(
          (q) =>
            q !== p &&
            q.quality >= p.quality &&
            q.cost <= p.cost &&
            (q.quality > p.quality || q.cost < p.cost),
        ),
    )
    .map((p) => p.id);
}

export interface Recommendation {
  variantId: string | null;
  metFloor: boolean;
  reason: string;
}

/**
 * Cheapest variant whose mean quality meets the floor; ties break on lower p95
 * latency. If none meets the floor, recommend the highest quality and say so.
 */
export function recommend(summaries: VariantSummary[], floor: number): Recommendation {
  const usable = summaries.filter((s) => !Number.isNaN(s.quality) && !Number.isNaN(s.costPerRequest));
  if (usable.length === 0) return { variantId: null, metFloor: false, reason: 'No variant produced a scored result.' };

  const passing = usable.filter((s) => s.quality >= floor);
  if (passing.length > 0) {
    const best = [...passing].sort(
      (a, b) => a.costPerRequest - b.costPerRequest || a.latencyP95 - b.latencyP95,
    )[0];
    return {
      variantId: best.variantId,
      metFloor: true,
      reason: `${best.label} is the cheapest option that scores ${best.quality.toFixed(1)} against a floor of ${floor.toFixed(1)}.`,
    };
  }
  const top = [...usable].sort((a, b) => b.quality - a.quality || a.costPerRequest - b.costPerRequest)[0];
  return {
    variantId: top.variantId,
    metFloor: false,
    reason: `No variant reached the floor of ${floor.toFixed(1)}. ${top.label} scored highest at ${top.quality.toFixed(1)}.`,
  };
}
