/**
 * Unit tests for the markdown renderer + filename derivation.
 *
 * The renderer is the deterministic seam between the LLM's structured
 * output and the user-visible markdown file. We test:
 *   1. Determinism — same input always produces same output.
 *   2. Section ordering — title, disclaimer, intro, context, conventions, steps, footer.
 *   3. Disclaimer presence + sourced from the shared constant.
 *   4. Convention-lock vs no-lock branch.
 *   5. Schema digest section omitted when null.
 *   6. Step rendering carries category tag + tool_id + body.
 *   7. `deriveBlueprintSlug` — kebab-case, cap, fallback, edge cases.
 */
import { describe, expect, it } from 'vitest';

import { AI_PROMPTS_DISCLAIMER, NO_CONVENTION_LOCK_NOTE } from '@/lib/ai-prompt-pack/copy';
import type { AssembledContext } from '@/lib/ai-prompt-pack/context';
import { deriveBlueprintSlug, renderAiPromptsMarkdown } from '@/lib/ai-prompt-pack/markdown';
import type { AiPromptPackResponse } from '@/lib/ai-prompt-pack/schemas';

function baseContext(overrides: Partial<AssembledContext> = {}): AssembledContext {
  return {
    blueprintTitle: 'Test blueprint',
    userInputText: 'Build a thing',
    canonicalStack: [
      {
        id: 'stripe',
        displayName: 'Stripe',
        category: 'payments',
        purpose: 'Payment gateway.',
        bestFor: 'Online checkout.',
        documentation: 'https://stripe.com/docs',
        isCatalogTool: true,
      },
    ],
    workflowDigest: 'NODES:\n  n1: "Sign up" [role=primary]',
    databaseSchemaDigest: null,
    matchedConventionLock: null,
    allowedToolIds: new Set(['stripe']),
    ...overrides,
  };
}

function baseLlmOutput(): AiPromptPackResponse {
  return {
    build_steps: [
      {
        category: 'INFRA',
        title: 'Create Stripe account',
        tool_id: 'stripe',
        body: 'Sign up at stripe.com, copy your secret + publishable keys into .env.local with the standard STRIPE_* prefix.',
      },
      {
        category: 'CODE',
        title: 'Wire the Stripe SDK',
        tool_id: 'stripe',
        body: 'Install the `stripe` package and create a singleton in lib/stripe.ts reading STRIPE_SECRET_KEY from process.env.',
      },
    ],
  };
}

const FIXED_TIME = '2026-06-11T00:00:00.000Z';

describe('renderAiPromptsMarkdown — determinism (spec § 14 acceptance #5)', () => {
  it('same input always produces the same output', () => {
    const ctx = baseContext();
    const out = baseLlmOutput();
    const a = renderAiPromptsMarkdown({ context: ctx, llmOutput: out, generatedAt: FIXED_TIME });
    const b = renderAiPromptsMarkdown({ context: ctx, llmOutput: out, generatedAt: FIXED_TIME });
    expect(a).toBe(b);
  });

  it('different `generatedAt` produces different footer but same body', () => {
    const ctx = baseContext();
    const out = baseLlmOutput();
    const a = renderAiPromptsMarkdown({ context: ctx, llmOutput: out, generatedAt: '2026-06-11T00:00:00.000Z' });
    const b = renderAiPromptsMarkdown({ context: ctx, llmOutput: out, generatedAt: '2026-07-01T12:00:00.000Z' });
    expect(a).not.toBe(b);
    expect(a.replace('2026-06-11T00:00:00.000Z', 'X')).toBe(
      b.replace('2026-07-01T12:00:00.000Z', 'X'),
    );
  });
});

describe('renderAiPromptsMarkdown — section ordering', () => {
  it('renders title first, then disclaimer, then sections in spec order', () => {
    const md = renderAiPromptsMarkdown({
      context: baseContext(),
      llmOutput: baseLlmOutput(),
      generatedAt: FIXED_TIME,
    });
    const titleIdx = md.indexOf('# Build plan:');
    const disclaimerIdx = md.indexOf('> **Disclaimer:**');
    const contextIdx = md.indexOf('## 0 · Context');
    const stackIdx = md.indexOf('### Stack');
    const archIdx = md.indexOf('### Architecture');
    const convIdx = md.indexOf('### Conventions');
    const buildIdx = md.indexOf('## 1 · Build steps');
    const footerIdx = md.indexOf('*Generated');

    expect(titleIdx).toBeLessThan(disclaimerIdx);
    expect(disclaimerIdx).toBeLessThan(contextIdx);
    expect(contextIdx).toBeLessThan(stackIdx);
    expect(stackIdx).toBeLessThan(archIdx);
    expect(archIdx).toBeLessThan(convIdx);
    expect(convIdx).toBeLessThan(buildIdx);
    expect(buildIdx).toBeLessThan(footerIdx);
  });
});

describe('renderAiPromptsMarkdown — disclaimer + no-lock note (spec § 10.9)', () => {
  it('embeds the disclaimer constant verbatim', () => {
    const md = renderAiPromptsMarkdown({
      context: baseContext(),
      llmOutput: baseLlmOutput(),
      generatedAt: FIXED_TIME,
    });
    expect(md).toContain(AI_PROMPTS_DISCLAIMER);
  });

  it('uses the NO_CONVENTION_LOCK_NOTE when no lock matched', () => {
    const md = renderAiPromptsMarkdown({
      context: baseContext({ matchedConventionLock: null }),
      llmOutput: baseLlmOutput(),
      generatedAt: FIXED_TIME,
    });
    expect(md).toContain(NO_CONVENTION_LOCK_NOTE);
  });

  it('embeds the lock body verbatim when a lock matched', () => {
    const md = renderAiPromptsMarkdown({
      context: baseContext({
        matchedConventionLock: {
          id: 'test',
          displayName: 'Test Stack',
          body: '## My conventions\n- Use the framework idioms.',
        },
      }),
      llmOutput: baseLlmOutput(),
      generatedAt: FIXED_TIME,
    });
    expect(md).toContain('Test Stack');
    expect(md).toContain('## My conventions');
    expect(md).toContain('- Use the framework idioms.');
    expect(md).not.toContain(NO_CONVENTION_LOCK_NOTE);
  });
});

