'use client';

/**
 * CodeViewer — read-only syntax-highlighted code block with Copy + Download actions.
 *
 * Why PrismLight + selective imports: react-syntax-highlighter's default `Prism`
 * bundle ships every supported language (~1.5MB minified). PrismLight + manual
 * registration drops us to only the languages this app actually displays.
 *
 * Theme is wired to `next-themes` — the highlighter palette switches between
 * `oneLight` and `oneDark` so dark mode reads correctly. We render a neutral
 * placeholder until `mounted` to avoid a hydration mismatch on SSR (next-themes
 * resolves the theme on the client only).
 *
 * Note on Prisma: Prism doesn't ship a dedicated `prisma` grammar. We register
 * the schema under `typescript` — close enough syntactically (curly blocks,
 * `@directive` annotations, type-ish field declarations) that the result reads
 * cleanly without us bundling a custom grammar.
 *
 * Note on SurrealQL / EdgeDB / AQL (the `schema-custom` bucket): no dedicated
 * Prism grammar. We register under `sql` — DEFINE/CREATE statements line up
 * well enough that keyword highlighting is useful.
 */

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
// next-themes adds `class="dark"` to <html>` BEFORE hydration (attribute="class"
// in our ThemeProvider), so we can read `resolvedTheme` on the first render
// without a mounted gate. SSR returns `undefined` → falls through to oneLight,
// which is acceptable for a code-viewer flash.
import { Check, Copy, Download } from 'lucide-react';
import { PrismLight as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneLight, oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import sql from 'react-syntax-highlighter/dist/esm/languages/prism/sql';
import json from 'react-syntax-highlighter/dist/esm/languages/prism/json';
import typescript from 'react-syntax-highlighter/dist/esm/languages/prism/typescript';
import javascript from 'react-syntax-highlighter/dist/esm/languages/prism/javascript';
import markdown from 'react-syntax-highlighter/dist/esm/languages/prism/markdown';

import { cn } from '@/lib/utils';

// One-time registration. PrismLight is a module-level singleton, so doing this
// at import time is correct — every CodeViewer mount shares the same registry.
SyntaxHighlighter.registerLanguage('sql', sql);
SyntaxHighlighter.registerLanguage('json', json);
SyntaxHighlighter.registerLanguage('typescript', typescript);
SyntaxHighlighter.registerLanguage('javascript', javascript);
SyntaxHighlighter.registerLanguage('markdown', markdown);

export type CodeViewerLanguage =
  | 'sql'
  | 'prisma'       // rendered as typescript
  | 'typescript'
  | 'javascript'
  | 'json'
  | 'markdown'
  | 'plaintext';

/**
 * Maps the logical language (what the caller declares semantically) to the
 * Prism grammar name we registered. Keeps the caller honest — they say what
 * they have, we pick the best available highlighter.
 */
function resolvePrismLanguage(language: CodeViewerLanguage): string {
  switch (language) {
    case 'prisma':
      return 'typescript';
    case 'plaintext':
      return 'text';
    default:
      return language;
  }
}

export interface CodeViewerProps {
  code: string;
  language: CodeViewerLanguage;
  /** Used as the download filename and the optional header label. */
  filename?: string;
  className?: string;
  /**
   * Tailwind class for the internal scroll container's height. Defaults
   * to `h-[320px]` (matches the DB schema modal). Longer payloads (AI
   * Prompts build plans run 5-10KB of markdown) override with e.g.
   * `h-[60vh]` so the user reads more content per scroll.
   */
  viewerHeight?: string;
}

export function CodeViewer({
  code,
  language,
  filename,
  className,
  viewerHeight = 'h-[320px]',
}: CodeViewerProps) {
  const { resolvedTheme } = useTheme();
  const [copied, setCopied] = useState(false);

  // Defer copied=false reset so the ✓ stays visible just long enough to register.
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1_500);
    return () => clearTimeout(t);
  }, [copied]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch (err) {
      console.error('[CodeViewer] clipboard write failed', err);
    }
  }

  function handleDownload() {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename ?? `schema.${defaultExtension(language)}`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const themeStyle = resolvedTheme === 'dark' ? oneDark : oneLight;

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[12px] border border-border bg-surface-container',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2">
        <span className="truncate text-xs font-medium text-emphasis-muted">
          {filename ?? language.toUpperCase()}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            aria-label={copied ? 'Copied' : 'Copy code'}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-emphasis-muted transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            aria-label="Download code"
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-emphasis-muted transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Download className="size-3.5" />
            <span>Download</span>
          </button>
        </div>
      </div>
      {/* Fixed height (not max-height) keeps the modal from jumping when the
          user switches between short/long tabs. The scrollbar lives here so
          the modal frame stays constant. Default `h-[320px]` matches the DB
          schema modal; AI Prompts overrides via `viewerHeight` for taller
          markdown payloads. */}
      <div className={cn(viewerHeight, 'overflow-auto text-[13px]')}>
        <SyntaxHighlighter
          language={resolvePrismLanguage(language)}
          style={themeStyle}
          showLineNumbers
          wrapLongLines={false}
          customStyle={{
            margin: 0,
            padding: '16px',
            background: 'transparent',
            fontSize: '13px',
            lineHeight: '1.55',
          }}
          codeTagProps={{
            style: { fontFamily: 'var(--font-mono, ui-monospace, SFMono-Regular, monospace)' },
          }}
        >
          {code}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}

function defaultExtension(language: CodeViewerLanguage): string {
  switch (language) {
    case 'sql':
      return 'sql';
    case 'prisma':
      return 'prisma';
    case 'typescript':
      return 'ts';
    case 'javascript':
      return 'js';
    case 'json':
      return 'json';
    case 'markdown':
      return 'md';
    case 'plaintext':
      return 'txt';
  }
}
