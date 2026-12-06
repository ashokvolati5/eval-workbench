import { afterEach, describe, expect, it, vi } from 'vitest';
import { GroqProvider } from './groq';

const sse = (lines: string[]) =>
  new Response(
    new ReadableStream({
      start(c) {
        const enc = new TextEncoder();
        for (const l of lines) c.enqueue(enc.encode(l));
        c.close();
      },
    }),
    { status: 200 },
  );

afterEach(() => vi.unstubAllGlobals());

describe('GroqProvider', () => {
  it('streams text, reads usage and adds reasoning headroom for gpt-oss', async () => {
    let body: Record<string, unknown> = {};
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => {
      body = JSON.parse(init.body as string);
      return sse([
        'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n',
        'data: {"choices":[{"delta":{"con', // chunk split mid-line
        'tent":"lo"}}]}\n\ndata: {"choices":[],"x_groq":{"usage":{"prompt_tokens":11,"completion_tokens":7}}}\n\ndata: [DONE]\n\n',
      ]);
    });
    const seen: string[] = [];
    const out = await new GroqProvider('gsk_test').complete({ model: 'openai/gpt-oss-20b', prompt: 'hi', maxTokens: 100, onDelta: (t) => seen.push(t) });
    expect(out.text).toBe('Hello');
    expect(seen).toEqual(['Hel', 'lo']);
    expect(out).toMatchObject({ inputTokens: 11, outputTokens: 7 });
    expect(body.max_completion_tokens).toBe(612);
    expect(body.reasoning_effort).toBe('low');
  });

  it('does not pad non-reasoning models', async () => {
    let body: Record<string, unknown> = {};
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => {
      body = JSON.parse(init.body as string);
      return sse(['data: [DONE]\n\n']);
    });
    await new GroqProvider('k').complete({ model: 'llama-3.1-8b-instant', prompt: 'hi', maxTokens: 100 });
    expect(body.max_completion_tokens).toBe(100);
    expect(body.reasoning_effort).toBeUndefined();
  });

  it('reports API errors with status, and blocked requests as non-retryable', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { message: 'Invalid API Key' } }), { status: 401 }));
    await expect(new GroqProvider('bad').complete({ model: 'm', prompt: 'x', maxTokens: 5 })).rejects.toMatchObject({ message: 'Invalid API Key', status: 401, retryable: false });

    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(new GroqProvider('k').complete({ model: 'm', prompt: 'x', maxTokens: 5 })).rejects.toMatchObject({ retryable: false });
  });
});
