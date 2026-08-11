/**
 * Unit tests for the context assembler (spec § 6).
 *
 * The assembler is pure — no LLM, no Supabase, no network — so we
 * exercise it against synthetic inputs that mirror real blueprint
 * data. Each test pins one behavior:
 *   - canonical_stack hydration (catalog + custom mixing)
 *   - allowedToolIds set membership (catalog ids + `custom:` prefixes)
 *   - workflow digest compression
 *   - schema digest truncation
 *   - user input capping
 *   - lock body passthrough
 */
import { describe, expect, it } from 'vitest';

import { assembleContext } from '@/lib/ai-prompt-pack/context';
import type { ConventionLock } from '@/lib/ai-prompt-pack/convention-loader';
import type { WorkflowGraph } from '@/lib/types';
import type { CanonicalStackEntry } from '@/lib/schemas/project-plan';

const EMPTY_GRAPH: WorkflowGraph = { nodes: [], edges: [] };

const SAMPLE_GRAPH: WorkflowGraph = {
  nodes: [
    { id: 'n1', type: 'input', position: { x: 0, y: 0 }, data: { label: 'Sign up', subtext: 'user enters email' } },
    { id: 'n2', type: 'process', position: { x: 0, y: 0 }, data: { label: 'Send verification email' } },
    { id: 'n3', type: 'output', position: { x: 0, y: 0 }, data: { label: 'Email sent' } },
  ],
  edges: [
    { id: 'e1', source: 'n1', target: 'n2', kind: 'flow' },
    { id: 'e2', source: 'n2', target: 'n3', kind: 'flow' },
  ],
};

describe('assembleContext — canonical_stack hydration', () => {
  it('hydrates known catalog ids into context entries with metadata', () => {
    const stack: CanonicalStackEntry[] = ['stripe', 'next-js'];
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: 'Build a thing',
      canonicalStack: stack,
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: null,
      matchedLock: null,
    });

    const stripeEntry = ctx.canonicalStack.find((e) => e.id === 'stripe');
    expect(stripeEntry).toBeDefined();
    expect(stripeEntry?.displayName).toBe('Stripe');
    expect(stripeEntry?.isCatalogTool).toBe(true);
    expect(stripeEntry?.purpose.length).toBeGreaterThan(0);
  });

  it('silently drops unknown catalog ids (catalog drift)', () => {
    const stack: CanonicalStackEntry[] = ['stripe', 'this-tool-does-not-exist'];
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: 'Build',
      canonicalStack: stack,
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: null,
      matchedLock: null,
    });
    expect(ctx.canonicalStack.map((e) => e.id)).toEqual(['stripe']);
  });

  it('hydrates custom (non-catalog) tools with `custom:` prefix ids', () => {
    const stack: CanonicalStackEntry[] = [
      'stripe',
      { is_custom: true, name: 'Outseta', category: 'authentication', website: 'https://outseta.com', reason: 'User chose Outseta for combined auth + billing.' },
    ];
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: 'Build',
      canonicalStack: stack,
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: null,
      matchedLock: null,
    });

    const custom = ctx.canonicalStack.find((e) => e.id === 'custom:Outseta');
    expect(custom).toBeDefined();
    expect(custom?.displayName).toBe('Outseta');
    expect(custom?.isCatalogTool).toBe(false);
    expect(custom?.purpose).toBe('User-added tool.');
  });
});

describe('assembleContext — allowedToolIds (safety-contract input)', () => {
  it('includes every hydrated tool id (catalog + custom)', () => {
    const stack: CanonicalStackEntry[] = [
      'stripe',
      'next-js',
      { is_custom: true, name: 'Outseta', category: 'authentication', website: 'https://outseta.com', reason: 'User chose Outseta for combined auth + billing.' },
    ];
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: 'Build',
      canonicalStack: stack,
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: null,
      matchedLock: null,
    });
    expect([...ctx.allowedToolIds].sort()).toEqual(
      ['custom:Outseta', 'next-js', 'stripe'].sort(),
    );
  });

  it('excludes catalog ids that failed to hydrate', () => {
    const stack: CanonicalStackEntry[] = ['stripe', 'this-tool-does-not-exist'];
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: 'Build',
      canonicalStack: stack,
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: null,
      matchedLock: null,
    });
    expect(ctx.allowedToolIds.has('stripe')).toBe(true);
    expect(ctx.allowedToolIds.has('this-tool-does-not-exist')).toBe(false);
  });
});

