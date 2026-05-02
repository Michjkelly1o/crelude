'use client';

import { useState, useMemo } from 'react';
import { useTheme } from 'next-themes';
import {
  CheckCircle2,
  ChevronRight,
  Compass,
  ExternalLink,
  AlertTriangle,
  Clock,
  BookOpen,
  Layers,
  DollarSign,
  GitBranch,
  Lightbulb,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown'; 
import remarkGfm from 'remark-gfm';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from '@/lib/utils';
import { buildStackLogoCandidates, inferWebsiteFromLogoUrl } from '@/lib/logo-url';
import { resolveToolMention } from '@/lib/catalog/lookup';
import { formatForecastUsd } from '@/lib/pipeline/assemble-markdown';
import type { HeroMetrics } from '@/lib/types';
import { HeroMetricsCards } from '@/components/HeroMetricsCards';

// ── Section splitter ──────────────────────────────────────────
interface Section { header: string; content: string }

function splitSections(markdown: string): Section[] {
  const normalized = markdown.replace(/\r\n/g, '\n').replace(/\u00a0/g, ' ');
  const blocks = normalized.split(/\n(?=## )/);
  return blocks
    .map((block) => {
      const match = block.match(/^## ([^\n]+)\n([\s\S]*)/);
      if (match) return { header: match[1].trim(), content: match[2].trim() };
      const trimmed = block.trim();
      if (trimmed.startsWith('## ')) {
        const m2 = trimmed.match(/^## ([^\n]+)\n([\s\S]*)/);
        if (m2) return { header: m2[1].trim(), content: m2[2].trim() };
      }
      return { header: '', content: trimmed };
    })
    .filter((s) => s.header || s.content);
}

// ── Individual parsers ────────────────────────────────────────
function parseBlockquoteMetrics(content: string) {
  const regex = /> \*\*([^*]+)\*\*\s+(.+)/g;
  const results: { label: string; value: string }[] = [];
  let m;
  while ((m = regex.exec(content)) !== null) {
    results.push({ label: m[1].trim(), value: m[2].trim() });
  }
  return results;
}

/** Picks up list / paragraph lines the model uses instead of blockquotes. */
function parseEstimatedBuildTimeLine(content: string): string | null {
  const patterns = [
    /^\s*[*-]\s+\*\*Estimated Build Time:\*\*\s*(.+)$/im,
    /^\s*>\s*\*\*Estimated Build Time:\*\*\s*(.+)$/im,
    /^\s*\*\*Estimated Build Time:\*\*\s*(.+)$/im,
  ];
  for (const re of patterns) {
    const m = content.match(re);
    if (m?.[1]?.trim()) return m[1].trim();
  }
  return null;
}

function stripEstimatedBuildTimeLines(content: string): string {
  return content
    .replace(/^\s*[*-]\s+\*\*Estimated Build Time:\*\*\s*.+$/gim, '')
    .replace(/^\s*>\s*\*\*Estimated Build Time:\*\*\s*.+$/gim, '')
    .replace(/^\s*\*\*Estimated Build Time:\*\*\s*.+$/gim, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

type MvpSprint = { title: string; tasks: string[] };

/** Parses `### Sprint N: Title (Week X)` blocks with `-` or `*` task lines. */
function parseMvpSprints(content: string): MvpSprint[] {
  const sprints: MvpSprint[] = [];
  // Use a more relaxed regex to catch variations of Sprint headings
  const parts = content.split(/\n(?=###\s+Sprint\s+\d+|###\s+Phase\s+\d+|###\s+Week\s+\d+)/i);
  for (const part of parts) {
    const lines = part.split('\n');
    const firstLine = lines[0]?.trim() ?? '';
    const hm = firstLine.match(/^###\s+((?:Sprint|Phase|Week)\s+\d+(?:[^:]*:\s*.+)?)$/i);
    if (!hm) continue;
    const title = hm[1].replace(/^\*\*|\*\*$/g, '').trim(); // Remove bold asterisks just in case
    const rest = lines.slice(1).join('\n');
    const tasks = rest
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('*') || l.startsWith('-'))
      .map((l) => l.replace(/^[-*]\s+/, '').replace(/^\*\*|\*\*$/g, '').trim())
      .filter((l) => l.length > 0 && !l.startsWith('**Why:**'));
    if (tasks.length > 0) {
      sprints.push({ title, tasks });
    }
  }
  return sprints;
}

function parseCostBreakdown(content: string) {
  const bullet = content.match(/\* \*\*Cost Breakdown:\*\*\s*(.+)/);
  if (bullet) return bullet[1].trim();
  const plain = content.match(/^\*\*Cost Breakdown:\*\*\s*(.+)$/m);
  return plain ? plain[1].trim() : null;
}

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
    'During development, your primary goal is building without burning cash. This forecast relies on local environments, open-source, and free tiers to keep your initial development near zero.',
  running:
    'As you launch, your infrastructure needs will shift. This forecast represents the transition from free tiers to baseline paid plans as steady traffic begins.',
  scale:
    'When your application hits product-market fit, enterprise features and heavy traffic kick in. This forecast maps the estimated infrastructure costs for a scaling business.',
};

/**
 * Supports:
 * - Catalog: **Category:** … **Est. Cost:** $min / $mid / $max /mo — **Pricing Tier:**
 * - New:    * **Name** — **Est. Cost:** $X — **Pricing Tier:** Y
 * - Legacy: * **Name** — **Cost:** $X — Description
 * - Loose:  * **[Tool]:** $0 - $20/mo — Description
 * - Buffer: * **Name** — **Est. Cost:** … — description (no Pricing Tier)
 */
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

  /** * **Name** — **Est. Cost:** $X — **Pricing Tier:** Y */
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

  /** * **Buffer…** — **Est. Cost:** … — narrative (no Pricing Tier) */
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

const DEFAULT_FINANCIAL_DISCLAIMER =
  'These figures are estimated baseline costs for small-to-medium scope projects. Your actual costs will vary based on traffic volume, specific feature usage, and enterprise requirements. Always verify current pricing directly with the vendor.';

/** Pull italic disclaimer text from the Financial Forecast block (blockquote in assembled markdown). */
function extractFinancialDisclaimerFromContent(content: string): string {
  const section = content.match(/## Financial Forecast\b([\s\S]*?)(?=\n## |\s*$)/i);
  const body = section ? section[1] : content;
  const dm = body.match(/\*\*Disclaimer:\*\*\s*\*([^*]+)\*/);
  if (dm?.[1]?.trim()) return dm[1].trim();
  return DEFAULT_FINANCIAL_DISCLAIMER;
}

function parseTabbedFinancialForecast(content: string): {
  tabs: Record<FinancialTabKey, FinancialTabParsed>;
  globalNote: string | null;
} {
  const tabs: Record<FinancialTabKey, FinancialTabParsed> = {
    development: parseTabBlockBody(extractFinancialTabSection(content, 'Development')),
    running: parseTabBlockBody(extractFinancialTabSection(content, 'Running')),
    scale: parseTabBlockBody(extractScaleTabBody(content)),
  };
  return { tabs, globalNote: parseCostBreakdown(content) };
}

/** Legacy blockquote metrics → three tabs (summary only, no line items). */
function legacyFinancialToTabs(content: string): {
  tabs: Record<FinancialTabKey, FinancialTabParsed>;
  globalNote: string | null;
} {
  const metrics = parseBlockquoteMetrics(content);
  const globalNote = parseCostBreakdown(content);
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
  return { tabs, globalNote };
}

function parseFinancialForecastData(content: string): {
  tabs: Record<FinancialTabKey, FinancialTabParsed>;
  globalNote: string | null;
  disclaimer: string;
  mode: 'tabbed' | 'legacy';
} {
  const disclaimer = extractFinancialDisclaimerFromContent(content);
  if (hasTabbedFinancialFormat(content)) {
    return { ...parseTabbedFinancialForecast(content), disclaimer, mode: 'tabbed' };
  }
  return { ...legacyFinancialToTabs(content), disclaimer, mode: 'legacy' };
}

type ParsedStackItem = {
  logoUrl: string;
  /** Alt text from `![alt](url)` — used when category is a placeholder like [CATEGORY] */
  logoAlt: string;
  category: string;
  tool: string;
  /** Full heading for the card, e.g. "Frontend & API: Next.js (App Router)" */
  headingText: string;
  why: string;
  tier: string;
  websiteUrl: string;
};

function extractLogoAltFromLine(line: string): string {
  const m = line.match(/!\[([^\]]*)\]\([^)]+\)/);
  return m ? m[1].trim() : '';
}

/** Real category label, or logo alt if the model emitted [Category] placeholders */
function displayCategoryForStackItem(category: string, logoAlt: string): string {
  const c = category.trim();
  const placeholder =
    /^\[(category|cATEGORY|CATEGORY|tool name|tool_name)\]$/i.test(c) ||
    /^category$/i.test(c) ||
    c === '[Category]';
  if (placeholder) {
    return logoAlt.trim();
  }
  if (!c && logoAlt) {
    return logoAlt.trim();
  }
  return c;
}

function parseStackItems(content: string): ParsedStackItem[] {
  const items: ParsedStackItem[] = [];
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let cur: ParsedStackItem | null = null;

  function pushCur() {
    if (cur) {
      items.push(cur);
      cur = null;
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // * **![Alt](url) Category: Tool**  (image inside bold)
    const boldWrapped = trimmed.match(
      /^\*\s+\*\*!\[[^\]]*\]\(([^)]+)\)\s+([^:]+):\s+(.+?)\*\*\s*$/
    );
    // * ![Alt](url) **Category: Tool**  (entire title in one bold span)
    const imgFirst = trimmed.match(
      /^\*\s+!\[[^\]]*\]\(([^)]+)\)\s+\*\*([^:]+):\s+(.+?)\*\*\s*$/
    );
    // * ![Alt](url) **Category:** Tool (bold ends before tool — matches model + few-shot)
    const imgFirstSplit = trimmed.match(
      /^\*\s+!\[[^\]]*\]\(([^)]+)\)\s+\*\*(.+?)\*\*\s+(.+)$/
    );
    // * **Category: Tool** (no logo image)
    const plain = trimmed.match(/^\*\s+\*\*([^:*]+):\s+([^*]+)\*\*\s*$/);

    if (boldWrapped) {
      pushCur();
      const cat = boldWrapped[2].trim();
      const tool = boldWrapped[3].trim();
      cur = {
        logoUrl: boldWrapped[1].trim(),
        logoAlt: extractLogoAltFromLine(trimmed),
        category: cat,
        tool,
        headingText: `${cat}: ${tool}`,
        why: '',
        tier: '',
        websiteUrl: '',
      };
      continue;
    }
    if (imgFirst) {
      pushCur();
      const cat = imgFirst[2].trim();
      const tool = imgFirst[3].trim();
      cur = {
        logoUrl: imgFirst[1].trim(),
        logoAlt: extractLogoAltFromLine(trimmed),
        category: cat,
        tool,
        headingText: `${cat}: ${tool}`,
        why: '',
        tier: '',
        websiteUrl: '',
      };
      continue;
    }
    if (imgFirstSplit) {
      const inner = imgFirstSplit[2].trim().replace(/:\s*$/, '').toLowerCase();
      if (inner !== 'website' && inner !== 'why' && inner !== 'tier') {
        pushCur();
        const catPart = imgFirstSplit[2].trim();
        const toolPart = imgFirstSplit[3].trim();
        cur = {
          logoUrl: imgFirstSplit[1].trim(),
          logoAlt: extractLogoAltFromLine(trimmed),
          category: catPart.replace(/:\s*$/, ''),
          tool: toolPart,
          headingText: `${catPart} ${toolPart}`.replace(/\s+/g, ' ').trim(),
          why: '',
          tier: '',
          websiteUrl: '',
        };
        continue;
      }
    }
    // * **Category:** Tool name (bold ends before tool — common model output)
    const boldTitleRest = trimmed.match(/^\*\s+\*\*(.+?)\*\*\s+(.+)$/);
    if (boldTitleRest) {
      const firstBold = boldTitleRest[1].trim().replace(/:\s*$/, '').toLowerCase();
      if (firstBold !== 'website' && firstBold !== 'why' && firstBold !== 'tier') {
        pushCur();
        const catPart = boldTitleRest[1].trim();
        const toolPart = boldTitleRest[2].trim();
        cur = {
          logoUrl: '',
          logoAlt: '',
          category: catPart.replace(/:\s*$/, ''),
          tool: toolPart,
          headingText: `${catPart} ${toolPart}`.replace(/\s+/g, ' ').trim(),
          why: '',
          tier: '',
          websiteUrl: '',
        };
        continue;
      }
    }
    if (plain) {
      pushCur();
      const cat = plain[1].trim();
      const tool = plain[2].trim();
      cur = {
        logoUrl: '',
        logoAlt: '',
        category: cat,
        tool,
        headingText: `${cat}: ${tool}`,
        why: '',
        tier: '',
        websiteUrl: '',
      };
      continue;
    }

    if (cur) {
      const why = trimmed.match(/^\s*>\s*\*\*Why:\*\*\s+(.+)/);
      const tier = trimmed.match(/^\s*>\s*\*\*Tier:\*\*\s+(.+)/);
      const website = trimmed.match(
        /^\s*>\s*\*\*Website:\*\*\s+<?(https?:\/\/[^\s<]+)[>\s]?/i
      );
      if (why) cur.why = why[1].trim();
      if (tier) cur.tier = tier[1].trim();
      if (website) cur.websiteUrl = website[1].replace(/[>)\].]+$/, '').trim();
    }
  }
  pushCur();
  return items.map(item => ({
    ...item,
    category: item.category.replace(/\*/g, '').trim()
  }));
}

