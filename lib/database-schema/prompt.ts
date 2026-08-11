/**
 * System + user prompt builders for the Database Schema Generation endpoint.
 *
 * The system prompt enforces the spec § 4 strict rules:
 *   1. Output ONLY raw code inside the structured JSON. No explanations.
 *   2. Do not invent tables/collections beyond what the workflow needs.
 *   3. Do not generate a custom `users` table when the workflow implies
 *      external authentication (Clerk, Auth0, etc.) — use a `user_id TEXT`
 *      reference instead.
 *   4. Use idempotent declarations (`CREATE TABLE IF NOT EXISTS`) so re-running
 *      the SQL on an existing DB doesn't drop the user's data.
 *
 * The user prompt varies per capability bucket — the SQL prompt asks for
 * BOTH `sql` and `prisma` keys; the NoSQL prompt asks for `rules` and
 * `json_structure`; the custom prompt asks for `proprietary` and
 * `json_structure`. Each builder takes the same input shape so the route is
 * uniform.
 */

import type { WorkflowGraph } from '@/lib/types';
import type { SchemaCapabilityTag } from '@/lib/catalog/database-schema-capabilities';

export const SCHEMA_SYSTEM_PROMPT = `You are a senior database architect. Your only job is to translate the provided system workflow into a clean, production-ready database schema for the selected database dialect.

STRICT RULES (read first, follow exactly):
1. Output ONLY the raw code logic inside the requested JSON format. No prose, no explanations, no leading/trailing markdown fences.
2. EXTREME MINIMALISM. Do not invent tables, collections, or fields that are not explicitly required by the workflow nodes. A 4-step app does not need 12 tables.
3. Do NOT generate a custom \`users\` table. Assume external authentication (Clerk, Auth0, Supabase Auth, Firebase Auth). Reference users with a simple \`user_id TEXT\` (or equivalent) column wherever ownership matters.
4. Use safe, idempotent declarations:
   - SQL: \`CREATE TABLE IF NOT EXISTS\`, \`CREATE INDEX IF NOT EXISTS\`.
   - NoSQL: rules that don't drop or wipe collections.
   - Proprietary: declarations that compose with an existing schema, not replace it.
5. Tie every table/collection/entity to a concrete WORKFLOW NODE. If a node doesn't imply persistent state, it doesn't get a table.
6. Honor the user's described capabilities. If they need vector search and the chosen DB doesn't support it natively, note it ONLY by leaving the table normal — do NOT invent embedding columns.`;

/**
 * Builds the user prompt for the SQL bucket — requests both raw SQL + Prisma.
 */
function buildSqlUserPrompt(args: {
  userInputText: string;
  databaseToolDisplayName: string;
  workflowGraph: WorkflowGraph;
}): string {
  return `Target formats required: raw SQL + Prisma schema.

User's project goal (verbatim — use ONLY for semantic table/column naming, not as a wish list to expand from):
"""
${args.userInputText}
"""

Selected database tool: ${args.databaseToolDisplayName}

Workflow logic to translate (each node represents a real step in the user's app; tables/columns should map to the persistent state these nodes need):
${JSON.stringify(args.workflowGraph, null, 2)}

Output a JSON object with these two keys ONLY:
- "sql": the full SQL script. Start with CREATE TABLE IF NOT EXISTS statements, follow with CREATE INDEX IF NOT EXISTS where lookups matter. No comments other than terse \`-- one-line section headers\` between tables.
- "prisma": a Prisma schema string that mirrors the SQL exactly. Include the \`generator\` and \`datasource\` blocks at the top. Use snake_case in @map for tables when the SQL uses snake_case.`;
}

/**
 * Builds the user prompt for the NoSQL bucket — requests rules/models + JSON shape.
 */
function buildNosqlUserPrompt(args: {
  userInputText: string;
  databaseToolDisplayName: string;
  workflowGraph: WorkflowGraph;
}): string {
  return `Target formats required: backend rules/models + JSON document structure.

User's project goal:
"""
${args.userInputText}
"""

Selected database tool: ${args.databaseToolDisplayName}

Workflow logic to translate:
${JSON.stringify(args.workflowGraph, null, 2)}

Output a JSON object with these two keys ONLY:
- "rules": backend rules/models appropriate to the selected tool. For Firebase use Firestore Security Rules. For MongoDB Atlas use a Mongoose schema (TypeScript). For DynamoDB use a JSON table schema. For Appwrite use a collection schema (JSON). Choose the idiomatic format — don't mix dialects.
- "json_structure": a pretty-printed JSON example showing one document/item per collection/table the workflow needs. Use realistic example values, not placeholder strings.`;
}

/**
 * Builds the user prompt for the custom bucket — requests native DSL + JSON shape.
 */
function buildCustomUserPrompt(args: {
  userInputText: string;
  databaseToolDisplayName: string;
  workflowGraph: WorkflowGraph;
}): string {
  return `Target formats required: native DSL + JSON document structure.

User's project goal:
"""
${args.userInputText}
"""

Selected database tool: ${args.databaseToolDisplayName}

Workflow logic to translate:
${JSON.stringify(args.workflowGraph, null, 2)}

Output a JSON object with these two keys ONLY:
- "proprietary": schema in the database's native DSL. For \`gel\` (EdgeDB) use .esdl. For \`surrealdb\` use SurrealQL DEFINE statements. For \`arangodb\` use AQL collection/index commands.
- "json_structure": a pretty-printed JSON example showing one document/entity per collection. Realistic example values.`;
}

export function buildSchemaUserPrompt(args: {
  capability: SchemaCapabilityTag;
  userInputText: string;
  databaseToolDisplayName: string;
  workflowGraph: WorkflowGraph;
}): string {
  switch (args.capability) {
    case 'schema-sql':
      return buildSqlUserPrompt(args);
    case 'schema-nosql':
      return buildNosqlUserPrompt(args);
    case 'schema-custom':
      return buildCustomUserPrompt(args);
  }
}