describe('assembleContext — workflow digest', () => {
  it('produces an "(no workflow)" digest when the graph is empty', () => {
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: 'Build',
      canonicalStack: ['stripe'],
      workflowGraph: EMPTY_GRAPH,
      databaseSchemaCacheRaw: null,
      matchedLock: null,
    });
    expect(ctx.workflowDigest).toBe('(no workflow)');
  });

  it('renders nodes + edges in a compact text form', () => {
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: 'Build',
      canonicalStack: ['stripe'],
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: null,
      matchedLock: null,
    });
    expect(ctx.workflowDigest).toContain('NODES:');
    expect(ctx.workflowDigest).toContain('n1: "Sign up"');
    expect(ctx.workflowDigest).toContain('EDGES:');
    expect(ctx.workflowDigest).toContain('n1 → n2');
  });
});

describe('assembleContext — database schema digest', () => {
  it('returns null when the cache is null', () => {
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: 'Build',
      canonicalStack: ['stripe'],
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: null,
      matchedLock: null,
    });
    expect(ctx.databaseSchemaDigest).toBeNull();
  });

  it('extracts the SQL body when the cache has a SQL bucket entry', () => {
    const cache = {
      supabase: { capability: 'schema-sql', sql: 'CREATE TABLE users (id uuid);', prisma: 'model User {}' },
    };
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: 'Build',
      canonicalStack: ['supabase'],
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: cache,
      matchedLock: null,
    });
    expect(ctx.databaseSchemaDigest).toContain('CREATE TABLE users');
  });

  it('truncates schemas over 2000 chars + appends a marker', () => {
    const longSql = 'A'.repeat(3000);
    const cache = { supabase: { capability: 'schema-sql', sql: longSql, prisma: '' } };
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: 'Build',
      canonicalStack: ['supabase'],
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: cache,
      matchedLock: null,
    });
    expect(ctx.databaseSchemaDigest?.length).toBeLessThan(longSql.length);
    expect(ctx.databaseSchemaDigest).toMatch(/truncated/);
  });
});

describe('assembleContext — user input cap', () => {
  it('passes through inputs <= 600 chars verbatim', () => {
    const input = 'Build a billing system for SaaS';
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: input,
      canonicalStack: ['stripe'],
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: null,
      matchedLock: null,
    });
    expect(ctx.userInputText).toBe(input);
  });

  it('truncates inputs over 600 chars with an ellipsis', () => {
    const long = 'x'.repeat(800);
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: long,
      canonicalStack: ['stripe'],
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: null,
      matchedLock: null,
    });
    expect(ctx.userInputText.length).toBeLessThanOrEqual(601); // 600 + ellipsis
    expect(ctx.userInputText.endsWith('…')).toBe(true);
  });
});

describe('assembleContext — convention lock passthrough', () => {
  it('attaches lock metadata when matched', () => {
    const lock: ConventionLock = {
      id: 'test-lock',
      displayName: 'Test Lock',
      stack: ['stripe'],
      body: 'lock body text',
      authoredAt: '2026-06-11',
      lastReviewedAt: '2026-06-11',
      filename: 'test-lock',
    };
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: 'Build',
      canonicalStack: ['stripe'],
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: null,
      matchedLock: lock,
    });
    expect(ctx.matchedConventionLock).toEqual({
      id: 'test-lock',
      displayName: 'Test Lock',
      body: 'lock body text',
    });
  });

  it('leaves matchedConventionLock null when none matched', () => {
    const ctx = assembleContext({
      blueprintTitle: 'Test',
      userInputText: 'Build',
      canonicalStack: ['stripe'],
      workflowGraph: SAMPLE_GRAPH,
      databaseSchemaCacheRaw: null,
      matchedLock: null,
    });
    expect(ctx.matchedConventionLock).toBeNull();
  });
});
