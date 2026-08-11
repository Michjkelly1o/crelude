import { describe, expect, it } from 'vitest';

import { lintBreakdownNarrative } from '@/lib/pipeline/narrative-lint';

describe('lintBreakdownNarrative', () => {
  it('is a no-op when no tools were dropped', () => {
    const md = '## Executive Blueprint\nResend dispatches reminders.';
    const { cleaned, issues } = lintBreakdownNarrative(md, []);
    expect(cleaned).toBe(md);
    expect(issues).toEqual([]);
  });

  it('strips bare brand mentions', () => {
    const md = 'Send WhatsApp messages to clients.';
    const { cleaned, issues } = lintBreakdownNarrative(md, ['WhatsApp']);
    expect(cleaned).toBe('Send messages to clients.');
    expect(issues[0]?.tool).toBe('WhatsApp');
  });

  it('rewrites "WhatsApp reminders" into "reminders"', () => {
    const md = 'The system sends automated WhatsApp reminders to clients.';
    const { cleaned } = lintBreakdownNarrative(md, ['WhatsApp']);
    expect(cleaned).toBe('The system sends automated reminders to clients.');
  });

  it('strips "via WhatsApp" tacked onto a cataloged tool sentence', () => {
    const md = 'Reminders are dispatched through Resend via WhatsApp on a schedule.';
    const { cleaned } = lintBreakdownNarrative(md, ['WhatsApp']);
    expect(cleaned).toBe('Reminders are dispatched through Resend on a schedule.');
  });

  it('handles the exact WhatsApp/Resend regression from the user report', () => {
    const md =
      '## Execution Steps\n' +
      '- **Phase 3: Notify Clients**\n' +
      '  - Send automated WhatsApp reminders dispatched via Resend on each pending invoice.';
    const { cleaned, issues } = lintBreakdownNarrative(md, ['WhatsApp']);
    expect(cleaned).not.toMatch(/WhatsApp/i);
    expect(cleaned).toMatch(/Resend/);
    expect(cleaned).toMatch(/reminders/);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.tool).toBe('WhatsApp');
    expect(issues[0]?.matchCount).toBeGreaterThanOrEqual(1);
  });

  it('handles multiple dropped tools in one pass', () => {
    const md = 'Send Telegram alerts and Discord notifications to customers.';
    const { cleaned } = lintBreakdownNarrative(md, ['Telegram', 'Discord']);
    expect(cleaned).toBe('Send alerts and notifications to customers.');
  });

  it('is case-insensitive and word-boundary safe', () => {
    const md = 'whatsapp, WhatsApp, WHATSAPP — all the same thing.';
    const { cleaned } = lintBreakdownNarrative(md, ['WhatsApp']);
    expect(cleaned.match(/whatsapp/i)).toBeNull();
  });

  it('does not eat substrings of unrelated words', () => {
    const md = 'The discordant pricing tiers are a concern.';
    const { cleaned } = lintBreakdownNarrative(md, ['Discord']);
    // "discordant" must not be partially deleted
    expect(cleaned).toContain('discordant');
  });

  it('cleans up the whitespace + punctuation it leaves behind', () => {
    const md = 'Reminders go out , then we save to the DB.';
    const { cleaned } = lintBreakdownNarrative(md, ['WhatsApp']);
    expect(cleaned).toContain('Reminders go out, then we save');
  });
});
