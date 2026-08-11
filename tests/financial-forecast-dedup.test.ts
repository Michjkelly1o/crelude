import { describe, expect, it } from 'vitest';

import { parseFinancialForecastData } from '@/components/blueprint/financial-forecast';

// Regression (2026-08): Step B occasionally lists the same tool twice in the
// financial forecast (e.g. Supabase for the database AND again for auth),
// which rendered as duplicate "Supabase" pricing cards in the UI + PDF. The
// parser now dedupes rows that resolve to the same catalog tool.
describe('financial forecast row dedup', () => {
  const md = `## Financial Forecast

### Development
> **Summary:** Development costs.
* **Next.js** - $0/mo - Free open-source framework
* **Supabase** - $0/mo - Database and backend
* **Supabase** - $0/mo - Auth and session store
* **n8n** - $0/mo - Automation

### Running
> **Summary:** Monthly costs.
* **Supabase** - $25/mo - Pro tier
* **supabase** - $25/mo - lowercase duplicate

### Scale
> **Summary:** Scale costs.
* **Supabase** - $599/mo - Team
`;

  it('collapses same-tool rows to one, keeping distinct tools', () => {
    const data = parseFinancialForecastData(md);
    const dev = data.tabs.development.items.map((i) => i.name.toLowerCase());
    // Supabase listed twice → one row; Next.js and n8n unaffected.
    expect(dev.filter((n) => n.includes('supabase'))).toHaveLength(1);
    expect(dev).toContain('next.js');
    expect(dev).toContain('n8n');
  });

  it('dedupes case-insensitively via catalog resolution', () => {
    const data = parseFinancialForecastData(md);
    // "Supabase" + "supabase" both resolve to the same catalog id → one row.
    expect(data.tabs.running.items).toHaveLength(1);
  });
});
