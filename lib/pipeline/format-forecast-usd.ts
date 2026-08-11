/**
 * Pure number formatter used by both the server pipeline and Client
 * Components. Lives in its own module so the client doesn't have to
 * import `assemble-markdown.ts`, which is server-only (it touches the
 * full catalog via `lookup-server`, which carries `import 'server-only'`).
 *
 * Rounds to 2 decimals to avoid `1067.8200000000002` showing up in
 * markdown / UI.
 */
export function formatForecastUsd(n: number): string {
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}
