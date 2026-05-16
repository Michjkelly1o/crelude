/** Shared markdown metric lines: `> **Label:** value` */
export function parseBlockquoteMetrics(content: string) {
  const regex = /> \*\*([^*]+)\*\*\s+(.+)/g;
  const results: { label: string; value: string }[] = [];
  let m;
  while ((m = regex.exec(content)) !== null) {
    results.push({ label: m[1].trim(), value: m[2].trim() });
  }
  return results;
}
