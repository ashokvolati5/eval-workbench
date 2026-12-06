import type { TestCase, Variant } from '../engine/types';

export const CATEGORIES = ['billing', 'bug', 'feature_request', 'account_access', 'cancellation', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

/** Synthetic support tickets written for this demo. No real customer data. CC0. */
export const SAMPLE_TICKETS: { ticket: string; category: Category }[] = [
  { ticket: 'I was charged twice for my subscription this month.', category: 'billing' },
  { ticket: 'Can you send an invoice for last quarter? The amount looks wrong to me.', category: 'billing' },
  { ticket: 'The app crashes every time I open the export screen.', category: 'bug' },
  { ticket: 'Dark mode turns all my text invisible on the settings page.', category: 'bug' },
  { ticket: 'It would be great if reports could be scheduled to send automatically.', category: 'feature_request' },
  { ticket: 'Please add support for importing from Excel files.', category: 'feature_request' },
  { ticket: "I can't log in and the password reset email never arrives.", category: 'account_access' },
  { ticket: 'My account got locked after too many attempts. Please help.', category: 'account_access' },
  { ticket: 'I want to cancel my plan before the next renewal.', category: 'cancellation' },
  { ticket: 'How do I close my account and delete my data?', category: 'cancellation' },
  { ticket: 'Do you have an office in Berlin?', category: 'other' },
  { ticket: 'Who should I contact about a press inquiry?', category: 'other' },
];

export const sampleCases = (): TestCase[] =>
  SAMPLE_TICKETS.map((t, i) => ({
    id: `case-${i + 1}`,
    vars: { ticket: t.ticket },
    pattern: `category:\\s*${t.category}\\b`,
  }));

const FORMAT = `Format your answer exactly like this:
Category: <billing | bug | feature_request | account_access | cancellation | other>
Reply: <one friendly sentence to the customer>`;

const TERSE = `Classify this support ticket and write a reply.

Ticket: {{ticket}}

${FORMAT}`;

const FEWSHOT = `You triage customer support tickets. Pick exactly one category and write one polite sentence that addresses the customer's actual problem without promising anything you cannot know.

Example 1
Ticket: I never got the receipt for my payment.
Category: billing
Reply: Sorry about the missing receipt, our billing team will look into your payment and follow up.

Example 2
Ticket: The mobile app freezes when I tap Save.
Category: bug
Reply: Thanks for flagging the freezing on Save, we have passed the details to our engineers.

Example 3
Ticket: Could you add a dark theme to the dashboard?
Category: feature_request
Reply: Thanks for the suggestion, we have shared your dark theme request with our product team.

Now the real ticket.
Ticket: {{ticket}}

${FORMAT}`;

export const anthropicVariants = (): Variant[] => [
  { id: 'v1', label: 'Haiku, terse prompt', model: 'claude-haiku-5-5', template: TERSE, temperature: 0, maxTokens: 120 },
  { id: 'v2', label: 'Haiku, few-shot', model: 'claude-haiku-5-5', template: FEWSHOT, temperature: 0, maxTokens: 120 },
  { id: 'v3', label: 'Sonnet, few-shot', model: 'claude-sonnet-5-5', template: FEWSHOT, temperature: 0, maxTokens: 120 },
  { id: 'v4', label: 'Opus, few-shot', model: 'claude-opus-5-5', template: FEWSHOT, temperature: 0, maxTokens: 120 },
];

export const SAMPLE_RUBRIC = [
  "The reply is one polite sentence that addresses the customer's actual problem.",
  'The reply does not promise outcomes the company cannot know.',
].join('\n');

/** Same experiment on Groq-hosted open models. maxTokens is padded for reasoning models inside the provider. */
export const groqVariants = (): Variant[] => [
  { id: 'v1', label: 'GPT-OSS 20B, terse prompt', model: 'openai/gpt-oss-20b', template: TERSE, temperature: 0, maxTokens: 120 },
  { id: 'v2', label: 'GPT-OSS 20B, few-shot', model: 'openai/gpt-oss-20b', template: FEWSHOT, temperature: 0, maxTokens: 120 },
  { id: 'v3', label: 'GPT-OSS 120B, few-shot', model: 'openai/gpt-oss-120b', template: FEWSHOT, temperature: 0, maxTokens: 120 },
  { id: 'v4', label: 'Llama 3.1 8B, few-shot', model: 'llama-3.1-8b-instant', template: FEWSHOT, temperature: 0, maxTokens: 120 },
];

export const sampleVariants = anthropicVariants;
