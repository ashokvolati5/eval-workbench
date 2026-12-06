import type { PriceTable } from './types';

/** Date these defaults were checked against Anthropic's pricing page. */
export const PRICING_AS_OF = '2026-12-05';

/**
 * Default prices in USD per million tokens. Rates change: users can override
 * them in settings, and the UI shows PRICING_AS_OF next to them.
 * Source: https://platform.claude.com/docs/en/about-claude/pricing
 * (Haiku 5.5 rate applies to prompts up to 100K tokens.)
 */
export const DEFAULT_PRICES: PriceTable = {
  'claude-haiku-5-5': { label: 'Claude Haiku 5.5', input: 0.1, output: 0.5 },
  'claude-sonnet-5-5': { label: 'Claude Sonnet 5.5', input: 2, output: 10 },
  'claude-opus-5-5': { label: 'Claude Opus 5.5', input: 4, output: 20 },
};