function resolveStackHref(item: ParsedStackItem): string | null {
  if (item.websiteUrl) return item.websiteUrl;
  return inferWebsiteFromLogoUrl(item.logoUrl);
}

function StackLogo({ logoUrl, websiteUrl }: { logoUrl: string; websiteUrl: string }) {
  const { resolvedTheme } = useTheme();
  const uiTheme = resolvedTheme === 'dark' ? 'dark' : 'light';

  const candidates = useMemo(
    () => buildStackLogoCandidates(logoUrl, websiteUrl, uiTheme),
    [logoUrl, websiteUrl, uiTheme]
  );

  const [idx, setIdx] = useState(0);

  if (idx >= candidates.length) {
    return (
      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
        <Layers className="w-4 h-4 text-primary" aria-hidden />
      </div>
    );
  }

  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg">
      <img
        src={candidates[idx]}
        alt=""
        className="h-full w-full object-contain"
        onError={() => setIdx((k) => k + 1)}
      />
    </div>
  );
}

function parsePhases(content: string) {
  const phases: { name: string; steps: string[] }[] = [];
  const lines = content.split('\n');
  let cur: (typeof phases)[0] | null = null;
  // Try to match LLM outputting `1. **Step Name**: step description` or `### Phase 1:`
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('### ')) {
      if (cur) phases.push(cur);
      cur = { name: trimmed.slice(4).trim(), steps: [] };
    } else if (cur && trimmed.match(/^[-*]\s+/)) {
      cur.steps.push(trimmed.replace(/^[-*]\s+/, '').trim());
    } else {
      // Fallback: match numbered list with bold title: `1. **Title**: description`
      const matchNumbered = trimmed.match(/^\d+\.\s+\*\*([^]+?)\*\*(?:[:\-]\s*(.*))?/);
      if (matchNumbered) {
        if (cur) phases.push(cur);
        cur = { name: matchNumbered[1].trim(), steps: [] };
        if (matchNumbered[2] && matchNumbered[2].trim()) {
           cur.steps.push(matchNumbered[2].trim());
        }
      } else if (cur && trimmed.length > 0) {
        // If it starts with a number like "1. ", it's a new step, not a continuation
        const subStepMatch = trimmed.match(/^\d+\.\s+(.*)/);
        if (subStepMatch) {
          cur.steps.push(subStepMatch[1].trim());
        } else if (!trimmed.startsWith('#') && cur.steps.length > 0) {
           cur.steps[cur.steps.length - 1] += ' ' + trimmed;
        } else if (!trimmed.startsWith('#')) {
           cur.steps.push(trimmed);
        }
      }
    }
  }
  if (cur) phases.push(cur);
  return phases;
}

