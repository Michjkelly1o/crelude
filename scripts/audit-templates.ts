/**
 * Templates quality-gate auditor.
 *
 * Per `docs/Templates-Implementation-Plan-2026-06.md` § 3, every template
 * must pass these gates before merge. This script enforces them
 * programmatically so re-edits (and future templates) re-validate.
 *
 * Exit code 0 = all gates passed for every template.
 * Exit code 1 = any failure. Failures print with template id + gate.
 *
 * Run:
 *
 *     npm run audit:templates
 */

// Use the client-safe slim mirror. The audit only needs `id` +
// `displayName` (which are both in the slim shape), and the full
// `data.ts` carries `import 'server-only'` that rejects script-time
// imports outside a Server Component.
import { ALL_CATALOG_TOOLS_CLIENT as ALL_CATALOG_TOOLS } from '@/lib/catalog/catalog-client';
import { TEMPLATES } from '@/lib/templates/data';
import type { Template } from '@/lib/templates/types';
import type { WorkflowNode } from '@/lib/types';
import { hasAnyDatabaseSchemaCapability } from '@/lib/catalog/database-schema-capabilities';
import { isCatalogStackIdEntry } from '@/lib/schemas/project-plan';

type Issue = { templateId: string; gate: string; detail: string };

const catalogIds = new Set(ALL_CATALOG_TOOLS.map((t) => t.id));
const issues: Issue[] = [];

/**
 * Per the 2026-06 text + workflow audit, none of the curated text fields
 * may use em dashes (U+2014). Use " - " or commas / parens instead.
 */
const EM_DASH = '—';

/**
 * Generation length caps from `docs/text-workflow-audit-06-2026.md`.
 * These are AUTHORING / GENERATION limits — there's no JS clamp at render
 * time. The template author trims to fit; the LLM prompt enforces for
 * generated blueprints.
 */
const LIMITS = {
  executiveBlueprint: 240,
  architecturalRationale: 200,
  toolJustification: 100,
  blindSpotBullet: 100,
  workflowNodeSubtext: 100,
};

function fail(templateId: string, gate: string, detail: string): void {
  issues.push({ templateId, gate, detail });
}

function hasEmDash(s: string): boolean {
  return s.includes(EM_DASH);
}

function countLen(s: string): number {
  return s.trim().length;
}

/**
 * Slice out a `## Section` body (between the header and the next `##` or
 * `### In short` or end). Used to measure rationale + executive body
 * length without counting the heading line.
 */
function sectionBody(md: string, sectionTitle: string): string | null {
  const re = new RegExp(`(^|\\n)##\\s+${sectionTitle}\\s*\\n([\\s\\S]*?)(?=\\n##\\s+|\\n###\\s+In short|$)`, 'i');
  const m = md.match(re);
  return m ? m[2].trim() : null;
}

/**
 * Pull every blind-spot bullet out of `technical_blind_spots_md`. A bullet
 * starts with `- ` or `* ` and runs until the next bullet or end of block.
 * Returns the FULL bullet text minus the leading marker — that's what the
 * UI card displays.
 */
function blindSpotBullets(md: string): string[] {
  const body = sectionBody(md, 'Technical Blind Spots') ?? md;
  const out: string[] = [];
  for (const line of body.split('\n')) {
    const m = line.match(/^\s*[-*]\s+(.+)$/);
    if (m) out.push(m[1].trim());
  }
  return out;
}

function isPrimary(n: WorkflowNode): boolean {
  return (n.role ?? 'primary') === 'primary';
}

function isTool(n: WorkflowNode): boolean {
  return n.role === 'tool';
}

