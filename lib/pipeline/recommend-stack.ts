/**
 * Dynamic stack recommendation (2026-08).
 *
 * When Step A extracts NO named vendors (the user described features, not
 * tools), we let the model choose a coherent, tailored stack from the catalog
 * instead of a deterministic default. This is the "LLM picks it" path — the
 * result varies with the project and represents it, rather than every
 * vendorless prompt collapsing to the same handful of tools.
 *
 * Guardrails:
 *   - The model is handed the ACTUAL catalog and told to pick ids from it.
 *   - Every returned id is re-validated against the catalog; anything that
 *     isn't a real tool id is dropped (no hallucinated vendors leak through).
 *   - Any error / empty result returns `[]`, and the caller falls back to the
 *     deterministic `baselineStackFromPrompt`. This step can never break a
 *     generation — worst case it's a no-op.
 *
 * Cost: one extra small model call, and ONLY on generations where the user
 * named no tools. Output is a short id list (maxTokens 512).
 */
import { generateStructured, type AIReasoningEffort } from '@/lib/ai';
import { ALL_CATALOG_TOOLS } from '@/lib/catalog/data';
import { getToolByIdFull } from '@/lib/catalog/lookup-server';

const MAX_RECOMMENDED = 9;

const STACK_RECOMMEND_JSON_SCHEMA = {
  name: 'stack_recommendation',
  strict: true,
  schema: {
    type: 'object' as const,
    properties: {
      tool_ids: {
        type: 'array' as const,
        minItems: 3,
        maxItems: MAX_RECOMMENDED,
        items: { type: 'string' as const },
        description:
          'Catalog tool ids (e.g. "supabase", "clerk") that represent THIS project — one tool per capability it describes. Ids ONLY — no display names, no invented ids.',
      },
    },
    required: ['tool_ids'],
    additionalProperties: false,
  },
} as const;

const SYSTEM_PROMPT = `You are a senior software architect. A user described a project but named no specific tools. Choose the stack from the provided CATALOG that most faithfully REPRESENTS this project — every capability the user describes should be visible as a real tool in the stack.

RULES:
1. Use ONLY tool ids that appear in the CATALOG below. NEVER invent an id.
2. Read the description and list every distinct capability it implies. Always cover: a frontend/hosting framework, a database/backend, and a dedicated authentication tool. Then add ONE tool for EACH additional capability the project describes, for example:
   - sending emails / invoices / receipts / reminders / notifications → an email or messaging tool
   - charging money / subscriptions / billing / checkout → a payments tool
   - AI features (generation, analysis, chat, semantic search, transcription) → an AI/LLM tool
   - automating tasks / workflows / scheduled jobs / syncing between services → an automation tool
   - reports, metrics, analytics, or usage dashboards → an analytics/monitoring tool
   - blogs, articles, or managed content → a CMS
   - scraping or crawling web data → a scraping tool
   - storing files, documents, uploads, or media → object storage (only if the database tool doesn't already cover it)
3. Do NOT aim for a "minimal" stack OR a "large" one — let the PROJECT decide the size. Include exactly what the described features need: never collapse several distinct needs onto a single do-everything tool just to keep the list short, and never add tools for capabilities the project never mentions.
4. Prefer mainstream, widely-used tools unless the project clearly calls for something specialized.
5. Never pick two tools that do the same job (same category) unless the project genuinely needs both.
6. The result must read like it was designed for THIS specific description — different projects should produce clearly different stacks.

Output ONLY JSON: { "tool_ids": ["...", "..."] }.`;

function truncate(s: string, n: number): string {
  return s.length <= n ? s : `${s.slice(0, n - 1)}…`;
}

// Built once — the catalog is static per process. Grouped by category so the
// model sees the shape of the menu, each row as `id — Display: purpose`.
let cachedPool: string | null = null;
function buildCatalogPool(): string {
  if (cachedPool !== null) return cachedPool;
  const byCategory = new Map<string, string[]>();
  for (const tool of ALL_CATALOG_TOOLS) {
    const purpose = tool.purpose ? `: ${truncate(tool.purpose, 70)}` : '';
    const line = `  - ${tool.id} — ${tool.displayName}${purpose}`;
    const rows = byCategory.get(tool.category) ?? [];
    rows.push(line);
    byCategory.set(tool.category, rows);
  }
  cachedPool = [...byCategory.entries()]
    .map(([category, rows]) => `${category}:\n${rows.join('\n')}`)
    .join('\n\n');
  return cachedPool;
}

function buildUserMessage(args: {
  inputText: string;
  comfortLevel: string;
  primaryGoal: string;
}): string {
  return `PROJECT DESCRIPTION:
"""
${args.inputText.trim()}
"""

Builder comfort level: ${args.comfortLevel}
Primary goal: ${args.primaryGoal}

CATALOG (pick tool_ids ONLY from this list):
${buildCatalogPool()}

Return the tool_ids that best represent this project: one tool for every capability it describes, and let the project decide how many. No fewer than the features require, no more than they mention.`;
}

/**
 * Ask the model for a catalog-grounded stack. Returns validated catalog ids
 * (deduped, capped), or `[]` on any failure — the caller then falls back to
 * the deterministic baseline.
 */
export async function recommendCatalogStack(args: {
  inputText: string;
  comfortLevel: string;
  primaryGoal: string;
  signal?: AbortSignal;
  devModelOverride?: string;
  devReasoningEffort?: AIReasoningEffort;
}): Promise<string[]> {
  try {
    const result = await generateStructured({
      callSite: 'pipeline_stack_recommend',
      jsonSchema: STACK_RECOMMEND_JSON_SCHEMA,
      // A touch of temperature so the picks vary with the project instead of
      // always converging on the same few tools — the whole point of the
      // "dynamic" path — while staying grounded by the catalog + rules.
      temperature: 0.6,
      maxTokens: 512,
      perCallTimeoutMs: 45_000,
      signal: args.signal,
      modelOverride: args.devModelOverride,
      reasoningEffort: args.devReasoningEffort,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserMessage(args) },
      ],
    });

    const rawIds = (result.parsed as { tool_ids?: unknown }).tool_ids;
    if (!Array.isArray(rawIds)) return [];

    const seen = new Set<string>();
    const valid: string[] = [];
    for (const raw of rawIds) {
      if (typeof raw !== 'string') continue;
      // Re-validate against the catalog — this is the hallucination guard.
      const tool = getToolByIdFull(raw.trim());
      if (tool && !seen.has(tool.id)) {
        seen.add(tool.id);
        valid.push(tool.id);
      }
      if (valid.length >= MAX_RECOMMENDED) break;
    }
    return valid;
  } catch {
    // Timeout, upstream error, malformed JSON, abort — all fall through to the
    // deterministic baseline. The recommendation is best-effort by design.
    return [];
  }
}
