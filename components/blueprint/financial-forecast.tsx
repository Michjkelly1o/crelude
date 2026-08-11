'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTheme } from 'next-themes';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Activity,
  Code,
  CreditCard,
  ExternalLink,
  TrendingUp,
} from 'lucide-react';
import { Tabs, TabsList, TabsTab } from '@/components/ui/tabs';
import { Alert } from '@/components/ui/alert';
import { SectionWrapper } from '@/components/blueprint/section-wrapper';
import { cn } from '@/lib/utils';
import { buildStackLogoCandidates } from '@/lib/logo-url';
import { resolveToolMention } from '@/lib/catalog/lookup';
import { formatForecastUsd } from '@/lib/pipeline/format-forecast-usd';
import { parseBlockquoteMetrics } from '@/lib/blueprint/parse-blockquote-metrics';

/** Tab keys aligned with the Financial Forecast markdown contract. */
export type FinancialTabKey = 'development' | 'running' | 'scale';

export type FinancialLineItemParsed = {
  name: string;
  cost: string;
  description: string;
  categoryKey?: string;
  min?: number;
  middle?: number;
  max?: number;
};

export type FinancialTabParsed = {
  summary: string;
  items: FinancialLineItemParsed[];
};

const FINANCIAL_OVERVIEW_COPY: Record<FinancialTabKey, string> = {
  development:
    'This development forecast relies on local, open-source, and free tiers to keep your initial development near zero.',
  running:
    'As you launch, your infrastructure needs will shift. This forecast represents the transition from free tiers to baseline paid plans as steady traffic begins.',
  scale:
    'When your application hits product-market fit, enterprise features and heavy traffic kick in. This forecast maps the estimated infrastructure costs for a scaling business.',
};

const DEFAULT_FINANCIAL_DISCLAIMER =
  'These are estimated baseline costs for small to medium projects. Actual pricing depends on project needs and should be verified directly with vendors.';

function parseFinancialLineItem(line: string): FinancialLineItemParsed | null {
  const raw = line.trim();
  const t = raw.replace(/^-\s+/, '* ');
  if (!t.startsWith('*')) return null;
  if (/^\* \*\*Cost Breakdown:\*\*/i.test(t)) return null;
  if (/^\* \*\*Total\b/i.test(t)) return null;
  if (/^Example:/i.test(raw.trim())) return null;

  const tri = t.match(
    /^\* \*\*(.+?)\*\*\s*[—–-]\s*\*\*Category:\*\*\s*([^—\n]+?)\s*[—–-]\s*\*\*Est\.\s*Cost:\*\*\s*\$([\d.]+)\s*\/\s*\$([\d.]+)\s*\/\s*\$([\d.]+)\s*\/mo\s*[—–-]\s*\*\*Pricing Tier:\*\*\s*(.+)$/i
  );
  if (tri) {
    return {
      name: tri[1].trim(),
      categoryKey: tri[2].trim(),
      min: parseFloat(tri[3]),
      middle: parseFloat(tri[4]),
      max: parseFloat(tri[5]),
      cost: `$${tri[3]} / $${tri[4]} / $${tri[5]} /mo`,
      description: `Pricing Tier: ${tri[6].trim()}`,
    };
  }

  const estCost = t.match(
    /^\* \*\*(.+?)\*\*\s*[—–-]\s*\*\*Est\. Cost:\*\*\s*([^—–]+?)\s*[—–]\s*\*\*Pricing Tier:\*\*\s*(.+)$/i
  );
  if (estCost) {
    return {
      name: estCost[1].trim(),
      cost: estCost[2].trim(),
      description: `Pricing Tier: ${estCost[3].trim()}`,
    };
  }

  const estOnly = t.match(
    /^\* \*\*(.+?)\*\*\s*[—–-]\s*\*\*Est\.\s*Cost:\*\*\s*(.+?)\s*[—–-]\s*(.+)$/i
  );
  if (estOnly && !/\*\*Pricing Tier:\*\*/i.test(t)) {
    return {
      name: estOnly[1].trim(),
      cost: estOnly[2].trim(),
      description: estOnly[3].trim(),
    };
  }

  const primary = t.match(
    /^\* \*\*(.+?)\*\*\s*[—–-]\s*\*\*Cost:\*\*\s*([^—]+?)\s*[—–-]\s*(.+)$/
  );
  if (primary) {
    return {
      name: primary[1].trim(),
      cost: primary[2].trim(),
      description: primary[3].trim(),
    };
  }

  const loose = t.match(
    /^\* \*\*(.+?)\*\*\s*[—–-]\s*(\$[^\s—]+(?:\s*\/\s*mo)?)\s*[—–-]\s*(.+)$/i
  );
  if (loose) {
    return { name: loose[1].trim(), cost: loose[2].trim(), description: loose[3].trim() };
  }

  const overviewStyle = t.match(/^\* \*\*(.+?)\*\*\s*(.+)$/);
  if (overviewStyle) {
    const name = overviewStyle[1].trim();
    if (/^Total\b/i.test(name) || /^Cost Breakdown/i.test(name)) return null;
    const rest = overviewStyle[2].trim();
    const costDesc = rest.match(/^(.+?)\s+[\u2013\u2014]\s+(.+)$/);
    if (costDesc) {
      return {
        name,
        cost: costDesc[1].trim(),
        description: costDesc[2].trim(),
      };
    }
  }

  return null;
}

