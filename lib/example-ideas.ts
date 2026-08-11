import type { LucideIcon } from 'lucide-react';
import {
  Calendar,
  Receipt,
  FileText,
  Mail,
  Target,
  BookOpen,
  Clock,
  MessageSquare,
  PenTool,
  Briefcase,
  Wallet,
  GraduationCap,
  Link2,
  LifeBuoy,
  Bot,
  CalendarDays,
  ShoppingBag,
  Users,
  UserPlus,
  CalendarRange,
} from 'lucide-react';
import type { BlueprintFormValues } from '@/lib/types';

/**
 * "Try these ideas" data table.
 *
 * Each idea is fully self-contained: clicking its card on the home page
 * pre-fills the prompt AND both form selectors (comfort level + primary
 * goal), so the example lands as a realistic, ready-to-generate request.
 *
 * To add / edit / remove ideas, just modify the EXAMPLE_IDEAS array below —
 * nothing else needs to change. The home page picks two at random per load.
 *
 *   comfortLevel: 'visual'   → Visual / No-Code
 *                 'scripter' → Scripter / Low-Code
 *   primaryGoal:  'personal' → Personal tool
 *                 'saas'     → Scalable SaaS
 */
export type ExampleIdea = {
  /** Stable unique key. */
  id: string;
  /** Lucide icon shown on the card. */
  icon: LucideIcon;
  /** Short card title. */
  title: string;
  /** One-line card description. */
  description: string;
  /** Prompt text loaded into the generator. */
  prompt: string;
  /** Pre-selected comfort level. */
  comfortLevel: BlueprintFormValues['comfortLevel'];
  /** Pre-selected build goal. */
  primaryGoal: BlueprintFormValues['primaryGoal'];
};

