/**
 * Shared types for the AI provider abstraction (lib/ai/*).
 *
 * Contract is intentionally minimal: every call site sends a list of
 * messages + an OpenAI-style JSON Schema, and gets back a single block
 * of text (the model's structured response, ready for JSON.parse +
 * application-level validation).
 *
 * Provider-specific concerns (DeepSeek's JSON mode with schema in prompt,
 * Anthropic's tool-use forcing) are hidden inside the concrete provider
 * implementations in lib/ai/providers/*.
 */

export type AIMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

/**
 * Mirrors OpenAI's `response_format.json_schema` payload so every call site
 * can keep its existing schema constant (`PIPELINE_STEP_A_JSON_SCHEMA`,
 * `N8N_WRAPPER_JSON_SCHEMA`, etc.) without any reshaping.
 */
export type AIJsonSchema = {
  name: string;
  strict: true;
  schema: object;
};

export type AIStructuredRequest = {
  /** Stable identifier so the factory can route per-call-site overrides. */
  callSite: AICallSiteId;
  messages: AIMessage[];
  jsonSchema: AIJsonSchema;
  temperature: number;
  maxTokens: number;
  /**
   * Optional cancellation signal forwarded to the underlying SDK call. The
   * OpenAI, DeepSeek (OpenAI-compat), and Anthropic SDKs each accept an
   * `AbortSignal` directly. Aborting closes the in-flight HTTP connection
   * so paid tokens stop accruing the moment the user closes the tab.
   * See audit § 1.2 for the client-disconnect contract.
   */
  signal?: AbortSignal;
  /**
   * Dev-only request-level model override. When set, `generateStructured`
   * builds a fresh provider with this `modelId` instead of the one
   * resolved from env vars at server boot. Use the existing per-call-site
   * env vars (`AI_PROVIDER_<CALL_SITE>`) for ALL non-dev use cases — this
   * field is intended for the dev model-comparison dropdown in
   * PromptInput, and routes MUST guard it behind a
   * `process.env.NODE_ENV === 'development'` check before forwarding.
   *
   * Format: bare model id (e.g. `'gpt-5-mini'`), OR `<provider>/<model>`
   * (e.g. `'openai/gpt-5-mini'`). When the provider is omitted, the
   * env-resolved provider is used.
   */
  modelOverride?: string;
  /**
   * Reasoning effort knob — ONLY meaningful for OpenAI reasoning-class
   * models (gpt-5 family + o1/o3/o4). Non-reasoning models silently
   * ignore it. OpenAI's server-side default is `'medium'`; `'minimal'`
   * is the near-no-reasoning fast path that gets close to a non-
   * reasoning model's latency at the cost of solution quality.
   *
   * When omitted, the provider sends nothing → OpenAI defaults to
   * `'medium'`. Lower values cut latency substantially; higher values
   * let the model "think longer" for hard tasks (deep refactors,
   * dense schemas) at the cost of more reasoning tokens.
   */
  reasoningEffort?: AIReasoningEffort;
};

/**
 * Discrete tiers OpenAI accepts on `reasoning_effort`. `'minimal'` is
 * gpt-5-specific (introduced for gpt-5 series — older o-series accepts
 * only low/medium/high). The provider sends the value as-is; OpenAI
 * 400s on unknown values, so the union is the wire contract.
 */
export type AIReasoningEffort = 'minimal' | 'low' | 'medium' | 'high';

/**
 * Token counts from the provider's response. Used by the usage-log writer
 * in lib/ai/usage-log.ts to track spend per provider/model/call site.
 * `null` fields mean the provider didn't return that count (rare, but the
 * SDK occasionally omits one or both on errored responses).
 */
export type AITokenUsage = {
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
};

export type AIStructuredResponse = {
  /** Raw assistant text — caller (or `generateStructured`) parses + validates. */
  text: string;
  /** True when the model stopped on max_tokens (OpenAI: `finish_reason === 'length'`). */
  truncated: boolean;
  /** Token counts; null if the provider didn't return them on this call. */
  usage: AITokenUsage | null;
};

/**
 * Stable identifiers for every AI-using call site. Adding a new feature that
 * calls AI? Add a new entry here, then optionally wire a per-call-site env
 * override in lib/ai/index.ts (see resolveProvider).
 */
export type AICallSiteId =
  | 'pipeline_step_a'
  | 'pipeline_stack_recommend'
  | 'pipeline_step_b'
  | 'pipeline_step_c'
  | 'db_schema'
  | 'n8n_parent'
  | 'n8n_sub_workflow'
  | 'architecture_decisions'
  | 'ai_prompt_pack';

export const ALL_AI_CALL_SITES: readonly AICallSiteId[] = [
  'pipeline_step_a',
  'pipeline_stack_recommend',
  'pipeline_step_b',
  'pipeline_step_c',
  'db_schema',
  'n8n_parent',
  'n8n_sub_workflow',
  'architecture_decisions',
  'ai_prompt_pack',
] as const;
