/**
 * Normalizes raw Step A `canonical_stack` entries (strings, malformed objects, near-miss ids)
 * into strict `CanonicalStackEntry[]` before Zod catalog membership checks.
 *
 * Resolution order per item: exact id → alias/mention resolution → fuzzy catalog match → custom fallback.
 * For valid in-scope requests with an empty stack after processing, fills a baseline from search + category lock.
 */
import { normalizeMention } from './normalize-mention';
import { ALL_CATALOG_TOOLS } from './data';
import { applyCategoryLockSurvivors, getToolById, resolveToolMention } from './lookup';
import { fuzzyMatchCatalogTool } from './search';
import type { ToolCategoryId } from './types';
import {
  isCatalogStackIdEntry,
  stackCustomToolSchema,
  type CanonicalStackEntry,
  type StackCustomTool,
} from '@/lib/schemas/project-plan';

export type NormalizeStackTraceAction =
  | 'kept_id'
  | 'resolved_slug'
  | 'resolved_mention'
  | 'fuzzy'
  | 'custom_valid'
  | 'custom_fallback'
  | 'coerced_object'
  | 'skipped'
  | 'baseline_fill';

export type NormalizeStackTraceRow = {
  raw: unknown;
  action: NormalizeStackTraceAction;
  detail?: string;
};

/** Step A extractor: per-string resolution audit. */
export type RequestedToolResolutionTrace = {
  raw: string;
  matchedId: string | null;
  method: 'kept_id' | 'resolved_slug' | 'resolved_mention' | 'fuzzy' | 'unresolved' | 'baseline_fill';
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function inferCategory(mention: string, userPrompt: string): ToolCategoryId {
  const t = `${mention} ${userPrompt}`.toLowerCase();
  if (/\b(pay|payment|checkout|billing|subscribe|invoice|saas\s+pricing)\b/.test(t)) return 'payments';
  if (/\b(auth|login|oauth|jwt|session|sign\s*up|sign\s*in|sso)\b/.test(t)) return 'authentication';
  if (/\b(email|smtp|newsletter|transactional\s+mail)\b/.test(t)) return 'email_and_messaging';
  if (/\b(ai|llm|gpt|claude|embedding|vector|rag|ml|model)\b/.test(t)) return 'ai_and_llms';
  if (/\b(analytics|metrics|tracking|observability|monitoring|logs)\b/.test(t)) return 'analytics_and_monitoring';
  if (/\b(cms|content|blog|markdown\s+content)\b/.test(t)) return 'cms_and_content';
  if (/\b(automation|workflow|zapier|make|n8n|webhook\s+chain)\b/.test(t)) return 'workflow_automation';
  if (/\b(ui|component|design\s+system|tailwind|css)\b/.test(t)) return 'ui_dev_tools';
  if (/\b(next|react|vue|svelte|frontend|hosting|vercel|deploy)\b/.test(t)) return 'frontend_and_hosting';
  return 'database_and_backend';
}

function customFallback(name: string, userPrompt: string): StackCustomTool {
  const trimmed = name.trim().slice(0, 120) || 'Custom integration';
  return {
    is_custom: true,
    name: trimmed,
    category: inferCategory(trimmed, userPrompt),
    website: 'https://example.com',
    reason: `Named in the architecture plan but not present in the product catalog; kept as a custom integration so the rest of the blueprint can be generated.`,
  };
}

function tryCatalogIdVariants(s: string): string | null {
  const t = s.trim();
  if (!t) return null;
  if (getToolById(t)) return t;
  const lower = t.toLowerCase();
  if (getToolById(lower)) return lower;
  const slug = lower.replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '');
  if (slug && getToolById(slug)) return slug;
  return null;
}

