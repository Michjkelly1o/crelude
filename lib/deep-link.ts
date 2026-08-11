/**
 * sessionStorage key used to hand a full Blueprint object from the Templates
 * pages to the home page, so the home page can paint the result view on its
 * first render (no fetch wait, no loading skeleton).
 *
 * The URL's `?b=<id>` query param remains the source of truth — this hint is
 * a one-shot read-once handoff that the home page consumes and then deletes.
 */
export const HOME_DEEP_LINK_HINT_KEY = 'home:openBlueprint';
