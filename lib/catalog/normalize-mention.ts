/** Normalize a free-text mention for matching: lowercased, collapsed spaces, dots stripped (matches legacy alias behavior). */
export function normalizeMention(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.]/g, '');
}
