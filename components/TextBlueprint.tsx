'use client';

import { useState, useMemo } from 'react';
import { useTheme } from 'next-themes';
import {
  CheckCircle2,
  ChevronRight,
  AlertTriangle,
  Clock,
  BookOpen,
  Layers,
  GitBranch,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { MvpTimeAccordion } from "@/components/ui/mvp-time-accordion";
import { cn } from '@/lib/utils';
import { buildStackLogoCandidates, inferWebsiteFromLogoUrl } from '@/lib/logo-url';
import type { HeroMetrics } from '@/lib/types';
import { ToolCard } from '@/components/ui/tool-card';
import { ToolDocumentationCard } from '@/components/ui/tool-documentation-card';
import { BlindSpotCard } from '@/components/ui/blind-spot-card';
import { SectionWrapper } from '@/components/blueprint/section-wrapper';
import {
  ExecutiveBlueprintSection,
  ArchitectNoteCard,
} from '@/components/blueprint/architect-note';
import { FinancialForecastSection } from '@/components/blueprint/financial-forecast';
import { parseBlockquoteMetrics } from '@/lib/blueprint/parse-blockquote-metrics';

export type {
  FinancialTabKey,
  FinancialLineItemParsed,
  FinancialTabParsed,
} from '@/components/blueprint/financial-forecast';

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
          return (
            <ToolCard
              key={i}
              name={item.tool}
              description={item.why || ''}
              category={categoryLabel || item.category}
              tier={item.tier || undefined}
              logoUrl={item.logoUrl || undefined}
              websiteUrl={item.websiteUrl || undefined}
              href={href || undefined}
            />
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
          <BlindSpotCard
            key={i}
            index={String(i + 1).padStart(2, '0')}
            label="Consideration"
            title={spot.title}
            description={spot.description}
          />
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
          <MvpTimeAccordion estimatedTime={time || 'View Sprints'} sprints={sprints} />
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
      <SectionWrapper icon={BookOpen} title="Documentations">
        <div className="prose prose-sm max-w-none text-muted-foreground">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      </SectionWrapper>
    );
  }

  return (
    <SectionWrapper icon={BookOpen} title="Documentations">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {links.map((link, i) => (
          <ToolDocumentationCard
            key={i}
            name={link.text}
            description={link.description || 'Official tool documentation.'}
            href={link.url}
          />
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
    <div id={contentId} className="flex flex-col gap-10">
      {orphanAdvisory ? (
        <ArchitectNoteCard executiveSummaryMd="" advisoryMarkdown={orphanAdvisory} />
      ) : null}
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
