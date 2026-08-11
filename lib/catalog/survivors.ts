import type { SurvivorFieldId, ToolCategoryId } from './types';

export const TOOL_CATEGORY_TO_SURVIVOR_FIELD: Record<ToolCategoryId, SurvivorFieldId> = {
  frontend_and_hosting: 'frontend_survivor',
  ui_dev_tools: 'ui_dev_survivor',
  database_and_backend: 'database_survivor',
  authentication: 'auth_survivor',
  workflow_automation: 'automation_survivor',
  payments: 'payments_survivor',
  ai_and_llms: 'ai_survivor',
  email_and_messaging: 'email_survivor',
  analytics_and_monitoring: 'analytics_survivor',
  cms_and_content: 'cms_survivor',
  // Dedicated survivor field per category. Previously these collapsed into
  // `database_survivor` / `frontend_survivor` / `ui_dev_survivor`, which
  // poisoned workspace recommendations: a data-scraping-only request would
  // surface as a database stack in Step 2 output.
  data_and_scraping: 'data_scraping_survivor',
  devops_and_infrastructure: 'devops_survivor',
  core_dev_tools: 'core_tools_survivor',
} as const;

const survivorFieldToCategory = Object.fromEntries(
  Object.entries(TOOL_CATEGORY_TO_SURVIVOR_FIELD).map(([cat, f]) => [f, cat as ToolCategoryId])
) as Record<SurvivorFieldId, ToolCategoryId>;

export function toolCategoryIdFromSurvivorField(
  field: SurvivorFieldId
): ToolCategoryId {
  return survivorFieldToCategory[field];
}
