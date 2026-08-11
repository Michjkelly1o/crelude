/**
 * Vitest setup — loaded before every test file (see vitest.config.mts
 * `test.setupFiles`).
 *
 * Currently just wires the `@testing-library/jest-dom` matchers so
 * component tests can write `expect(el).toBeInTheDocument()` etc.
 * without per-file imports.
 */
import '@testing-library/jest-dom/vitest';
