/**
 * Regression for Production-Readiness-Audit § 2.3 (SSE reader has no
 * client-side timeout).
 *
 * `readSseStream` accepts an AbortSignal; aborting it cancels the
 * underlying reader AND throws the abort reason so the caller's catch
 * branch can show a "server didn't respond in time" error instead of
 * silently treating the cancelled stream as a clean end-of-stream.
 *
 * The non-obvious failure mode this suite guards against: `reader.cancel()`
 * resolves any pending `read()` as `{ done: true, value: undefined }` —
 * a CLEAN termination from the reader's perspective. Without the explicit
 * post-cancel `signal.aborted` check inside `readSseStream`, the loading
 * skeleton would receive no events, exit the loop on `done: true`, and
 * surface "stream closed without a result" — not the timeout error the
 * audit prescribes.
 */
import { describe, expect, it } from 'vitest';

import { readSseStream } from '@/lib/sse-client';

function encode(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

/**
 * Build a `ReadableStream<Uint8Array>` that emits each chunk with the
 * supplied delay, then closes. Models the real `fetch.body` behavior
 * tightly enough to exercise the timeout path.
 */
function streamOf(chunks: { data: Uint8Array; afterMs: number }[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const c of chunks) {
        await new Promise((r) => setTimeout(r, c.afterMs));
        controller.enqueue(c.data);
      }
      controller.close();
    },
  });
}

/** A stream that NEVER emits and NEVER closes — the "server hung" case. */
function neverEndingStream(): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start() {
      // Intentionally do nothing — consumer's `read()` will pend forever
      // until they cancel.
    },
  });
}

describe('readSseStream — abort contract (audit § 2.3)', () => {
  it('processes a complete stream cleanly when signal never fires', async () => {
    const events: { event: string; data: string }[] = [];
    const stream = streamOf([
      { data: encode('event: progress\ndata: {"step":"a"}\n\n'), afterMs: 0 },
      { data: encode('event: result\ndata: {"id":"x"}\n\n'), afterMs: 0 },
    ]);
    const ac = new AbortController();
    await readSseStream(stream, (ev) => events.push(ev), { signal: ac.signal });
    expect(events.map((e) => e.event)).toEqual(['progress', 'result']);
  });

  it('THROWS the abort reason when signal fires mid-stream', async () => {
    const events: { event: string; data: string }[] = [];
    const stream = neverEndingStream();
    const ac = new AbortController();
    const timeoutReason = new DOMException('SSE_CLIENT_TIMEOUT', 'AbortError');
    setTimeout(() => ac.abort(timeoutReason), 20);

    await expect(
      readSseStream(stream, (ev) => events.push(ev), { signal: ac.signal }),
    ).rejects.toBe(timeoutReason);

    // No events should have been delivered — the stream never sent any.
    expect(events).toEqual([]);
  });

  it('throws immediately when signal is already aborted before the loop starts (no paid read())', async () => {
    const ac = new AbortController();
    const reason = new DOMException('pre-aborted', 'AbortError');
    ac.abort(reason);

    const events: unknown[] = [];
    await expect(
      readSseStream(neverEndingStream(), (ev) => events.push(ev), { signal: ac.signal }),
    ).rejects.toBe(reason);
    expect(events).toEqual([]);
  });

  it('still throws even when the reason is a non-Error value (defensive default)', async () => {
    // `signal.reason` is `any` — callers can pass strings, numbers, etc.
    // Our impl wraps non-Error reasons in a DOMException so the thrown
    // value is always an Error (predictable `instanceof Error` catch).
    const ac = new AbortController();
    ac.abort('just-a-string-reason');

    await expect(
      readSseStream(neverEndingStream(), () => {}, { signal: ac.signal }),
    ).rejects.toBeInstanceOf(Error);
  });

  it('passes events that ARRIVED before the abort, then throws (no silent loss)', async () => {
    const events: { event: string; data: string }[] = [];
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encode('event: progress\ndata: {"step":"a"}\n\n'));
        // Then hang. The abort will cancel the next read.
      },
    });
    const ac = new AbortController();
    setTimeout(() => ac.abort(new DOMException('timeout', 'AbortError')), 30);

    await expect(
      readSseStream(stream, (ev) => events.push(ev), { signal: ac.signal }),
    ).rejects.toBeInstanceOf(Error);
    // The progress event MUST have been delivered before the abort —
    // partial progress is better than silent loss.
    expect(events.length).toBe(1);
    expect(events[0]?.event).toBe('progress');
  });

  it('works with no signal at all (backwards-compatible API)', async () => {
    const events: { event: string; data: string }[] = [];
    const stream = streamOf([
      { data: encode('event: result\ndata: {"id":"x"}\n\n'), afterMs: 0 },
    ]);
    await readSseStream(stream, (ev) => events.push(ev));
    expect(events).toEqual([{ event: 'result', data: '{"id":"x"}' }]);
  });
});
