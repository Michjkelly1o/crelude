import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

/**
 * Breadcrumb trail: Home › Help › {Category} › {Title}
 *
 * Includes JSON-LD BreadcrumbList schema so Google renders breadcrumbs
 * in search results (proven to boost click-through). Rendered as a
 * semantic <nav aria-label="Breadcrumb"> with ARIA-compliant markup.
 *
 * Category link points at `/help#{categorySlug}` — clicking scrolls to
 * that section on the hub, which is more useful than a hypothetical
 * `/help/{category}` page we haven't built.
 */
interface HelpBreadcrumbsProps {
  categoryName: string;
  categorySlug: string;
  articleTitle: string;
  articleSlug: string;
  /** Absolute origin used for JSON-LD schema URLs (should be your prod domain). */
  origin: string;
}

export function HelpBreadcrumbs({
  categoryName,
  categorySlug,
  articleTitle,
  articleSlug,
  origin,
}: HelpBreadcrumbsProps) {
  const trail = [
    { name: 'Home', url: `${origin}/` },
    { name: 'Help', url: `${origin}/help` },
    { name: categoryName, url: `${origin}/help#${categorySlug}` },
    { name: articleTitle, url: `${origin}/help/${articleSlug}` },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-4">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <li>
            <Link href="/" className="hover:text-foreground hover:underline">
              Home
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-3" />
          </li>
          <li>
            <Link href="/help" className="hover:text-foreground hover:underline">
              Help
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-3" />
          </li>
          <li>
            <Link
              href={`/help#${categorySlug}`}
              className="hover:text-foreground hover:underline"
            >
              {categoryName}
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-3" />
          </li>
          <li aria-current="page" className="truncate text-foreground">
            {articleTitle}
          </li>
        </ol>
      </nav>
      {/* JSON-LD for search engine rich snippets. Rendered as a <script>
          with dangerouslySetInnerHTML because Next.js's <Script> is for
          runtime JS — schema markup needs to be in the initial HTML for
          Googlebot to see it on first crawl. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </>
  );
}