function coerceObjectEntry(
  o: Record<string, unknown>,
  userPrompt: string
): { entry: CanonicalStackEntry | null; action: NormalizeStackTraceAction; detail?: string } {
  const parsed = stackCustomToolSchema.safeParse(o);
  if (parsed.success) {
    return { entry: parsed.data, action: 'custom_valid' };
  }

  const idLike =
    (typeof o.id === 'string' && o.id) ||
    (typeof o.tool_id === 'string' && o.tool_id) ||
    (typeof o.catalog_id === 'string' && o.catalog_id);
  if (idLike) {
    const id = tryCatalogIdVariants(idLike) ?? resolveToolMention(idLike)?.id ?? null;
    if (id) {
      return { entry: id, action: 'coerced_object', detail: `from field id/tool_id on object` };
    }
  }

  const nameRaw = typeof o.name === 'string' ? o.name : null;
  if (nameRaw) {
    const id = tryCatalogIdVariants(nameRaw) ?? resolveToolMention(nameRaw)?.id ?? null;
    if (id) return { entry: id, action: 'coerced_object', detail: `resolved object.name` };
    const fuzzy = fuzzyMatchCatalogTool(nameRaw);
    if (fuzzy) return { entry: fuzzy.id, action: 'coerced_object', detail: `fuzzy object.name → ${fuzzy.id}` };
    const cf = customFallback(nameRaw, userPrompt);
    return { entry: cf, action: 'custom_fallback', detail: `object.name unresolved` };
  }

  return { entry: null, action: 'skipped', detail: 'unrecognized object shape' };
}

function normalizeOne(
  raw: unknown,
  userPrompt: string
): { entry: CanonicalStackEntry | null; action: NormalizeStackTraceAction; detail?: string } {
  if (typeof raw === 'string') {
    const v = tryCatalogIdVariants(raw);
    if (v) {
      const trimmed = raw.trim();
      return { entry: v, action: trimmed === v ? 'kept_id' : 'resolved_slug' };
    }

    const mentioned = resolveToolMention(raw);
    if (mentioned) return { entry: mentioned.id, action: 'resolved_mention' };

    const fuzzy = fuzzyMatchCatalogTool(raw);
    if (fuzzy) return { entry: fuzzy.id, action: 'fuzzy' };

    return { entry: customFallback(raw, userPrompt), action: 'custom_fallback' };
  }

  if (isRecord(raw)) {
    return coerceObjectEntry(raw, userPrompt);
  }

  return { entry: null, action: 'skipped', detail: `unsupported type ${typeof raw}` };
}

function dedupeEntries(entries: CanonicalStackEntry[]): CanonicalStackEntry[] {
  const seenCatalog = new Set<string>();
  const seenCustom = new Set<string>();
  const out: CanonicalStackEntry[] = [];

  for (const e of entries) {
    if (typeof e === 'string') {
      if (seenCatalog.has(e)) continue;
      seenCatalog.add(e);
      out.push(e);
      continue;
    }
    const key = normalizeMention(e.name);
    if (seenCustom.has(key)) continue;
    seenCustom.add(key);
    out.push(e);
  }
  return out;
}

/**
 * Audit § 2.6 — hard cap on baseline-filled stack size.
 *
 * Was: `searchTopTools` returned 24 candidates → category-lock could keep
 * 8-12 → on vague prompts ("Build a SaaS for indie creators") the LLM
 * faithfully justified $200+/month of services for an MVP-scope idea.
 *
 * Now: clamp the post-category-lock result to `BASELINE_STACK_MAX_SIZE`.
 * Category lock already chose the best survivor per category, so taking
 * the top N preserves diversity without piling redundant cross-category
 * picks on top of each other. The audit-prescribed range was 6-8; we
 * pick **7** as the midpoint — enough surface for a real SaaS stack
 * (frontend + hosting + db + auth + payments + ai + notifications) while
 * keeping the per-tool justification load tractable for the user.
 *
 * The user-EXPLICITLY-requested path is unaffected: this function only
 * runs when Step A returned an EMPTY canonical_stack. When the user
 * names tools verbatim, those drive the stack and no cap applies.
 */
const BASELINE_STACK_MAX_SIZE = 7;

/**
 * Curated mainstream default per category — the tool a competent architect
 * reaches for FIRST when the user named no vendors.
 *
 * Why this replaced the old `searchTopTools` fuzzy path (2026-08 fix): that
 * path fed a long space-separated keyword string into a Fuse instance with
 * `useExtendedSearch: true`, where space means AND — so it required one tool
 * to match EVERY keyword, matched nothing, and fell back to the first core
 * tools in catalog (alphabetical) order. Result: EVERY vendorless prompt got
 * the identical stack (anthropic, apidog, appdynamics, astro, auth-js,
 * braintree…), including irrelevant tools like a payments provider in an
 * inventory app. Capability-detection + curated defaults is prompt-aware AND
 * anchored on real popular choices.
 *
 * Guarded at use: if a preferred id isn't in the catalog (it's Supabase-
 * generated and can drift), fall back to the first core-tier tool in the
 * category, then the first tool.
 */
