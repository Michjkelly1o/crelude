/**
 * Test Harness — model pricing table + cost estimator.
 *
 * Used by the dev test harness to attach an approximate USD cost to
 * every captured run (alongside the existing token counts). Prices
 * are stored as USD per 1M tokens for input and output separately,
 * mirroring how every major provider publishes them.
 *
 * **Calibration warnings worth knowing:**
 *
 *   1. **Estimates, not invoices.** Provider pricing changes; some
 *      tiers (gpt-5 family) shift mid-year as the line is refined.
 *      Treat costs in the harness as "directionally correct" — fine
 *      for "did I just spend $5 testing?" but NOT a substitute for
 *      reading the actual Stripe / OpenAI invoice.
 *   2. **Reasoning tokens.** OpenAI's reasoning-class models (gpt-5
 *      family + o-series) bill "thinking" tokens as OUTPUT tokens.
 *      `completionTokens` from `usage` already includes them — no
 *      multiplier needed here.
 *   3. **Cached inputs.** Some providers discount cached prompt
 *      tokens (e.g. OpenAI's prompt caching). We don't track cached
 *      vs fresh separately; the estimate uses the standard rate.
 *      Real spend on heavy-cache pipelines is lower than this shows.
 *   4. **Unknown models → null.** When a model is set via env default
 *      and doesn't match the table (or when the override uses an id
 *      we haven't priced), `estimateCostUsd` returns `null`. The
 *      harness UI shows "—" for these so you know the cost is
 *      *missing*, not zero.
 *
 * Updating the table: keep entries keyed by `<provider>/<model>`. Add
 * a bare-id alias (just the model id without the provider prefix) if
 * you expect the env default config to surface the model that way.
 * The `bareIdLookup` fallback handles both shapes.
 */

import type { AITokenUsage } from '@/lib/ai/types';

type ModelPrice = {
  inputPerMillion: number; // USD per 1M prompt tokens
  outputPerMillion: number; // USD per 1M completion tokens (incl. reasoning)
};

/**
 * Per-model prices in USD per 1M tokens. Sourced from public provider
 * pricing pages as of the date this file was last touched. Re-verify
 * before quoting in any cost report — see calibration warnings above.
 */
const MODEL_PRICES: Record<string, ModelPrice> = {
  // ─── OpenAI ────────────────────────────────────────────────────────
  // gpt-4o-mini: long-stable cheap tier
  'openai/gpt-4o-mini': { inputPerMillion: 0.15, outputPerMillion: 0.6 },

  // gpt-4.1-mini: better quality than 4o-mini, similar speed
  'openai/gpt-4.1-mini': { inputPerMillion: 0.4, outputPerMillion: 1.6 },

  // gpt-5 family — reasoning models, prices reflect launch pricing
  'openai/gpt-5-mini': { inputPerMillion: 0.25, outputPerMillion: 2.0 },
  'openai/gpt-5.4-mini': { inputPerMillion: 1.1, outputPerMillion: 4.4 },
  'openai/gpt-5-nano': { inputPerMillion: 0.05, outputPerMillion: 0.4 },
  'openai/gpt-5.4-nano': { inputPerMillion: 0.1, outputPerMillion: 0.8 },
  'openai/gpt-5': { inputPerMillion: 1.25, outputPerMillion: 10.0 },

  // ─── DeepSeek ──────────────────────────────────────────────────────
  // deepseek-v4-flash: cheap but slow on this workload (heavy retries)
  'deepseek/deepseek-v4-flash': { inputPerMillion: 0.07, outputPerMillion: 0.27 },
};

/**
 * Find a price entry by full id first, then by bare model id (strip
 * the `<provider>/` prefix). This lets env defaults that surface as
 * either `'openai/gpt-4o-mini'` or just `'gpt-4o-mini'` resolve to
 * the same row.
 */
function lookupPrice(model: string): ModelPrice | null {
  if (MODEL_PRICES[model]) return MODEL_PRICES[model];
  // Bare id fallback — match the suffix after the last `/`.
  const slash = model.lastIndexOf('/');
  if (slash >= 0) {
    // The full id didn't match, but maybe a different provider key
    // happens to use the same bare id. Walk the table once.
    const bareId = model.slice(slash + 1);
    for (const [key, price] of Object.entries(MODEL_PRICES)) {
      if (key.endsWith(`/${bareId}`)) return price;
    }
  } else {
    // Model has no provider prefix — try to find any priced entry
    // whose bare id matches.
    for (const [key, price] of Object.entries(MODEL_PRICES)) {
      if (key.endsWith(`/${model}`)) return price;
    }
  }
  return null;
}

/**
 * Estimate the cost in USD for a captured run.
 *
 * Returns `null` when:
 *   - Model isn't priced (unknown id or null).
 *   - Token counts are missing (provider didn't surface them).
 *
 * Returns a non-negative number rounded to 6 decimals otherwise. The
 * 6-decimal rounding is enough precision for nano-scale runs that
 * cost fractions of a cent without polluting the JSONL with float
 * noise.
 */
export function estimateCostUsd(
  model: string | null | undefined,
  usage: AITokenUsage | null | undefined,
): number | null {
  if (!model || !usage) return null;
  const { promptTokens, completionTokens } = usage;
  if (promptTokens == null || completionTokens == null) return null;
  const price = lookupPrice(model);
  if (!price) return null;
  const cost =
    (promptTokens * price.inputPerMillion + completionTokens * price.outputPerMillion) /
    1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
