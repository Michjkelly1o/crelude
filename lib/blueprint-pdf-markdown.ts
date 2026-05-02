/**
 * PDF-only markdown tweaks: stack tool rows become ### headings; accidental
 * ### Estimated Build Time lines are demoted to a plain bold paragraph line.
 */

/** First-line stack bullet → `### Category: Tool` for PDF hierarchy */
function stackBulletLineToH3(trimmed: string): string | null {
  const boldWrapped = trimmed.match(
    /^\*\s+\*\*!\[[^\]]*\]\(([^)]+)\)\s+([^:]+):\s+(.+?)\*\*\s*$/
  );
  if (boldWrapped) {
    const cat = boldWrapped[2].trim();
    const tool = boldWrapped[3].trim();
    return `### ${cat}: ${tool}`;
  }

  const imgFirst = trimmed.match(
    /^\*\s+!\[[^\]]*\]\(([^)]+)\)\s+\*\*([^:]+):\s+(.+?)\*\*\s*$/
  );
  if (imgFirst) {
    const cat = imgFirst[2].trim();
    const tool = imgFirst[3].trim();
    return `### ${cat}: ${tool}`;
  }

  const imgFirstSplit = trimmed.match(/^\*\s+!\[[^\]]*\]\(([^)]+)\)\s+\*\*(.+?)\*\*\s+(.+)$/);
  if (imgFirstSplit) {
    const inner = imgFirstSplit[2].trim().replace(/:\s*$/, '').toLowerCase();
    if (inner !== 'website' && inner !== 'why' && inner !== 'tier') {
      const catPart = imgFirstSplit[2].trim().replace(/:\s*$/, '');
      const toolPart = imgFirstSplit[3].trim();
      return `### ${catPart}: ${toolPart}`;
    }
  }

  const boldTitleRest = trimmed.match(/^\*\s+\*\*(.+?)\*\*\s+(.+)$/);
  if (boldTitleRest) {
    const firstBold = boldTitleRest[1].trim().replace(/:\s*$/, '').toLowerCase();
    if (firstBold !== 'website' && firstBold !== 'why' && firstBold !== 'tier') {
      const catPart = boldTitleRest[1].trim().replace(/:\s*$/, '');
      const toolPart = boldTitleRest[2].trim();
      return `### ${catPart}: ${toolPart}`;
    }
  }

  const plain = trimmed.match(/^\*\s+\*\*([^:*]+):\s+([^*]+)\*\*\s*$/);
  if (plain) {
    const cat = plain[1].trim();
    const tool = plain[2].trim();
    return `### ${cat}: ${tool}`;
  }

  return null;
}

function demoteEstimatedBuildTimeHeading(trimmed: string): string {
  const m = trimmed.match(/^###\s+Estimated Build Time:\s*(.+)$/i);
  if (m) {
    return `**Estimated Build Time:** ${m[1].trim()}`;
  }
  return trimmed;
}

export function prepareMarkdownForPdfExport(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inStack = false;
  let inTime = false;

  for (const line of lines) {
    const trimmed = line.trimEnd();
    const h2 = trimmed.match(/^##\s+(.+)$/);
    if (h2) {
      const title = h2[1].trim().toLowerCase();
      inStack = /recommended stack/.test(title);
      inTime = /estimated time-to-mvp|time-to-mvp/.test(title);
      out.push(line);
      continue;
    }

    if (inStack) {
      const h3 = stackBulletLineToH3(trimmed);
      if (h3) {
        out.push(h3);
        continue;
      }
    }

    if (inTime) {
      const demoted = demoteEstimatedBuildTimeHeading(trimmed);
      out.push(demoted === trimmed ? line : demoted);
      continue;
    }

    out.push(line);
  }

  return out.join('\n');
}