const BASELINE_DEFAULT_TOOL_BY_CATEGORY: Partial<Record<ToolCategoryId, string>> = {
  frontend_and_hosting: 'next-js',
  database_and_backend: 'supabase',
  authentication: 'clerk',
  email_and_messaging: 'resend',
  payments: 'stripe',
  ai_and_llms: 'openai-api',
  workflow_automation: 'n8n',
  data_and_scraping: 'browserbase',
  cms_and_content: 'hygraph',
  analytics_and_monitoring: 'logrocket',
};

/** Categories every web/SaaS app needs — always seeded into the baseline. */
const BASELINE_BASE_CATEGORIES: ToolCategoryId[] = [
  'frontend_and_hosting',
  'database_and_backend',
  'authentication',
];

/**
 * Feature-signal → category. When the prompt mentions the capability, that
 * category joins the baseline. Deliberately CONSERVATIVE so we don't re-create
 * the old noise: generic words like "dashboard"/"report" do NOT trigger
 * analytics/monitoring (they mean a UI view, not an APM tool), and "invoice"
 * does NOT trigger payments (an invoice is a document — only explicit
 * pay/subscribe/billing language does).
 */
const BASELINE_CATEGORY_SIGNALS: Array<{ category: ToolCategoryId; re: RegExp }> = [
  { category: 'payments', re: /\b(pay|payments?|subscriptions?|subscribe|billing|checkout|monetiz\w*|paywall|premium|recurring|pricing tiers?)\b/i },
  { category: 'email_and_messaging', re: /\b(e-?mails?|messages?|messaging|notif\w*|reminders?|newsletters?|sms|whatsapp|receipts?)\b/i },
  { category: 'ai_and_llms', re: /\b(a\.?i\.?|llms?|gpt|chat ?bots?|generat\w*|summar\w*|analy[sz]\w*|classif\w*|embeddings?|semantic|nlp|transcri\w*)\b/i },
  { category: 'workflow_automation', re: /\b(automat\w*|workflows?|schedul\w*|cron|recurring|sync\w*|integrat\w*|pipelines?|triggers?|orchestrat\w*)\b/i },
  { category: 'data_and_scraping', re: /\b(scrap\w*|crawl\w*|web data|browser automation)\b/i },
  { category: 'cms_and_content', re: /\b(blogs?|cms|content management|articles?|publish\w*|editorial|knowledge ?base)\b/i },
  { category: 'analytics_and_monitoring', re: /\b(analytics|metrics|observability|monitoring|error tracking|telemetry)\b/i },
];

function pickBaselineToolForCategory(category: ToolCategoryId): string | null {
  const inCategory = ALL_CATALOG_TOOLS.filter((t) => t.category === category);
  if (inCategory.length === 0) return null;
  const preferred = BASELINE_DEFAULT_TOOL_BY_CATEGORY[category];
  if (preferred && inCategory.some((t) => t.id === preferred)) return preferred;
  const core = inCategory.find((t) => t.tier === 'core');
  return (core ?? inCategory[0]).id;
}

/**
 * Build a baseline stack for a VALID request whose Step A produced no named
 * tools (the user described features, not vendors). Always includes frontend +
 * database + auth; adds payments / email / AI / automation / scraping / CMS /
 * analytics only when the prompt actually signals them — so two different
 * feature prompts diverge instead of collapsing to one identical list.
 */
