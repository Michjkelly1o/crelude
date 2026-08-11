import OpenAI from 'openai';

import type { AIProvider, AIProviderCapabilities } from '../provider';
import type { AIStructuredRequest, AIStructuredResponse } from '../types';

/**
 * OpenAI provider — preserves the pre-abstraction behavior exactly. Uses
 * OpenAI's strict json_schema mode so the model is forced to emit valid
 * JSON on the wire (no schema-in-prompt fallback needed).
 *
 * Also reusable for OpenAI-compatible APIs that DO support json_schema
 * (currently only OpenAI itself). DeepSeek uses a separate provider class
 * because it supports only json_object mode + schema-in-prompt.
 */
export class OpenAIProvider implements AIProvider {
  public readonly id = 'openai' as const;
  public readonly modelId: string;
  public readonly capabilities: AIProviderCapabilities = {
    strictStructuredOutputs: true,
    defaultRetries: 1,
    // GPT-4o, GPT-4o-mini, GPT-5 family all publish 16K output caps;
    // older 4-turbo is 4K but isn't used here. Conservative ceiling for
    // the truncation-retry bump (audit § 1.5).
    maxTokensHardLimit: 16_384,
  };

  private readonly client: OpenAI;

  constructor(opts: { apiKey?: string; baseURL?: string; modelId: string }) {
    this.modelId = opts.modelId;
    this.client = new OpenAI({
      apiKey: opts.apiKey ?? process.env.OPENAI_API_KEY,
      baseURL: opts.baseURL,
    });
  }

  async callOnce(req: AIStructuredRequest): Promise<AIStructuredResponse> {
    // Reasoning-capable models (gpt-5 family + o-series o1/o3/o4) only
    // accept the DEFAULT temperature (1.0). Sending any other value
    // returns a 400 `unsupported_value`. They also require
    // `max_completion_tokens` instead of the older `max_tokens`. We
    // detect by model-id prefix and omit `temperature` entirely (lets
    // OpenAI use its default) — older models (gpt-4o, gpt-4o-mini,
    // gpt-4.1*) keep the caller's temperature.
    //
    // Pattern bound to KNOWN reasoning-model families. Add a new prefix
    // here when OpenAI ships a new reasoning family that rejects
    // temperature; e.g. a hypothetical `gpt-6` series would extend the
    // regex.
    const isReasoningModel = /^(gpt-5|o[134])/i.test(this.modelId);

    // `reasoning_effort` is reasoning-models-only. Sending it to gpt-4o
    // / gpt-4.1 returns a 400 `unknown_parameter`. We forward it only
    // when (a) the caller set it AND (b) the model accepts it.
    //
    // Per-tier behavior on OpenAI's side:
    //   minimal → near-no-reasoning, ~4o-mini speed, lower quality
    //   low     → light reasoning
    //   medium  → server-side default
    //   high    → deepest reasoning, highest latency + token spend
    //
    // `'minimal'` is gpt-5-specific. OpenAI's older o-series (o1/o3/o4)
    // rejects it with `unsupported_value`, so we gate it behind the
    // gpt-5 prefix to keep the surface uniform for the dev dropdown.
    const supportsMinimal = /^gpt-5/i.test(this.modelId);
    const effort = req.reasoningEffort;
    const sendReasoningEffort =
      effort != null &&
      isReasoningModel &&
      (effort !== 'minimal' || supportsMinimal);

    const r = await this.client.chat.completions.create(
      {
        model: this.modelId,
        // Omit temperature on reasoning models — they 400 on any value
        // other than the default 1.0, including the pipeline's 0.7 /
        // 0.4 / 0.35 (warmup, then lower for repair retries).
        ...(isReasoningModel ? {} : { temperature: req.temperature }),
        ...(sendReasoningEffort ? { reasoning_effort: effort } : {}),
        // OpenAI replaced `max_tokens` with `max_completion_tokens` for
        // reasoning-capable models. The newer param is also accepted by
        // gpt-4o / gpt-4o-mini / gpt-4.1 — one code path for every
        // current OpenAI model.
        max_completion_tokens: req.maxTokens,
        response_format: {
          type: 'json_schema',
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          json_schema: req.jsonSchema as any,
        },
        messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
      },
      // The OpenAI SDK accepts an AbortSignal here and propagates it to
      // the underlying `fetch`. Closing the in-flight connection is what
      // makes audit § 1.2's "tab close stops paid tokens" guarantee real.
      req.signal ? { signal: req.signal } : undefined,
    );
    const choice = r.choices[0];
    return {
      text: extractText(choice?.message) ?? '',
      truncated: choice?.finish_reason === 'length',
      usage: r.usage
        ? {
            promptTokens: r.usage.prompt_tokens ?? null,
            completionTokens: r.usage.completion_tokens ?? null,
            totalTokens: r.usage.total_tokens ?? null,
          }
        : null,
    };
  }
}

/**
 * Normalize the assistant `message.content` to a string. Chat Completions
 * usually returns a string, but some SDK versions surface an array of
 * `{ type: "text", text: "..." }` parts and refusal-only responses return
 * null. Same logic as the pre-existing `getAssistantTextContent` in
 * lib/openai.ts — duplicated here so the abstraction has no dependency
 * on the legacy module.
 */
function extractText(
  message: { content?: string | null | unknown[] } | null | undefined,
): string | null {
  if (!message) return null;
  const c = message.content;
  if (c == null || c === '') return null;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) {
    const joined = c
      .map((p) => {
        if (p && typeof p === 'object' && p !== null && 'text' in p) {
          return String((p as { text?: unknown }).text ?? '');
        }
        return '';
      })
      .join('');
    return joined.length > 0 ? joined : null;
  }
  return null;
}
