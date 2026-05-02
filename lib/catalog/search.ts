/**
 * Catalog retrieval for Step A candidate tools.
 *
 * What this file does:
 * - Uses Fuse.js to rank tools from `ALL_CATALOG_TOOLS` against user intent.
 * - Returns a bounded candidate set (`maxResults`, default 20) for prompt injection.
 *
 * Why this exists:
 * - Reduce token usage vs sending full catalog.
 * - Improve relevance using weighted fields (`displayName`, `tags`, `capabilities`,
 *   `ruleProfiles`, `category`, `bestFor`, `purpose`).
 *
 * Notes:
 * - This is search/retrieval only. Architect-rule decisions are not made here.
 * - If matches are sparse, core tools are appended to maintain stack completeness.
 */
import Fuse from 'fuse.js';
import { normalizeMention } from './normalize-mention';
import { ALL_CATALOG_TOOLS } from './data';
import type { CatalogTool } from './types';

const FUSE_KEYS = [
  { name: 'displayName', weight: 2.5 },
  { name: 'tags', weight: 2.0 },
  { name: 'capabilities', weight: 1.6 },
  { name: 'ruleProfiles', weight: 1.2 },
  { name: 'category', weight: 1.5 },
  { name: 'bestFor', weight: 1.0 },
  { name: 'purpose', weight: 1.0 },
];

// Extract pure text words from the user's prompt, ignoring punctuation and common stop words
function extractKeywords(text: string): string {
  // A crude way to isolate important words:
  const stopWords = new Set(['i', 'want', 'to', 'build', 'an', 'a', 'the', 'app', 'that', 'with', 'using', 'and', 'or', 'for', 'my', 'is', 'it']);
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !stopWords.has(w))
    .join(' ');
}

/** Append catalog id tokens when user text matches per-tool `aliases` (improves retrieval). */
function expandPromptForSearch(userPrompt: string): string {
  const blob = normalizeMention(userPrompt);
  const extra: string[] = [];
  for (const tool of ALL_CATALOG_TOOLS) {
    for (const alias of tool.aliases ?? []) {
      const ak = normalizeMention(alias);
      if (ak.length < 3) continue;
      if (blob.includes(ak)) extra.push(tool.id.replace(/-/g, ' '));
    }
  }
  const uniq = [...new Set(extra)];
  return uniq.length ? `${userPrompt} ${uniq.join(' ')}` : userPrompt;
}

// Initialize Fuse with the entire catalog
const fuse = new Fuse(ALL_CATALOG_TOOLS, {
  keys: FUSE_KEYS,
  threshold: 0.4, // Allows fuzzy matching without being overly generous
  ignoreLocation: true, // Matches words anywhere in the string
  useExtendedSearch: true,
});

/** Slightly looser Fuse instance for single-mention resolution (normalize-stack). */
const fuseFuzzy = new Fuse(ALL_CATALOG_TOOLS, {
  keys: FUSE_KEYS,
  threshold: 0.48,
  ignoreLocation: true,
  useExtendedSearch: true,
  includeScore: true,
});

/**
 * Best-effort fuzzy match for one vendor string (typos, spacing). Returns null when confidence is low or ambiguous.
 */
export function fuzzyMatchCatalogTool(query: string): CatalogTool | null {
  const q = query.trim();
  if (q.length < 2) return null;
  const results = fuseFuzzy.search(q, { limit: 5 });
  if (!results.length) return null;
  const top = results[0];
  const sc = top.score ?? 1;
  if (sc > 0.42) return null;
  if (results.length >= 2) {
    const sc2 = results[1].score ?? 1;
    const id0 = top.item.id;
    const id1 = results[1].item.id;
    if (id0 !== id1 && Math.abs(sc - sc2) < 0.008) {
      const pick = [top.item, results[1].item].sort((a, b) => a.id.localeCompare(b.id))[0];
      return pick;
    }
  }
  return top.item;
}

/**
 * Parses user input and mathematically selects the top tools most aligned with the request.
 * Always guarantees at least some core tools are returned to base the architecture around.
 */
export function searchTopTools(userPrompt: string, maxResults: number = 20): CatalogTool[] {
  if (!userPrompt.trim()) return ALL_CATALOG_TOOLS.slice(0, maxResults);

  const expanded = expandPromptForSearch(userPrompt);
  const keywords = extractKeywords(expanded);

  // If the query stripped too much, fall back to the raw prompt
  const query = keywords.length > 3 ? keywords : expanded;

  const results = fuse.search(query);
  
  const matchedTools = results.map((result) => result.item);

  // If the query was highly specific but returned almost nothing, pad it.
  // We should ALWAYS give the LLM enough tools to build a full stack.
  if (matchedTools.length < maxResults) {
    const existingIds = new Set(matchedTools.map(t => t.id));
    for (const coreTool of ALL_CATALOG_TOOLS) {
      if (matchedTools.length >= maxResults) break;
      if (coreTool.tier === 'core' && !existingIds.has(coreTool.id)) {
        matchedTools.push(coreTool);
        existingIds.add(coreTool.id);
      }
    }
  }

  return matchedTools.slice(0, maxResults);
}
