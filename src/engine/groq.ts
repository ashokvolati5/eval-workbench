import { ProviderError, type CompletionRequest, type CompletionResult, type Provider } from './provider';

const URL = 'https://api.groq.com/openai/v1/chat/completions';

/** gpt-oss models spend output tokens on hidden reasoning, so give them headroom. */
const isReasoning = (model: string) => model.startsWith('openai/gpt-oss');
const REASONING_HEADROOM = 512;

interface Chunk {
  choices?: { delta?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  x_groq?: { usage?: { prompt_tokens?: number; completion_tokens?: number } };
}

/**
 * Groq's API is OpenAI-compatible. Called straight from the browser with the
 * visitor's own key, using fetch and server-sent events (no SDK, so no bundle cost).
 */
export class GroqProvider implements Provider {
  constructor(private readonly apiKey: string) {}

  async complete(req: CompletionRequest): Promise<CompletionResult> {
    const start = performance.now();
    let ttftMs = 0;
    let text = '';
    let inputTokens = 0;
    let outputTokens = 0;

    let res: Response;
    try {
      res = await fetch(URL, {
        method: 'POST',
        signal: req.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          model: req.model,
          stream: true,
          stream_options: { include_usage: true },
          max_completion_tokens: req.maxTokens + (isReasoning(req.model) ? REASONING_HEADROOM : 0),
          ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
          ...(isReasoning(req.model) ? { reasoning_effort: 'low' } : {}),
          messages: [...(req.system ? [{ role: 'system', content: req.system }] : []), { role: 'user', content: req.prompt }],
        }),
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      // Status 0 means "not retryable": a blocked or offline request will not fix itself.
      throw new ProviderError('Could not reach api.groq.com. Check your connection, or the browser may be blocking the request.', 0);
    }

    if (!res.ok || !res.body) {
      let message = `Groq returned ${res.status}`;
      try {
        const body = (await res.json()) as { error?: { message?: string } };
        if (body.error?.message) message = body.error.message;
      } catch {
        /* keep the status message */
      }
      throw new ProviderError(message, res.status);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        let chunk: Chunk;
        try {
          chunk = JSON.parse(data) as Chunk;
        } catch {
          continue;
        }
        const delta = chunk.choices?.[0]?.delta?.content;
        if (delta) {
          if (ttftMs === 0) ttftMs = performance.now() - start;
          text += delta;
          req.onDelta?.(delta);
        }
        const usage = chunk.usage ?? chunk.x_groq?.usage;
        if (usage) {
          inputTokens = usage.prompt_tokens ?? inputTokens;
          outputTokens = usage.completion_tokens ?? outputTokens;
        }
      }
    }
    return { text, inputTokens, outputTokens, ttftMs, latencyMs: performance.now() - start };
  }
}