function baselineStackFromPrompt(userPrompt: string): CanonicalStackEntry[] {
  const needed: ToolCategoryId[] = [...BASELINE_BASE_CATEGORIES];
  for (const signal of BASELINE_CATEGORY_SIGNALS) {
    if (signal.re.test(userPrompt) && !needed.includes(signal.category)) {
      needed.push(signal.category);
    }
  }
  const ids: string[] = [];
  for (const category of needed) {
    const id = pickBaselineToolForCategory(category);
    if (id && !ids.includes(id)) ids.push(id);
  }
  // Category-lock is effectively a no-op here (already one-per-category) but
  // keeps this in lockstep with the named-tool path's dedup semantics.
  const { canonicalStackIds } = applyCategoryLockSurvivors(ids);
  if (canonicalStackIds.length > 0) {
    return canonicalStackIds.slice(0, BASELINE_STACK_MAX_SIZE);
  }
  return ALL_CATALOG_TOOLS.filter((t) => t.tier === 'core').slice(0, 5).map((t) => t.id);
}

/** Vendor strings that must not fuzzy-resolve to unrelated catalog rows (common false positives). */
const SUPPRESS_FUZZY_FOR_RAW = new Set(['notion']);

function resolveOneRequestedToolString(raw: string): { entry: CanonicalStackEntry | null; trace: RequestedToolResolutionTrace } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { entry: null, trace: { raw: raw, matchedId: null, method: 'unresolved' } };
  }
  const v = tryCatalogIdVariants(trimmed);
  if (v) {
    const method = trimmed === v || trimmed.toLowerCase() === v ? 'kept_id' : 'resolved_slug';
    return { entry: v, trace: { raw: trimmed, matchedId: v, method } };
  }
  const mentioned = resolveToolMention(trimmed);
  if (mentioned) {
    return { entry: mentioned.id, trace: { raw: trimmed, matchedId: mentioned.id, method: 'resolved_mention' } };
  }
  const nm = normalizeMention(trimmed).replace(/\s+/g, '');
  if (SUPPRESS_FUZZY_FOR_RAW.has(nm) || SUPPRESS_FUZZY_FOR_RAW.has(normalizeMention(trimmed))) {
    return { entry: null, trace: { raw: trimmed, matchedId: null, method: 'unresolved' } };
  }
  const fuzzy = fuzzyMatchCatalogTool(trimmed);
  if (fuzzy) {
    return { entry: fuzzy.id, trace: { raw: trimmed, matchedId: fuzzy.id, method: 'fuzzy' } };
  }
  return { entry: null, trace: { raw: trimmed, matchedId: null, method: 'unresolved' } };
}

/**
 * Drop strings from “omitted / unresolved” lists when the same catalog tool already appears
 * on any of the given stacks (handles synonyms like “DeepSeek AI” vs id `deepseek-api`).
 */
export function pruneDroppedToolsCoveredByStack(
  dropped: string[],
  stacks: readonly CanonicalStackEntry[][]
): string[] {
  const idSet = new Set<string>();
  for (const stack of stacks) {
    for (const e of stack) {
      if (isCatalogStackIdEntry(e)) idSet.add(e);
    }
  }
  if (idSet.size === 0) return [...dropped];

  const seenNorm = new Set<string>();
  const out: string[] = [];
  for (const d of dropped) {
    const t = d.trim();
    if (!t) continue;
    const { entry } = resolveOneRequestedToolString(t);
    if (typeof entry === 'string' && idSet.has(entry)) continue;
    const key = normalizeMention(t);
    if (seenNorm.has(key)) continue;
    seenNorm.add(key);
    out.push(d);
  }
  return out;
}

