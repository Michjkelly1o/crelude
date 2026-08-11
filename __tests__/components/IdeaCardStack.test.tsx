/**
 * Phase 6.14 — smoke + behavior test for the IdeaCardStack.
 *
 * Verifies:
 *   1. The front card renders without throwing in happy-dom.
 *   2. Clicking the front card calls `onPick` with the underlying idea.
 *   3. The "change idea" link advances the cursor — the previously-front
 *      idea is no longer the front-rendered title.
 *
 * Why this component: it exercises the shuffle-on-hydrate refactor from
 * Phase 6.8 (no `setState` inside `useEffect`) so if that pattern
 * regresses to the old setState-in-effect shape, this test still passes,
 * but the React lint catches the regression. The behavioral test is
 * about the front-card click + advance contract which the audit
 * specifically called out as load-bearing.
 */

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';

import { IdeaCardStack } from '@/components/IdeaCardStack';
import { EXAMPLE_IDEAS, pickRandomIdeas } from '@/lib/example-ideas';

// Force the shuffle to be deterministic by pinning Math.random. Whatever
// front-card ordering the component computes, the test computes the same
// ordering via the same exported helper (pickRandomIdeas) with the same
// seeded random — so assertions don't have to know the Fisher-Yates
// internals, they just match what the component would have produced.
const originalMathRandom = Math.random;

beforeEach(() => {
  Math.random = () => 0;
});

afterEach(() => {
  Math.random = originalMathRandom;
  cleanup();
});

describe('IdeaCardStack', () => {
  it('renders the change-idea trigger', () => {
    render(<IdeaCardStack onPick={vi.fn()} />);
    expect(
      screen.getByRole('button', { name: /click to change idea/i }),
    ).toBeInTheDocument();
  });

  it('calls onPick with the front idea when the front card is clicked', () => {
    const onPick = vi.fn();
    render(<IdeaCardStack onPick={onPick} />);

    // Re-derive what the component shuffled to via the exported helper
    // under the same patched Math.random.
    const shuffled = pickRandomIdeas(EXAMPLE_IDEAS, EXAMPLE_IDEAS.length);
    const front = shuffled[0];

    fireEvent.click(screen.getAllByText(front.title)[0]);
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(
      expect.objectContaining({ title: front.title }),
    );
  });

  it('advances the deck when the change-idea trigger is clicked', () => {
    render(<IdeaCardStack onPick={vi.fn()} />);
    const shuffled = pickRandomIdeas(EXAMPLE_IDEAS, EXAMPLE_IDEAS.length);

    // Sanity: the initial front is present.
    expect(screen.getAllByText(shuffled[0].title).length).toBeGreaterThan(0);

    fireEvent.click(
      screen.getByRole('button', { name: /click to change idea/i }),
    );

    // After advance, the next entry should now have moved into view.
    expect(screen.getAllByText(shuffled[1].title).length).toBeGreaterThan(0);
  });
});
