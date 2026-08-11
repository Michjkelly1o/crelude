/**
 * Regression for Production-Readiness-Audit § 2.4 (share-link path).
 *
 * `buildBlueprintShareUrl` is the small pure helper the ExportActions
 * "Copy link" menu item calls. If it ever drifts — e.g. always using
 * `?b=` even for template ids — users sharing a template will paste a
 * URL the home-page deep-link handler can't resolve. This suite locks
 * the two-shape contract (regular blueprint vs. template:<slug>).
 */
import { describe, expect, it } from 'vitest';

import { buildBlueprintShareUrl } from '@/lib/share-url';

describe('buildBlueprintShareUrl', () => {
  it('builds the /?b= deep-link form for a regular blueprint id (UUID)', () => {
    const url = buildBlueprintShareUrl({
      blueprintId: 'abc-123-uuid',
      origin: 'https://app.example.com',
    });
    expect(url).toBe('https://app.example.com/?b=abc-123-uuid');
  });

  it('builds the /templates/<slug> form for a template id', () => {
    const url = buildBlueprintShareUrl({
      blueprintId: 'template:b2b-saas-foundation',
      origin: 'https://app.example.com',
    });
    expect(url).toBe('https://app.example.com/templates/b2b-saas-foundation');
  });

  it('URL-encodes the slug / id so unusual characters survive a share', () => {
    const url = buildBlueprintShareUrl({
      blueprintId: 'has space',
      origin: 'https://app.example.com',
    });
    expect(url).toBe('https://app.example.com/?b=has%20space');
  });

  it('handles slugs with reserved URL characters in the template form', () => {
    const url = buildBlueprintShareUrl({
      blueprintId: 'template:has space',
      origin: 'https://app.example.com',
    });
    expect(url).toBe('https://app.example.com/templates/has%20space');
  });

  it('uses the supplied origin verbatim (callers control the deploy URL)', () => {
    expect(
      buildBlueprintShareUrl({ blueprintId: 'x', origin: 'http://localhost:3000' }),
    ).toBe('http://localhost:3000/?b=x');
  });
});
