// Server-only: this file reads `tier`, `tierBadge`, `documentation`,
// `estimatedCost` to render the Financial Forecast + Recommended Stack
// markdown. Those fields live only on `CatalogToolFull`, so we hydrate
// via `lookup-server` rather than the slim client lookup.
import { getToolByIdFull as getToolById } from '@/lib/catalog/lookup-server';
import type { ToolCategoryId } from '@/lib/catalog/types';
import type { CanonicalStackEntry } from '@/lib/schemas/project-plan';
import { isCatalogStackIdEntry, isStackCustomToolEntry } from '@/lib/schemas/project-plan';

//this is category where we need to add a buffer for overages
const USAGE_RISK_CAPABILITIES = [
  'ai-model',
  'sql-db',
  'nosql-db',
  'object-storage',
  'serverless',
  'media-processing',
  'email-transactional',
  'payment-gateway'
];

const CATEGORY_HEADING: Record<ToolCategoryId, string> = {
  frontend_and_hosting: 'Frontend & Hosting',
  ui_dev_tools: 'UI & Design',
  database_and_backend: 'Database & Backend',
  authentication: 'Authentication',
  workflow_automation: 'Automation',
  payments: 'Payments',
  ai_and_llms: 'AI & LLMs',
  email_and_messaging: 'Email & Messaging',
  analytics_and_monitoring: 'Analytics & Monitoring',
  cms_and_content: 'CMS & Content',
  data_and_scraping: 'Data & Scraping',
  devops_and_infrastructure: 'DevOps & Infrastructure',
  core_dev_tools: 'Core Dev Tools',
};

const POST_EXECUTIVE_ANCHORS = [
  '## Technical Blind Spots',
  '## Estimated Time-to-MVP',
  '## Docs & Learning Path',
  // '## Execution Steps' was retired — folded into the Estimated Time-to-MVP
  // build plan. Legacy stored blueprints may still contain it; indexOf simply
  // returns -1 for absent anchors, so no special handling is needed.
] as const;

function hostFromWebsite(url: string): string {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h.replace(/^www\./, '') || 'example.com';
  } catch {
    return 'example.com';
  }
}

function logoDevRawUrl(website: string): string {
  return `https://img.logo.dev/${encodeURIComponent(hostFromWebsite(website))}`;
}

// Re-exported from a client-safe sibling so Client Components (e.g.
// `components/blueprint/financial-forecast.tsx`) can pull just the
// formatter without dragging this server-only module into the browser
// bundle. Server callers can keep importing from `assemble-markdown`.
export { formatForecastUsd } from './format-forecast-usd';
import { formatForecastUsd } from './format-forecast-usd';

/**
 * Deterministically strip em dashes (U+2014) and en dashes (U+2013) from any
 * piece of LLM prose before it reaches the UI. Per
 * `docs/text-workflow-audit-06-2026.md`, em dashes are banned across the
 * whole blueprint surface (text + workflow). The Step B/C prompts forbid
 * them too, but a deterministic sweep guarantees compliance even when the
 * model slips.
 *
 * Strategy: replace any run of optional whitespace around a `—` or `–` with
 * ` - ` (hyphen with single surrounding spaces), then collapse adjacent
 * spaces. Newlines are preserved (we only collapse runs of spaces/tabs).
 */
export function stripEmDashes(input: string): string {
  if (!input) return input;
  return input
    .replace(/[ \t]*[–—][ \t]*/g, ' - ')
    .replace(/[ \t]{2,}/g, ' ');
}

type ResolvedForMarkdown = {
  displayName: string;
  website: string;
  /** Catalog docs URL; custom tools use website as fallback. */
  docsUrl: string;
  categoryKey: ToolCategoryId;
  categoryLabel: string;
  tier: 'core' | 'extended' | 'custom';
  /** Core: from catalog. Custom: from model. */
  reason?: string;
  pricing?: string;
  tierBadge?: string;
  estimatedCost?: { min: number; middle: number; max: number };
  toolId?: string;
};

