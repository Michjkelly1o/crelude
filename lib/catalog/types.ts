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
] as const;

export type ToolCategoryId = (typeof TOOL_CATEGORIES)[number];

export type CatalogTier = 'core' | 'extended';

/** One row in the merged product catalog. */
export type CatalogTool = {
  id: string;
  displayName: string;
  category: ToolCategoryId;
  website: string;
  /** Primary docs / learning URL (used for Docs & Learning Path; avoids LLM-invented links). */
  documentation: string;
  /** Deterministic technical traits for backend rules. */
  capabilities: string[];
  /** Policy-level labels used by rule engine prioritization. */
  ruleProfiles: string[];
  tier: CatalogTier;
  tierBadge?: string;
  pricing: string;
  /** Programmatic cost breakdown for MVP math — no regex needed. */
  estimatedCost: { min: number; middle: number; max: number };
  purpose: string;
  bestFor: string;
  tags: string[];
  /** Optional alternate names / typos; resolved in [lookup.ts](lookup.ts) after normalizing text. */
  aliases?: string[];
};

/**
 * step_2 field names (single survivor per category).
 * Maps to ToolCategoryId in [survivors.ts](survivors.ts).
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
  | 'cms_survivor';

/** One display-style survivor string per `step_2` field (`"none"` = empty bucket). */
export type CategorySurvivorMap = Record<SurvivorFieldId, string | null>;
