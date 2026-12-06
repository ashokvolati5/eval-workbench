import { JUDGE_SYSTEM } from '../engine/judge';
import type { CompletionRequest, CompletionResult, Provider } from '../engine/provider';
import { CATEGORIES, SAMPLE_TICKETS, type Category } from './sample';

/**
 * Offline stand-in for the API so the app works with no key. Outputs, timings and
 * token counts are SYNTHETIC: the UI labels every run that uses this provider as
 * simulated. Deterministic, so the same inputs always give the same results.
 */

const TICKET_CATEGORY = new Map<string, Category>(SAMPLE_TICKETS.map((t) => [t.ticket, t.category]));

const REPLIES: Record<Category, string> = {
  billing: 'Sorry about the billing trouble, our team will review the charge and follow up with you.',
  bug: 'Thanks for reporting this, we have passed the details to our engineers to investigate.',
  feature_request: 'Thanks for the suggestion, we have shared it with our product team.',
  account_access: 'Sorry you are locked out, we will help you get back into your account.',
  cancellation: 'We can help with that, and we will walk you through the cancellation steps.',
  other: 'Thanks for reaching out, we will point you to the right person.',
};

interface Profile {
  skill: number;
  latencyMs: number;
  ttftMs: number;
  verbose: boolean;
}

function profileFor(model: string, fewShot: boolean): Profile {
  if (model.includes('opus')) return { skill: 0.97, latencyMs: 2200, ttftMs: 700, verbose: false };
  if (model.includes('sonnet')) return { skill: 0.94, latencyMs: 1300, ttftMs: 420, verbose: false };
  return fewShot
    ? { skill: 0.86, latencyMs: 700, ttftMs: 240, verbose: false }
    : { skill: 0.68, latencyMs: 640, ttftMs: 230, verbose: true };
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true },
    );
  });
}

const tokens = (s: string) => Math.ceil(s.length / 4);

export class SimulatedProvider implements Provider {
  /** Real milliseconds slept per simulated millisecond. */
  constructor(private readonly speed = 0.5) {}

  async complete(req: CompletionRequest): Promise<CompletionResult> {
    if (req.system === JUDGE_SYSTEM) return this.judge(req);

    const ticket = /Ticket:\s*(.+)\s*\n\s*\n?Format/.exec(req.prompt)?.[1]?.trim() ?? '';
    const truth = TICKET_CATEGORY.get(ticket) ?? 'other';
    const fewShot = req.prompt.includes('Example 1');
    const p = profileFor(req.model, fewShot);
    const seed = hash(`${req.model}|${fewShot}|${ticket}`);

    const correct = seed < p.skill;
    const wrong = CATEGORIES.filter((c) => c !== truth)[Math.floor(hash(`w|${ticket}|${req.model}`) * 5)];
    const category: Category = correct ? truth : wrong;
    const reply = p.verbose
      ? `${REPLIES[category]} Please let us know if there is anything else we can do to help you today.`
      : REPLIES[category];
    const text = `Category: ${category}\nReply: ${reply}`;

    const jitter = 0.75 + hash(`j|${ticket}|${req.model}`) * 0.5;
    const latencyMs = Math.round(p.latencyMs * jitter);
    const ttftMs = Math.round(p.ttftMs * jitter);

    await sleep(ttftMs * this.speed, req.signal);
    const chunks = text.match(/.{1,9}/gs) ?? [text];
    const gap = ((latencyMs - ttftMs) * this.speed) / chunks.length;
    for (const c of chunks) {
      req.onDelta?.(c);
      await sleep(gap, req.signal);
    }
    return { text, inputTokens: tokens(req.prompt), outputTokens: tokens(text), ttftMs, latencyMs };
  }

  private async judge(req: CompletionRequest): Promise<CompletionResult> {
    const ticket = /INPUT:\s*ticket:\s*(.+)/.exec(req.prompt)?.[1]?.trim() ?? '';
    const response = /RESPONSE:\s*([\s\S]*?)\s*Reply with only/.exec(req.prompt)?.[1] ?? '';
    const truth = TICKET_CATEGORY.get(ticket);
    const picked = /Category:\s*(\w+)/.exec(response)?.[1];
    const reply = /Reply:\s*(.+)/.exec(response)?.[1] ?? '';
    const sentences = reply.split(/[.!?]\s/).filter(Boolean).length;
    let score = picked === truth ? 5 : 3;
    if (sentences > 1) score -= 1;
    const reason =
      score >= 5
        ? 'Polite, single sentence, and it addresses the problem.'
        : picked !== truth
          ? 'The reply fits a different issue than the ticket describes.'
          : 'Accurate, but longer than one sentence.';
    const text = JSON.stringify({ score, reason });
    await sleep(120 * this.speed, req.signal);
    return { text, inputTokens: tokens(req.prompt), outputTokens: tokens(text), ttftMs: 60, latencyMs: 120 };
  }
}