export const EXAMPLE_IDEAS: readonly ExampleIdea[] = [
  {
    id: 'coach-booking',
    icon: Calendar,
    title: 'Coach Booking',
    description: 'Let clients book and pay for 1:1 sessions.',
    prompt:
      "Build a coaching booking app where clients browse a coach's availability, book 1:1 sessions, and pay with Stripe. Send email confirmations and reminders, and let the coach manage their calendar.",
    comfortLevel: 'visual',
    primaryGoal: 'saas',
  },
  {
    id: 'invoice-reminder',
    icon: Receipt,
    title: 'Invoice Reminder',
    description: "Auto-chase unpaid invoices until they're settled.",
    prompt:
      'Build an invoice reminder system that tracks unpaid invoices, automatically emails clients a polite reminder on a schedule, and updates the payment status when they pay through Stripe.',
    comfortLevel: 'scripter',
    primaryGoal: 'personal',
  },
  {
    id: 'ai-resume-reviewer',
    icon: FileText,
    title: 'AI Resume Reviewer',
    description: 'AI feedback and scoring on uploaded resumes.',
    prompt:
      'Build a SaaS where job seekers upload their resume as a PDF, an AI reviews it and returns actionable feedback and a score, and users pay per review with Stripe.',
    comfortLevel: 'scripter',
    primaryGoal: 'saas',
  },
  {
    id: 'newsletter-platform',
    icon: Mail,
    title: 'Newsletter Platform',
    description: 'Draft, schedule, and email newsletters.',
    prompt:
      'Build a newsletter platform where a writer drafts posts in a rich editor, schedules them, and emails them to subscribers. Include a public signup page and basic open-rate analytics.',
    comfortLevel: 'visual',
    primaryGoal: 'saas',
  },
  {
    id: 'habit-tracker',
    icon: Target,
    title: 'Habit Tracker',
    description: 'Build streaks with daily check-ins and reminders.',
    prompt:
      'Build a habit tracking web app where users create daily habits, check them off, see streaks and a calendar heatmap, and get a daily email reminder.',
    comfortLevel: 'visual',
    primaryGoal: 'personal',
  },
  {
    id: 'recipe-manager',
    icon: BookOpen,
    title: 'Recipe Manager',
    description: 'Save recipes and auto-build shopping lists.',
    prompt:
      'Build a recipe manager where users save recipes, plan meals on a weekly calendar, and auto-generate a consolidated shopping list from the planned meals.',
    comfortLevel: 'visual',
    primaryGoal: 'personal',
  },
  {
    id: 'time-tracker',
    icon: Clock,
    title: 'Freelance Time Tracker',
    description: 'Log billable hours and invoice from them.',
    prompt:
      'Build a time tracking tool for freelancers to log billable hours per client and project, then generate a downloadable invoice from the tracked time.',
    comfortLevel: 'scripter',
    primaryGoal: 'personal',
  },
  {
    id: 'feedback-board',
    icon: MessageSquare,
    title: 'Feedback Board',
    description: 'Collect and upvote product feature requests.',
    prompt:
      'Build a public product feedback board where users submit feature requests, upvote others, and the team marks items as planned, in progress, or shipped.',
    comfortLevel: 'scripter',
    primaryGoal: 'saas',
  },
  {
    id: 'ai-blog-generator',
    icon: PenTool,
    title: 'AI Blog Generator',
    description: 'Generate SEO blog drafts from a topic.',
    prompt:
      'Build a SaaS that generates SEO-optimized blog drafts from a topic and keywords using AI, lets users edit the draft, and exports it as Markdown. Charge a monthly subscription with Stripe.',
    comfortLevel: 'scripter',
    primaryGoal: 'saas',
  },
  {
    id: 'job-tracker',
    icon: Briefcase,
    title: 'Job Application Tracker',
    description: 'Track applications on a kanban board.',
    prompt:
      'Build a job application tracker where users log each application, move it across stages (applied, interview, offer, rejected) on a kanban board, and get reminders to follow up.',
    comfortLevel: 'visual',
    primaryGoal: 'personal',
  },
  {
    id: 'expense-splitter',
    icon: Wallet,
    title: 'Expense Splitter',
    description: 'Split shared costs and settle up.',
    prompt:
      'Build an expense splitting app where a group logs shared expenses, the app calculates who owes whom, and members can mark debts as settled.',
    comfortLevel: 'visual',
    primaryGoal: 'personal',
  },
  {
    id: 'course-platform',
    icon: GraduationCap,
    title: 'Course Platform',
    description: 'Sell video courses with progress tracking.',
    prompt:
      'Build a platform for selling an online course: video lessons organized into modules, student progress tracking, and one-time purchase checkout with Stripe.',
    comfortLevel: 'visual',
    primaryGoal: 'saas',
  },
  {
    id: 'link-in-bio',
    icon: Link2,
    title: 'Link-in-bio Page',
    description: 'A single customizable page of links.',
    prompt:
      'Build a link-in-bio app where a creator builds a single public page of links and embeds, customizes the theme, and sees click analytics per link.',
    comfortLevel: 'visual',
    primaryGoal: 'saas',
  },
  {
    id: 'support-tickets',
    icon: LifeBuoy,
    title: 'Support Ticket System',
    description: 'Triage and reply to customer tickets.',
    prompt:
      'Build a customer support ticket system where users submit tickets through a form, agents reply in a threaded view, and tickets are tagged and assigned by status.',
    comfortLevel: 'scripter',
    primaryGoal: 'saas',
  },
  {
    id: 'ai-support-chatbot',
    icon: Bot,
    title: 'AI Support Chatbot',
    description: 'Answer questions from your help docs.',
    prompt:
      'Build an AI support chatbot that answers customer questions from an uploaded knowledge base of help articles, with a chat widget that can be embedded on any website.',
    comfortLevel: 'scripter',
    primaryGoal: 'saas',
  },
  {
    id: 'appointment-scheduler',
    icon: CalendarDays,
    title: 'Appointment Scheduler',
    description: 'Share a link, let clients pick a slot.',
    prompt:
      'Build a scheduling app where a business shares a booking link, clients pick an open slot, and both sides get an email confirmation and calendar invite.',
    comfortLevel: 'visual',
    primaryGoal: 'saas',
  },
  {
    id: 'digital-store',
    icon: ShoppingBag,
    title: 'Digital Product Store',
    description: 'Sell downloads with instant delivery.',
    prompt:
      'Build a storefront for selling digital downloads like ebooks and templates, with Stripe checkout and an automatic secure download link emailed after purchase.',
    comfortLevel: 'visual',
    primaryGoal: 'saas',
  },
  {
    id: 'standup-bot',
    icon: Users,
    title: 'Team Standup Tool',
    description: 'Async daily updates, emailed as a digest.',
    prompt:
      'Build an async standup tool where team members submit a short daily update through a form, and the app emails a compiled summary to the whole team each morning.',
    comfortLevel: 'scripter',
    primaryGoal: 'personal',
  },
  {
    id: 'lead-crm',
    icon: UserPlus,
    title: 'Lead Capture CRM',
    description: 'Capture leads and auto-follow-up.',
    prompt:
      'Build a lightweight CRM that captures leads from a website form, stores them with status and notes, and triggers an automated follow-up email sequence.',
    comfortLevel: 'scripter',
    primaryGoal: 'personal',
  },
  {
    id: 'content-calendar',
    icon: CalendarRange,
    title: 'Content Calendar',
    description: 'Plan and schedule social posts.',
    prompt:
      'Build a social media content calendar where a marketer plans posts across channels on a monthly calendar, drafts copy, and tracks each post from idea to published.',
    comfortLevel: 'visual',
    primaryGoal: 'personal',
  },
];

/** Fisher-Yates shuffle, then take the first `n` — `n` distinct random items. */
export function pickRandomIdeas(pool: readonly ExampleIdea[], n: number): ExampleIdea[] {
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, n);
}