function parseBlindSpots(content: string) {
  const spots: { title: string; description: string }[] = [];
  for (const line of content.split('\n')) {
    // LLM usually outputs: `- **Title**: Description` or `* ⚠️ **Title**: Description`
    // We clean leading bullet/warning, then find the first colon or dash as the separator.
    let text = line.trim();
    if (!/^[-*]\s|^\d+\.\s/.test(text)) continue;
    
    // Strip bullet/number and warning emoji
    text = text.replace(/^[-*]\s+/, '').replace(/^\d+\.\s+/, '').replace(/^⚠️\s*/, '').trim();
    if (text.toLowerCase() === 'technical blind spots') continue;

    // Find separator (colon or dash)
    const sepIndex = text.match(/[:–—\-]\s/);
    if (sepIndex && sepIndex.index !== undefined) {
      let title = text.substring(0, sepIndex.index).replace(/^\*\*|\*\*$/g, '').trim();
      let desc = text.substring(sepIndex.index + sepIndex[0].length).trim();
      if (title.length > 0) spots.push({ title, description: desc });
    } else {
      // If no separator, the whole thing is the title
      let title = text.replace(/^\*\*|\*\*$/g, '').trim();
      if (title.length > 0) spots.push({ title, description: '' });
    }
  }
  return spots;
}