describe('renderAiPromptsMarkdown — schema digest section', () => {
  it('omits the schema section when digest is null', () => {
    const md = renderAiPromptsMarkdown({
      context: baseContext({ databaseSchemaDigest: null }),
      llmOutput: baseLlmOutput(),
      generatedAt: FIXED_TIME,
    });
    expect(md).not.toContain('### Database schema');
  });

  it('includes the schema section when a digest is present', () => {
    const md = renderAiPromptsMarkdown({
      context: baseContext({
        databaseSchemaDigest: 'CREATE TABLE users (id uuid PRIMARY KEY);',
      }),
      llmOutput: baseLlmOutput(),
      generatedAt: FIXED_TIME,
    });
    expect(md).toContain('### Database schema');
    expect(md).toContain('CREATE TABLE users');
  });
});

describe('renderAiPromptsMarkdown — step rendering', () => {
  it('renders each step with category tag + tool_id + body', () => {
    const md = renderAiPromptsMarkdown({
      context: baseContext(),
      llmOutput: baseLlmOutput(),
      generatedAt: FIXED_TIME,
    });
    expect(md).toContain('### Step 1 [INFRA]');
    expect(md).toContain('### Step 2 [CODE]');
    expect(md).toContain('(stripe)');
    expect(md).toContain('Sign up at stripe.com');
    expect(md).toContain('Install the `stripe` package');
  });

  it('renders steps in the order the LLM produced them', () => {
    const md = renderAiPromptsMarkdown({
      context: baseContext(),
      llmOutput: baseLlmOutput(),
      generatedAt: FIXED_TIME,
    });
    const s1 = md.indexOf('### Step 1');
    const s2 = md.indexOf('### Step 2');
    expect(s1).toBeLessThan(s2);
  });
});

describe('renderAiPromptsMarkdown — stack table', () => {
  it('renders a markdown table with one row per tool', () => {
    const md = renderAiPromptsMarkdown({
      context: baseContext({
        canonicalStack: [
          {
            id: 'stripe',
            displayName: 'Stripe',
            category: 'payments',
            purpose: '',
            bestFor: '',
            documentation: 'https://stripe.com/docs',
            isCatalogTool: true,
          },
          {
            id: 'custom:Outseta',
            displayName: 'Outseta',
            category: 'custom',
            purpose: 'User-added tool.',
            bestFor: '',
            documentation: '',
            isCatalogTool: false,
          },
        ],
      }),
      llmOutput: baseLlmOutput(),
      generatedAt: FIXED_TIME,
    });
    expect(md).toContain('| Tool | Category | Docs |');
    expect(md).toContain('| Stripe | payments |');
    expect(md).toContain('| Outseta | user-added |');
  });

  it('escapes pipe characters in display names', () => {
    const md = renderAiPromptsMarkdown({
      context: baseContext({
        canonicalStack: [
          {
            id: 'weird',
            displayName: 'Pipe|Name',
            category: 'custom',
            purpose: '',
            bestFor: '',
            documentation: '',
            isCatalogTool: false,
          },
        ],
      }),
      llmOutput: baseLlmOutput(),
      generatedAt: FIXED_TIME,
    });
    expect(md).toContain('Pipe\\|Name');
  });
});

describe('deriveBlueprintSlug — filename derivation (spec § 10.8)', () => {
  it('lower-cases + kebab-cases a typical title', () => {
    expect(deriveBlueprintSlug('Marketplace with Stripe')).toBe('marketplace-with-stripe');
  });

  it('collapses runs of non-alphanumeric into single dashes', () => {
    expect(deriveBlueprintSlug('Hello, World!!! Builder')).toBe('hello-world-builder');
  });

  it('strips leading + trailing dashes', () => {
    expect(deriveBlueprintSlug('---bracketed---')).toBe('bracketed');
  });

  it('falls back to "untitled-blueprint" on empty input', () => {
    expect(deriveBlueprintSlug('')).toBe('untitled-blueprint');
    expect(deriveBlueprintSlug(null)).toBe('untitled-blueprint');
    expect(deriveBlueprintSlug(undefined)).toBe('untitled-blueprint');
  });

  it('falls back to "untitled-blueprint" on whitespace + symbols only', () => {
    expect(deriveBlueprintSlug('   !!! ')).toBe('untitled-blueprint');
  });

  it('caps slug at 50 chars, walks back to the last dash to avoid mid-word cuts', () => {
    const long = 'this is a very long blueprint title that exceeds the fifty character cap by a lot';
    const slug = deriveBlueprintSlug(long);
    expect(slug.length).toBeLessThanOrEqual(50);
    expect(slug.endsWith('-')).toBe(false);
    // Should preserve full words from the start.
    expect(slug.startsWith('this-is-a-very-long-blueprint-title')).toBe(true);
  });

  it('handles unicode + diacritics by stripping them', () => {
    expect(deriveBlueprintSlug('Café Naïve Façade')).toBe('cafe-naive-facade');
  });

  it('is deterministic — same input always yields same output', () => {
    const title = 'My Test Blueprint';
    expect(deriveBlueprintSlug(title)).toBe(deriveBlueprintSlug(title));
  });
});
