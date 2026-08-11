/**
 * Seed the Sanity Help Center with real content.
 *
 * Creates 3 categories + 9 articles (3 per category) with Portable Text
 * bodies, category references, related-article links, and publish dates.
 *
 * Run with the Sanity CLI (uses your existing `sanity login` — no token):
 *   npx sanity exec scripts/seed-help-content.ts --with-user-token
 *
 * Idempotent: uses `createOrReplace` with fixed `_id`s, so re-running
 * updates the same documents instead of duplicating them.
 */
import { getCliClient } from 'sanity/cli';

const client = getCliClient();

// ── Portable Text block helpers ─────────────────────────────────────────
let keyCounter = 0;
const k = () => `k${keyCounter++}`;

type Span = { _type: 'span'; _key: string; text: string; marks: string[] };
type Block = {
  _type: 'block';
  _key: string;
  style: string;
  markDefs: unknown[];
  children: Span[];
  listItem?: string;
  level?: number;
};

const span = (text: string, marks: string[] = []): Span => ({
  _type: 'span',
  _key: k(),
  text,
  marks,
});
const b = (text: string) => span(text, ['strong']);
const code = (text: string) => span(text, ['code']);

const toChildren = (parts: (string | Span)[]): Span[] =>
  parts.map((p) => (typeof p === 'string' ? span(p) : p));

const h2 = (text: string): Block => ({
  _type: 'block',
  _key: k(),
  style: 'h2',
  markDefs: [],
  children: [span(text)],
});
const h3 = (text: string): Block => ({
  _type: 'block',
  _key: k(),
  style: 'h3',
  markDefs: [],
  children: [span(text)],
});
const p = (...parts: (string | Span)[]): Block => ({
  _type: 'block',
  _key: k(),
  style: 'normal',
  markDefs: [],
  children: toChildren(parts),
});
const li = (...parts: (string | Span)[]): Block => ({
  _type: 'block',
  _key: k(),
  style: 'normal',
  listItem: 'bullet',
  level: 1,
  markDefs: [],
  children: toChildren(parts),
});
const nli = (...parts: (string | Span)[]): Block => ({
  _type: 'block',
  _key: k(),
  style: 'normal',
  listItem: 'number',
  level: 1,
  markDefs: [],
  children: toChildren(parts),
});

const PUBLISHED = '2026-08-01T09:00:00.000Z';

// ── Category ids (fixed for idempotency + article references) ────────────
const CAT = {
  gettingStarted: 'cat-getting-started',
  sharing: 'cat-sharing',
  account: 'cat-account',
};

// ── Article ids (fixed so relatedArticles can reference them) ────────────
const ART = {
  whatIsCrelude: 'art-what-is-crelude',
  firstBlueprint: 'art-generate-first-blueprint',
  workflowDiagram: 'art-understand-workflow-diagram',
  share: 'art-share-a-blueprint',
  duplicate: 'art-duplicate-shared-blueprint',
  manageLinks: 'art-manage-shared-links',
  quotas: 'art-generation-quotas',
  account: 'art-manage-account',
  deleteAccount: 'art-delete-account',
};

const ref = (id: string) => ({ _type: 'reference', _ref: id });
const refArr = (...ids: string[]) =>
  ids.map((id) => ({ _type: 'reference', _ref: id, _key: k() }));

// ── Categories ───────────────────────────────────────────────────────────
const categories = [
  {
    _id: CAT.gettingStarted,
    _type: 'helpCategory',
    name: 'Getting Started',
    slug: { _type: 'slug', current: 'getting-started' },
    description: 'The essentials — what Crelude does and how to go from an idea to a blueprint.',
    order: 10,
  },
  {
    _id: CAT.sharing,
    _type: 'helpCategory',
    name: 'Sharing & Collaboration',
    slug: { _type: 'slug', current: 'sharing' },
    description: 'Publish blueprints, duplicate from others, and manage your share links.',
    order: 20,
  },
  {
    _id: CAT.account,
    _type: 'helpCategory',
    name: 'Account & Billing',
    slug: { _type: 'slug', current: 'account' },
    description: 'Quotas, profile settings, and managing your data.',
    order: 30,
  },
];