function parseDocLinks(content: string) {
  const links: { text: string; url: string; description: string }[] = [];
  const seen = new Set<string>();
  const add = (text: string, url: string, description: string) => {
    // Clean up bold or formatting from text
    const cleanText = text.replace(/^\*\*|\*\*$/g, '').trim();
    const key = `${url}::${cleanText}`;
    if (seen.has(key)) return;
    seen.add(key);
    links.push({ text: cleanText, url: url.trim(), description: description.trim() });
  };

  let m;
  // * or - or 1. list items: * [Label](url) description OR : description
  const bullet = /(?:^|\n)\s*(?:[-*]|\d+\.)\s+(?:\*\*)?\[([^\]]+)\]\(([^)]+)\)(?:\*\*)?\s*[-–—:]?\s*(.*)/g;
  while ((m = bullet.exec(content)) !== null) {
    add(m[1], m[2], m[3]);
  }

  if (links.length === 0) {
    const bare = /^\s*\[([^\]]+)\]\((https?:[^)]+)\)\s*[-–—:]?\s*(.*)$/gm;
    while ((m = bare.exec(content)) !== null) {
      add(m[1], m[2], m[3]);
    }
  }

  return links;
}

// ── Section renders ───────────────────────────────────────────

function ArchitectAdvisoryAlert({ text }: { text: string }) {
  return (
    <Alert
      className="border-amber-200/90 bg-amber-50 text-amber-950 shadow-sm dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-50"
      role="status"
    >
      <Compass className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
      <AlertTitle className="text-amber-950 dark:text-amber-50">Architect&apos;s note</AlertTitle>
      <AlertDescription className="text-amber-900/95 dark:text-amber-100/95 [&_p]:mb-0 [&_h2]:mb-2 [&_h2]:mt-3 [&_h2]:text-sm [&_h2]:font-semibold [&_h2]:first:mt-0 [&_h3]:mb-1 [&_h3]:mt-2 [&_h3]:text-xs [&_h3]:font-semibold [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:my-0.5">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
      </AlertDescription>
    </Alert>
  );
}