function inferCostTriplet(item: FinancialLineItemParsed): FinancialLineItemParsed {
  if (
    item.min !== undefined &&
    item.middle !== undefined &&
    item.max !== undefined
  ) {
    return item;
  }
  const compact = item.cost.replace(/\s/g, '');
  const triSlash = compact.match(/^\$([\d.]+)\/\$([\d.]+)\/\$([\d.]+)\/mo$/i);
  if (triSlash) {
    return {
      ...item,
      min: parseFloat(triSlash[1]),
      middle: parseFloat(triSlash[2]),
      max: parseFloat(triSlash[3]),
    };
  }
  const range = item.cost.match(/\$([\d.]+)\s*-\s*\$([\d.]+)/);
  if (range) {
    const min = parseFloat(range[1]);
    const max = parseFloat(range[2]);
    const middle = Math.round(((min + max) / 2) * 100) / 100;
    return { ...item, min, middle, max };
  }
  const one = item.cost.match(/~\s*\$([\d.]+)/) ?? item.cost.match(/\$([\d.]+)/);
  if (one) {
    const v = parseFloat(one[1]);
    return { ...item, min: v, middle: v, max: v };
  }
  return item;
}

function inferCategoryKey(item: FinancialLineItemParsed): FinancialLineItemParsed {
  if (item.categoryKey) return item;
  const tool = resolveToolMention(item.name);
  if (tool) return { ...item, categoryKey: tool.category };
  return item;
}

function finalizeFinancialLineItem(item: FinancialLineItemParsed): FinancialLineItemParsed {
  return inferCategoryKey(inferCostTriplet(item));
}

function extractSummaryFromTabBlock(block: string): string {
  for (const line of block.split('\n')) {
    const t = line.trim();
    const summary = t.match(/^\*\*Summary:\*\*\s*(.+)$/);
    if (summary) return summary[1].trim();
    const overview = t.match(/^\*\*Overview:\*\*\s*(.+)$/);
    if (overview) return overview[1].trim();
    const q = t.match(/^>\s*\*\*(?:Summary|Overview):\*\*\s*(.+)$/);
    if (q) return q[1].trim();
  }
  return '';
}

function parseTabBlockBody(block: string): FinancialTabParsed {
  const summary = extractSummaryFromTabBlock(block);
  const items: FinancialLineItemParsed[] = [];
  // Dedupe rows that resolve to the SAME catalog tool. Step B occasionally
  // lists a tool twice in the forecast (e.g. Supabase for the database and
  // again for auth/storage), which rendered as duplicate "Supabase" pricing
  // cards. We key by the resolved catalog id so "Supabase" + "supabase" +
  // "Supabase (DB)" collapse to one card, while genuinely different tools
  // (e.g. Supabase vs Supabase Auth) stay distinct. First mention wins.
  const seen = new Set<string>();
  for (const line of block.split('\n')) {
    const t = line.trim();
    if (!t.startsWith('*') && !t.startsWith('-')) continue;
    if (/^\* \*\*Cost Breakdown:\*\*/i.test(t)) continue;
    if (/^Include ONE item for:/i.test(t)) continue;
    const item = parseFinancialLineItem(t);
    if (!item) continue;
    const key = resolveToolMention(item.name)?.id ?? item.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(finalizeFinancialLineItem(item));
  }
  return { summary, items };
}

