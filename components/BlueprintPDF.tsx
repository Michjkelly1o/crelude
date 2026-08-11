'use client';

import React from 'react';
import { Document, Page, Text, View, StyleSheet, Link } from '@react-pdf/renderer';
import { normalizeHeroMetrics } from '@/lib/hero-metrics';
import type { Blueprint } from '@/lib/types';
import { prepareMarkdownForPdfExport } from '@/lib/blueprint-pdf-markdown';
import { parseArchitectAdvisoryMarkdown } from '@/lib/pipeline/architect-note-parse';
import { lightSemantic as s } from '@/lib/light-semantic-colors';
import {
  parseFinancialForecastData,
  formatSlidingEstimatedCost,
  type FinancialTabKey,
} from '@/components/blueprint/financial-forecast';

/** Brand accent (orange-600) — used sparingly for eyebrow + bullets. */
const ACCENT = '#f54a00';

const styles = StyleSheet.create({
  page: {
    paddingTop: 44,
    paddingBottom: 56, // leaves room for the fixed footer
    paddingHorizontal: 44,
    fontFamily: 'Helvetica',
    fontSize: 10,
    lineHeight: 1.5,
    color: s.foreground,
    backgroundColor: s.background,
  },

  // ── Header block ───────────────────────────────────────────
  eyebrow: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: ACCENT,
    letterSpacing: 1.5,
    marginBottom: 6,
  },
  title: {
    fontSize: 22,
    fontFamily: 'Helvetica-Bold',
    color: s.foreground,
    lineHeight: 1.2,
    marginBottom: 8,
  },
  metadata: { fontSize: 9, color: s.mutedForeground, marginBottom: 20 },

  // ── Hero metric cards ──────────────────────────────────────
  metricsRow: { flexDirection: 'row', marginBottom: 8 },
  metricCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: s.border,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: s.card,
  },
  metricLabel: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: s.mutedForeground,
    letterSpacing: 0.8,
    marginBottom: 5,
  },
  metricValue: { fontSize: 13, fontFamily: 'Helvetica-Bold', color: s.foreground },

  // ── Body hierarchy ─────────────────────────────────────────
  section: {
    fontSize: 13,
    fontFamily: 'Helvetica-Bold',
    color: s.foreground,
    letterSpacing: 0.3,
    marginTop: 22,
    marginBottom: 10,
    paddingBottom: 6,
    borderBottomWidth: 1.5,
    borderBottomColor: s.foreground,
  },
  subsection: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: s.foreground,
    marginTop: 14,
    marginBottom: 6,
  },
  minor: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: s.mutedForeground,
    letterSpacing: 0.3,
    marginTop: 10,
    marginBottom: 4,
  },

  paragraph: { fontSize: 10, lineHeight: 1.5, marginBottom: 6, color: s.foreground },

  listItem: { flexDirection: 'row', marginBottom: 5, paddingRight: 8 },
  bullet: { width: 14, fontSize: 10, color: ACCENT },
  listText: { flex: 1, fontSize: 10, lineHeight: 1.5, color: s.foreground },
  bold: { fontFamily: 'Helvetica-Bold' },

  // ── Financial forecast (structured, per-tab cost) ──────────
  finSummary: { fontSize: 9, color: s.mutedForeground, marginBottom: 8 },
  finRow: { marginBottom: 7 },
  finRowTop: { flexDirection: 'row', justifyContent: 'space-between' },
  finName: { fontSize: 10, fontFamily: 'Helvetica-Bold', color: s.foreground, flex: 1, marginRight: 10 },
  finCost: { fontSize: 10, fontFamily: 'Helvetica-Bold', color: s.foreground },
  finPricing: { fontSize: 9, color: s.mutedForeground, marginTop: 1 },
  finDisclaimer: { fontSize: 8, fontStyle: 'italic', color: s.mutedForeground, marginTop: 8 },
  // per-phase label with a thin rule — clear hierarchy under the section header
  finPhase: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: s.foreground,
    marginTop: 14,
    marginBottom: 6,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: s.border,
  },

  // ── Documentation links ────────────────────────────────────
  docRow: { marginBottom: 7 },
  docLink: { fontSize: 10, fontFamily: 'Helvetica-Bold', color: ACCENT, textDecoration: 'none' },
  docDesc: { fontSize: 9, color: s.mutedForeground, marginTop: 1 },

  // ── Footer ─────────────────────────────────────────────────
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 44,
    right: 44,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: s.border,
    paddingTop: 8,
  },
  footerText: { fontSize: 8, color: s.mutedForeground },
});

