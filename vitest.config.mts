import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));

/**
 * Phase 6.14 — runs every test suite in happy-dom.
 *
 * Why happy-dom (not jsdom or node) globally:
 *   - The latest jsdom@27 pulls an ESM-only `@exodus/bytes` transitive
 *     dep that vitest@3.2's CJS config loader cannot `require()`. Same
 *     family of ESM/CJS conflict that bit the original Phase 1 vitest
 *     startup. happy-dom is ESM-native and 3x faster.
 *   - Backend tests in `tests/` (catalog, narrative-lint, etc.) are
 *     pure JS — they run fine in happy-dom too. One env, one config.
 *
 * The `.mts` extension forces ESM resolution — required so vite@7's
 * ESM-only `dist/node/index.js` can be imported by vitest@3.2's CJS
 * config loader without the `ERR_REQUIRE_ESM` startup failure we hit
 * in Phase 1.
 */
export default defineConfig({
  test: {
    environment: 'happy-dom',
    include: [
      'tests/**/*.test.ts',
      '__tests__/**/*.test.ts',
      '__tests__/**/*.test.tsx',
    ],
    exclude: ['node_modules', '.next'],
    // Loads @testing-library/jest-dom matchers (toBeInTheDocument, etc.)
    // before any test file runs.
    setupFiles: ['./vitest.setup.ts'],
  },
  resolve: {
    alias: {
      '@': root,
      // `server-only` is the Next.js sentinel that throws at module load
      // when imported from a Client Component module. Vitest runs in a
      // single Node/happy-dom environment with no server/client split,
      // so the throw fires unconditionally and blows up any test that
      // touches a file with `import 'server-only'` at the top — e.g.
      // `lib/catalog/data.ts`, `lib/catalog/lookup-server.ts`. Aliasing
      // to a tiny no-op module skips the runtime guard for tests while
      // keeping the production build's guard intact.
      'server-only': path.resolve(root, 'tests/__mocks__/server-only.ts'),
    },
  },
});
