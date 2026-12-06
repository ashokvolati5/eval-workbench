import Anthropic from '@anthropic-ai/sdk';

export interface CompletionRequest {
  model: string;
  system?: string;
  prompt: string;
  temperature?: number;
  maxTokens: number;
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
}

export interface CompletionResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  /** Milliseconds from request start to first streamed token. */
  ttftMs: number;
  /** Milliseconds from request start to last token. */
  latencyMs: number;
}

/** Provider boundary. Add OpenAI, Gemini or local models by implementing this. */
export interface Provider {
  complete(req: CompletionRequest): Promise<CompletionResult>;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ProviderError';
  }

  /** Rate limits, overload and server errors are worth retrying. */
  get retryable(): boolean {
    return this.status === undefined || this.status === 429 || this.status === 529 || this.status >= 500;
  }
}

/**
 * Calls the Anthropic API straight from the browser with the visitor's own key.
 * The SDK requires an explicit opt-in for browser use because keys are visible
 * to the page. That is the intended trade-off here: the key never leaves the
 * user's device except to api.anthropic.com.
 */
export class AnthropicProvider implements Provider {
  private readonly client: Anthropic;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 0 });
  }

  async complete(req: CompletionRequest): Promise<CompletionResult> {
    const start = performance.now();
    let ttftMs = 0;
    let text = '';
    try {
      const stream = this.client.messages.stream(
        {
          model: req.model,
          max_tokens: req.maxTokens,
          ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
          ...(req.system ? { system: req.system } : {}),
          messages: [{ role: 'user', content: req.prompt }],
        },
        { signal: req.signal },
      );
      stream.on('text', (delta) => {
        if (ttftMs === 0) ttftMs = performance.now() - start;
        text += delta;
        req.onDelta?.(delta);
      });
      const final = await stream.finalMessage();
      return {
        text,
        inputTokens: final.usage.input_tokens,
        outputTokens: final.usage.output_tokens,
        ttftMs,
        latencyMs: performance.now() - start,
      };
    } catch (err) {
      if (err instanceof Anthropic.APIError) throw new ProviderError(err.message, err.status);
      throw err;
    }
  }
}
