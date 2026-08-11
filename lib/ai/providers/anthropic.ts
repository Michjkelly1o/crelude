import type { AIProvider, AIProviderCapabilities } from '../provider';
import type { AIStructuredRequest, AIStructuredResponse } from '../types';

/**
 * Anthropic Claude provider — uses tool-use forcing to extract a single
 * JSON object. The model is told it MUST call the `emit_response` tool
 * exactly once with arguments matching the JSON Schema; Anthropic enforces
 * the shape on the wire, similar to OpenAI's strict json_schema mode.
 *
 * The Anthropic SDK is loaded lazily so this file compiles even when
 * `@anthropic-ai/sdk` is not installed. To activate Claude routing:
 *
 *   1. npm install @anthropic-ai/sdk
 *   2. Set ANTHROPIC_API_KEY in env
 *   3. Set AI_PROVIDER=anthropic + AI_MODEL=claude-sonnet-4-6
 *      (or per-call-site override: AI_PROVIDER_PIPELINE_STEP_A=anthropic/claude-sonnet-4-6)
 *
 * Zero code changes required to swap — this is the "Claude on Step A only"
 * A/B test pattern documented in docs/Codebase-Audit-2026-06.md § 3.4.
 */
export class AnthropicProvider implements AIProvider {
  public readonly id = 'anthropic' as const;
  public readonly modelId: string;
  public readonly capabilities: AIProviderCapabilities = {
    strictStructuredOutputs: true,
    defaultRetries: 2,
    // Claude 4.X family (Opus 4.8, Sonnet 4.6, Haiku 4.5) publishes 8K
    // output caps for standard requests; the extended-thinking models
    // can emit more but we don't use those for the structured pipeline.
    // Conservative ceiling for the truncation-retry bump (audit § 1.5).
    maxTokensHardLimit: 8_192,
  };

  private readonly apiKey: string | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private client: any | null = null;

  constructor(opts: { apiKey?: string; modelId: string }) {
    this.modelId = opts.modelId;
    this.apiKey = opts.apiKey ?? process.env.ANTHROPIC_API_KEY;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private loadClient(): any {
    if (this.client) return this.client;
    let Anthropic;
    try {
      // The Anthropic SDK is an OPTIONAL peer dep — most users run on
      // OpenAI or DeepSeek and never install `@anthropic-ai/sdk`. A bare
      // `require('@anthropic-ai/sdk')` is statically scanned by Turbopack
      // and Webpack, surfacing a "Module not found" warning in `npm run
      // dev` even though the runtime path is correctly guarded by this
      // try/catch. Hiding the specifier behind a runtime-built string
      // keeps the static scanners blind to it. The eval pattern is the
      // standard one for optional native deps (see e.g. `bufferutil` in
      // `ws`). When the SDK IS installed everything still works because
      // Node's `require` resolves the same way at runtime either way.
      const specifier = '@anthropic-ai/sdk';
       
      const mod = eval('require')(specifier);
      Anthropic = mod?.default ?? mod;
    } catch (err) {
      throw new Error(
        '[ai] Anthropic provider selected but @anthropic-ai/sdk is not installed. Run: npm install @anthropic-ai/sdk',
        { cause: err as Error },
      );
    }
    this.client = new Anthropic({ apiKey: this.apiKey });
    return this.client;
  }

  async callOnce(req: AIStructuredRequest): Promise<AIStructuredResponse> {
    const client = this.loadClient();

    // Anthropic's API takes `system` as a top-level field, not as a message.
    const systemMessages = req.messages.filter((m) => m.role === 'system');
    const turnMessages = req.messages.filter((m) => m.role !== 'system');
    const system = systemMessages.map((m) => m.content).join('\n\n');

    const r = await client.messages.create(
      {
        model: this.modelId,
        max_tokens: req.maxTokens,
        temperature: req.temperature,
        system,
        messages: turnMessages.map((m) => ({ role: m.role, content: m.content })),
        tools: [
          {
            name: 'emit_response',
            description: 'Emit the final structured response. Call this tool exactly once.',
            input_schema: req.jsonSchema.schema,
          },
        ],
        tool_choice: { type: 'tool', name: 'emit_response' },
      },
      // Anthropic SDK accepts an AbortSignal as the second-arg request
      // option just like OpenAI. Closes the in-flight HTTP connection.
      // See audit § 1.2.
      req.signal ? { signal: req.signal } : undefined,
    );

    // The forced tool call lives in `content` as a `tool_use` block.
    const toolUse = r.content.find(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (block: any) => block.type === 'tool_use' && block.name === 'emit_response',
    );

    // Anthropic's usage shape is { input_tokens, output_tokens } — map to
    // the abstraction's normalized AITokenUsage. `total_tokens` is derived
    // (Anthropic doesn't report it explicitly).
    const usage = r.usage
      ? {
          promptTokens: r.usage.input_tokens ?? null,
          completionTokens: r.usage.output_tokens ?? null,
          totalTokens:
            r.usage.input_tokens != null && r.usage.output_tokens != null
              ? r.usage.input_tokens + r.usage.output_tokens
              : null,
        }
      : null;

    if (toolUse) {
      return {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        text: JSON.stringify((toolUse as any).input),
        truncated: r.stop_reason === 'max_tokens',
        usage,
      };
    }

    // Fall back to text if the model ignored the forced tool call. The
    // retry compensator will re-prompt with a repair message; if Claude
    // is misbehaving this surfaces it instead of silently truncating.
    const text = r.content
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .filter((block: any) => block.type === 'text')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .map((block: any) => block.text)
      .join('');
    return { text, truncated: r.stop_reason === 'max_tokens', usage };
  }
}
