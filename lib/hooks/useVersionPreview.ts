'use client';

/**
 * useVersionPreview — packages the version-archive UX state that
 * `ResultTabs` was managing inline before Phase 6.10.
 *
 * The hook owns:
 *   1. Panel open/close                       (`panelOpen`, `setPanelOpen`)
 *   2. Which past version is being previewed  (`previewVersionId`, `setPreviewVersionId`)
 *   3. Lazy archive fetch                     (delegated to `useBlueprintVersions`)
 *   4. The resolved preview snapshot          (`previewVersion`)
 *   5. The blueprint the children render      (`displayBlueprint`)
 *   6. Convenience flag                       (`isPreviewingPast`)
 *
 * Why extract: the inline version-preview block in ResultTabs grew to ~60
 * lines of `useState` + `useMemo` + `useBlueprintVersions` wiring spread
 * across the component. Pulling it into a hook makes ResultTabs easier
 * to read, unblocks future testability (a future
 * `__tests__/lib/hooks/useVersionPreview.test.ts` can exercise the
 * snapshot-merge logic in isolation), and keeps the "version preview
 * disables features X / Y" rules in one place via `isPreviewingPast`.
 */

import { useMemo, useState } from 'react';

import { useBlueprintVersions } from '@/lib/hooks/useBlueprintVersions';
import type { Blueprint, BlueprintVersion } from '@/lib/types';

export type UseVersionPreviewOptions = {
  /**
   * When false (templates, read-only templates), the hook returns a fully
   * inert shape: panel can't open, no preview is selectable, displayBlueprint
   * always === the input blueprint, no archive fetch happens.
   */
  enabled: boolean;
};

export type UseVersionPreviewResult = {
  /** Is the version-history panel currently open. */
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;

  /** Which version is being previewed (null = live current version). */
  previewVersionId: string | null;
  setPreviewVersionId: (id: string | null) => void;

  /**
   * The full archive hook — exposed so consumers can render the panel and
   * trigger refetches / promotes on it. Same shape as the existing
   * `useBlueprintVersions` return value.
   */
  versions: ReturnType<typeof useBlueprintVersions>;

  /** The currently-previewed version snapshot, or null if previewing nothing. */
  previewVersion: BlueprintVersion | null;

  /**
   * The blueprint the children should render. When previewing, this is the
   * input blueprint with the preview version's fields spliced in. When not
   * previewing, this IS the input blueprint by reference.
   */
  displayBlueprint: Blueprint;

  /** Convenience: true when a past version is being previewed. */
  isPreviewingPast: boolean;
};

export function useVersionPreview(
  blueprint: Blueprint,
  options: UseVersionPreviewOptions,
): UseVersionPreviewResult {
  const enabled = options.enabled;

  const [panelOpen, setPanelOpen] = useState(false);
  const [previewVersionId, setPreviewVersionId] = useState<string | null>(null);

  // Lazy archive — only fetched once the panel opens AND versioning is
  // enabled (templates / read-only carry no archive at all).
  const versions = useBlueprintVersions(enabled ? blueprint.id : null, {
    enabled: enabled && panelOpen,
  });

  // Resolve the version snapshot. Falls back to null when no preview is
  // active OR when the requested id can't be found (race between fetch
  // + a promote / regenerate mutation).
  const previewVersion: BlueprintVersion | null = useMemo(() => {
    if (!enabled || !previewVersionId || !versions.versions) return null;
    return versions.versions.find((v) => v.id === previewVersionId) ?? null;
  }, [enabled, previewVersionId, versions.versions]);

  // Build the blueprint that the children render. When previewing, the
  // version's snapshot fields override the blueprint's top-level ones —
  // title and is_starred stay constant across versions so they pass through.
  const displayBlueprint: Blueprint = useMemo(() => {
    if (!previewVersion) return blueprint;
    return {
      ...blueprint,
      input_text: previewVersion.input_text,
      text_result: previewVersion.text_result,
      hero_metrics: previewVersion.hero_metrics ?? null,
      architect_advisory: previewVersion.architect_advisory ?? null,
      workflow_json: previewVersion.workflow_json,
      requires_database: previewVersion.requires_database,
      canonical_stack: previewVersion.canonical_stack,
      is_valid: previewVersion.is_valid,
      rejection_message: previewVersion.rejection_message,
    };
  }, [blueprint, previewVersion]);

  return {
    panelOpen,
    setPanelOpen,
    previewVersionId,
    setPreviewVersionId,
    versions,
    previewVersion,
    displayBlueprint,
    isPreviewingPast: previewVersionId !== null,
  };
}
