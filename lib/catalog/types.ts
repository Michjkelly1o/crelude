/**
 * Tool buckets aligned with `_tool_audit_scratchpad.step_1` / step_2 in
 * [lib/openai.ts](../openai.ts) BLUEPRINT_JSON_SCHEMA.
 */
export const TOOL_CATEGORIES = [
  'frontend_and_hosting',
  'ui_dev_tools',
  'database_and_backend',
  'authentication',
  'workflow_automation',
  'payments',
  'ai_and_llms',
  'email_and_messaging',
  'analytics_and_monitoring',
  'cms_and_content',
  'data_and_scraping',
  'devops_and_infrastructure',
  'core_dev_tools',
] as const;

export type ToolCategoryId = (typeof TOOL_CATEGORIES)[number];

/**
 * Display labels for the snake_case category ids. Single source of
 * truth for every surface that needs a human-readable category — the
 * Recommended Stack card pulls these via the LLM markdown, the ADR
 * panel pulls them server-side and bakes them into the cached
 * alternative entries. Adding a new entry to `TOOL_CATEGORIES` will
 * TypeScript-fail until the corresponding label is added here.
 */
export const CATEGORY_LABELS: Record<ToolCategoryId, string> = {
  frontend_and_hosting: 'Frontend & Hosting',
  ui_dev_tools: 'UI Dev Tools',
  database_and_backend: 'Database & Backend',
  authentication: 'Authentication',
  workflow_automation: 'Workflow Automation',
  payments: 'Payments',
  ai_and_llms: 'AI & LLMs',
  email_and_messaging: 'Email & Messaging',
  analytics_and_monitoring: 'Analytics & Monitoring',
  cms_and_content: 'CMS & Content',
  data_and_scraping: 'Data & Scraping',
  devops_and_infrastructure: 'DevOps & Infrastructure',
  core_dev_tools: 'Core Dev Tools',
};

export type CatalogTier = 'core' | 'extended';

/**
 * The CLIENT-SAFE subset of a catalog row.
 *
 * Why split: full catalog rows carry server-only data (purpose, bestFor,
 * tags, ruleProfiles, tier, documentation, estimatedCost) that are used
 * during LLM prompt assembly + rule engine scoring + financial markdown
 * — none of which run in the browser. Shipping those fields to every
 * client visitor bloats first-paint by an order of magnitude as the
 * catalog grows (213 tools today, design target 1000+).
 *
 * The fields below are the ones that ANY client surface actually reads
 * (`displayName`, `website`, `pricingUrl`, `pricing`, `category`,
 * `capabilities`, `aliases`). The remaining fields are typed onto
 * `CatalogToolFull` below and stay confined to `lib/catalog/data.ts`,
 * which now carries an `import 'server-only'` guard so a client import
 * fails at build time rather than silently shipping the full payload.
 *
 * `aliases` stays on the client tier because `resolveToolMention` runs
 * client-side from `FinancialToolCard` to map LLM-output names like
 * "Postgres" → "PostgreSQL". Cheapest field in the whole row.
 */
export type CatalogTool = {
  id: string;
  displayName: string;
  category: ToolCategoryId;
  website: string;
  /** Deterministic technical traits — needed client-side by n8n / db-schema capability checks. */
  capabilities: string[] | null;
  pricing: string;
  /** Optional URL linking directly to the tool's pricing page. */
  pricingUrl?: string | null;
  /** Optional alternate names / typos; resolved in [lookup.ts](lookup.ts) after normalizing text. */
  aliases?: string[];
};

/**
 * Full catalog row including the SERVER-ONLY fields used by pipeline
 * assembly, the rules engine, and search. Lives in
 * [data.ts](data.ts) which is `server-only` (build error if a client
 * file tries to import it).
 *
 * Anything that reads `tier`, `tierBadge`, `documentation`,
 * `estimatedCost`, `purpose`, `bestFor`, `tags`, or `ruleProfiles` must
 * use [lookup-server.ts](lookup-server.ts) instead of [lookup.ts].
 */
export type CatalogToolFull = CatalogTool & {
  /** Primary docs / learning URL (used for Docs & Learning Path; avoids LLM-invented links). */
  documentation: string;
  /** Policy-level labels used by rule engine prioritization. */
  ruleProfiles: string[] | null;
  tier: CatalogTier;
  tierBadge?: string;
  /** Programmatic cost breakdown for MVP math — no regex needed. */
  estimatedCost: { min: number; middle: number; max: number };
  purpose: string;
  bestFor: string;
  tags: string[];
};

/**
 * step_2 field names (single survivor per category).
 * Maps to ToolCategoryId in [survivors.ts](survivors.ts).
 *
 * Every category in TOOL_CATEGORIES must map 1:1 to a unique survivor field.
 * Sharing a survivor field across categories would lose the second tool when
 * a request hits multiple categories that resolve to the same key — the
 * exact failure mode that gave `data_and_scraping` users a `database_survivor`
 * label and the wrong workspace recommendation before this fix.
 */
export type SurvivorFieldId =
  | 'frontend_survivor'
  | 'ui_dev_survivor'
  | 'database_survivor'
  | 'auth_survivor'
  | 'automation_survivor'
  | 'payments_survivor'
  | 'ai_survivor'
  | 'email_survivor'
  | 'analytics_survivor'
  | 'cms_survivor'
  | 'data_scraping_survivor'
  | 'devops_survivor'
  | 'core_tools_survivor';

/** One display-style survivor string per `step_2` field (`"none"` = empty bucket). */
export type CategorySurvivorMap = Record<SurvivorFieldId, string | null>;
