/**
 * Server-side context assembler for the AI Prompts feature.
 *
 * Pure function. Builds the LLM's user-prompt payload from existing
 * blueprint data + the matched convention lock. NO LLM, NO network.
 *
 * See [docs/Feature-Specification-AI-Prompts.md](../../docs/Feature-Specification-AI-Prompts.md)
 * § 6 for the full design.
 */
import 'server-only';

import { getToolByIdFull } from '@/lib/catalog/lookup-server';
import {
  expandCanonicalStackEntries,
  isStackCustomToolEntry,
  type CanonicalStackEntry,
} from '@/lib/schemas/project-plan';
import type { WorkflowGraph } from '@/lib/types';

import type { ConventionLock } from './convention-loader';

const USER_INPUT_CAP = 600;
const SCHEMA_DIGEST_CAP = 2000;

export type CanonicalStackContextEntry = {
  id: string;
  displayName: string;
  category: string;
  /** Catalog purpose OR `'User-added tool.'`. */
  purpose: string;
  /** Catalog bestFor OR `''`. */
  bestFor: string;
  /** Catalog documentation URL OR `''`. */
  documentation: string;
  isCatalogTool: boolean;
};

export type AssembledContext = {
  blueprintTitle: string;
  /** Capped at 600 chars (spec § 6 — same posture as the ADR context). */
  userInputText: string;
  canonicalStack: CanonicalStackContextEntry[];
  /** Compact text rendering of nodes + edges. */
  workflowDigest: string;
  /** Truncated schema body if a cache exists; null otherwise. */
  databaseSchemaDigest: string | null;
  matchedConventionLock: {
    id: string;
    displayName: string;
    body: string;
  } | null;
  /** Set of allowed `tool_id` values for the safety contract. */
  allowedToolIds: Set<string>;
};

/**
 * Build the context payload the LLM prompt consumes.
 *
 * `allowedToolIds` is captured here so the safety contract in the route
 * has the exact same allow-list the prompt advertised — no drift.
 */
export function assembleContext(args: {
  blueprintTitle: string;
  userInputText: string;
  canonicalStack: readonly CanonicalStackEntry[];
  workflowGraph: WorkflowGraph;
  /** Output of `parseDatabaseSchemaCache` — may be null for blueprints without a DB. */
  databaseSchemaCacheRaw: unknown;
  matchedLock: ConventionLock | null;
}): AssembledContext {
  const allowedToolIds = new Set<string>();

  // ── 1. Hydrate canonical_stack into context entries ─────────────────
  const { catalogIds, customTools } = expandCanonicalStackEntries(args.canonicalStack);
  const stackEntries: CanonicalStackContextEntry[] = [];

  for (const id of catalogIds) {
    const tool = getToolByIdFull(id);
    if (!tool) continue; // catalog drift — silently drop
    stackEntries.push({
      id: tool.id,
      displayName: tool.displayName,
      category: tool.category,
      purpose: tool.purpose,
      bestFor: tool.bestFor,
      documentation: tool.documentation,
      isCatalogTool: true,
    });
    allowedToolIds.add(tool.id);
  }
  for (const custom of customTools) {
    const customId = `custom:${custom.name}`;
    stackEntries.push({
      id: customId,
      displayName: custom.name,
      category: 'custom',
      purpose: 'User-added tool.',
      bestFor: '',
      documentation: '',
      isCatalogTool: false,
    });
    allowedToolIds.add(customId);
  }

  // ── 2. Compress workflow graph into a compact text representation ───
  const workflowDigest = compressWorkflowGraph(args.workflowGraph);

  // ── 3. Truncate schema if present ───────────────────────────────────
  const databaseSchemaDigest = digestDatabaseSchemaCache(args.databaseSchemaCacheRaw);

  // ── 4. Pull lock body verbatim ──────────────────────────────────────
  const matchedConventionLock = args.matchedLock
    ? {
        id: args.matchedLock.id,
        displayName: args.matchedLock.displayName,
        body: args.matchedLock.body,
      }
    : null;

  return {
    blueprintTitle: args.blueprintTitle,
    userInputText: capUserInput(args.userInputText),
    canonicalStack: stackEntries,
    workflowDigest,
    databaseSchemaDigest,
    matchedConventionLock,
    allowedToolIds,
  };
}

// Re-export helper used by the route for resolving custom-tool entries.
export { isStackCustomToolEntry };

// ─────────────────────────────────────────────────────────────────────────────
// Internals
// ─────────────────────────────────────────────────────────────────────────────

function capUserInput(s: string): string {
  if (s.length <= USER_INPUT_CAP) return s;
  return `${s.slice(0, USER_INPUT_CAP).trim()}…`;
}

/**
 * Render the workflow graph as a compact text digest. Avoids embedding
 * the full JSON blob — keeps prompt size predictable on long workflows
 * while preserving the *sequencing + dependency* structure the LLM
 * needs to write the build steps in the right order.
 */
function compressWorkflowGraph(graph: WorkflowGraph): string {
  if (!graph || (graph.nodes.length === 0 && graph.edges.length === 0)) {
    return '(no workflow)';
  }
  const lines: string[] = [];
  lines.push('NODES:');
  for (const n of graph.nodes) {
    const label = (n.data?.label ?? '').trim() || '(unlabeled)';
    const role = n.role ?? 'primary';
    const subtext = (n.data?.subtext ?? '').trim();
    lines.push(`  ${n.id}: "${label}" [role=${role}]${subtext ? ` — ${subtext}` : ''}`);
  }
  if (graph.edges.length > 0) {
    lines.push('EDGES:');
    for (const e of graph.edges) {
      const kind = e.kind ?? 'flow';
      const slot = e.dependency_slot ? `, slot=${e.dependency_slot}` : '';
      const lbl = e.label ? `, label="${e.label}"` : '';
      lines.push(`  ${e.source} → ${e.target} [kind=${kind}${slot}${lbl}]`);
    }
  }
  return lines.join('\n');
}

/**
 * Extract a single representative schema snippet from the database
 * schema cache. The cache is keyed by tool id; we pick the first
 * legible entry and truncate to `SCHEMA_DIGEST_CAP` chars.
 *
 * Reads defensively — the cache structure is the DB schema feature's
 * concern, so we accept `unknown` and bail on any shape surprise.
 */
function digestDatabaseSchemaCache(raw: unknown): string | null {
  if (raw == null || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  for (const value of Object.values(obj)) {
    if (value == null || typeof value !== 'object') continue;
    const v = value as Record<string, unknown>;
    // SQL bucket
    if (typeof v.sql === 'string') return truncate(v.sql, SCHEMA_DIGEST_CAP);
    // NoSQL bucket
    if (typeof v.rules === 'string') return truncate(v.rules, SCHEMA_DIGEST_CAP);
    // Custom dialect bucket
    if (typeof v.proprietary === 'string') return truncate(v.proprietary, SCHEMA_DIGEST_CAP);
  }
  return null;
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return `${s.slice(0, max)}\n…(truncated — full schema available in the user's blueprint)`;
}
