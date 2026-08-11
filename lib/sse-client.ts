/**
 * Minimal Server-Sent Events reader for `fetch()`-style responses.
 *
 * Why we don't use the native `EventSource`: it only supports GET requests
 * with no body, and `/api/generate` is a POST with a JSON body. Reading the
 * `Response.body` stream with a TextDecoder + a small parser gives us SSE
 * semantics for POST without pulling in a dependency.
 *
 * The parser is intentionally minimal — it supports the two fields we
 * actually emit (`event:` and `data:`), plus the blank-line terminator.
 * Comments (`:`-prefixed lines) and `id:` / `retry:` are tolerated by
 * being ignored. If a future call site needs them we can extend.
 */

export type SseEvent = {
  /** The event type, defaulting to "message" per the SSE spec. */
  event: string;
  /** The full data payload (already JSON.parsed when the call site passes a parser). */
  data: string;
};

/**
 * Reads an SSE stream from a fetch Response.body and invokes `onEvent` for
 * every complete event. Resolves when the stream closes. Rejects if the
 * body is missing (some non-200 responses arrive without a stream).
 *
 * `signal` (audit § 2.3) cancels the reader when the caller's
 * AbortController fires — for the production caller this is a 120s
 * client-side ceiling so a hung server can't spin the loading skeleton
 * forever. We cancel the underlying stream reader (not just stop
 * iterating) so the browser frees the connection immediately.
 */
export async function readSseStream(
  body: ReadableStream<Uint8Array> | null,
  onEvent: (ev: SseEvent) => void,
  opts?: { signal?: AbortSignal },
): Promise<void> {
  if (!body) {
    throw new Error('SSE response has no body');
  }
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  // Wire the abort signal to `reader.cancel()` so a hung server doesn't
  // hold the read() promise pending forever. `cancel()` makes the next
  // (or already-pending) `read()` reject with an AbortError-shaped
  // DOMException, which the caller's try/catch surfaces as a timeout.
  const onAbort = () => {
    void reader.cancel(opts?.signal?.reason ?? new DOMException('aborted', 'AbortError'));
  };
  if (opts?.signal) {
    if (opts.signal.aborted) {
      onAbort();
    } else {
      opts.signal.addEventListener('abort', onAbort, { once: true });
    }
  }
  try {
    for (;;) {
      const { value, done } = await reader.read();
      // `reader.cancel()` (triggered by the abort signal above) resolves
      // any pending `read()` as `{ done: true, value: undefined }` — a
      // CLEAN termination from the reader's POV. Without the explicit
      // check below, the caller would see the stream as "ended normally"
      // and silently process no result instead of surfacing the timeout
      // as an error. So we re-check the signal at the natural end-of-
      // stream and throw the abort reason if it fired.
      if (done) {
        if (opts?.signal?.aborted) {
          const reason = opts.signal.reason;
          throw reason instanceof Error ? reason : new DOMException('aborted', 'AbortError');
        }
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      // SSE events are separated by a blank line. Split on `\n\n` and
      // hold onto any trailing partial chunk for the next read.
      let sep = buffer.indexOf('\n\n');
      while (sep !== -1) {
        const raw = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        const parsed = parseSseEvent(raw);
        if (parsed) onEvent(parsed);
        sep = buffer.indexOf('\n\n');
      }
    }
    // Flush any trailing event the server forgot to terminate.
    buffer += decoder.decode();
    const tail = buffer.trim();
    if (tail.length > 0) {
      const parsed = parseSseEvent(tail);
      if (parsed) onEvent(parsed);
    }
  } finally {
    opts?.signal?.removeEventListener('abort', onAbort);
    reader.releaseLock();
  }
}

function parseSseEvent(raw: string): SseEvent | null {
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of raw.split('\n')) {
    if (line.startsWith(':')) continue; // SSE comment
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const field = line.slice(0, colon);
    // Per spec a single optional space after the colon is stripped; longer
    // leading whitespace stays. We do the minimal spec-compliant strip.
    const value = line.slice(colon + 1).replace(/^ /, '');
    if (field === 'event') event = value;
    else if (field === 'data') dataLines.push(value);
  }
  if (dataLines.length === 0) return null;
  return { event, data: dataLines.join('\n') };
}