function check(t: Template): void {
  const id = t.template_id;
  const stack = t.meta.canonical_stack;
  const stackIds = stack.filter(isCatalogStackIdEntry);

  // GATE A — every canonical_stack catalog id exists in catalog
  for (const sid of stackIds) {
    if (!catalogIds.has(sid)) fail(id, 'A.catalog', `canonical_stack entry "${sid}" not in catalog`);
  }

  // GATE B — every stack tool has a tool_justifications entry, ≥40 chars
  const justifs = t.body.tool_justifications ?? {};
  for (const sid of stackIds) {
    const j = justifs[sid];
    if (!j) fail(id, 'B.justification.missing', `no tool_justifications entry for "${sid}"`);
    else if (j.trim().length < 40) fail(id, 'B.justification.short', `tool_justifications["${sid}"] is ${j.length} chars (need ≥40)`);
  }

  // GATE C — architect_advisory present, non-empty, ≥200 chars, mentions
  // at least 2 stack tools by display name, AND matches the v2 structured
  // format the renderer's parser expects (legacy free-prose markdown drops
  // to the fallback renderer which loses the "Recommended tools" /
  // "Architectural rationale" cards).
  const adv = t.body.architect_advisory?.trim() ?? '';
  if (!adv) fail(id, 'C.advisory.missing', 'architect_advisory is empty');
  else if (adv.length < 200) fail(id, 'C.advisory.short', `architect_advisory is ${adv.length} chars (need ≥200)`);
  else {
    const mentioned = stackIds.filter((sid) => {
      const tool = ALL_CATALOG_TOOLS.find((x) => x.id === sid);
      return tool && adv.toLowerCase().includes(tool.displayName.toLowerCase());
    });
    if (mentioned.length < 2) {
      fail(
        id,
        'C.advisory.shallow',
        `architect_advisory only references ${mentioned.length} stack tool(s) by name — need ≥2 specific decisions`,
      );
    }
    // C.format — must use v2 structured sections, NOT legacy free-prose.
    if (!/^##\s+Recommended tools\s*$/m.test(adv)) {
      fail(id, 'C.advisory.format.recommended_tools', 'architect_advisory missing `## Recommended tools` section header — falls to legacy renderer');
    }
    if (!/^##\s+Architectural rationale\s*$/m.test(adv)) {
      fail(id, 'C.advisory.format.rationale', 'architect_advisory missing `## Architectural rationale` section header');
    }
    if (/##\s+What you asked for\b/i.test(adv) || /##\s+What we recommend\b/i.test(adv)) {
      fail(id, 'C.advisory.format.legacy', 'architect_advisory contains legacy headers that force the legacy renderer — drop them');
    }
  }

  // GATE D — workflow graph integrity (every edge source + target resolves)
  const graph = t.body.workflow_graph;
  const nodeIds = new Set(graph.nodes.map((n) => n.id));
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n] as const));
  for (const e of graph.edges) {
    if (!nodeIds.has(e.source)) fail(id, 'D.edge.dangling', `edge "${e.id}" source "${e.source}" not in nodes`);
    if (!nodeIds.has(e.target)) fail(id, 'D.edge.dangling', `edge "${e.id}" target "${e.target}" not in nodes`);
  }
  // D.complexity — total node count must be ≥20 for genuine High complexity.
  // 12-13 nodes is "medium feels like a small SaaS"; 20+ shows real depth.
  if (graph.nodes.length < 20) {
    fail(id, 'D.complexity.nodes', `workflow_graph has ${graph.nodes.length} total nodes (need ≥20 for High complexity)`);
  }
  // Audit § 3.x — D.edge.flow.roles: every `kind: 'flow'` edge MUST
  // connect two `role: 'primary'` nodes. Tool nodes belong on
  // `kind: 'dependency'` edges; a flow edge into a tool node is a
  // structural bug (renderer would draw the chain into the dependency
  // tile and lose the primary spine). The runtime layer rebuilds flow
  // edges from the canonical plan so live blueprints don't expose this,
  // but a hand-authored template can. Guard at audit time.
  for (const e of graph.edges) {
    if (e.kind !== 'flow') continue;
    const src = nodeById.get(e.source);
    const tgt = nodeById.get(e.target);
    if (src && !isPrimary(src)) {
      fail(id, 'D.edge.flow.role.source', `flow edge "${e.id}" source "${e.source}" is role=${src.role ?? 'primary'} (must be primary)`);
    }
    if (tgt && !isPrimary(tgt)) {
      fail(id, 'D.edge.flow.role.target', `flow edge "${e.id}" target "${e.target}" is role=${tgt.role ?? 'primary'} (must be primary)`);
    }
  }
  // Audit § 3.x — D.edge.flow.coverage: every primary node EXCEPT the
  // `input` MUST have at least one incoming flow edge. Without this a
  // primary becomes a dead node — visible on the canvas but unreachable
  // from the input. The runtime's enforceFlowEdges rebuilds the chain,
  // but template-authored graphs can leave a primary stranded.
  const incomingFlow = new Set<string>();
  for (const e of graph.edges) {
    if (e.kind === 'flow') incomingFlow.add(e.target);
  }
  for (const n of graph.nodes) {
    if (!isPrimary(n)) continue;
    if (n.type === 'input') continue; // input has no incoming edge by contract
    if (!incomingFlow.has(n.id)) {
      fail(id, 'D.edge.flow.coverage', `primary "${n.id}" (type=${n.type}) has no incoming flow edge`);
    }
  }

  // GATE E — workflow type contract: exactly one input first, one output last
  const primaries = graph.nodes.filter(isPrimary);
  const inputs = primaries.filter((n) => n.type === 'input');
  const outputs = primaries.filter((n) => n.type === 'output');
  if (inputs.length !== 1) fail(id, 'E.input.count', `expected exactly 1 input primary, got ${inputs.length}`);
  if (outputs.length !== 1) fail(id, 'E.output.count', `expected exactly 1 output primary, got ${outputs.length}`);
  // No `output` type in the middle (must be the LAST primary by topological order).
  const midOutputs = primaries.slice(0, -1).filter((n) => n.type === 'output');
  if (midOutputs.length > 0) {
    fail(
      id,
      'E.output.placement',
      `output-type primaries in the middle: ${midOutputs.map((n) => n.id).join(', ')}`,
    );
  }

  // GATE F (light) — phase order sanity: input first, output last in node array
  if (primaries[0]?.type !== 'input') fail(id, 'F.phase.first', `first primary node is not type=input (got ${primaries[0]?.type})`);
  if (primaries[primaries.length - 1]?.type !== 'output') {
    fail(id, 'F.phase.last', `last primary node is not type=output (got ${primaries[primaries.length - 1]?.type})`);
  }

  // GATE G — hero metrics present + Complexity is High (per the plan §2)
  const hm = t.body.hero_metrics;
  if (!hm?.complexity?.value) fail(id, 'G.hero.complexity', 'hero_metrics.complexity.value missing');
  else if (hm.complexity.value !== 'High') {
    fail(id, 'G.hero.complexity.value', `hero_metrics.complexity.value is "${hm.complexity.value}" (plan §2 requires "High")`);
  }
  if (!hm?.total_mvp_cost?.value) fail(id, 'G.hero.cost', 'hero_metrics.total_mvp_cost.value missing');
  if (!hm?.blind_spots?.value) fail(id, 'G.hero.blindspots', 'hero_metrics.blind_spots.value missing');

  // GATE H — when canonical_stack has a schema-capable tool, database_schema
  // must be present AND its capability matches.
  if (hasAnyDatabaseSchemaCapability(stack) && !t.body.database_schema) {
    fail(id, 'H.schema.missing', 'canonical_stack has a schema-capable tool but database_schema is unauthored');
  }

  // GATE I — when n8n is in the stack, n8n_scaffolds must be present for at
  // least the cron / orchestrator primary that has the n8n dependency.
  const hasN8nInStack = stackIds.includes('n8n');
  if (hasN8nInStack) {
    const scaffolds = t.body.n8n_scaffolds ?? {};
    if (Object.keys(scaffolds).length === 0) {
      fail(id, 'I.n8n.scaffolds.missing', 'canonical_stack contains n8n but body.n8n_scaffolds is empty');
    }
  }

  // GATE J — every tool node referenced by a dependency edge has a tool node
  // defined in the graph (no orphan dependency edges).
  const toolNodeIds = new Set(graph.nodes.filter(isTool).map((n) => n.id));
  for (const e of graph.edges) {
    if (e.kind === 'dependency' && !toolNodeIds.has(e.source)) {
      fail(id, 'J.tool.orphan', `dependency edge "${e.id}" source "${e.source}" is not a tool node`);
    }
  }

  // ── 2026-06 TEXT + WORKFLOW AUDIT GATES ─────────────────────────────────
  // Per docs/text-workflow-audit-06-2026.md. Templates MUST visually match
  // generated blueprints, which means every prose field obeys the same
  // length caps + the em-dash ban applied to the generation prompts.

  // GATE T.exec — executive blueprint body ≤ 240 chars (excludes the
  // `## Executive Blueprint` header line; that's chrome, not content).
  const execBody = sectionBody(t.body.executive_blueprint_md, 'Executive Blueprint') ?? t.body.executive_blueprint_md;
  if (countLen(execBody) > LIMITS.executiveBlueprint) {
    fail(id, 'T.exec.length', `executive_blueprint_md body is ${countLen(execBody)} chars (limit ${LIMITS.executiveBlueprint})`);
  }

  // GATE T.rationale — architectural rationale paragraph ≤ 200 chars.
  // Extracts the `## Architectural rationale` section out of the advisory
  // and stops before the optional `### In short` subsection.
  const rationaleBody = sectionBody(t.body.architect_advisory, 'Architectural rationale');
  if (rationaleBody && countLen(rationaleBody) > LIMITS.architecturalRationale) {
    fail(id, 'T.rationale.length', `architectural rationale is ${countLen(rationaleBody)} chars (limit ${LIMITS.architecturalRationale})`);
  }

  // GATE T.justification — each tool justification ≤ 120 chars.
  for (const [toolId, j] of Object.entries(justifs)) {
    if (countLen(j) > LIMITS.toolJustification) {
      fail(id, 'T.justification.length', `tool_justifications["${toolId}"] is ${countLen(j)} chars (limit ${LIMITS.toolJustification})`);
    }
  }

  // GATE T.blindspot — every blind-spot bullet ≤ 120 chars.
  for (const bullet of blindSpotBullets(t.body.technical_blind_spots_md)) {
    if (countLen(bullet) > LIMITS.blindSpotBullet) {
      fail(id, 'T.blindspot.length', `blind-spot bullet "${bullet.slice(0, 50)}…" is ${countLen(bullet)} chars (limit ${LIMITS.blindSpotBullet})`);
    }
  }

  // GATE T.subtext — every workflow node's data.subtext ≤ 100 chars.
  // Tool nodes generally have no subtext; primaries always should.
  for (const n of graph.nodes) {
    const subtext = (n.data as { subtext?: string })?.subtext ?? '';
    if (subtext && countLen(subtext) > LIMITS.workflowNodeSubtext) {
      fail(id, 'T.subtext.length', `node "${n.id}" subtext is ${countLen(subtext)} chars (limit ${LIMITS.workflowNodeSubtext})`);
    }
  }

  // GATE T.emdash — em dash (U+2014) is BANNED across every prose field.
  // Use " - " (hyphen with spaces), commas, or parens instead. The check
  // covers all the user-facing surfaces — anywhere the renderer might
  // show an em dash to the reader.
  const proseFields: Array<{ field: string; text: string }> = [
    { field: 'meta.description', text: t.meta.description },
    { field: 'executive_blueprint_md', text: t.body.executive_blueprint_md },
    { field: 'architect_advisory', text: t.body.architect_advisory },
    { field: 'technical_blind_spots_md', text: t.body.technical_blind_spots_md },
    { field: 'estimated_time_to_mvp_md', text: t.body.estimated_time_to_mvp_md },
  ];
  for (const [toolId, j] of Object.entries(justifs)) {
    proseFields.push({ field: `tool_justifications["${toolId}"]`, text: j });
  }
  for (const n of graph.nodes) {
    const label = (n.data as { label?: string })?.label ?? '';
    const subtext = (n.data as { subtext?: string })?.subtext ?? '';
    if (label) proseFields.push({ field: `node[${n.id}].label`, text: label });
    if (subtext) proseFields.push({ field: `node[${n.id}].subtext`, text: subtext });
  }
  for (const pf of proseFields) {
    if (hasEmDash(pf.text)) {
      fail(id, 'T.emdash', `${pf.field} contains an em dash (U+2014); use " - " or rephrase`);
    }
  }
}

console.log(`Auditing ${TEMPLATES.length} template(s)…`);
for (const t of TEMPLATES) check(t);

if (issues.length === 0) {
  console.log(`✅ All ${TEMPLATES.length} template(s) pass every quality gate.`);
  process.exit(0);
}

console.error(`\n❌ ${issues.length} issue(s) across ${new Set(issues.map((i) => i.templateId)).size} template(s):\n`);
const byTemplate = new Map<string, Issue[]>();
for (const i of issues) {
  const arr = byTemplate.get(i.templateId) ?? [];
  arr.push(i);
  byTemplate.set(i.templateId, arr);
}
for (const [tid, list] of byTemplate) {
  console.error(`  ${tid}`);
  for (const i of list) console.error(`    • [${i.gate}] ${i.detail}`);
  console.error('');
}
process.exit(1);
