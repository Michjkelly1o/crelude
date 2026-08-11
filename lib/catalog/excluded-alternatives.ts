/**
 * Tools that the deterministic filter WOULD match via category +
 * capability overlap, but should NOT be surfaced as alternatives to the
 * keyed tool. Used to suppress known false positives without disabling
 * the entire filter for the clicked tool. Powers the Architecture
 * Decision Records feature — see
 * [docs/Feature-Specification-Architecture-Decision-Records.md](../../docs/Feature-Specification-Architecture-Decision-Records.md)
 * § 5.2 for the full design.
 *
 * Format:
 *   - KEY: clicked tool's catalog id (kebab-case slug).
 *   - VALUE: array of catalog ids to EXCLUDE from the candidate pool for
 *     this clicked tool.
 *
 * Common reasons for an entry:
 *   - The keyed tool is **misfiled into a category** (e.g., Cerbos is an
 *     authorization policy engine filed under `authentication`; the
 *     other 11 tools in that category are real authentication providers
 *     and aren't useful as alternatives to Cerbos).
 *   - The keyed tool has the matching capability INCIDENTALLY but
 *     operates at a different abstraction level (e.g., Helicone has the
 *     `text-generation` capability because it observes text-gen traffic,
 *     not because it generates text).
 *   - The keyed tool serves a different user segment or job-to-be-done
 *     than the would-be alternatives (e.g., analytics-flavored databases
 *     like ClickHouse are not real substitutes for transactional
 *     Postgres-hosted databases like Neon).
 *
 * Why this file lives in code (not in Supabase):
 *   - Same rationale as `comparison-clusters.ts` — relationship metadata
 *     belongs out of the Supabase sync flow so it survives
 *     `npm run sync-catalog`.
 *
 * Maintenance policy:
 *   - Add an entry the moment a bad pair is observed in production.
 *   - ~20-40 entries expected at the 217-tool catalog size. If the count
 *     grows past ~60, that signals the filter itself is too loose —
 *     revisit `filterAlternativesDeterministic` rather than papering
 *     over with more exclusions.
 *   - Entries here are checked LAST in the filter pipeline. They cannot
 *     resurrect a tool that the category/capability gate already dropped
 *     — only suppress one that would otherwise pass.
 *
 * Scope note:
 *   - The filter runs only for tools WITHOUT a `COMPARISON_CLUSTERS`
 *     entry. So exclusions here matter most for the "long-tail"
 *     non-clustered tools (cerbos, helicone, react-flow, clickhouse,
 *     etc.) where the filter is the only line of defense against weak
 *     suggestions. Clustered tools (like Stripe, Clerk, Next.js) get
 *     their alternatives from the hand-curated cluster, so the
 *     filter+exclusions path doesn't apply.
 *
 * Integrity:
 *   - All ids referenced here must resolve in the live catalog. Unknown
 *     ids are silently ignored at read time (catalog drift is not a
 *     crash bug). The Phase 3 unit test asserts every id resolves so
 *     drift becomes a CI break.
 */