function requiresOverageBuffer(stack: CanonicalStackEntry[]): boolean {
  for (const entry of stack) {
    if (isStackCustomToolEntry(entry)) {
      // Custom tools from the LLM are wildcards, assume they might have overages
      return true; 
    }
    
    const tool = getToolById(entry);
    if (tool && tool.capabilities) {
      // Check if this specific tool has any of our high-risk capabilities
      const hasRisk = tool.capabilities.some(cap => USAGE_RISK_CAPABILITIES.includes(cap));
      if (hasRisk) return true;
    }
  }
  return false;
}

function resolveEntry(e: CanonicalStackEntry): ResolvedForMarkdown {
  if (isStackCustomToolEntry(e)) {
    const cat = e.category as ToolCategoryId;
    const site = e.website.trim();
    return {
      displayName: e.name.trim(),
      website: site,
      docsUrl: site,
      categoryKey: cat,
      categoryLabel: CATEGORY_HEADING[cat] ?? e.category,
      tier: 'custom',
      reason: e.reason.trim(),
    };
  }
  const t = getToolById(e);
  if (t) {
    const docs = t.documentation?.trim() || t.website;
    return {
      displayName: t.displayName,
      website: t.website,
      docsUrl: docs,
      categoryKey: t.category,
      categoryLabel: CATEGORY_HEADING[t.category] ?? t.category,
      tier: t.tier,
      pricing: t.pricing,
      tierBadge: t.tierBadge,
      estimatedCost: t.estimatedCost,
      toolId: t.id,
    };
  }
  // Should not happen if Step A validated catalog ids; fail soft.
  const fallback = 'https://example.com';
  return {
    displayName: e,
    website: fallback,
    docsUrl: fallback,
    categoryKey: 'frontend_and_hosting',
    categoryLabel: 'Stack',
    tier: 'extended',
  };
}

/** Single-line overview for Development tab: MVP+Launch band, then scale ceiling (no “/mo” suffix). */
function formatMvpLaunchScaleSummary(totalMin: number, totalMiddle: number, totalMax: number): string {
  if (totalMin === 0 && totalMiddle === 0 && totalMax === 0) {
    return 'All tools have free tiers — ~$0';
  }
  const a = formatForecastUsd(totalMin);
  const b = formatForecastUsd(totalMiddle);
  const c = formatForecastUsd(totalMax);
  const mvpPart = a === b ? `MVP ~$${a}` : `MVP ~$${a} - $${b}`;
  return `${mvpPart} | Scale ~$${c}+`;
}

function lineItemForPhase(row: ResolvedForMarkdown): string {
  const min = row.estimatedCost?.min ?? 0;
  const mid = row.estimatedCost?.middle ?? 0;
  const max = row.estimatedCost?.max ?? 0;
  const pricingTier = row.pricing ?? 'Verify vendor';
  // Tri-band cost + category for Financial Forecast UI (sliding window + payments override).
  return `* **${row.displayName}** — **Category:** ${row.categoryKey} — **Est. Cost:** $${formatForecastUsd(min)} / $${formatForecastUsd(mid)} / $${formatForecastUsd(max)} /mo — **Pricing Tier:** ${pricingTier}`;
}

function buildScaleBlock(): string {
  return [
    '### Scale',
    '**Summary:** Higher-usage and growth-tier estimates; the UI summarizes this tab with scaling-focused copy.',
    '',
    '* **Cost Breakdown:** Catalog line items in Development/Running use verified estimatedCost ranges from the product catalog. The first line items to spike are usually data storage, MAUs (auth), and API usage — watch vendor dashboards as you scale.',
  ].join('\n');
}