/** Collapsed normalized text for “did the user type this?” checks. */
function compactNorm(s: string): string {
  return normalizeMention(s).replace(/\s+/g, '').replace(/[^a-z0-9]/g, '');
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compactKeysForRawList(raw: string[]): Set<string> {
  const s = new Set<string>();
  for (const r of raw) {
    const c = compactNorm(r);
    if (c) s.add(c);
  }
  return s;
}

/** Curated vendors often omitted by the model but clearly named in prose (not always in catalog). */
const CURATED_SUPPLEMENTS: Array<{ re: RegExp; label: string }> = [
  { re: /\bairtable\b/i, label: 'Airtable' },
  { re: /\bnotion\b/i, label: 'Notion' },
];

/**
 * Append tool strings that appear in `userPrompt` but are missing from `raw`
 * (word-boundary match; avoids short-alias false positives like “make” as a verb).
 */
export function supplementRequestedToolsRawFromPrompt(userPrompt: string, raw: string[]): string[] {
  const out = raw.map((r) => r.trim()).filter(Boolean);
  const seen = compactKeysForRawList(out);

  for (const { re, label } of CURATED_SUPPLEMENTS) {
    if (!re.test(userPrompt)) continue;
    const ck = compactNorm(label);
    if (seen.has(ck)) continue;
    seen.add(ck);
    out.push(label);
  }

  const shortIdMatchers: Array<{ id: string; re: RegExp }> = [
    { id: 'mux', re: /\bmux\b/i },
    { id: 'n8n', re: /\bn8n\b/i },
    { id: 'deepseek-api', re: /\bdeepseek\b/i },
  ];
  for (const { id, re } of shortIdMatchers) {
    if (!re.test(userPrompt)) continue;
    const tool = ALL_CATALOG_TOOLS.find((t) => t.id === id);
    if (!tool) continue;
    const ck = compactNorm(tool.displayName);
    if (seen.has(ck)) continue;
    seen.add(ck);
    out.push(tool.displayName);
  }

  for (const tool of ALL_CATALOG_TOOLS) {
    if (tool.id === 'make-com') {
      const hasMakeVendor =
        /\b(make\.com|integromat)\b/i.test(userPrompt) ||
        (/\bmake\b/i.test(userPrompt) && /\b(zapier|n8n|automation|workflow|integrat)/i.test(userPrompt));
      if (hasMakeVendor) {
        const ck = compactNorm(tool.displayName);
        if (!seen.has(ck)) {
          seen.add(ck);
          out.push(tool.displayName);
        }
      }
      continue;
    }
    if (tool.id === 'amazon-ses') {
      if (/\bamazon\s+ses\b/i.test(userPrompt)) {
        const ck = compactNorm(tool.displayName);
        if (!seen.has(ck)) {
          seen.add(ck);
          out.push(tool.displayName);
        }
      }
      continue;
    }

    const candidates = [tool.displayName, ...(tool.aliases ?? [])];
    for (const cnd of candidates) {
      const t = cnd.trim();
      if (t.length < 4) continue;
      try {
        if (!new RegExp(`\\b${escapeRegExp(t)}\\b`, 'i').test(userPrompt)) continue;
      } catch {
        continue;
      }
      const ck = compactNorm(tool.displayName);
      if (seen.has(ck)) break;
      seen.add(ck);
      out.push(tool.displayName);
      break;
    }
  }

  return out.slice(0, 64);
}

/**
 * Drop extractor hallucinations: keep only strings that are anchored in the user prompt
 * (substring, resolved catalog alias, or typo patterns like Lemon Squeezy).
 */
export function filterRequestedToolsRawAgainstUserPrompt(userPrompt: string, raw: string[]): string[] {
  const cBlob = compactNorm(userPrompt);
  const spaced = normalizeMention(userPrompt);
  return raw.filter((r) => {
    const { entry } = resolveOneRequestedToolString(r);
    if (typeof entry === 'string') {
      const tool = getToolById(entry);
      if (tool && tool.category !== 'email_and_messaging') {
        return true;
      }
    }
    const cr = compactNorm(r);
    if (cr.length >= 4 && cBlob.includes(cr)) return true;
    const n = normalizeMention(r);
    if (n.length >= 3 && spaced.includes(n)) return true;
    if (typeof entry === 'string') {
      const tool = getToolById(entry);
      if (tool) {
        const cdn = compactNorm(tool.displayName);
        if (cdn.length >= 4 && cBlob.includes(cdn)) return true;
        if (
          tool.id === 'lemon-squeezy' &&
          cBlob.includes('lemon') &&
          (cBlob.includes('squeezy') || cBlob.includes('squezzy'))
        ) {
          return true;
        }
        for (const a of tool.aliases ?? []) {
          const ca = compactNorm(a);
          if (ca.length >= 4 && cBlob.includes(ca)) return true;
        }
      }
    }
    const tokens = r.split(/[^a-z0-9]+/i).filter((t) => t.length >= 4);
    if (tokens.some((t) => cBlob.includes(compactNorm(t)))) return true;
    return false;
  });
}

function titleCaseRawLabel(s: string): string {
  return s
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * User-facing labels for Architect’s Note “Requested” line: catalog display names,
 * else title-cased original string (for vendors not in the catalog).
 */
export function displayLabelsForRequestedToolsRaw(raw: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of raw) {
    const t = r.trim();
    if (!t) continue;
    const { entry } = resolveOneRequestedToolString(t);
    let label: string;
    let dedupeKey: string;
    if (typeof entry === 'string') {
      dedupeKey = `id:${entry}`;
      label = getToolById(entry)?.displayName ?? entry;
    } else if (entry && typeof entry === 'object' && 'name' in entry) {
      const nm = (entry as StackCustomTool).name.trim();
      dedupeKey = `c:${normalizeMention(nm)}`;
      label = nm;
    } else {
      dedupeKey = `raw:${normalizeMention(t)}`;
      label = titleCaseRawLabel(t);
    }
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push(label);
  }
  return out;
}

/**
 * Map Step A `requested_tools_raw` to catalog entries only. Unknown strings are listed in unresolvedMentions (no custom_fallback).
 * Baseline-fill runs only when there are zero non-empty raw tool strings (avoids search-based injection after failed resolutions).
 */
export function resolveRequestedToolsRaw(
  requestedToolsRaw: string[],
  ctx: { userPrompt: string; isValidRequest: boolean; extraDropped?: string[] }
): {
  entries: CanonicalStackEntry[];
  unresolvedMentions: string[];
  trace: RequestedToolResolutionTrace[];
} {
  const trace: RequestedToolResolutionTrace[] = [];
  const entries: CanonicalStackEntry[] = [];
  const unresolved: string[] = [];

  const nonEmptyRaw = requestedToolsRaw.map((s) => s.trim()).filter(Boolean).slice(0, 64);
  for (const raw of nonEmptyRaw) {
    const { entry, trace: tr } = resolveOneRequestedToolString(raw);
    trace.push(tr);
    if (entry) entries.push(entry);
    else unresolved.push(raw.trim());
  }

  for (const d of ctx.extraDropped ?? []) {
    const t = d.trim();
    if (t && !unresolved.includes(t)) unresolved.push(t);
  }

  let deduped = dedupeEntries(entries);

  const noExplicitStrings = nonEmptyRaw.length === 0;
  if (ctx.isValidRequest && deduped.length === 0 && noExplicitStrings) {
    deduped = baselineStackFromPrompt(ctx.userPrompt);
    trace.push({ raw: '(baseline)', matchedId: null, method: 'baseline_fill' });
  }

  const max = 32;
  if (deduped.length > max) {
    deduped = deduped.slice(0, max);
  }

  return { entries: deduped, unresolvedMentions: unresolved, trace };
}
/**
 * Expand raw Step A stack entries to a list suitable for `canonicalStackArraySchema`.
 */
export function normalizeCanonicalStackFromStepA(
  rawStack: unknown[],
  ctx: { userPrompt: string; isValidRequest: boolean }
): { entries: CanonicalStackEntry[]; trace: NormalizeStackTraceRow[] } {
  const trace: NormalizeStackTraceRow[] = [];
  const entries: CanonicalStackEntry[] = [];

  for (const raw of rawStack) {
    const { entry, action, detail } = normalizeOne(raw, ctx.userPrompt);
    trace.push({ raw, action, detail });
    if (entry) entries.push(entry);
  }

  let deduped = dedupeEntries(entries);
  if (ctx.isValidRequest && deduped.length === 0) {
    deduped = baselineStackFromPrompt(ctx.userPrompt);
    trace.push({
      raw: null,
      action: 'baseline_fill',
      detail: `filled ${deduped.length} ids from search/category lock`,
    });
  }

  const max = 32;
  if (deduped.length > max) {
    deduped = deduped.slice(0, max);
    trace.push({ raw: null, action: 'skipped', detail: `truncated to ${max} entries` });
  }

  return { entries: deduped, trace };
}

/** Compact log line for observability (server-side only). */
export function summarizeNormalizeTrace(trace: NormalizeStackTraceRow[]): string {
  const counts = new Map<string, number>();
  for (const r of trace) {
    counts.set(r.action, (counts.get(r.action) ?? 0) + 1);
  }
  return [...counts.entries()].map(([k, v]) => `${k}=${v}`).join(' ');
}