const renderTextWithBold = (text: string) => {
  const parts = text.split(/\*\*(.*?)\*\*/g);
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <Text key={index} style={styles.bold}>
        {part}
      </Text>
    ) : (
      part
    ),
  );
};

function headingStyle(level: number) {
  if (level <= 2) return styles.section;
  if (level === 3) return styles.subsection;
  return styles.minor;
}

function formatComfort(level: string): string {
  return level === 'visual' ? 'Visual / No-Code' : 'Scripter / Low-Code';
}
function formatGoal(goal: string): string {
  return goal === 'saas' ? 'Scalable SaaS' : 'Personal Tool';
}

/** Split markdown into top-level (`##`) sections, preserving order. */
function splitH2Sections(md: string): { header: string; body: string }[] {
  const out: { header: string; body: string }[] = [];
  let cur: { header: string; body: string } = { header: '', body: '' };
  for (const line of md.split('\n')) {
    const h2 = line.match(/^##\s+(.+)$/); // `##` only — `###` has no space after `##`
    if (h2) {
      if (cur.header || cur.body.trim()) out.push(cur);
      cur = { header: h2[1].replace(/[*_]/g, '').trim(), body: '' };
    } else {
      cur.body += `${line}\n`;
    }
  }
  if (cur.header || cur.body.trim()) out.push(cur);
  return out;
}

/** Strip images, links (→ text) and inline-code ticks from prose text. */
function cleanInline(text: string): string {
  return text
    .replace(/!\[.*?\]\s?\(.*?\)/g, '')
    .replace(/\[(.*?)\]\s?\(.*?\)/g, '$1')
    .replace(/`/g, '');
}

/**
 * Renders non-`##` body lines (headings ###/####, lists, paragraphs).
 *
 * `headingOffset` demotes any markdown heading by N levels — e.g. content
 * nested UNDER a section (the Architect's Note legacy body) passes `2` so its
 * `##` headings render as subsections, not as peers of the parent section
 * header.
 */
function renderBodyLines(body: string, keyPrefix: string, headingOffset = 0) {
  return body.split('\n').map((rawLine, index) => {
    const key = `${keyPrefix}-${index}`;
    const line = rawLine.replace(/^\s*>\s*/, '- '); // blockquote → bullet
    const trimmed = line.trimEnd();
    if (!trimmed) return <View key={key} style={{ height: 6 }} />;

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length + headingOffset;
      const text = cleanInline(headingMatch[2]).replace(/[*_]/g, '');
      return (
        <Text key={key} style={headingStyle(level)} wrap={false}>
          {text}
        </Text>
      );
    }

    const listMatch = trimmed.match(/^(\s*)([-*•]|\d+\.)\s+(.*)$/);
    if (listMatch) {
      const isNumbered = /^\d+\./.test(listMatch[2]);
      const listContent = cleanInline(listMatch[3]);
      const indentLevel = Math.floor(listMatch[1].length / 2);
      const bulletChar = isNumbered ? listMatch[2] : '•';
      return (
        <View key={key} style={[styles.listItem, { marginLeft: indentLevel * 12 }]}>
          <Text style={styles.bullet}>{bulletChar}</Text>
          <Text style={styles.listText}>{renderTextWithBold(listContent)}</Text>
        </View>
      );
    }

    return (
      <Text key={key} style={styles.paragraph}>
        {renderTextWithBold(cleanInline(trimmed))}
      </Text>
    );
  });
}

/** Parse `- [Name](url) - desc` doc-link lines (run on RAW markdown, links intact). */
function parsePdfDocLinks(body: string): { name: string; url: string }[] {
  const out: { name: string; url: string }[] = [];
  const re = /^\s*(?:[-*]|\d+\.)\s+\[([^\]]+)\]\(([^)]+)\)/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    const name = m[1].replace(/\s*[-–—]\s*(website|docs?|documentation)$/i, '').trim();
    out.push({ name: name || m[1].trim(), url: m[2].trim() });
  }
  return out;
}