function SectionWrapper({ icon: Icon, title, children, className }: {
  icon: React.ElementType; title: string; children: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
          <Icon className="w-3.5 h-3.5 text-background" />
        </div>
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function ExecutiveBlueprintSection({
  content,
  heroMetrics,
  architectAdvisory,
}: {
  content: string;
  heroMetrics?: HeroMetrics | null;
  architectAdvisory?: string | null;
}) {
  const advisory = architectAdvisory?.trim();

  return (
    <SectionWrapper icon={Layers} title="Executive Blueprint">
      {heroMetrics ? <HeroMetricsCards metrics={heroMetrics} /> : null}
      {advisory ? <ArchitectAdvisoryAlert text={advisory} /> : null}
      <div className="prose prose-sm prose-slate max-w-none text-muted-foreground leading-relaxed">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
      </div>
    </SectionWrapper>
  );
}

/** Sliding-window cost copy; payments are a visual override only (totals still treat them as $0). */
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
    <Card className="flex flex-col py-0 gap-0 shadow-none overflow-hidden">
      <div className="border-b border-border bg-muted px-4 py-5">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Overview</p>
        <p className="mt-1 text-sm font-normal leading-relaxed text-foreground">{overview}</p>
      </div>

      <div className="flex flex-col bg-card">
        {hasRows ? (
          <div className="divide-y divide-border">
            {toolItems.map((row, i) => (
              <div
                key={`${row.name}-${i}`}
                className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-semibold text-foreground">{row.name}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">{row.description}</p>
                </div>
                <div className="shrink-0 text-left sm:text-right">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground"> Estimated Cost</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                    {formatSlidingEstimatedCost(tabKey, row)}
                  </p>
                </div>
              </div>
            ))}
            {showSupplemental
              ? supplementalItems.map((row, i) => (
                  <div
                    key={`sup-${row.name}-${i}`}
                    className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-semibold text-foreground">{row.name}</p>
                      <p className="text-xs leading-relaxed text-muted-foreground">{row.description}</p>
                    </div>
                    <div className="shrink-0 text-left sm:text-right">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground"> Estimated Cost</p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">{row.cost}</p>
                    </div>
                  </div>
                ))
              : null}
          </div>
        ) : (
          <div className="px-4 py-4">
            <p className="text-xs text-muted-foreground">No line items listed.</p>
          </div>
        )}
      </div>
    </Card>
  );
}

