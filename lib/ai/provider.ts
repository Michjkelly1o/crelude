import type { AIStructuredRequest, AIStructuredResponse } from './types';

export type AIProviderId = 'openai' | 'deepseek' | 'anthropic';

export type AIProviderCapabilities = {
  /**
   * True when the provider supports OpenAI-style strict json_schema on the
   * wire (forced shape enforcement). Non-strict providers (DeepSeek JSON
   * mode, fallback paths) embed the schema in the prompt and rely on the
   * higher retry budget below to absorb the occasional shape miss.
   */
  strictStructuredOutputs: boolean;
  /**
   * Number of additional attempts (on top of the first call) that the retry
   * compensator should burn before giving up. Strict providers rarely need
   * more than 1; DeepSeek's measured ~95% reliability lines up with 4
   * extra attempts giving effective ~99.97% success.
   */
  defaultRetries: number;
  /**
   * Hard upper bound on `max_tokens` for any single call to this provider's
   * model (in tokens). Used by `generateStructured`'s truncation-retry
   * path (audit § 1.5) to bump `maxTokens` on the next attempt without
   * exceeding what the model can actually emit. Conservative defaults —
   * tighten via the per-provider declarations when a model's published
   * limit is well below the floor.
   */
  maxTokensHardLimit: number;
};

/**
 * One model behind one provider. Wraps a single round-trip; retries and
 * validation are handled at the factory level in `lib/ai/index.ts`, not
 * by the provider, so every provider stays small and replaceable.
 */
export interface AIProvider {
  readonly id: AIProviderId;
  readonly modelId: string;
  readonly capabilities: AIProviderCapabilities;
  callOnce(req: AIStructuredRequest): Promise<AIStructuredResponse>;
}
