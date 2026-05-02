import React from 'react';
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import { normalizeHeroMetrics } from '@/lib/hero-metrics';
import { prepareMarkdownForPdfExport } from '@/lib/blueprint-pdf-markdown';

// 1. Define your exact styles from the jsPDF file
const styles = StyleSheet.create({
  page: { padding: 40, fontFamily: 'Helvetica', color: '#181818' },
  header: { fontSize: 20, fontWeight: 'bold', color: '#181818', marginBottom: 8 },
  metadata: { fontSize: 10, color: '#787878', marginBottom: 16 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#dcdcdc', marginBottom: 16 },
  
  // Metrics section
  metricsTitle: { fontSize: 14, fontWeight: 'bold', marginBottom: 8 },
  metricLine: { fontSize: 10, marginBottom: 6 },
  
  // Markdown Typography
  h1_h2: { fontSize: 14, backgroundColor: '#f5f5f5', padding: 6, borderRadius: 4, fontWeight: 'bold', color: '#181818', marginTop: 16, marginBottom: 8 },
  h3_h4: { fontSize: 12, fontWeight: 'bold', color: '#181818', marginTop: 8, marginBottom: 8 },
  paragraph: { fontSize: 10, lineHeight: 1.4, marginBottom: 4 },
  
  // Lists
  listItem: { flexDirection: 'row', marginBottom: 4 },
  bullet: { width: 15, fontSize: 10 },
  listText: { flex: 1, fontSize: 10, lineHeight: 1.4 },
  bold: { fontWeight: 'bold' }
});

// Helper to parse **bold** text inline! (Way easier than jsPDF)
const renderTextWithBold = (text: string) => {
  const parts = text.split(/\*\*(.*?)\*\*/g);
  return parts.map((part, index) => 
    index % 2 === 1 ? <Text key={index} style={styles.bold}>{part}</Text> : part
  );
};

// 2. The PDF Component
export const BlueprintPDF = ({ blueprint }: { blueprint: any }) => {
  const created = new Date(blueprint.created_at);
  const dateStr = Number.isNaN(created.getTime()) ? 'unknown date' : created.toLocaleString();
  const hm = normalizeHeroMetrics(blueprint.hero_metrics);

// 1. Safely grab the text, falling back to an empty string if it's missing
  const rawText = blueprint?.text_result || "No architecture generated yet.";

  // 2. PDF-only structure (### stack rows, paragraph build time), then clean
  const cleanedText = prepareMarkdownForPdfExport(rawText)
    .replace(/!\[.*?\]\s?\(.*?\)/g, '') 
    .replace(/\[(.*?)\]\s?\(.*?\)/g, '$1') 
    .replace(/^\s*>\s*/gm, '- ') 
    .replace(/\n{3,}/g, '\n\n');
  const bodyLines = cleanedText.split('\n');

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        
        {/* --- Header Section --- */}
        <Text style={styles.header}>{blueprint.title}</Text>
        <Text style={styles.metadata}>
          Generated {dateStr} · {blueprint.comfort_level} · {blueprint.primary_goal}
        </Text>
        <View style={styles.divider} />

        {/* --- Hero Metrics --- */}
        {hm && (
          <View style={{ marginBottom: 12 }}>
            <Text style={styles.metricsTitle}>Executive summary metrics</Text>
            <Text style={styles.metricLine}>{hm.complexity.label}: {hm.complexity.value}</Text>
            <Text style={styles.metricLine}>{hm.total_mvp_cost.label}: {hm.total_mvp_cost.value}</Text>
            <Text style={styles.metricLine}>{hm.blind_spots.label}: {hm.blind_spots.value}</Text>
          </View>
        )}

        {/* --- Body Content --- */}
        {bodyLines.map((line: string, index: number) => {
          const trimmed = line.trimEnd();
          if (!trimmed) return <View key={index} style={{ height: 6 }} />; // Spacing

          // Headings
          const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
          if (headingMatch) {
            const level = headingMatch[1].length;
            const text = headingMatch[2].replace(/[*_]/g, '');
            return (
              <Text key={index} style={level <= 2 ? styles.h1_h2 : styles.h3_h4}>
                {text}
              </Text>
            );
          }

          // Lists
          const listMatch = trimmed.match(/^(\s*)([-*•]|\d+\.)\s+(.*)$/);
          if (listMatch) {
            const indentStr = listMatch[1];
            const isNumbered = /^\d+\./.test(listMatch[2]);
            const listContent = listMatch[3].replace(/`/g, '');
            const indentLevel = Math.floor(indentStr.length / 2);
            const bulletChar = isNumbered ? listMatch[2] : (indentLevel > 0 ? '-' : '•');

            return (
              <View key={index} style={[styles.listItem, { marginLeft: indentLevel * 10 }]}>
                <Text style={styles.bullet}>{bulletChar}</Text>
                <Text style={styles.listText}>{renderTextWithBold(listContent)}</Text>
              </View>
            );
          }

          // Standard Paragraph
          return (
            <Text key={index} style={styles.paragraph}>
              {renderTextWithBold(trimmed.replace(/`/g, ''))}
            </Text>
          );
        })}

      </Page>
    </Document>
  );
};