// ── Articles ──────────────────────────────────────────────────────────────
const articles = [
  // ---- Getting Started ---------------------------------------------------
  {
    _id: ART.whatIsCrelude,
    _type: 'helpArticle',
    title: 'What is Crelude?',
    slug: { _type: 'slug', current: 'what-is-crelude' },
    description: 'An overview of what Crelude does and what you get in every technical blueprint.',
    category: ref(CAT.gettingStarted),
    readMinutes: 2,
    publishedAt: PUBLISHED,
    relatedArticles: refArr(ART.firstBlueprint, ART.workflowDiagram),
    body: [
      p('Crelude turns a plain-language project idea into a complete technical blueprint — the recommended tech stack, a visual workflow diagram, a financial forecast, and a build plan you can paste straight into your AI coding tool.'),
      h2('What you get in every blueprint'),
      li(b('Recommended stack'), ' — a curated set of tools with a one-line justification for each.'),
      li(b('Workflow diagram'), ' — a visual map of your app’s core flow, with the tools that power each step.'),
      li(b('Financial forecast'), ' — per-tool MVP cost estimates so you know what it costs to ship.'),
      li(b('Architect’s advisory'), ' — trade-offs and system adjustments a senior engineer would flag.'),
      li(b('AI Prompts pack'), ' — a copy-ready build plan for Cursor, Claude Code, or your AI tool of choice.'),
      h2('The fastest way to see it in action'),
      p('Browse the ', b('Templates gallery'), ' — it’s public, no account required. Every template is a fully-realized blueprint you can read end to end. When you’re ready to generate one from your own idea, sign in and describe your project on the home page.'),
      h2('Who it’s for'),
      p('Solo developers, indie hackers, and “vibe coders” building web apps, AI agents, and automated workflows — anyone who wants a lean, modern, ship-in-days architecture without the enterprise overhead.'),
    ],
  },
  {
    _id: ART.firstBlueprint,
    _type: 'helpArticle',
    title: 'Generate your first blueprint',
    slug: { _type: 'slug', current: 'generate-your-first-blueprint' },
    description: 'How to describe your idea and generate a full technical blueprint in under two minutes.',
    category: ref(CAT.gettingStarted),
    readMinutes: 3,
    publishedAt: PUBLISHED,
    relatedArticles: refArr(ART.whatIsCrelude, ART.quotas),
    body: [
      p('Generating a blueprint takes 30–90 seconds. Here’s the full flow.'),
      h2('From the home page'),
      nli('Type a short description of what you want to build — a sentence or two is plenty.'),
      nli('Pick a ', b('comfort level'), ' — Visual / No-Code or Personal tool.'),
      nli('Click ', b('Generate blueprint'), '. Progress streams live as the pipeline plans the stack, writes the report, and maps the workflow.'),
      h2('Tips for a good prompt'),
      li(b('Specific beats vague.'), ' “AI meeting-notes tool with Slack integration” gives a far better result than “productivity app”.'),
      li(b('Name the audience'), ' when it changes the shape — “for solo therapists to track sessions” is more useful than “for professionals”.'),
      li(b('Skip the tech constraints'), ' — Crelude picks the stack. Just describe the product you want.'),
      h2('What happens next'),
      p('Every generation is saved automatically to your ', b('Recents'), ' list in the sidebar. From there you can re-open it, share it, regenerate it with a tweaked prompt, or export it as PDF or Markdown.'),
      h2('If your request is out of scope'),
      p('Crelude focuses on web apps, SaaS, automations, and AI workflows. If you ask for something outside that — a native mobile app, a hardware product — you’ll get a friendly message explaining why, with a suggestion for a web-based angle. Reword and try again.'),
    ],
  },
  {
    _id: ART.workflowDiagram,
    _type: 'helpArticle',
    title: 'Understand the workflow diagram',
    slug: { _type: 'slug', current: 'understand-the-workflow-diagram' },
    description: 'What the nodes, edges, tool logos, and lightning badges mean in the workflow diagram.',
    category: ref(CAT.gettingStarted),
    readMinutes: 3,
    publishedAt: PUBLISHED,
    relatedArticles: refArr(ART.firstBlueprint, ART.whatIsCrelude),
    body: [
      p('Every blueprint includes a visual workflow diagram — a graph of the primary steps your app takes, with the tools that power each one.'),
      h2('Node types'),
      li(b('Input'), ' — where data or a user event enters the flow.'),
      li(b('Process'), ' — a step your app performs (a database write, an API call, a computation).'),
      li(b('Decision'), ' — a branch point (“is the user paid?”). Edges leaving it are labelled with the branch, like ', code('Paid'), ' or ', code('Free'), '.'),
      li(b('Output'), ' — where the flow terminates (a saved record, a delivered notification).'),
      h2('Tool logos on each card'),
      p('Each primary card shows small logos of the tools it depends on. A “Charge Payment” step shows the Stripe logo; a “Send Receipt” step shows Resend. This tells you at a glance which vendors are in play at each step.'),
      h2('The “Why this, not that?” panel'),
      p('Click any tool logo inside the diagram to open the ', b('relevant-tools side panel'), '. It shows vetted alternatives to that tool — what each one is good for — so you can make an informed swap. On templates this is instant and free; on your own generated blueprints it’s tailored to your exact stack.'),
      h2('The lightning badge'),
      p('A primary node with a lightning badge has a ready-to-import ', b('n8n scaffold'), '. Click the node to open a copy-paste-ready JSON workflow you can drop straight into your own n8n instance.'),
      h2('Gestures'),
      li('Scroll to zoom, drag to pan — standard workflow-editor controls.'),
      li('Use the “fit” control to recentre the whole graph.'),
    ],
  },

  // ---- Sharing & Collaboration ------------------------------------------
  {
    _id: ART.share,
    _type: 'helpArticle',
    title: 'Share a blueprint with a public link',
    slug: { _type: 'slug', current: 'share-a-blueprint-with-a-public-link' },
    description: 'Publish any blueprint you own to a public URL that anyone can view.',
    category: ref(CAT.sharing),
    readMinutes: 2,
    publishedAt: PUBLISHED,
    relatedArticles: refArr(ART.duplicate, ART.manageLinks),
    body: [
      p('Any blueprint you own can be shared with a one-click public link. Anyone with the link — even without an account — can read the whole blueprint.'),
      h2('Enable sharing'),
      nli('Open the blueprint from your Recents.'),
      nli('Click ', b('Share'), ' in the header.'),
      nli('Toggle ', b('Public link'), ' on.'),
      nli('Copy the URL and send it wherever you like.'),
      h2('What the recipient sees'),
      li('The full blueprint — text, workflow diagram, financial forecast, everything.'),
      li('A ', b('Duplicate'), ' button, if they’re signed into Crelude, to copy it into their own account.'),
      li('No access to your account or any of your other blueprints — only this one.'),
      h2('Turning sharing off'),
      p('Revoke a link any time from the ', b('Share'), ' dialog (toggle Public link off) or from ', b('Shared blueprints'), ' in the profile dropdown. The URL stops working immediately. If you re-enable it later, the same URL becomes active again — no need to redistribute.'),
      h2('A note on privacy'),
      p('Shared URLs aren’t listed in search engines or the sitemap. They’re only reachable by people you send the link to — so treat the link itself as the key.'),
    ],
  },
  {
    _id: ART.duplicate,
    _type: 'helpArticle',
    title: 'Duplicate a shared blueprint',
    slug: { _type: 'slug', current: 'duplicate-a-shared-blueprint' },
    description: 'Copy a blueprint someone shared with you into your own account so you can edit and build from it.',
    category: ref(CAT.sharing),
    readMinutes: 2,
    publishedAt: PUBLISHED,
    relatedArticles: refArr(ART.share, ART.firstBlueprint),
    body: [
      p('When someone shares a blueprint with you, you can duplicate it into your own account — giving you your own editable copy without changing theirs.'),
      h2('How to duplicate'),
      nli('Open the shared link they sent you.'),
      nli('Click ', b('Duplicate'), ' in the header.'),
      nli('If you’re not signed in, you’ll be asked to sign in first — then you land right back on the page to finish.'),
      nli('The copy appears in your ', b('Recents'), ', ready to open, edit, regenerate, or re-share.'),
      h2('What carries over'),
      li('The full blueprint content — stack, workflow, forecast, and advisory.'),
      li('A “(Copy)” suffix on the title so you can spot it in your list.'),
      h2('What doesn’t carry over'),
      li('The original owner’s sharing settings — your copy starts ', b('private'), '. Share it yourself if you want a public link.'),
      li('Any connection to the original — edits to your copy never affect theirs, and vice versa.'),
      h2('Does it cost a generation?'),
      p('No. Duplicating an existing blueprint doesn’t run the AI pipeline, so it doesn’t count against your daily generation quota.'),
    ],
  },
  {
    _id: ART.manageLinks,
    _type: 'helpArticle',
    title: 'Manage or revoke your shared links',
    slug: { _type: 'slug', current: 'manage-or-revoke-your-shared-links' },
    description: 'See every blueprint you’ve published a public link for, and revoke any of them.',
    category: ref(CAT.sharing),
    readMinutes: 1,
    publishedAt: PUBLISHED,
    relatedArticles: refArr(ART.share, ART.duplicate),
    body: [
      p('The ', b('Shared blueprints'), ' page is the control room for every public link you’ve published.'),
      h2('Getting there'),
      p('Open the profile dropdown in the sidebar, then click ', b('Shared blueprints'), '.'),
      h2('What you’ll see'),
      p('A list of every blueprint you’ve made public, newest first. Each row shows the title, the full public URL, and two actions:'),
      li(b('Copy link'), ' — puts the URL on your clipboard.'),
      li(b('Revoke'), ' — turns the public URL off immediately.'),
      h2('Revoke vs delete'),
      li(b('Revoke'), ' hides the URL but keeps the blueprint intact. Re-sharing later reuses the same URL — you don’t have to resend it.'),
      li(b('Delete'), ' (from the blueprint itself, not this page) removes the blueprint permanently; its share URL 404s alongside it.'),
    ],
  },

  // ---- Account & Billing -------------------------------------------------
  {
    _id: ART.quotas,
    _type: 'helpArticle',
    title: 'Generation quotas explained',
    slug: { _type: 'slug', current: 'generation-quotas-explained' },
    description: 'How the daily generation quota works, when it refills, and how Unlimited accounts differ.',
    category: ref(CAT.account),
    readMinutes: 2,
    publishedAt: PUBLISHED,
    relatedArticles: refArr(ART.firstBlueprint, ART.account),
    body: [
      p('Blueprint generation uses paid AI calls, so accounts have a daily quota to keep costs predictable.'),
      h2('Where to see your quota'),
      p('Look at the sidebar profile card, under ', b('Generation'), '. You’ll see one of two states: ', b('X / Y left'), ' (a remaining count) or ', b('Unlimited'), ' (no cap).'),
      h2('How it refills'),
      p('Quotas use a ', b('rolling 24-hour window'), ' — each generation frees up exactly 24 hours after it ran. If you generated three blueprints yesterday at 9am, noon, and 5pm, those slots free up today at 9am, noon, and 5pm.'),
      p('This isn’t a calendar-day reset. You can’t bank generations by waiting for midnight — the counter tracks each generation individually.'),
      h2('Templates are free'),
      p('Browsing or opening any template never counts against your quota — templates are pre-generated static content served instantly.'),
      h2('When you hit the limit'),
      p('You’ll see a friendly “Daily limit reached” screen that tells you exactly when your next slot frees up. Come back then, or upgrade if you need more headroom.'),
    ],
  },
  {
    _id: ART.account,
    _type: 'helpArticle',
    title: 'Manage your account & profile',
    slug: { _type: 'slug', current: 'manage-your-account-and-profile' },
    description: 'Update your profile, switch themes, and sign out — all from the profile dropdown.',
    category: ref(CAT.account),
    readMinutes: 1,
    publishedAt: PUBLISHED,
    relatedArticles: refArr(ART.quotas, ART.deleteAccount),
    body: [
      p('Everything account-related lives under the profile dropdown in the sidebar.'),
      h2('What you can do'),
      li(b('Profile'), ' — update your name and view your account details.'),
      li(b('Shared blueprints'), ' — see and revoke your active public links.'),
      li(b('Theme'), ' — switch between Light, Dark, and System.'),
      li(b('Log Out'), ' — end your session on this browser. Your data stays intact; sign back in any time to pick up where you left off.'),
      h2('Signing in'),
      p('Crelude uses email or Google sign-in. You can browse templates and read the Help Center without an account — signing in is only required to generate, save, or share.'),
    ],
  },
  {
    _id: ART.deleteAccount,
    _type: 'helpArticle',
    title: 'Delete your account & data',
    slug: { _type: 'slug', current: 'delete-your-account-and-data' },
    description: 'How to permanently delete your account, what gets removed, and how to export first.',
    category: ref(CAT.account),
    readMinutes: 2,
    publishedAt: PUBLISHED,
    relatedArticles: refArr(ART.account, ART.manageLinks),
    body: [
      p('You can permanently delete your account and all associated data at any time.'),
      h2('How to delete'),
      p('Open the profile dropdown → ', b('Profile'), ' → scroll to the bottom → ', b('Delete account'), '.'),
      h2('This is permanent'),
      li('Every blueprint you’ve saved is deleted from our database.'),
      li('Your Crelude login is removed.'),
      li('Any public share links you had immediately stop working (they 404).'),
      h2('The confirmation step'),
      p('To prevent accidental deletion, you’ll be asked to ', b('type your email address'), ' to confirm. The Delete button only activates when what you type matches your account’s email exactly (case-insensitive).'),
      h2('Export first, if you want a copy'),
      p('Before deleting, use the ', b('Export'), ' button on each blueprint to download it as PDF or Markdown. There’s no bulk export yet — if you need one, reach out to support.'),
      h2('What we keep'),
      p('Nothing that identifies you. The only exception is anonymous, aggregated usage counts that can’t be traced back to an individual.'),
    ],
  },
];

// ── Run ────────────────────────────────────────────────────────────────
async function seed() {
  console.log(`Seeding ${categories.length} categories + ${articles.length} articles…`);
  let tx = client.transaction();
  for (const doc of [...categories, ...articles]) {
    tx = tx.createOrReplace(doc as never);
  }
  await tx.commit();
  console.log('✓ Done. Published articles are now live on /help.');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
