import { describe, expect, it } from 'vitest';

import { getToolByIdFull as getToolById } from '@/lib/catalog/lookup-server';
import {
  buildFinancialForecastFromStack,
  buildRecommendedStackFromStack,
  ensureDocsLearningPathSection,
  formatForecastUsd,
  injectAssembledStackSections,
} from '@/lib/pipeline/assemble-markdown';

describe('assemble-markdown', () => {
  const miniStack = ['next-js', 'vercel'] as const;

  it('buildFinancialForecastFromStack includes tab headings for UI', () => {
    const md = buildFinancialForecastFromStack([...miniStack]);
    expect(md).toContain('## Financial Forecast');
    expect(md).toMatch(/###\s*Development/);
    expect(md).toMatch(/###\s*Running/);
    expect(md).toMatch(/###\s*Scale/);
  });

  it('buildRecommendedStackFromStack includes logo.dev and blockquotes', () => {
    const md = buildRecommendedStackFromStack([...miniStack]);
    expect(md).toContain('## The Recommended Stack');
    expect(md).toContain('https://img.logo.dev/');
    expect(md).toMatch(/> \*\*Website:\*\*/);
  });

  it('injectAssembledStackSections splices after Executive and before the next major section', () => {
    // `## Execution Steps` was retired from POST_EXECUTIVE_ANCHORS (folded
    // into "Estimated Time-to-MVP"). Use a current anchor so the splice
    // logic finds a `cut` position and preserves the Executive Blueprint
    // at the head of the output.
    const llm = `## Executive Blueprint\n\nIntro.\n\n## Technical Blind Spots\n\n* ⚠️ thing`;
    const out = injectAssembledStackSections(llm, [...miniStack]);
    expect(out.indexOf('## Executive Blueprint')).toBe(0);
    expect(out).toContain('## Financial Forecast');
    expect(out).toContain('## The Recommended Stack');
    const idxBlindSpots = out.indexOf('## Technical Blind Spots');
    const idxFin = out.indexOf('## Financial Forecast');
    expect(idxFin).toBeGreaterThan(0);
    expect(idxBlindSpots).toBeGreaterThan(idxFin);
  });

  it('formatForecastUsd rounds to 2 decimal places', () => {
    expect(formatForecastUsd(1067.8200000000002)).toBe('1067.82');
    expect(formatForecastUsd(80)).toBe('80');
    expect(formatForecastUsd(80.5)).toBe('80.50');
  });

  it('ensureDocsLearningPathSection replaces partial LLM docs with full stack links', () => {
    const stack = ['supabase', 'clerk', 'make-com', 'next-js', 'openai-api'] as const;
    const md =
      '## Estimated Time-to-MVP\n\nx\n\n## Docs & Learning Path\n\n- [Supabase only](https://supabase.com) - short list\n';
    const out = ensureDocsLearningPathSection(md, [...stack]);
    expect(out).not.toContain('Supabase only');
    for (const id of stack) {
      const t = getToolById(id);
      expect(t?.documentation).toBeTruthy();
      expect(out).toContain(t!.documentation);
    }
  });
});