function buildOveragesBufferLine(totalMiddle: number, totalMax: number): string {
  // Keep a modest floor so tiny/mostly-free stacks still show a realistic contingency.
  const floorMin = 10;
  const floorMax = 30;
  const dynamicMin = Math.round(totalMiddle * 0.1);
  const dynamicMax = Math.round(totalMax * 0.25);
  const min = Math.max(floorMin, dynamicMin);
  const max = Math.max(min, Math.max(floorMax, dynamicMax));
  
  // Dynamically explain the purpose of the buffer based on the scale of the architecture's cost
  let description = '';
  if (max <= 50) {
    description = 'Accounts for minor traffic spikes, standard API rate limits, or temporary bandwidth overages during early launch.';
  } else if (max <= 150) {
    description = 'Provides a safety net for unexpected database read/write spikes, active user surges, and third-party API usage limits.';
  } else {
    description = 'Essential contingency for heavy compute scaling, extensive data querying, unmetered bandwidth spikes, and high-volume processing jobs.';
  }

  return `* **Buffer for overages** — **Est. Cost:** ~$${formatForecastUsd(min)} - $${formatForecastUsd(max)}/mo — ${description}`;
}

/**
 * `## Financial Forecast` with ### Development, ### Running, ### Scale.
 * Uses deterministic estimatedCost integers — zero LLM math.
 */
export function buildFinancialForecastFromStack(stack: CanonicalStackEntry[]): string {
  const rows = stack.map(resolveEntry);
  const devLines = rows.map((r) => lineItemForPhase(r));
  const runLines = rows.map((r) => lineItemForPhase(r));

  // Compute all three cost buckets for the summary breakdown
  let totalMin = 0, totalMiddle = 0, totalMax = 0;
  for (const r of rows) {
    totalMin += r.estimatedCost?.min ?? 0;
    totalMiddle += r.estimatedCost?.middle ?? 0;
    totalMax += r.estimatedCost?.max ?? 0;
  }
  const mvpLaunchScale = formatMvpLaunchScaleSummary(totalMin, totalMiddle, totalMax);

  const hasUsageRisk = requiresOverageBuffer(stack);
  const overageString = hasUsageRisk ? `\n${buildOveragesBufferLine(totalMiddle, totalMax)}\n` : '\n';

  return [
    '## Financial Forecast',
    '',
    `**Overview:** ${mvpLaunchScale}`,
    '',
    '> ⚠️ **Disclaimer:** *These are estimated baseline costs for small to medium projects. Actual pricing depends on project needs and should be verified directly with vendors.*',
    '',
    '### Development',
    `**Summary:** ${mvpLaunchScale}`,
    '',
    ...devLines,
    '',
    '### Running',
    '**Summary:** Ongoing monthly or usage-based costs at modest traffic; confirm against each vendor\'s current pricing page.',
    '',
    ...runLines,
    overageString,
    buildScaleBlock(),
  ].join('\n');
}

function tierLine(row: ResolvedForMarkdown): string {
  if (row.tier === 'custom') return '> **Tier:** Custom / verify pricing';
  if (row.tier === 'extended') return '> **Tier:** Verify pricing';
  return `> **Tier:** ${row.tierBadge ?? 'See vendor'}`;
}

/**
 * `## The Recommended Stack` with logo.dev URLs and contextual justifications.
 * @param toolJustifications - LLM-generated contextual justifications keyed by tool id.
 */
export function buildRecommendedStackFromStack(
  stack: CanonicalStackEntry[],
  toolJustifications: Record<string, string> = {}
): string {
  const lines: string[] = ['## The Recommended Stack', ''];
  for (const e of stack) {
    const row = resolveEntry(e);
    const site = row.website.replace(/\s+/g, '').replace(/[)>]+$/, '');
    const alt = row.displayName;
    const logo = logoDevRawUrl(row.website);
    // Use LLM-generated contextual justification if available; fall back to static text
    const justification =
      row.toolId && toolJustifications[row.toolId]
        ? toolJustifications[row.toolId]
        : row.tier === 'custom' && row.reason
          ? row.reason.slice(0, 500)
          : `Selected for **${row.categoryLabel}** to keep your stack consistent across the financial forecast and workflow diagram.`;
    lines.push(
      `* ![${alt}](${logo}) **${row.categoryLabel}:** ${row.displayName}`,
      `  > **Website:** ${site}`,
      `  > **Why:** ${justification}`,
      `  ${tierLine(row)}`,
      ''
    );
  }
  return lines.join('\n').trimEnd();
}

