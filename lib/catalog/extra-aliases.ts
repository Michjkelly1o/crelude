/**
 * Code-side aliases that supplement each catalog row's `aliases` field
 * (audit § 2.7).
 *
 * Why this file exists:
 *   - The catalog `data.ts` is auto-generated from Supabase via
 *     `npm run sync-catalog`. Hand-editing alias arrays in `data.ts`
 *     gets clobbered on the next sync.
 *   - This map lives in code, so maintainers can add shortcut variants
 *     freely without coordinating with the Supabase row's `aliases`
 *     column. Anything here is OR-ed with the per-row aliases at
 *     resolution time (see `lib/catalog/lookup.ts`).
 *
 * Keys MUST be valid catalog ids — entries with no matching catalog row
 * are silently dropped at module load (no runtime cost; the lookup is a
 * Map insert that skips unknown keys).
 *
 * **Style for adding entries**:
 *   - Lower-case shortcuts are sufficient — the lookup normalizes input.
 *   - Cover the 3-5 most common variants for each high-traffic tool.
 *   - Prefer industry shorthand ("v0", "shadcn") over near-misspellings —
 *     the fuzzy-match layer handles typos; this layer handles intent.
 *   - When the catalog already covers a shortcut via its row aliases,
 *     omit it here (DRY).
 *
 * Audit § 2.7 listed common shorthand the original empty-alias rows
 * dropped silently: "RN", "TW", "ChatGPT", "GPT-4", "supa", "v0". Where
 * the catalog has the corresponding canonical tool, we cover it below.
 * Where it doesn't (React, Tailwind, React Native are NOT in the
 * catalog as standalone entries), the alias is omitted — adding the
 * canonical tool to Supabase is the right fix, not aliasing nothing.
 */

export const EXTRA_TOOL_ALIASES: Readonly<Record<string, readonly string[]>> = {
  // AI / LLM API providers — biggest audit-cited gap. Users say "ChatGPT"
  // when they mean the OpenAI API, "Claude" for Anthropic, etc.
  'openai-api': [
    'openai',
    'open ai',
    'chatgpt',
    'chat gpt',
    'gpt',
    'gpt 3',
    'gpt-3',
    'gpt 3.5',
    'gpt-3.5',
    'gpt 4',
    'gpt-4',
    'gpt 4o',
    'gpt-4o',
    'gpt 4o mini',
    'gpt-4o-mini',
    'gpt 5',
    'gpt-5',
    'dall-e',
    'dalle',
  ],
  'anthropic-claude-api': [
    'anthropic',
    'claude',
    'claude api',
    'claude 3',
    'claude 3.5',
    'claude 3.7',
    'claude 4',
    'claude opus',
    'claude sonnet',
    'claude haiku',
  ],
  'google-gemini-api': [
    'gemini',
    'gemini api',
    'google gemini',
    'gemini pro',
    'gemini flash',
    'gemini 2.5',
  ],
  'deepseek-api': ['deepseek', 'deep seek'],
  'mistral-ai-api': ['mistral', 'mistral ai'],
  'perplexity-api': ['perplexity', 'pplx'],
  'cohere-api': ['cohere'],
  'groq-api': ['groq'],
  'hugging-face': ['huggingface', 'hf'],

  // Frontend frameworks + hosting
  'next-js': ['next', 'nextjs', 'next.js'],
  vercel: ['vercel hosting'],
  v0: ['v0.dev', 'vercel v0'],
  netlify: ['netlify hosting'],
  vue: ['vuejs', 'vue.js', 'vue 3'],
  svelte: ['sveltejs', 'sveltekit', 'svelte-kit'],
  astro: ['astrojs', 'astro.js'],
  qwik: ['qwikjs', 'qwik.js', 'qwik city'],
  solidjs: ['solid', 'solid.js'],
  remix: ['remix run', 'remix.run'],

  // UI libraries
  'shadcn-ui': ['shadcn', 'shadcn ui', 'shadcnui'],
  'radix-ui': ['radix'],
  'material-ui': ['mui', 'material ui'],
  'chakra-ui-pro': ['chakra', 'chakra ui'],
  'headless-ui': ['headlessui'],

  // DB / backend
  supabase: ['supa', 'supabase db', 'supabase database'],
  firebase: ['fire base'],

  // Auth
  clerk: ['clerk.dev', 'clerkjs', 'clerk auth'],
  'auth-js': ['authjs', 'next-auth', 'nextauth', 'next auth'],
  'supabase-auth': ['supa auth'],

  // Payments
  stripe: ['stripe payments', 'stripe checkout'],
  'lemon-squeezy': ['lemon', 'lemonsqueezy', 'lemon-squeezy.com'],
};

/**
 * Iterable view over (toolId, aliasPhrase) pairs. The lookup layer calls
 * this once at module load and folds the result into its alias→tool map.
 * Exported so unit tests can audit the contents without re-importing
 * private state.
 */
export function* iterateExtraAliases(): IterableIterator<{
  toolId: string;
  alias: string;
}> {
  for (const [toolId, aliases] of Object.entries(EXTRA_TOOL_ALIASES)) {
    for (const alias of aliases) {
      yield { toolId, alias };
    }
  }
}
