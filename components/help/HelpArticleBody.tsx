/**
 * Renders a Sanity Portable Text document as React JSX.
 *
 * Uses `@portabletext/react` with custom component overrides so the
 * article body matches the app's design system (heading colors, code
 * blocks, images from Sanity's CDN, links). Headings get `id`s derived
 * from their text so the floating TOC can scroll to them.
 *
 * This replaces the earlier Payload/Lexical renderer — same role, Sanity
 * data shape (Portable Text blocks) instead of Lexical JSON.
 */
import Link from 'next/link';
import { PortableText, type PortableTextComponents } from '@portabletext/react';
import type { PortableTextBlock } from '@portabletext/react';
import { urlForImage } from '@/lib/sanity/image';
import { cn } from '@/lib/utils';

/** Slugify heading text → stable id for TOC anchor + deep links. */
function slugifyHeading(children: unknown): string {
  const text = extractText(children);
  return text
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]/g, '')
    .slice(0, 80) || 'section';
}

function extractText(children: unknown): string {
  if (typeof children === 'string') return children;
  if (Array.isArray(children)) return children.map(extractText).join('');
  if (children && typeof children === 'object' && 'props' in children) {
    // @ts-expect-error — React element children traversal
    return extractText(children.props?.children);
  }
  return '';
}

const components: PortableTextComponents = {
  block: {
    h2: ({ children }) => (
      <h2 id={slugifyHeading(children)} className="mt-8 mb-3 scroll-mt-8 text-xl font-semibold text-foreground">
        {children}
      </h2>
    ),
    h3: ({ children }) => (
      <h3 id={slugifyHeading(children)} className="mt-6 mb-2 scroll-mt-8 text-lg font-semibold text-foreground">
        {children}
      </h3>
    ),
    h4: ({ children }) => (
      <h4 className="mt-4 mb-2 text-base font-semibold text-foreground">{children}</h4>
    ),
    normal: ({ children }) => (
      <p className="text-[15px] leading-[26px] text-muted-foreground">{children}</p>
    ),
    blockquote: ({ children }) => (
      <blockquote className="border-l-2 border-border pl-4 italic text-muted-foreground">
        {children}
      </blockquote>
    ),
  },
  list: {
    bullet: ({ children }) => (
      <ul className="list-disc space-y-1 pl-5 text-[15px] leading-[24px] text-muted-foreground">
        {children}
      </ul>
    ),
    number: ({ children }) => (
      <ol className="list-decimal space-y-1 pl-5 text-[15px] leading-[24px] text-muted-foreground">
        {children}
      </ol>
    ),
  },
  marks: {
    strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
    em: ({ children }) => <em>{children}</em>,
    code: ({ children }) => (
      <code className="rounded bg-secondary/60 px-1.5 py-0.5 font-mono text-[13px] text-foreground">
        {children}
      </code>
    ),
    underline: ({ children }) => <span className="underline">{children}</span>,
    'strike-through': ({ children }) => <span className="line-through">{children}</span>,
    link: ({ children, value }) => {
      const href = (value as { href?: string })?.href ?? '#';
      const external = href.startsWith('http');
      return external ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-foreground underline underline-offset-2 hover:text-muted-foreground"
        >
          {children}
        </a>
      ) : (
        <Link
          href={href}
          className="font-medium text-foreground underline underline-offset-2 hover:text-muted-foreground"
        >
          {children}
        </Link>
      );
    },
  },
  types: {
    // Inline image from the article body — served via Sanity CDN.
    image: ({ value }) => {
      const img = value as { alt?: string; caption?: string };
      const url = urlForImage(value)?.width(1200).url();
      if (!url) return null;
      return (
        <figure className="my-6">
          {/* eslint-disable-next-line @next/next/no-img-element -- Sanity CDN URL, not a Next static asset; next/image would need remotePatterns config per project */}
          <img
            src={url}
            alt={img.alt ?? ''}
            className="w-full rounded-[12px] border border-border"
            loading="lazy"
          />
          {img.caption && (
            <figcaption className="mt-2 text-center text-xs text-muted-foreground">
              {img.caption}
            </figcaption>
          )}
        </figure>
      );
    },
    // Fenced code block from the schema's codeBlock object.
    codeBlock: ({ value }) => {
      const block = value as { language?: string; code?: string };
      return (
        <pre className="my-4 overflow-x-auto rounded-[12px] border border-border bg-secondary/40 p-4">
          <code className="font-mono text-[13px] leading-[20px] text-foreground">
            {block.code ?? ''}
          </code>
        </pre>
      );
    },
  },
};

interface HelpArticleBodyProps {
  body: PortableTextBlock[];
  className?: string;
}

export function HelpArticleBody({ body, className }: HelpArticleBodyProps) {
  return (
    <div className={cn('space-y-4', className)}>
      <PortableText value={body} components={components} />
    </div>
  );
}
