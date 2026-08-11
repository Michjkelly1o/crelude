/**
 * Shared template glyph map.
 *
 * Each template carries a string `meta.icon` (serializable) that resolves to
 * a Lucide component here. Both the TemplateCard (gallery) and the
 * TemplateSearchModal (search list) import this so a template shows the SAME
 * icon in both places — the search list used to hard-code a generic `Layers`
 * glyph for every row, which read as "all templates look the same".
 *
 * Add a new entry whenever a template references an icon not already mapped.
 */
import {
  Activity, Building2, CalendarClock, Crosshair, FileSearch, FileSignature,
  FileText, GitPullRequest, Languages, Mail, Mic, Network, NotebookPen,
  Package, PlayCircle, ShoppingBag, Store, Ticket, Users, Wand2, Webhook,
  type LucideIcon,
} from 'lucide-react';

export const TEMPLATE_ICONS: Record<string, LucideIcon> = {
  // 2026-06 high-complexity template refresh — one icon per template.
  FileSearch, // Template 1: AI Document Intelligence
  Store,      // Template 2: Multi-Vendor Marketplace
  Users,      // Template 3: Real-Time Collaborative Workspace
  Mic,        // Template 4: AI Voice Support Agent
  Wand2,      // Template 5: AI Content Production Studio
  Webhook,    // Template 6: Webhook Orchestration Platform
  Network,    // Template 7: Affiliate Program Management
  Languages,  // Template 8: AI Translation & Localization
  Package,    // Template 9: Subscription Box Fulfillment
  Ticket,     // Template 10: Event Ticketing + QR Access
  Crosshair,  // Template 11: AI Lead Enrichment & Scraping Pipeline
  PlayCircle, // Template 12: Video Course Platform with Adaptive Streaming
  Building2,  // Template 13: B2B SaaS with Workspace Billing + Audit Log
  ShoppingBag, // Template 14: Headless E-commerce with PIM
  Activity,   // Template 15: AI Observability Dashboard for LLM Apps
  Mail,       // Template 16: Creator Newsletter with Paywall + Send-time Analytics
  NotebookPen, // Template 17: AI Meeting Notes + Action Item Sync
  FileSignature, // Template 18: Agency Client Portal with Proposals + E-sign
  CalendarClock, // Template 19: Bookings + Scheduling SaaS
  GitPullRequest, // Template 20: AI Code Review Service via GitHub Webhooks
};

/**
 * Resolve a template's `meta.icon` string to a Lucide component, falling back
 * to a generic file glyph if the name isn't in the map (author error) so the
 * UI never crashes on a bad reference.
 */
export function getTemplateIcon(iconName: string): LucideIcon {
  return TEMPLATE_ICONS[iconName] ?? FileText;
}
