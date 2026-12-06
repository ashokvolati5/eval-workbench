import Anthropic from '@anthropic-ai/sdk';
import { ProviderError, type CompletionRequest, type CompletionResult, type Provider } from './provider';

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