function FinancialForecastSection({ content }: { content: string }) {
  const { tabs, globalNote, disclaimer, mode } = parseFinancialForecastData(content);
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
      <SectionWrapper icon={DollarSign} title="Financial Forecast">
        <div className="prose prose-sm max-w-none text-muted-foreground">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      </SectionWrapper>
    );
  }

  return (
    <SectionWrapper icon={DollarSign} title="Financial Forecast">
      <Tabs
        value={financialTab}
        onValueChange={(v) => setFinancialTab(v as FinancialTabKey)}
        className="w-full"
      >
        <TabsList className="h-9 w-full justify-start sm:w-auto">
          <TabsTrigger value="development" className="text-xs">
            Development
          </TabsTrigger>
          <TabsTrigger value="running" className="text-xs">
            Running
          </TabsTrigger>
          <TabsTrigger value="scale" className="text-xs">
            Scale
          </TabsTrigger>
        </TabsList>
        <TabsContent value="development" className="mt-4 outline-none">
          <FinancialTabPanel tabKey="development" toolItems={canonicalToolItems} />
        </TabsContent>
        <TabsContent value="running" className="mt-4 outline-none">
          <FinancialTabPanel
            tabKey="running"
            toolItems={canonicalToolItems}
            supplementalItems={supplementalItems}
          />
        </TabsContent>
        <TabsContent value="scale" className="mt-4 outline-none">
          <FinancialTabPanel tabKey="scale" toolItems={canonicalToolItems} />
        </TabsContent>
      </Tabs>

      {disclaimer ? (
        <p className="mt-4 rounded-lg border border-border/70 bg-muted/35 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground">Disclaimer: </span>
          {disclaimer}
        </p>
      ) : null}

      {globalNote ? (
        <p className="mt-4 flex gap-2 rounded-lg bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
          <span>
            <span className="font-semibold text-foreground">Cost breakdown: </span>
            {globalNote}
          </span>
        </p>
      ) : null}
    </SectionWrapper>
  );
}

function RecommendedStackSection({ content }: { content: string }) {
  const items = parseStackItems(content);

  if (!items.length) {
    return (
      <SectionWrapper icon={Layers} title="The Recommended Stack">
        <div className="prose prose-sm max-w-none text-muted-foreground">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      </SectionWrapper>
    );
  }

  return (
    <SectionWrapper icon={Layers} title="The Recommended Stack">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.map((item, i) => {
          const href = resolveStackHref(item);
          const categoryLabel = displayCategoryForStackItem(item.category, item.logoAlt);
          const inner = (
            <>
              <div className="shrink-0 self-start pb-4">
                <StackLogo logoUrl={item.logoUrl} websiteUrl={item.websiteUrl} />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 pr-2">
                    {categoryLabel ? (
                      <p className="text-xs font-medium leading-snug text-muted-foreground">
                        {categoryLabel}
                      </p>
                    ) : null}
                    <p className="text-base font-semibold leading-snug text-foreground">
                      {item.tool}
                    </p>
                  </div>
                  {item.tier ? (
                    <span className="ml-auto shrink-0 whitespace-nowrap rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {item.tier}
                    </span>
                  ) : null}
                </div>
                {item.why ? (
                  <p className="text-xs leading-snug text-muted-foreground">{item.why}</p>
                ) : null}
              </div>
            </>
          );

          const cardClass = cn(
            'flex items-start gap-4 rounded-xl border border-border bg-card p-4 transition-all duration-200',
            href && 'cursor-pointer hover:border-primary/40 hover:bg-muted/30 hover:shadow-md'
          );

          return href ? (
            <a
              key={i}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(cardClass, 'block no-underline text-inherit')}
            >
              {inner}
            </a>
          ) : (
            <div key={i} className={cardClass}>
              {inner}
            </div>
          );
        })}
      </div>
    </SectionWrapper>
  );
}

