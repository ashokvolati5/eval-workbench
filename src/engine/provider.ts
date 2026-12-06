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

/**
 * Provider boundary. Add OpenAI, Gemini or local models by implementing this.
 * The Anthropic implementation lives in ./anthropic so the SDK is only loaded
 * for live runs, keeping the initial bundle small.
 */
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