/** Documentation section — renders clickable links (matches the app's "Documentation"). */
function DocsBlock({ content }: { content: string }) {
  const links = parsePdfDocLinks(content);
  return (
    <View>
      <Text style={styles.section} wrap={false}>
        Documentation
      </Text>
      {links.length > 0
        ? links.map((l, i) => (
            <View key={i} style={styles.docRow} wrap={false}>
              <Link src={l.url} style={styles.docLink}>
                {l.name}
              </Link>
              <Text style={styles.docDesc}>Official docs URL</Text>
            </View>
          ))
        : renderBodyLines(content, 'docs-raw')}
    </View>
  );
}

const FINANCIAL_TABS: { label: string; key: FinancialTabKey }[] = [
  { label: 'Development', key: 'development' },
  { label: 'Running', key: 'running' },
  { label: 'Scale', key: 'scale' },
];

/**
 * Renders the Financial Forecast the way the app does: each phase
 * (Development / Running / Scale) shows the SAME tool list but with the cost
 * relevant to that phase — not the raw `$min / $mid / $max` triple repeated.
 */
function FinancialBlock({ content }: { content: string }) {
  const data = parseFinancialForecastData(content);
  const items =
    data.tabs.development.items.length > 0
      ? data.tabs.development.items
      : data.tabs.running.items;

  // No structured rows parsed (legacy format) → render the raw body as-is.
  if (items.length === 0) {
    return (
      <View>
        <Text style={styles.section} wrap={false}>
          Financial Forecast
        </Text>
        {renderBodyLines(content, 'fin-raw')}
      </View>
    );
  }

  return (
    <View>
      <Text style={styles.section} wrap={false}>
        Financial Forecast
      </Text>
      {FINANCIAL_TABS.map(({ label, key }) => {
        const summary = data.tabs[key].summary;
        return (
          <View key={key} style={{ marginBottom: 10 }}>
            <Text style={styles.finPhase}>{label}</Text>
            {summary ? <Text style={styles.finSummary}>{summary}</Text> : null}
            {items.map((row, i) => {
              const cost = formatSlidingEstimatedCost(key, row);
              const pricing = (row.description || '')
                .replace(/^Pricing Tier:\s*/i, '')
                .trim();
              return (
                <View key={i} style={styles.finRow} wrap={false}>
                  <View style={styles.finRowTop}>
                    <Text style={styles.finName}>{row.name}</Text>
                    <Text style={styles.finCost}>{cost}</Text>
                  </View>
                  {pricing ? <Text style={styles.finPricing}>{pricing}</Text> : null}
                </View>
              );
            })}
          </View>
        );
      })}
      {data.disclaimer ? <Text style={styles.finDisclaimer}>{data.disclaimer}</Text> : null}
    </View>
  );
}

/**
 * Architect's Note — the top-level `architect_advisory`, rendered with the
 * SAME parser the app UI uses (`parseArchitectAdvisoryMarkdown`) so its parts
 * ("Requested stack", "Recommended tools", "Architectural rationale", …)
 * become SUB-headings under one "Architect's Note" section header — not a
 * stack of peer section headers (the bug the raw-markdown render produced).
 */