export const EXCLUDED_AS_ALTERNATIVES: Readonly<Record<string, readonly string[]>> = {
  // ── Authentication — authorization/policy engine, not an auth provider ──
  //   Cerbos is filed in `authentication` because it carries `auth-managed`
  //   + `auth-self-hosted` capability tags, but its actual job is RBAC
  //   policy evaluation — used WITH an auth provider, not instead of one.
  //   None of the real auth providers are alternatives to Cerbos.
  cerbos: [
    'clerk',
    'kinde',
    'stytch',
    'supabase-auth',
    'auth-js',
    'propelauth',
    'frontegg',
    'descope',
    'hanko',
    'zitadel',
    'casdoor',
  ],

  // ── AI — LLM observability / evals platforms, not text-gen APIs ────
  //   These tools sit ABOVE the frontier APIs (logging, evaluation,
  //   orchestration) rather than competing with them. Suggesting a
  //   frontier API as an alternative to Helicone would mislead the user
  //   into thinking they could swap one for the other.
  helicone: [
    'openai-api',
    'anthropic-claude-api',
    'google-gemini-api',
    'deepseek-api',
    'mistral-ai-api',
    'cohere-api',
    'moonshot-kimi-api',
    'perplexity-api',
  ],
  langchain: [
    'openai-api',
    'anthropic-claude-api',
    'google-gemini-api',
    'deepseek-api',
    'mistral-ai-api',
    'cohere-api',
    'moonshot-kimi-api',
  ],
  braintrust: [
    'openai-api',
    'anthropic-claude-api',
    'google-gemini-api',
    'deepseek-api',
    'mistral-ai-api',
    'cohere-api',
  ],

  // ── CMS — react-flow is a graph viz library, not a CMS ─────────────
  //   Filed in `cms_and_content` because of `ui-components` overlap,
  //   but its job (drawing node-edge diagrams) has nothing to do with
  //   structured content management.
  'react-flow': ['prismic', 'tinacms', 'hygraph', 'cosmic-js'],

  // ── Database — analytics-shaped DBs vs transactional Postgres ──────
  //   ClickHouse / DuckDB / Materialize / MotherDuck / Tinybird /
  //   QuestDB all expose a SQL surface and live in `database_and_backend`,
  //   but they're columnar/streaming/analytic engines. A user clicking
  //   one of them is doing analytics, not transactional CRUD; Neon /
  //   Xata / Supabase aren't real swaps. (Each of these tools has its
  //   own analytics-DB cluster space — leave the LLM to suggest from
  //   the filter's remaining matches.)
  clickhouse: ['neon', 'xata', 'supabase', 'cockroachdb', 'turso'],
  duckdb: ['neon', 'xata', 'supabase', 'cockroachdb', 'turso'],
  materialize: ['neon', 'xata', 'supabase', 'cockroachdb', 'turso'],
  motherduck: ['neon', 'xata', 'supabase', 'cockroachdb', 'turso'],
  tinybird: ['neon', 'xata', 'supabase', 'cockroachdb', 'turso'],
  questdb: ['neon', 'xata', 'supabase', 'cockroachdb', 'turso'],

  // ── Database — workflow engine misfiled as database ────────────────
  //   Temporal is a durable workflow engine; it carries `workflow-builder`
  //   + `serverless-compute` capability tags and lives in `database_and_backend`,
  //   but no actual database is a real alternative.
  temporal: ['neon', 'xata', 'supabase', 'cockroachdb', 'turso', 'firebase'],

  // ── Core dev tools — misfiled build / test infrastructure ──────────
  //   Turborepo is a monorepo build orchestrator. Vitest is a unit-test
  //   runner. Playwright is an E2E browser-automation framework. None
  //   of them are interchangeable with API-inspection tools (Insomnia,
  //   Hoppscotch, Apidog, Yaak, Stoplight).
  turborepo: ['insomnia', 'hoppscotch', 'apidog', 'yaak', 'stoplight'],
  vitest: ['insomnia', 'hoppscotch', 'apidog', 'yaak', 'stoplight'],
  playwright: ['insomnia', 'hoppscotch', 'apidog', 'yaak', 'stoplight'],

  // ── UI dev tools — design / dev environment, not component lib ─────
  //   Storybook is a component-development workbench; Figma is a vector
  //   design tool. Neither is a runtime UI component library.
  storybook: [
    'shadcn-ui',
    'material-ui',
    'chakra-ui-pro',
    'mantine',
    'daisyui',
    'radix-ui',
    'headless-ui',
  ],
  figma: ['shadcn-ui', 'material-ui', 'chakra-ui-pro', 'mantine', 'daisyui'],

  // ── UI dev tools — data fetching + state management ────────────────
  //   TanStack Query is a data-fetching/cache library; Zustand is a
  //   state-management library. They sit in `ui_dev_tools` due to their
  //   `frontend-framework` capability tag, but a user using either of
  //   them is solving a different problem than the headless / themed
  //   component-library question.
  'tanstack-query': [
    'ariakit',
    'ark-ui',
    'melt-ui',
    'motion',
    'stylex',
    'tamagui',
    'zag-js',
  ],
  zustand: [
    'ariakit',
    'ark-ui',
    'melt-ui',
    'motion',
    'stylex',
    'tamagui',
    'zag-js',
  ],

  // ── Workflow automation — observability tools misfiled as workflows ─
  //   Axiom (log analytics), Checkly (uptime/synthetic monitoring),
  //   Honeycomb (distributed tracing), LogSnag (push alerts for devs)
  //   all carry `workflow-builder` capability tags but their job is
  //   instrumentation, not workflow execution. Suggesting Zapier / n8n
  //   as alternatives is wrong on all four counts.
  axiom: ['zapier', 'make-com', 'n8n', 'inngest', 'trigger-dev', 'pipedream'],
  checkly: ['zapier', 'make-com', 'n8n', 'inngest', 'trigger-dev'],
  honeycomb: ['zapier', 'make-com', 'n8n'],
  logsnag: ['zapier', 'make-com', 'n8n'],

  // ── Frontend — Liveblocks is collab/presence, not a frontend FW ────
  //   Filed under `frontend_and_hosting` with `frontend-framework`
  //   capability, but its job is real-time presence + multiplayer
  //   cursors. None of the React/Vue/Svelte/etc. frameworks are
  //   alternatives to it.
  Liveblocks: [
    'next-js',
    'remix',
    'vue',
    'svelte',
    'angular',
    'solidjs',
    'qwik',
    'astro',
    'alpine-js',
  ],
} as const;