function stripDuplicatePricingSections(md: string): string {
  let s = md;
  s = s.replace(
    /\n## Financial Forecast\b[\s\S]*?(?=\n## (?:The Recommended Stack|Execution Steps|Technical Blind Spots|Estimated Time|Docs & Learning)\b)/i,
    '\n'
  );
  s = s.replace(
    /\n## The Recommended Stack\b[\s\S]*?(?=\n## (?:Execution Steps|Technical Blind Spots|Estimated Time|Docs & Learning)\b)/i,
    '\n'
  );
  return s.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * After Step B, inject catalog-backed **Financial Forecast** and **Recommended Stack** between
 * Executive Blueprint and the first trailing section (Execution Steps, etc.).
 */
/** Remove any existing Docs / learning heading block so we can replace it with the full canonical stack list. */
function stripDocsLearningPathSection(md: string): string {
  return md
    .replace(
      /(?:^|\n)##\s+[^\n]*(docs\s*&?\s*learning|learning\s*path|documentation|references|resources)\b[^\n]*\n[\s\S]*?(?=\n##\s|\s*$)/gi,
      '\n',
    )
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
}

function buildDocsLearningPathBody(stack: CanonicalStackEntry[]): string {
  const lines: string[] = [
    '## Docs & Learning Path',
    '',
    'Official entry points for each tool in your recommended stack:',
    '',
  ];
  for (const e of stack) {
    if (isStackCustomToolEntry(e)) {
      lines.push(
        `- [${e.name}](${e.website}) - Start with the vendor's documentation from their homepage.`
      );
      continue;
    }
    const row = resolveEntry(e);
    lines.push(
      `- [${row.displayName}](${row.docsUrl}) - Official docs URL`
    );
  }
  lines.push('');
  return lines.join('\n');
}

/**
 * Always ends the markdown with a **Docs & Learning Path** that lists every `canonical_stack` entry
 * (LLM copy may only mention a subset; this replaces that block when present).
 */
export function ensureDocsLearningPathSection(md: string, stack: CanonicalStackEntry[]): string {
  const without = stripDocsLearningPathSection(md);
  return `${without.trimEnd()}\n\n${buildDocsLearningPathBody(stack)}`;
}

export function injectAssembledStackSections(
  llmBreakdownNoForecastOrStack: string,
  stack: CanonicalStackEntry[],
  toolJustifications: Record<string, string> = {}
): string {
  // Sanitize em dashes from inbound LLM prose AND from tool justifications
  // before they get woven into the assembled markdown. Belt-and-suspenders
  // for the prompt-side ban; see docs/text-workflow-audit-06-2026.md.
  const cleanLlm = stripEmDashes(llmBreakdownNoForecastOrStack);
  const cleanJustifications: Record<string, string> = {};
  for (const [k, v] of Object.entries(toolJustifications)) {
    cleanJustifications[k] = stripEmDashes(v);
  }
  const md = stripDuplicatePricingSections(cleanLlm);
  let cut = -1;
  for (const a of POST_EXECUTIVE_ANCHORS) {
    const i = md.indexOf(a);
    if (i >= 0 && (cut < 0 || i < cut)) cut = i;
  }
  const financial = buildFinancialForecastFromStack(stack);
  const rec = buildRecommendedStackFromStack(stack, cleanJustifications);
  let out: string;
  if (cut < 0) {
    out = [financial, rec, md].filter(Boolean).join('\n\n');
  } else {
    const head = md.slice(0, cut).trimEnd();
    const tail = md.slice(cut).trimStart();
    out = [head, financial, rec, tail].join('\n\n');
  }
  return ensureDocsLearningPathSection(out, stack);
}
