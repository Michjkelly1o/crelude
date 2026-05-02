'use client';

import { useState } from 'react';
import { Copy, Download, RefreshCw, FileText, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { normalizeHeroMetrics } from '@/lib/hero-metrics';
import { pdf } from '@react-pdf/renderer';
import { BlueprintPDF } from '@/components/BlueprintPDF';
import type { Blueprint } from '@/lib/types';

interface ExportActionsProps {
  blueprint: Blueprint;
  onEditRegenerate: () => void;
  /** When false, diagram PNG is disabled (no workflow data). */
  hasWorkflowDiagram?: boolean;
  /** Switch parent tabs to mount the workflow panel before capture (Base UI unmounts inactive panels). */
  prepareDiagramCapture?: () => void | Promise<void>;
  /** Diagram PNG is only shown on the workflow tab. */
  activeTab: 'blueprint' | 'workflow';
}

/** Strip markdown syntax for clean PDF text output */
function stripMarkdown(md: string): string {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')           // remove images
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')         // links → text
    .replace(/^#{1,6}\s+/gm, '')                      // headings
    .replace(/\*\*([^*]+)\*\*/g, '$1')               // bold
    .replace(/\*([^*]+)\*/g, '$1')                    // italic
    .replace(/`([^`]+)`/g, '$1')                      // inline code
    .replace(/^>\s*/gm, '')                            // blockquotes
    .replace(/^[-*•]\s+/gm, '• ')                     // list bullets
    .replace(/\n{3,}/g, '\n\n')                        // collapse whitespace
    .trim();
}

/** jsPDF built-in Helvetica is WinANSI / Latin-1; replace unsupported code points to avoid runtime errors. */
function asciiForPdf(s: string): string {
  let out = '';
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    out += cp <= 255 ? ch : '?';
  }
  return out;
}

/** Wait until #workflow-diagram-container exists and has layout (dynamic tab + React Flow). */
async function waitForWorkflowContainer(maxFrames = 120): Promise<HTMLElement | null> {
  for (let i = 0; i < maxFrames; i++) {
    const el = document.getElementById('workflow-diagram-container');
    const r = el?.getBoundingClientRect();
    if (el && r && r.width >= 4 && r.height >= 4) {
      return el;
    }
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }
  return document.getElementById('workflow-diagram-container');
}

export function ExportActions({
  blueprint,
  onEditRegenerate,
  hasWorkflowDiagram = true,
  prepareDiagramCapture,
  activeTab,
}: ExportActionsProps) {
  const [copied, setCopied] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);

  // ── Copy text ─────────────────────────────────────────────
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(blueprint.text_result);
      setCopied(true);
      toast.success('Copied to clipboard!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Copy failed — try selecting the text manually.');
    }
  }

  // ── Export PDF (Structured Text Only, No Diagram) ──────────────
  // async function handleExportPDF() {
  //   setExportingPdf(true);
  //   try {
  //     const { default: jsPDF } = await import('jspdf');
  //     const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  //     const pageW = pdf.internal.pageSize.getWidth();
  //     const pageH = pdf.internal.pageSize.getHeight();
  //     const margin = 15;
  //     const maxW = pageW - margin * 2;
  //     let y = margin;

  //     function addPageIfNeeded(lineH: number) {
  //       if (y + lineH > pageH - margin) {
  //         pdf.addPage();
  //         y = margin;
  //       }
  //     }

  //     // --- 1. PDF Header ---
  //     pdf.setFontSize(20);
  //     pdf.setFont('helvetica', 'bold');
  //     pdf.setTextColor(20, 20, 20);
  //     const titleLines = pdf.splitTextToSize(asciiForPdf(blueprint.title), maxW);
  //     pdf.text(titleLines, margin, y);
  //     y += titleLines.length * 8;

  //     // Metadata
  //     pdf.setFontSize(10);
  //     pdf.setFont('helvetica', 'normal');
  //     pdf.setTextColor(120, 120, 120);
  //     const created = new Date(blueprint.created_at);
  //     const dateStr = Number.isNaN(created.getTime()) ? 'unknown date' : created.toLocaleString();
  //     pdf.text(
  //       asciiForPdf(`Generated ${dateStr}  ·  ${blueprint.comfort_level}  ·  ${blueprint.primary_goal}`),
  //       margin,
  //       y
  //     );
  //     y += 8;

  //     // Divider
  //     pdf.setDrawColor(220, 220, 220);
  //     pdf.line(margin, y, pageW - margin, y);
  //     y += 8;

  //     const heroNorm = normalizeHeroMetrics(blueprint.hero_metrics);
  //     if (heroNorm) {
  //       const hm = heroNorm;
  //       pdf.setFontSize(12);
  //       pdf.setFont('helvetica', 'bold');
  //       pdf.setTextColor(20, 20, 20);
  //       pdf.text('Executive summary metrics', margin, y);
  //       y += 6;
  //       pdf.setFont('helvetica', 'normal');
  //       pdf.setFontSize(10);
  //       pdf.setTextColor(20, 20, 20);
  //       const lines = [
  //         `${asciiForPdf(hm.complexity.label)}: ${asciiForPdf(hm.complexity.value)}`,
  //         `${asciiForPdf(hm.total_mvp_cost.label)}: ${asciiForPdf(hm.total_mvp_cost.value)}`,
  //         `${asciiForPdf(hm.blind_spots.label)}: ${asciiForPdf(hm.blind_spots.value)}`,
  //       ];
  //       for (const line of lines) {
  //         addPageIfNeeded(5);
  //         pdf.text(line, margin, y);
  //         y += 4;
  //       }
  //       y += 4;
  //     }

  //     // --- 2. Pre-clean the Markdown ---
  //     let cleanedText = blueprint.text_result
  //       .replace(/!\[.*?\]\s?\(.*?\)/g, '') // Remove images
  //       .replace(/\[(.*?)\]\s?\(.*?\)/g, '$1') // Convert [text](url) to just "text"
  //       .replace(/^\s*>\s*/gm, '- ') // Convert ALL blockquotes (>) into standard bullet points (-)
  //       .replace(/\n{3,}/g, '\n\n'); // Collapse massive empty gaps into a single break

  //     const bodyLines = cleanedText.split('\n');

  //     // --- 3. Body Content (Structured Parser) ---
  //     for (let i = 0; i < bodyLines.length; i++) {
  //       let line = bodyLines[i].trimEnd();

  //       if (line.trim() === '') {
  //         y += 2; // Reduced from 3 to tighten up spacing between sections
  //         continue;
  //       }

  //       // Detect Headings (e.g., # Heading, ## Subheading)
  //       const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
  //       if (headingMatch) {
  //         const level = headingMatch[1].length;
  //         const text = asciiForPdf(headingMatch[2].replace(/[*_]/g, ''));
          
  //         y += 4; 
  //         addPageIfNeeded(10); 

  //         if (level === 1 || level === 2) {
  //           pdf.setFontSize(13);
  //           pdf.setFont('helvetica', 'bold');
  //           pdf.setTextColor(30, 41, 59);
  //         } else {
  //           pdf.setFontSize(11);
  //           pdf.setFont('helvetica', 'bold');
  //           pdf.setTextColor(51, 65, 85);
  //         }

  //         const wrappedHeading = pdf.splitTextToSize(text, maxW);
  //         pdf.text(wrappedHeading, margin, y);
  //         y += (wrappedHeading.length * 6) + 2; 
  //         continue; 
  //       }

  //       // Detect Lists (handles -, *, and •)
  //       const listMatch = line.match(/^(\s*)([-*•]|\d+\.)\s+(.*)$/);
  //       if (listMatch) {
  //         addPageIfNeeded(6);
  //         const indentStr = listMatch[1];
  //         const isNumbered = /^\d+\./.test(listMatch[2]);
  //         let listContent = listMatch[3];

  //         // Calculate indent. 
  //         const indentLevel = Math.floor(indentStr.length / 2);
  //         const nestedIndent = margin + 5 + (indentLevel * 5); // Shift text right

  //         pdf.setFontSize(9.5);
  //         pdf.setTextColor(40, 40, 40);
          
  //         // Draw the bullet character OUTSIDE the text area for a perfect hanging indent
  //         const bulletChar = isNumbered ? listMatch[2] : (indentLevel > 0 ? '-' : '•');
  //         pdf.setFont('helvetica', 'normal');
  //         pdf.text(bulletChar, nestedIndent - 4, y);

  //         const boldMatch = listContent.match(/^\*\*(.*?)\*\*(.*)$/);
  //         if (boldMatch) {
  //             pdf.setFont('helvetica', 'bold');
  //             const boldPart = asciiForPdf(boldMatch[1]);
  //             pdf.text(boldPart, nestedIndent, y);
              
  //             const boldWidth = pdf.getTextWidth(boldPart);
  //             pdf.setFont('helvetica', 'normal');
  //             const normalPart = asciiForPdf(boldMatch[2].replace(/\*\*/g, ''));
              
  //             const splitLines = pdf.splitTextToSize(normalPart, maxW - (nestedIndent - margin) - boldWidth);
  //             pdf.text(splitLines, nestedIndent + boldWidth + 1, y);
  //             y += (splitLines.length * 4.5) + 1.5; // Tighter line height
  //         } else {
  //             pdf.setFont('helvetica', 'normal');
  //             listContent = listContent.replace(/\*\*/g, '').replace(/`/g, '');
  //             const splitLines = pdf.splitTextToSize(asciiForPdf(listContent), maxW - (nestedIndent - margin));
  //             pdf.text(splitLines, nestedIndent, y);
  //             y += (splitLines.length * 4.5) + 1.5; // Tighter line height
  //         }
  //         continue;
  //       }

  //       // Standard Paragraph Text
  //       addPageIfNeeded(6);
  //       pdf.setFontSize(9.5);
  //       pdf.setFont('helvetica', 'normal');
  //       pdf.setTextColor(40, 40, 40);

  //       const cleanLine = asciiForPdf(line.replace(/\*\*/g, '').replace(/`/g, ''));
  //       const splitLines = pdf.splitTextToSize(cleanLine, maxW);
        
  //       for (const wl of splitLines) {
  //         addPageIfNeeded(5);
  //         pdf.text(wl, margin, y);
  //         y += 4.5; // Tighter line height
  //       }
  //       y += 2.5; 
  //     }

  //     // --- 4. Save File ---
  //     const filename = asciiForPdf(blueprint.title)
  //       .replace(/[^a-z0-9]/gi, '_')
  //       .toLowerCase()
  //       .slice(0, 40);
  //     pdf.save(`${filename}_blueprint.pdf`);
  //     toast.success('PDF exported successfully!');
  //   } catch (err) {
  //     console.error('PDF export failed:', err);
  //     toast.error('PDF export failed. Try copying the text instead.');
  //   } finally {
  //     setExportingPdf(false);
  //   }
  // }

  async function handleExportPDF() {
    setExportingPdf(true);
    try {
      // 1. Tell React-PDF to generate the blob using your shiny new component
      const blob = await pdf(<BlueprintPDF blueprint={blueprint} />).toBlob();
      
      // 2. Create a temporary URL for the browser to download
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      
      // 3. Format filename and trigger download
      const filename = blueprint.title
        .replace(/[^a-z0-9]/gi, '_')
        .toLowerCase()
        .slice(0, 40);
        
      link.href = url;
      link.download = `${filename}_blueprint.pdf`;
      link.click();
      
      // 4. Cleanup
      URL.revokeObjectURL(url);
      toast.success('PDF exported successfully!');
    } catch (err) {
      console.error('PDF export failed:', err);
      toast.error('PDF export failed. Try copying the text instead.');
    } finally {
      setExportingPdf(false);
    }
  }

  // ── Download diagram PNG (html-to-image — handles SVG/React Flow) ─
  async function handleDownloadPNG() {
    setExportingPng(true);
    try {
      if (!hasWorkflowDiagram) {
        toast.error('No workflow diagram was generated for this blueprint.');
        return;
      }

      await prepareDiagramCapture?.();

      const { toPng } = await import('html-to-image');
      const el = await waitForWorkflowContainer();

      if (!el) {
        toast.error('Diagram is still loading. Wait a moment and try again.');
        return;
      }

      const dataUrl = await toPng(el, {
        quality: 1,
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        // Skip external images to avoid CORS taint
        filter: (node) => {
          if (node instanceof HTMLImageElement) {
            const src = node.src;
            // External logo CDNs often taint the canvas for html-to-image (CORS)
            if (src.includes('clearbit.com') || src.includes('img.logo.dev')) {
              return false;
            }
          }
          return true;
        },
      });

      const link = document.createElement('a');
      link.download = `${blueprint.title.slice(0, 40).replace(/[^a-z0-9]/gi, '_')}_workflow.png`;
      link.href = dataUrl;
      link.click();
      toast.success('Diagram downloaded!');
    } catch (err) {
      console.error('PNG export failed:', err);
      toast.error('PNG export failed. Make sure the Workflow Diagram tab is active.');
    } finally {
      setExportingPng(false);
    }
  }

  const showDiagramPng = activeTab === 'workflow' && hasWorkflowDiagram;

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {/* Export PDF */}
      <Button size="sm" onClick={handleExportPDF} disabled={exportingPdf} className="gap-1.5 text-xs h-8 cursor-pointer">
        <FileText className="w-3.5 h-3.5" />
        {exportingPdf ? 'Exporting…' : 'Export PDF'}
      </Button>

      {/* Diagram PNG — only on Workflow Diagram tab */}
      {showDiagramPng && (
        <Button
          variant="outline"
          size="sm"
          onClick={handleDownloadPNG}
          disabled={exportingPng}
          className="gap-1.5 text-xs h-8 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          {exportingPng ? 'Capturing…' : 'Diagram PNG'}
        </Button>
      )}

      {/* Copy text */}
      {/* <Button variant="outline" size="sm" onClick={handleCopy} className="gap-1.5 text-xs h-8">
        {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
        {copied ? 'Copied!' : 'Copy Text'}
      </Button> */}

      {/* Edit & Regenerate */}
      <Button variant="outline" size="sm" onClick={onEditRegenerate} className="gap-1.5 text-xs h-8 cursor-pointer">
        <RefreshCw className="w-3.5 h-3.5" />
        Edit &amp; Regenerate
      </Button>
    </div>
  );
}
