/**
 * Phase 6.14 — exercises the version-preview hook in isolation.
 *
 * Covers the contract that ResultTabs depended on:
 *   1. `enabled: false` (templates / read-only) returns the input blueprint
 *      AS the displayBlueprint and never opens the panel.
 *   2. With no preview selected, displayBlueprint === input by reference.
 *   3. Selecting a previewVersionId merges its snapshot into displayBlueprint.
 *   4. `isPreviewingPast` mirrors `previewVersionId !== null`.
 *
 * Mocks `useBlueprintVersions` so we don't need to spin up a network
 * fixture — the hook only needs the shape `{ versions }`.
 */

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import type { Blueprint, BlueprintVersion } from '@/lib/types';

// Variable mock so we can change what useBlueprintVersions returns per test.
type VersionsMock = {
  versions: BlueprintVersion[] | null;
};
let versionsMock: VersionsMock = { versions: null };

vi.mock('@/lib/hooks/useBlueprintVersions', () => ({
  useBlueprintVersions: () => ({
    versions: versionsMock.versions,
    currentIndex: 0,
    isLoading: false,
    error: null,
    load: vi.fn(),
    rename: vi.fn(),
    promote: vi.fn(),
  }),
}));

// Import AFTER the mock so the hook picks up the mocked module.
import { useVersionPreview } from '@/lib/hooks/useVersionPreview';

function makeBlueprint(): Blueprint {
  return {
    id: 'bp-1',
    session_id: 'session-1',
    title: 'Current title',
    input_text: 'Current input',
    comfort_level: 'scripter',
    primary_goal: 'saas',
    text_result: 'Current text result',
    hero_metrics: null,
    architect_advisory: null,
    workflow_json: { nodes: [], edges: [] },
    is_starred: false,
    is_valid: true,
    rejection_message: null,
    requires_database: false,
    canonical_stack: [],
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };
}

function makeVersion(overrides: Partial<BlueprintVersion> = {}): BlueprintVersion {
  return {
    id: 'v-1',
    name: null,
    created_at: '2026-01-01T00:00:00.000Z',
    input_text: 'V1 input',
    text_result: 'V1 text result',
    hero_metrics: null,
    architect_advisory: null,
    workflow_json: { nodes: [], edges: [] },
    requires_database: false,
    canonical_stack: [],
    database_schema_cache: null,
    n8n_workflows_cache: null,
    is_valid: true,
    rejection_message: null,
    ...overrides,
  };
}

beforeEach(() => {
  versionsMock = { versions: null };
});

describe('useVersionPreview', () => {
  it('returns inert shape when disabled (templates / read-only)', () => {
    const blueprint = makeBlueprint();
    const { result } = renderHook(() =>
      useVersionPreview(blueprint, { enabled: false }),
    );

    expect(result.current.displayBlueprint).toBe(blueprint);
    expect(result.current.previewVersion).toBeNull();
    expect(result.current.isPreviewingPast).toBe(false);
    expect(result.current.panelOpen).toBe(false);
  });

  it('returns the live blueprint by reference when no preview is selected', () => {
    versionsMock = {
      versions: [makeVersion({ id: 'v-1', input_text: 'V1 input' })],
    };
    const blueprint = makeBlueprint();
    const { result } = renderHook(() =>
      useVersionPreview(blueprint, { enabled: true }),
    );

    expect(result.current.displayBlueprint).toBe(blueprint);
    expect(result.current.isPreviewingPast).toBe(false);
  });

  it('merges the preview snapshot into displayBlueprint when a version is selected', () => {
    const version = makeVersion({
      id: 'v-1',
      input_text: 'Past input prompt',
      text_result: 'Past text result',
    });
    versionsMock = { versions: [version] };
    const blueprint = makeBlueprint();

    const { result } = renderHook(() =>
      useVersionPreview(blueprint, { enabled: true }),
    );

    act(() => {
      result.current.setPanelOpen(true);
      result.current.setPreviewVersionId('v-1');
    });

    expect(result.current.previewVersion?.id).toBe('v-1');
    expect(result.current.isPreviewingPast).toBe(true);
    // Snapshot fields are overridden:
    expect(result.current.displayBlueprint.input_text).toBe('Past input prompt');
    expect(result.current.displayBlueprint.text_result).toBe('Past text result');
    // Parent-level identity fields are preserved:
    expect(result.current.displayBlueprint.title).toBe('Current title');
    expect(result.current.displayBlueprint.id).toBe('bp-1');
  });

  it('falls back to the live blueprint when the previewed version id no longer exists', () => {
    versionsMock = { versions: [makeVersion({ id: 'v-1' })] };
    const blueprint = makeBlueprint();

    const { result } = renderHook(() =>
      useVersionPreview(blueprint, { enabled: true }),
    );

    act(() => {
      result.current.setPreviewVersionId('v-stale');
    });

    expect(result.current.previewVersion).toBeNull();
    expect(result.current.displayBlueprint).toBe(blueprint);
    // isPreviewingPast is computed from the ID, not the resolution —
    // mirrors the "ID set but archive race" gating contract.
    expect(result.current.isPreviewingPast).toBe(true);
  });
});
