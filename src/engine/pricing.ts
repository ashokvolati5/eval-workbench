import type { PriceTable } from './types';

/** Date these defaults were checked against each provider's pricing page. */
export const PRICING_AS_OF = '2026-12-05';

/**
 * Default prices in USD per million tokens. Rates change: users can override
 * them in settings, and the UI shows PRICING_AS_OF next to them.
 * Anthropic: https://platform.claude.com/docs/en/about-claude/pricing
 * (Haiku 5.5 rate applies to prompts up to 100K tokens.)
 * Groq: https://groq.com/pricing (its catalog changes often, so verify model IDs).
 */
export const DEFAULT_PRICES: PriceTable = {
  'claude-haiku-5-5': { label: 'Claude Haiku 5.5', provider: 'anthropic', input: 0.1, output: 0.5 },
  'claude-sonnet-5-5': { label: 'Claude Sonnet 5.5', provider: 'anthropic', input: 2, output: 10 },
  'claude-opus-5-5': { label: 'Claude Opus 5.5', provider: 'anthropic', input: 4, output: 20 },
  'llama-3.1-8b-instant': { label: 'Llama 3.1 8B Instant', provider: 'groq', input: 0.05, output: 0.08 },
  'llama-3.3-70b-versatile': { label: 'Llama 3.3 70B', provider: 'groq', input: 0.59, output: 0.79 },
  'openai/gpt-oss-20b': { label: 'GPT-OSS 20B', provider: 'groq', input: 0.075, output: 0.3 },
  'openai/gpt-oss-120b': { label: 'GPT-OSS 120B', provider: 'groq', input: 0.15, output: 0.6 },
};