function extractFinancialTabSection(
  content: string,
  tab: 'Development' | 'Running' | 'Scale' | 'Maintenance'
): string {
  const after = content.split(new RegExp(`###\\s*${tab}\\s*\\n`, 'i'));
  if (after.length < 2) return '';
  const body = after[1];
  const stop = body.split(/\n(?=###\s*(?:Development|Running|Scale|Maintenance)\b)/i);
  return stop[0]?.trim() ?? '';
}

function extractScaleTabBody(content: string): string {
  const scale = extractFinancialTabSection(content, 'Scale');
  if (scale.trim()) return scale;
  return extractFinancialTabSection(content, 'Maintenance');
}

function hasTabbedFinancialFormat(content: string): boolean {
  const hasDev = /###\s*Development\b/i.test(content);
  const hasRun = /###\s*Running\b/i.test(content);
  const hasScale = /###\s*Scale\b/i.test(content);
  const hasLegacyMaint = /###\s*Maintenance\b/i.test(content);
  return hasDev && hasRun && (hasScale || hasLegacyMaint);
}

function extractFinancialDisclaimerFromContent(content: string): string {
  const section = content.match(/## Financial Forecast\b([\s\S]*?)(?=\n## |\s*$)/i);
  const body = section ? section[1] : content;
  const dm = body.match(/\*\*Disclaimer:\*\*\s*\*([^*]+)\*/);
  if (dm?.[1]?.trim()) return dm[1].trim();
  return DEFAULT_FINANCIAL_DISCLAIMER;
}

function parseTabbedFinancialForecast(content: string): {
  tabs: Record<FinancialTabKey, FinancialTabParsed>;
} {
  const tabs: Record<FinancialTabKey, FinancialTabParsed> = {
    development: parseTabBlockBody(extractFinancialTabSection(content, 'Development')),
    running: parseTabBlockBody(extractFinancialTabSection(content, 'Running')),
    scale: parseTabBlockBody(extractScaleTabBody(content)),
  };
  return { tabs };
}

function legacyFinancialToTabs(content: string): {
  tabs: Record<FinancialTabKey, FinancialTabParsed>;
} {
  const metrics = parseBlockquoteMetrics(content);
  const tabs: Record<FinancialTabKey, FinancialTabParsed> = {
    development: { summary: '', items: [] },
    running: { summary: '', items: [] },
    scale: { summary: '', items: [] },
  };
  for (const m of metrics) {
    const l = m.label.toLowerCase();
    if (l.includes('development')) tabs.development.summary = m.value;
    else if (l.includes('running') || l.includes('monthly')) tabs.running.summary = m.value;
    else if (l.includes('maintenance') || l.includes('scale')) tabs.scale.summary = m.value;
  }
  return { tabs };
}

export function parseFinancialForecastData(content: string): {
  tabs: Record<FinancialTabKey, FinancialTabParsed>;
  disclaimer: string;
  mode: 'tabbed' | 'legacy';
} {
  const disclaimer = extractFinancialDisclaimerFromContent(content);
  if (hasTabbedFinancialFormat(content)) {
    return { ...parseTabbedFinancialForecast(content), disclaimer, mode: 'tabbed' };
  }
  return { ...legacyFinancialToTabs(content), disclaimer, mode: 'legacy' };
}

export function formatSlidingEstimatedCost(tab: FinancialTabKey, item: FinancialLineItemParsed): string {
  if (item.categoryKey === 'payments') {
    return 'Variable (Per Transaction)';
  }
  const min = item.min ?? 0;
  const mid = item.middle ?? 0;
  const max = item.max ?? 0;
  if (tab === 'development') {
    if (min === 0) return '$0/mo (Free Tier/Local)';
    return `~$${formatForecastUsd(min)}/mo`;
  }
  if (tab === 'running') {
    if (min === 0 && mid === 0) return '$0/mo';
    return `~$${formatForecastUsd(min)} - $${formatForecastUsd(mid)}/mo`;
  }
  if (mid === 0 && max === 0) return '$0/mo';
  return `~$${formatForecastUsd(mid)} - $${formatForecastUsd(max)}/mo`;
}

function normalizeExternalUrl(url: string | null | undefined): string | null {
  const u = url?.trim();
  if (!u) return null;
  if (/^https?:\/\//i.test(u)) return u;
  return `https://${u}`;
}

function FinancialToolLogo({
  name,
  websiteUrl,
  theme,
  themeKnown,
}: {
  name: string;
  websiteUrl: string;
  theme: 'light' | 'dark';
  /**
   * `false` while `next-themes` is still resolving the theme on the
   * client. The component renders a neutral placeholder until this
   * flips true so we never request the wrong logo variant from
   * logo.dev (which would read as a dark logo on a dark UI). Mirrors
   * the same gate in `<ToolLogo>`.
   */
  themeKnown: boolean;
}) {
  const candidates = useMemo(
    () => buildStackLogoCandidates('', websiteUrl, theme),
    [websiteUrl, theme]
  );
  const [idx, setIdx] = useState(0);

  if (!themeKnown) {
    return (
      <div
        className="size-7 shrink-0 rounded-[8px] bg-muted/60"
        aria-hidden
      />
    );
  }

  if (!candidates.length || idx >= candidates.length) {
    return (
      <div className="flex size-6 shrink-0 items-center justify-center rounded-[5px] bg-muted text-xs font-semibold uppercase text-muted-foreground">
        {name[0] ?? '?'}
      </div>
    );
  }

  return (
    <div className="relative size-7 shrink-0 overflow-hidden rounded-[8px]">
      <img
        src={candidates[idx]}
        alt=""
        className="pointer-events-none absolute inset-0 size-full rounded-[5px] object-cover"
        onError={() => setIdx((k) => k + 1)}
      />
    </div>
  );
}

function isRunningBufferOveragesRow(name: string): boolean {
  const n = name.toLowerCase();
  return n.includes('buffer') && n.includes('overage');
}

function FinancialToolCard({
  row,
  tabKey,
  costOverride,
}: {
  row: FinancialLineItemParsed;
  tabKey: FinancialTabKey;
  costOverride?: string;
}) {
  const { resolvedTheme } = useTheme();
  // `next-themes` reports `undefined` on the first render — gating on
  // `mounted` keeps `FinancialToolLogo` from requesting the wrong logo
  // variant (the dark-on-dark OpenAI/GitHub bug). See `ToolLogo` for
  // the matching pattern.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const uiTheme: 'light' | 'dark' = resolvedTheme === 'dark' ? 'dark' : 'light';
  const tool = useMemo(() => resolveToolMention(row.name), [row.name]);
  // Prefer pricingUrl from catalog, fall back to website
  const pricingUrl = normalizeExternalUrl(tool?.pricingUrl);
  const websiteUrl = normalizeExternalUrl(tool?.website);
  const href = pricingUrl ?? websiteUrl;
  const isPricingLink = !!pricingUrl;
  const siteForLogo = (tool?.website ?? websiteUrl ?? '').trim();
  const displayName = tool?.displayName ?? row.name;
  const isBufferOverages = tabKey === 'running' && isRunningBufferOveragesRow(row.name);
  const leftColumnLabel = isBufferOverages ? 'Explanation' : 'Pricing';
  const pricingText = isBufferOverages
    ? 'For unexpected traffic spikes and temporary bandwidth overages.'
    : tool?.pricing?.trim() || row.description?.trim() || '—';
  const costLine = costOverride ?? formatSlidingEstimatedCost(tabKey, row);
  const showExternal = !isBufferOverages && !!href;

  const body = (
    <>
      <div className="flex w-full items-center gap-2">
        {isBufferOverages ? (
          <div
            className="flex size-7 shrink-0 items-center justify-center rounded-[8px] border border-border bg-secondary"
            aria-hidden
          >
            <Activity className="size-3.5 text-foreground" strokeWidth={2.5} />
          </div>
        ) : (
          <FinancialToolLogo
            name={displayName}
            websiteUrl={siteForLogo}
            theme={uiTheme}
            themeKnown={mounted}
          />
        )}
        <p className="min-w-0 flex-1 text-base font-semibold leading-6 text-foreground">
          {displayName}
        </p>
        {showExternal ? (
          <ExternalLink className="size-4 shrink-0 text-foreground" strokeWidth={2} aria-hidden />
        ) : null}
      </div>
      <div className="flex w-full items-start gap-4">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-sm font-medium leading-5 text-muted-foreground">{leftColumnLabel}</p>
          <p className="text-sm font-medium leading-5 text-foreground">{pricingText}</p>
        </div>
        <div className="min-w-0 flex-1 space-y-0.5 text-right">
          <p className="text-sm font-medium leading-5 text-muted-foreground">Estimated Cost</p>
          <p className="text-sm font-medium leading-5 text-foreground">{costLine}</p>
        </div>
      </div>
    </>
  );

  const shellClass =
    'rounded-[20px] border border-border p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-muted-foreground/25 focus-visible:ring-offset-2';

  if (href && !isBufferOverages) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={isPricingLink ? `View ${displayName} pricing` : `Open ${displayName} website`}
        className={cn(shellClass, 'flex flex-col gap-3 no-underline hover:bg-card')}
      >
        {body}
      </a>
    );
  }

  return <div className={cn(shellClass, 'flex flex-col gap-3')}>{body}</div>;
}

function FinancialTabPanel({
  tabKey,
  toolItems,
  supplementalItems = [],
}: {
  tabKey: FinancialTabKey;
  toolItems: FinancialLineItemParsed[];
  supplementalItems?: FinancialLineItemParsed[];
}) {
  const overview = FINANCIAL_OVERVIEW_COPY[tabKey];
  const showSupplemental = tabKey === 'running' && supplementalItems.length > 0;
  const hasRows = toolItems.length > 0 || showSupplemental;

  return (
    <div className="flex flex-col gap-1 rounded-[24px] border border-border p-1">
      <div className="rounded-[20px] border border-border bg-card p-5 shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]">
        <p className="text-sm font-medium leading-5 text-muted-foreground">Overview</p>
        <p className="mt-0.5 text-base font-medium leading-6 text-foreground">{overview}</p>
      </div>

      {hasRows ? (
        <>
          {toolItems.map((row, i) => (
            <FinancialToolCard key={`${row.name}-${i}`} row={row} tabKey={tabKey} />
          ))}
          {showSupplemental
            ? supplementalItems.map((row, i) => (
              <FinancialToolCard
                key={`sup-${row.name}-${i}`}
                row={row}
                tabKey={tabKey}
                costOverride={row.cost}
              />
            ))
            : null}
        </>
      ) : (
        <div className="rounded-[20px] border border-dashed border-border bg-card p-5 text-sm font-medium leading-5 text-muted-foreground">
          No line items listed.
        </div>
      )}
    </div>
  );
}

export function FinancialForecastSection({ content }: { content: string }) {
  const { tabs, mode } = parseFinancialForecastData(content);
  const [financialTab, setFinancialTab] = useState<FinancialTabKey>('development');

  const canonicalToolItems =
    tabs.development.items.length > 0 ? tabs.development.items : tabs.running.items;
  const supplementalItems = tabs.running.items.filter(
    (r) => !canonicalToolItems.some((d) => d.name === r.name)
  );

  const fallbackToMarkdown =
    mode === 'legacy' &&
    !tabs.development.summary &&
    !tabs.running.summary &&
    !tabs.scale.summary;

  if (fallbackToMarkdown) {
    return (
      <SectionWrapper icon={CreditCard} title="Financial Forecast">
        <div className="prose prose-sm max-w-none text-muted-foreground">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      </SectionWrapper>
    );
  }

  return (
    <SectionWrapper icon={CreditCard} title="Financial Forecast">
      <Tabs
        value={financialTab}
        onValueChange={(v) => setFinancialTab(v as FinancialTabKey)}
      >
        {/* `w-full` so the tab strip fills the section width — by
            default TabsList is content-sized (`w-fit`). Inside, each
            TabsTab has `grow` so the 3 tabs share width equally,
            matching the prior `tabWidths={['min-w-0 flex-1', ...]}`. */}
        <TabsList className="w-full">
          <TabsTab value="development"><Code /> Develop</TabsTab>
          <TabsTab value="running"><Activity /> Running</TabsTab>
          <TabsTab value="scale"><TrendingUp /> Scale</TabsTab>
        </TabsList>
      </Tabs>

      <div className="mt-4 outline-none">
        {financialTab === 'development' && (
          <FinancialTabPanel tabKey="development" toolItems={canonicalToolItems} />
        )}
        {financialTab === 'running' && (
          <FinancialTabPanel
            tabKey="running"
            toolItems={canonicalToolItems}
            supplementalItems={supplementalItems}
          />
        )}
        {financialTab === 'scale' && (
          <FinancialTabPanel tabKey="scale" toolItems={canonicalToolItems} />
        )}
      </div>

      {/* Always render the canonical disclaimer rather than the parsed string,
          so existing blueprints (with the old text baked into their stored
          markdown) pick up copy changes immediately. */}
      <div className="mt-4">
        <Alert type="warning">{DEFAULT_FINANCIAL_DISCLAIMER}</Alert>
      </div>
    </SectionWrapper>
  );
}