function ArchitectNoteBlock({ advisory }: { advisory: string }) {
  const parsed = parseArchitectAdvisoryMarkdown(advisory);

  return (
    <View>
      <Text style={styles.section} wrap={false}>
        Architect&apos;s Note
      </Text>

      {/* Legacy format has no structured fields — render its markdown body
          with headings demoted 2 levels so they sit under this section. */}
      {parsed.format === 'legacy' && parsed.legacyBody
        ? renderBodyLines(parsed.legacyBody, 'advisory-legacy', 2)
        : null}

      {parsed.requestedStack ? (
        <View>
          <Text style={styles.subsection}>Requested stack</Text>
          <Text style={styles.paragraph}>{cleanInline(parsed.requestedStack)}</Text>
        </View>
      ) : null}

      {parsed.recommendedTools ? (
        <View>
          <Text style={styles.subsection}>Recommended tools</Text>
          <Text style={styles.paragraph}>{cleanInline(parsed.recommendedTools)}</Text>
        </View>
      ) : null}

      {parsed.adjustments &&
      (parsed.adjustments.added.length > 0 || parsed.adjustments.removed.length > 0) ? (
        <View>
          <Text style={styles.subsection}>Recommended adjustments</Text>
          {parsed.adjustments.added.map((tool, i) => (
            <View key={`add-${i}`} style={styles.listItem}>
              <Text style={styles.bullet}>+</Text>
              <Text style={styles.listText}>
                <Text style={styles.bold}>Added: </Text>
                {cleanInline(tool)}
              </Text>
            </View>
          ))}
          {parsed.adjustments.removed.map((tool, i) => (
            <View key={`rem-${i}`} style={styles.listItem}>
              <Text style={styles.bullet}>−</Text>
              <Text style={styles.listText}>
                <Text style={styles.bold}>Removed: </Text>
                {cleanInline(tool)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {parsed.rationale || parsed.inShort ? (
        <View>
          <Text style={styles.subsection}>Architectural rationale</Text>
          {parsed.rationale ? (
            <Text style={styles.paragraph}>{cleanInline(parsed.rationale)}</Text>
          ) : null}
          {parsed.inShort ? (
            <Text style={styles.paragraph}>{cleanInline(parsed.inShort)}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export const BlueprintPDF = ({ blueprint }: { blueprint: Blueprint }) => {
  const created = new Date(blueprint.created_at);
  const dateStr = Number.isNaN(created.getTime())
    ? 'unknown date'
    : created.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const hm = normalizeHeroMetrics(blueprint.hero_metrics);
  const metrics = hm ? [hm.complexity, hm.total_mvp_cost, hm.blind_spots] : [];

  const rawText = blueprint?.text_result || 'No architecture generated yet.';
  // Keep links intact here — the Docs block needs the URLs. Per-line cleaning
  // (images / links / code / blockquotes) happens in renderBodyLines for prose.
  const preparedText = prepareMarkdownForPdfExport(rawText).replace(/\n{3,}/g, '\n\n');

  const sections = splitH2Sections(preparedText);

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <Text style={styles.eyebrow}>TECH BLUEPRINT ARCHITECT</Text>
        <Text style={styles.title}>{blueprint.title}</Text>
        <Text style={styles.metadata}>
          Generated {dateStr}   ·   {formatComfort(blueprint.comfort_level)}   ·   {formatGoal(blueprint.primary_goal)}
        </Text>

        {/* Hero metric cards */}
        {metrics.length > 0 && (
          <View style={styles.metricsRow} wrap={false}>
            {metrics.map((m, i) => (
              <View
                key={i}
                style={[styles.metricCard, i < metrics.length - 1 ? { marginRight: 8 } : {}]}
              >
                <Text style={styles.metricLabel}>{m.label.toUpperCase()}</Text>
                <Text style={styles.metricValue}>{m.value}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Architect's Note — top-level `architect_advisory`, NOT part of
            `text_result`, so the section-map below never sees it. The app
            surfaces it as a callout in the Executive summary; without this
            block the PDF silently dropped it. Its inner parts render as
            SUB-headings under one section header (see ArchitectNoteBlock). */}
        {blueprint.architect_advisory?.trim() ? (
          <ArchitectNoteBlock advisory={blueprint.architect_advisory} />
        ) : null}

        {/* Body — section-aware: Financial Forecast gets structured rendering */}
        {sections.map((sec, si) => {
          if (/financial forecast/i.test(sec.header)) {
            return <FinancialBlock key={si} content={sec.body} />;
          }
          if (/docs|learning|documentation|references|resources/i.test(sec.header)) {
            return <DocsBlock key={si} content={sec.body} />;
          }
          return (
            <View key={si}>
              {sec.header ? (
                <Text style={styles.section} wrap={false}>
                  {sec.header}
                </Text>
              ) : null}
              {renderBodyLines(sec.body, `s${si}`)}
            </View>
          );
        })}

        {/* Footer — repeats on every page */}
        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>Crelude</Text>
          <Text
            style={styles.footerText}
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
};
