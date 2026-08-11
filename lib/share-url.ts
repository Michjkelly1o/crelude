/**
 * Build the public share URL for a Blueprint id (audit § 2.4).
 *
 * Two shapes the app uses today:
 *   - Generated blueprints live on `/?b=<uuid>` (the home page deep-links
 *     into the result view via the `b` query param; see `app/page.tsx`).
 *   - Curated templates are addressed by their slug at
 *     `/templates/<slug>`. The Blueprint shape carries them as
 *     `id: "template:<slug>"` (see `lib/templates/lookup.ts`), so we
 *     detect that prefix and rewrite the URL accordingly.
 *
 * Pure function — `origin` is injected (callers pass
 * `window.location.origin`) so this stays test-friendly and SSR-safe.
 */
const TEMPLATE_ID_PREFIX = 'template:';

export function buildBlueprintShareUrl(args: {
  blueprintId: string;
  origin: string;
}): string {
  const { blueprintId, origin } = args;
  if (blueprintId.startsWith(TEMPLATE_ID_PREFIX)) {
    const slug = blueprintId.slice(TEMPLATE_ID_PREFIX.length);
    return `${origin}/templates/${encodeURIComponent(slug)}`;
  }
  return `${origin}/?b=${encodeURIComponent(blueprintId)}`;
}