function ExecutionStepsSection({ content }: { content: string }) {
  const phases = parsePhases(content);

  if (!phases.length) {
    return (
      <SectionWrapper icon={GitBranch} title="Execution Steps">
        <div className="prose prose-sm max-w-none text-muted-foreground">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      </SectionWrapper>
    );
  }

  return (
    <SectionWrapper icon={GitBranch} title="Execution Steps">
      <div className="flex flex-col gap-0">
        {phases.map((phase, i) => (
          <div key={i} className="flex gap-4">
            {/* Timeline indicator */}
            <div className="flex flex-col items-center flex-shrink-0">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary flex-shrink-0 z-10">
                {i + 1}
              </div>
              {i < phases.length - 1 && (
                <div className="w-0.5 flex-1 bg-border mt-1 mb-0" style={{ minHeight: 24 }} />
              )}
            </div>

            {/* Phase content */}
            <div className={cn('flex-1 pb-5', i === phases.length - 1 && 'pb-0')}>
              <p className="text-sm font-semibold text-foreground mt-1.5 mb-2">{phase.name}</p>
              <ul className="flex flex-col gap-1.5">
                {phase.steps.map((step, j) => (
                  <li key={j} className="flex gap-2 text-sm text-muted-foreground leading-snug">
                    <CheckCircle2 className="text-primary/40 mt-0.5 size-4 flex-shrink-0" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </SectionWrapper>
  );
}

function TechnicalBlindSpotsSection({ content }: { content: string }) {
  const spots = parseBlindSpots(content);

  if (!spots.length) {
    return (
      <SectionWrapper icon={AlertTriangle} title="Technical Blind Spots">
        <div className="prose prose-sm max-w-none text-muted-foreground">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      </SectionWrapper>
    );
  }

  return (
    <SectionWrapper icon={AlertTriangle} title="Technical Blind Spots">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {spots.map((spot, i) => (
          <div
            key={i}
            className="flex gap-3 rounded-xl border border-border bg-muted/30 p-3.5 dark:bg-muted/15"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden
            />
            <div>
              <p className="text-sm font-semibold text-foreground">{spot.title}</p>
              <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{spot.description}</p>
            </div>
          </div>
        ))}
      </div>
    </SectionWrapper>
  );
}

function TimeToMVPSection({ content }: { content: string }) {
  const normalized = content.replace(/\r\n/g, '\n');
  const metrics = parseBlockquoteMetrics(normalized);
  const time =
    parseEstimatedBuildTimeLine(normalized) ??
    metrics.find((m) => /estimated build time/i.test(m.label))?.value ??
    metrics[0]?.value ??
    '';
  const contentWithoutBuildTime = stripEstimatedBuildTimeLines(normalized);
  const sprints = parseMvpSprints(contentWithoutBuildTime);
  const hasStructured = Boolean(time) || sprints.length > 0;

  if (!hasStructured) {
    return (
      <SectionWrapper icon={Clock} title="Estimated Time-to-MVP">
        <div className="prose prose-sm max-w-none text-muted-foreground">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      </SectionWrapper>
    );
  }

  const TimeDisplay = () => (
    <div className="flex items-center gap-4 text-left">
      <div className="shrink-0">
        <div className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-muted/40">
          <Clock className="h-5 w-5 text-muted-foreground" aria-hidden />
        </div>
      </div>
      <div className="flex min-w-0 flex-3 flex-col gap-1">
        <p className="text-xs font-medium leading-snug text-muted-foreground">
          Estimated Build Time
        </p>
        <p className="text-xl font-semibold leading-snug text-foreground">
          {time || 'View Sprints'}
        </p>
      </div>
    </div>
  );

  return (
    <SectionWrapper icon={Clock} title="Estimated Time-to-MVP">
      <div className="flex flex-col gap-4">
        {sprints.length > 0 ? (
          <Accordion defaultValue={['time-to-mvp']} className="w-full">
            <AccordionItem
              value="time-to-mvp"
              className="rounded-xl border border-border bg-card px-4 transition-colors"
            >
              {/* Added items-center to ensure vertical alignment, and [&>svg] classes to style the chevron */}
              <AccordionTrigger 
                className="hover:no-underline py-4 items-center [&>svg]:box-content [&>svg]:stroke-[2.2px] [&>svg]:h-6 [&>svg]:w-6 [&>svg]:rounded-full [&>svg]:bg-muted/60 [&>svg]:p-2 [&>svg]:text-muted-foreground hover:[&>svg]:bg-muted/80 hover:[&>svg]:text-foreground transition-all"
              >
                <TimeDisplay />
              </AccordionTrigger>
              <AccordionContent className="pb-4">
                <div className="flex flex-col gap-6 pt-4 border-t border-border mt-2">
                  {sprints.map((sprint, i) => (
                    <div key={i} className="flex flex-col gap-2">
                      <p className="text-sm font-semibold text-foreground">{sprint.title}</p>
                      {sprint.tasks.length > 0 ? (
                        <ul className="flex flex-col gap-2 mt-1 text-sm leading-relaxed text-muted-foreground">
                          {sprint.tasks.map((task, j) => (
                            <li key={j} className="flex items-start gap-2">
                              <CheckCircle2 className="text-primary/40 mt-0.5 size-4 flex-shrink-0" />
                              <span>{task}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">No specific tasks listed.</p>
                      )}
                    </div>
                  ))}
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        ) : (
          <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-4">
            <TimeDisplay />
          </div>
        )}
      </div>
    </SectionWrapper>
  );
}

function DocsSection({ content }: { content: string }) {
  const links = parseDocLinks(content);

  if (!links.length) {
    return (
      <SectionWrapper icon={BookOpen} title="Docs & Learning Path">
        <div className="prose prose-sm max-w-none text-muted-foreground">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      </SectionWrapper>
    );
  }

  return (
    <SectionWrapper icon={BookOpen} title="Docs & Learning Path">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {links.map((link, i) => (
          <a
            key={i}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-start gap-3 p-3.5 rounded-xl border border-border hover:border-primary/30 hover:bg-muted/50 transition-all group"
          >
            <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5 group-hover:bg-primary/20 transition-colors">
              <BookOpen className="w-3.5 h-3.5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1">
                <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                  {link.text}
                </p>
                <ExternalLink className="w-3 h-3 text-muted-foreground group-hover:text-primary transition-colors flex-shrink-0" />
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{link.description}</p>
            </div>
          </a>
        ))}
      </div>
    </SectionWrapper>
  );
}

function DefaultSection({ header, content }: { header: string; content: string }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-foreground">{header}</h2>
      <div className="prose prose-sm max-w-none text-muted-foreground">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
      </div>
    </div>
  );
}

// ── Section router ────────────────────────────────────────────
function renderSection(
  section: Section,
  idx: number,
  heroMetrics?: HeroMetrics | null,
  architectAdvisory?: string | null
) {
  const h = section.header.toLowerCase();
  const key = `${section.header}-${idx}`;

  if (h.includes('executive blueprint'))
    return (
      <ExecutiveBlueprintSection
        key={key}
        content={section.content}
        heroMetrics={heroMetrics}
        architectAdvisory={architectAdvisory}
      />
    );
  if (h.includes('financial forecast'))
    return <FinancialForecastSection key={key} content={section.content} />;
  if (h.includes('recommended stack') || h.includes('stack'))
    return <RecommendedStackSection key={key} content={section.content} />;
  if (h.includes('execution steps') || h.includes('execution'))
    return <ExecutionStepsSection key={key} content={section.content} />;
  if (h.includes('blind spot'))
    return <TechnicalBlindSpotsSection key={key} content={section.content} />;
  if (h.includes('time-to-mvp') || h.includes('estimated time'))
    return <TimeToMVPSection key={key} content={section.content} />;
  if (
    h.includes('docs') ||
    h.includes('learning') ||
    h.includes('documentation') ||
    h.includes('references') ||
    h.includes('resources')
  )
    return <DocsSection key={key} content={section.content} />;

  return <DefaultSection key={key} header={section.header} content={section.content} />;
}

// ── Main export ───────────────────────────────────────────────
interface TextBlueprintProps {
  markdown: string;
  /** Structured executive summary metrics (rendered above Executive Blueprint body). */
  heroMetrics?: HeroMetrics | null;
  /** Shown below hero metrics when the architect consolidated redundant user-requested tools. */
  architectAdvisory?: string | null;
  contentId?: string;
}

export function TextBlueprint({
  markdown,
  heroMetrics,
  architectAdvisory,
  contentId = 'text-blueprint-content',
}: TextBlueprintProps) {
  const sections = splitSections(markdown);
  const firstExecutiveIdx = useMemo(() => {
    return sections.findIndex((s) => s.header.toLowerCase().includes('executive blueprint'));
  }, [sections]);

  const orphanAdvisory =
    firstExecutiveIdx < 0 && architectAdvisory?.trim() ? architectAdvisory.trim() : null;

  return (
    <div id={contentId} className="flex flex-col gap-8">
      {orphanAdvisory ? <ArchitectAdvisoryAlert text={orphanAdvisory} /> : null}
      {sections.length > 0
        ? sections.map((s, i) =>
            renderSection(
              s,
              i,
              heroMetrics && firstExecutiveIdx === i ? heroMetrics : null,
              firstExecutiveIdx === i ? architectAdvisory ?? null : null
            )
          )
        : (
          <div className="prose prose-sm max-w-none text-muted-foreground">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
          </div>
        )}
    </div>
  );
}
