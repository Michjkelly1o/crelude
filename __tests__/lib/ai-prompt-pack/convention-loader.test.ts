/**
 * Unit tests for the convention-lock loader + stack matcher.
 *
 * Spec § 4-5. Tests cover two layers:
 *   1. `parseLockFile` — synthetic markdown inputs that exercise the
 *      hand-rolled frontmatter parser's happy path + every defensive
 *      throw branch (missing frontmatter, unclosed delimiters, missing
 *      required fields, empty body, malformed lines).
 *   2. `matchLock` — runs against the REAL loaded locks
 *      (`lib/ai-prompt-pack/conventions/*.md`) to validate end-to-end
 *      subset-matching + null-return + same-stack tie-break.
 */
import { describe, expect, it } from 'vitest';

import {
  getAllLocks,
  matchLock,
  parseLockFile,
} from '@/lib/ai-prompt-pack/convention-loader';

const VALID_LOCK = `---
id: example-stack
display_name: Example Stack
stack: [next-js, supabase]
authored_at: 2026-06-11
last_reviewed_at: 2026-06-11
---

## Conventions

- Some idiom one
- Some idiom two
`;

describe('parseLockFile — frontmatter parser happy path', () => {
  it('parses a well-formed lock file', () => {
    const lock = parseLockFile(VALID_LOCK, 'example-stack');
    expect(lock).toMatchObject({
      id: 'example-stack',
      displayName: 'Example Stack',
      stack: ['next-js', 'supabase'],
      authoredAt: '2026-06-11',
      lastReviewedAt: '2026-06-11',
      filename: 'example-stack',
    });
    expect(lock.body).toContain('## Conventions');
    expect(lock.body).toContain('- Some idiom one');
  });

  it('strips quotes from string values', () => {
    const raw = VALID_LOCK.replace(
      'display_name: Example Stack',
      'display_name: "Example Stack with Quotes"',
    );
    expect(parseLockFile(raw, 'q').displayName).toBe('Example Stack with Quotes');
  });

  it('supports single-quoted string values', () => {
    const raw = VALID_LOCK.replace(
      'display_name: Example Stack',
      "display_name: 'Singly Quoted'",
    );
    expect(parseLockFile(raw, 'sq').displayName).toBe('Singly Quoted');
  });

  it('ignores YAML comments inside the frontmatter', () => {
    const raw = VALID_LOCK.replace(
      'id: example-stack',
      '# This is a comment\n  # another comment\nid: example-stack',
    );
    expect(parseLockFile(raw, 'commented').id).toBe('example-stack');
  });

  it('handles inline arrays of varied lengths', () => {
    const single = VALID_LOCK.replace('stack: [next-js, supabase]', 'stack: [solo]');
    expect(parseLockFile(single, 'one').stack).toEqual(['solo']);

    const many = VALID_LOCK.replace(
      'stack: [next-js, supabase]',
      'stack: [a, b, c, d, e, f]',
    );
    expect(parseLockFile(many, 'many').stack).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it('strips leading blank lines from the body', () => {
    const raw = VALID_LOCK.replace('---\n\n## Conventions', '---\n\n\n\n## Conventions');
    expect(parseLockFile(raw, 'trim').body.startsWith('## Conventions')).toBe(true);
  });
});

describe('parseLockFile — defensive failures', () => {
  it('throws when the file has no opening `---`', () => {
    expect(() => parseLockFile('## just a body\n', 'no-fm')).toThrow(/Missing frontmatter/);
  });

  it('throws when the closing `---` is missing', () => {
    expect(() =>
      parseLockFile('---\nid: example\n## Body but no close', 'unclosed'),
    ).toThrow(/not closed/);
  });

  it('throws when a required field is missing (id)', () => {
    const raw = VALID_LOCK.replace('id: example-stack\n', '');
    expect(() => parseLockFile(raw, 'no-id')).toThrow(/"id"/);
  });

  it('throws when a required field is missing (stack)', () => {
    const raw = VALID_LOCK.replace('stack: [next-js, supabase]\n', '');
    expect(() => parseLockFile(raw, 'no-stack')).toThrow(/"stack"/);
  });

  it('throws when a required field is missing (display_name)', () => {
    const raw = VALID_LOCK.replace('display_name: Example Stack\n', '');
    expect(() => parseLockFile(raw, 'no-name')).toThrow(/"display_name"/);
  });

  it('throws when `stack` is empty', () => {
    const raw = VALID_LOCK.replace('stack: [next-js, supabase]', 'stack: []');
    expect(() => parseLockFile(raw, 'empty-stack')).toThrow(/at least one/);
  });

  it('throws when `stack` is a string instead of an array', () => {
    const raw = VALID_LOCK.replace('stack: [next-js, supabase]', 'stack: just-a-string');
    expect(() => parseLockFile(raw, 'wrong-type')).toThrow(/must be an array/);
  });

  it('throws when a string field is given an array value', () => {
    const raw = VALID_LOCK.replace('id: example-stack', 'id: [an, array]');
    expect(() => parseLockFile(raw, 'wrong-type-2')).toThrow(/must be a string/);
  });

  it('throws when the body is empty', () => {
    const raw = `---
id: example-stack
display_name: Example Stack
stack: [next-js]
authored_at: 2026-06-11
last_reviewed_at: 2026-06-11
---
`;
    expect(() => parseLockFile(raw, 'no-body')).toThrow(/Body is empty/);
  });

  it('throws on a frontmatter line missing a colon', () => {
    const raw = VALID_LOCK.replace('id: example-stack', 'id-without-colon');
    expect(() => parseLockFile(raw, 'bad-line')).toThrow(/missing colon/);
  });
});

describe('matchLock — against the real loaded locks', () => {
  it('returns the v1 lock when all five tools are in the stack', () => {
    const stack = ['next-js', 'supabase', 'clerk', 'stripe', 'resend'];
    const lock = matchLock(stack);
    expect(lock).not.toBeNull();
    expect(lock?.id).toBe('next-supabase-clerk-stripe-resend');
    expect(lock?.stack).toEqual(['next-js', 'supabase', 'clerk', 'stripe', 'resend']);
  });

  it('returns the lock when the user has a SUPERSET stack', () => {
    // User has the 5 v1 tools + extra Vercel + OpenAI — lock still applies.
    const stack = ['next-js', 'supabase', 'clerk', 'stripe', 'resend', 'vercel', 'openai-api'];
    expect(matchLock(stack)?.id).toBe('next-supabase-clerk-stripe-resend');
  });

  it('returns null when even ONE required tool is missing', () => {
    expect(matchLock(['next-js', 'supabase', 'clerk', 'stripe'])).toBeNull(); // no resend
    expect(matchLock(['supabase', 'clerk', 'stripe', 'resend'])).toBeNull(); // no next-js
    expect(matchLock(['next-js', 'supabase', 'clerk', 'resend'])).toBeNull(); // no stripe
  });

  it('returns null for an empty stack', () => {
    expect(matchLock([])).toBeNull();
  });

  it('returns null for a stack with unrelated tools only', () => {
    expect(matchLock(['astro', 'firebase', 'auth-js'])).toBeNull();
  });

  it('is deterministic — same input always returns the same lock', () => {
    const stack = ['next-js', 'supabase', 'clerk', 'stripe', 'resend'];
    expect(matchLock(stack)).toBe(matchLock(stack));
  });
});

describe('getAllLocks — production state', () => {
  it('loads at least one lock (the v1 Next.js + Supabase + Clerk + Stripe + Resend combo)', () => {
    const locks = getAllLocks();
    expect(locks.length).toBeGreaterThanOrEqual(1);
    const v1 = locks.find((l) => l.id === 'next-supabase-clerk-stripe-resend');
    expect(v1).toBeDefined();
  });

  it('every loaded lock has a non-empty stack array', () => {
    for (const lock of getAllLocks()) {
      expect(lock.stack.length).toBeGreaterThan(0);
    }
  });

  it('every loaded lock has a non-empty body', () => {
    for (const lock of getAllLocks()) {
      expect(lock.body.trim().length).toBeGreaterThan(0);
    }
  });
});
