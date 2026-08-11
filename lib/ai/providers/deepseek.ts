import OpenAI from 'openai';

import { injectSchemaIntoMessages } from '../prompt-utils';
import type { AIProvider, AIProviderCapabilities } from '../provider';
import type { AIStructuredRequest, AIStructuredResponse } from '../types';

/**
 * DeepSeek V4 provider — OpenAI-compatible API at https://api.deepseek.com.
 * DeepSeek does NOT support OpenAI's strict json_schema mode; it has a
 * weaker `json_object` mode that requires the schema to be embedded in
 * the prompt.
 *
 * Net cost: roughly 5% of calls produce JSON that doesn't match the
 * schema, requiring one extra round-trip. The retry compensator in
 * lib/ai/index.ts absorbs this; the published per-1000-gen pricing in
 * docs/Codebase-Audit-2026-06.md § 2.7 already factors in those retries.
 *
 * Routing: pick this provider explicitly via env (AI_PROVIDER=deepseek
 * or AI_PROVIDER_<CALL_SITE>=deepseek/<model>). The default factory still
 * lands on OpenAI to preserve pre-abstraction behavior.
 */
export class DeepSeekProvider implements AIProvider {
  public readonly id = 'deepseek' as const;
  public readonly modelId: string;
  public readonly capabilities: AIProviderCapabilities = {
    strictStructuredOutputs: false,
    // Was 4 (5 total attempts) — gave DeepSeek's json_object mode plenty
    // of room to recover from schema misses but quadrupled the worst-case
    // wall time on a single user request. 2 retries (3 total attempts)
    // keep the practical first-try success rate near-strict while capping
    // a single failed Step B at ~3x its base latency instead of ~5x.
    defaultRetries: 2,
    // DeepSeek's chat models publish an 8K output cap (deepseek-v4-flash,
    // deepseek-v4-pro). The truncation-retry bump (audit § 1.5) clamps
    // here so a sustained "produce shorter version" loop can't ask for
    // more than the model can return.
    maxTokensHardLimit: 8_192,
  };

  private readonly client: OpenAI;

  constructor(opts: { apiKey?: string; baseURL?: string; modelId: string }) {
    this.modelId = opts.modelId;
    const apiKey = opts.apiKey ?? process.env.DEEPSEEK_API_KEY;
    const baseURL =
      opts.baseURL ?? process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com';
    this.client = new OpenAI({ apiKey, baseURL });
  }

  async callOnce(req: AIStructuredRequest): Promise<AIStructuredResponse> {
    const messagesWithSchema = injectSchemaIntoMessages(req.messages, req.jsonSchema);
    const r = await this.client.chat.completions.create(
      {
        model: this.modelId,
        temperature: req.temperature,
        max_tokens: req.maxTokens,
        response_format: { type: 'json_object' },
        messages: messagesWithSchema.map((m) => ({ role: m.role, content: m.content })),
      },
      // DeepSeek uses the OpenAI SDK as transport (OpenAI-compatible API),
      // so the same `{ signal }` request option closes the in-flight
      // connection on abort. See audit § 1.2.
      req.signal ? { signal: req.signal } : undefined,
    );
    const choice = r.choices[0];
    return {
      text: extractText(choice?.message) ?? '',
      truncated: choice?.finish_reason === 'length',
      // DeepSeek's API mirrors OpenAI's `usage` shape. `prompt_cache_hit_tokens`
      // is reported as part of `prompt_tokens` already, so the totals here are
      // the right input for a billing query — to compute the cache-hit discount,
      // query the raw usage row in Supabase against the published DeepSeek
      // pricing table.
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
