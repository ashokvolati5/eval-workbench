export interface TestCase {
  id: string;
  vars: Record<string, string>;
  /** Expected text for contains/exact scoring. */
  expected?: string;
  /** How `expected` is compared. Defaults to "contains". */
  match?: 'contains' | 'exact';
  /** Regular expression the output must match. Takes precedence over `expected`. */
  pattern?: string;
}

export interface Rubric {
  criteria: string[];
}

export interface Task {
  id: string;
  name: string;
  cases: TestCase[];
  rubric?: Rubric;
  judgeModel: string;
  /** Requests per month, for cost projection. */
  monthlyVolume: number;
  /** Minimum acceptable mean quality (1-5) used by the recommendation. */
  qualityFloor: number;
}

export interface Variant {
  id: string;
  label: string;
  model: string;
  system?: string;
  template: string;
  temperature: number;
  maxTokens: number;
}

export interface Cell {
  variantId: string;
  caseId: string;
  output: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  ttftMs: number;
  status: 'ok' | 'error';
  error?: string;
  passed?: boolean;
  judgeScore?: number;
  judgeReason?: string;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export interface Run {
  id: string;
  taskId: string;
  startedAt: number;
  variants: Variant[];
  cells: Cell[];
  judgeUsage: Usage;
}

export type ProviderId = 'anthropic' | 'groq';

export interface ModelPrice {
  label: string;
  provider: ProviderId;
  /** USD per million input tokens. */
  input: number;
  /** USD per million output tokens. */
  output: number;
}

export type PriceTable = Record<string, ModelPrice>;
