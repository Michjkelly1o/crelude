'use client';

import { useMemo, useState } from 'react';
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
import { Tabs } from '@/components/ui/tabs';
import { Alert } from '@/components/ui/alert';
import { SectionWrapper } from '@/components/blueprint/section-wrapper';
import { cn } from '@/lib/utils';
import { buildStackLogoCandidates } from '@/lib/logo-url';
import { resolveToolMention } from '@/lib/catalog/lookup';
import { formatForecastUsd } from '@/lib/pipeline/assemble-markdown';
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
  'These figures are estimated baseline costs for small-to-medium scope projects. Your actual costs will vary based on traffic volume, specific feature usage, and enterprise requirements. Always verify current pricing directly with the vendor.';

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
  for (const line of block.split('\n')) {
    const t = line.trim();
    if (!t.startsWith('*') && !t.startsWith('-')) continue;
    if (/^\* \*\*Cost Breakdown:\*\*/i.test(t)) continue;
    if (/^Include ONE item for:/i.test(t)) continue;
    const item = parseFinancialLineItem(t);
    if (item) items.push(finalizeFinancialLineItem(item));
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

function formatSlidingEstimatedCost(tab: FinancialTabKey, item: FinancialLineItemParsed): string {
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
}: {
  name: string;
  websiteUrl: string;
  theme: 'light' | 'dark';
}) {
  const candidates = useMemo(
    () => buildStackLogoCandidates('', websiteUrl, theme),
    [websiteUrl, theme]
  );
  const [idx, setIdx] = useState(0);

  if (!candidates.length || idx >= candidates.length) {
    return (
      <div className="flex size-6 shrink-0 items-center justify-center rounded-[5px] bg-stone-100 text-xs font-semibold uppercase text-stone-500">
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
  const uiTheme = resolvedTheme === 'dark' ? 'dark' : 'light';
  const tool = useMemo(() => resolveToolMention(row.name), [row.name]);
  const href = normalizeExternalUrl(tool?.website);
  const siteForLogo = (tool?.website ?? href ?? '').trim();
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
            className="flex size-7 shrink-0 items-center justify-center rounded-[8px] border border-stone-200 bg-stone-50"
            aria-hidden
          >
            <Activity className="size-3.5 text-stone-800" strokeWidth={2.5} />
          </div>
        ) : (
          <FinancialToolLogo name={displayName} websiteUrl={siteForLogo} theme={uiTheme} />
        )}
        <p className="min-w-0 flex-1 text-base font-semibold leading-6 text-stone-800">
          {displayName}
        </p>
        {showExternal ? (
          <ExternalLink className="size-4 shrink-0 text-stone-800" strokeWidth={2} aria-hidden />
        ) : null}
      </div>
      <div className="flex w-full items-start gap-4">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-sm font-medium leading-5 text-[#6a7282]">{leftColumnLabel}</p>
          <p className="text-sm font-medium leading-5 text-stone-800">{pricingText}</p>
        </div>
        <div className="min-w-0 flex-1 space-y-0.5 text-right">
          <p className="text-sm font-medium leading-5 text-[#6a7282]">Estimated Cost</p>
          <p className="text-sm font-medium leading-5 text-stone-800">{costLine}</p>
        </div>
      </div>
    </>
  );

  const shellClass =
    'rounded-[20px] border border-stone-200 bg-white p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 focus-visible:ring-offset-2';

  if (href && !isBufferOverages) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${displayName} website (pricing)`}
        className={cn(shellClass, 'flex flex-col gap-3 no-underline hover:bg-stone-50/60')}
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
    <div className="flex flex-col gap-1 rounded-[24px] border border-stone-200 p-1">
      <div className="rounded-[20px] border border-stone-200 bg-white p-5 shadow-[0px_1px_10px_0px_rgba(0,0,0,0.05)]">
        <p className="text-sm font-medium leading-5 text-[#6a7282]">Overview</p>
        <p className="mt-0.5 text-base font-medium leading-6 text-stone-800">{overview}</p>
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
        <div className="rounded-[20px] border border-dashed border-stone-200 bg-white p-5 text-sm font-medium leading-5 text-[#6a7282]">
          No line items listed.
        </div>
      )}
    </div>
  );
}

export function FinancialForecastSection({ content }: { content: string }) {
  const { tabs, disclaimer, mode } = parseFinancialForecastData(content);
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
        tabs={[
          { value: 'development', label: 'Development', icon: Code },
          { value: 'running', label: 'Running', icon: Activity },
          { value: 'scale', label: 'Scale', icon: TrendingUp },
        ]}
        value={financialTab}
        onChange={(v) => setFinancialTab(v as FinancialTabKey)}
      />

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

      {disclaimer ? (
        <div className="mt-4">
          <Alert type="warning">{disclaimer}</Alert>
        </div>
      ) : null}
    </SectionWrapper>
  );
}
