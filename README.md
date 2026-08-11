# Crelude

> Turn a plain-English app idea into a complete technical blueprint — recommended
> tech stack, an interactive workflow diagram, a database schema, a cost forecast,
> and step-by-step prompts you can paste into an AI coding tool.

Crelude is an AI "tech co-founder" for solo developers and indie hackers. You
describe what you want to build; it plans the *how*.

---

## Features

| Feature | What it does |
|---|---|
| **Instant blueprints** | Any idea → a full tech plan in under a minute (via a split Step A/B/C LLM pipeline). |
| **Visual workflow** | An interactive node graph of your app (React Flow + ELK layout). |
| **Database schema** | Generate ready-to-use SQL / Prisma (or NoSQL) for your app. |
| **AI coding prompts** | A sequenced build plan to paste into Cursor / Claude Code. |
| **n8n automation scaffolds** | Importable n8n workflow JSON for the automation steps. |
| **Tool alternatives** | Trade-off comparisons for any tool in the stack. |
| **Cost forecast** | Estimated build + running costs per tool. |
| **Templates** | Ready-made blueprints for common app types. |
| **Export & share** | PDF export, diagram PNG, and public share links. |
| **Help Center** | Built-in guides (Sanity CMS, optional). |

---

## Tech stack

- **Framework:** Next.js (App Router) · React · TypeScript
- **Auth:** Clerk
- **Database:** Supabase (Postgres)
- **AI:** OpenAI (default: `gpt-4o-mini`; n8n + AI-prompts use `gpt-4.1-mini`)
- **Diagrams:** React Flow + ELK · **PDF:** react-pdf · **UI:** Tailwind CSS + framer-motion
- **Optional:** Sanity (Help Center CMS) · Sentry (error monitoring)

---

## Getting started

### Prerequisites
- **Node.js 20+**
- Accounts (free tiers work): **Clerk**, **Supabase**, **OpenAI** (required). **Sanity** + **Sentry** are optional.

### 1. Install
```bash
git clone <your-repo-url>
cd crelude
npm install
```

### 2. Configure environment
```bash
cp .env.example .env.local
```
Open `.env.local` and fill in the values. Every variable is documented in
`.env.example` (which are required vs optional, and where to get each key).
`.env.local` is gitignored — your keys never get committed.

### 3. Set up the database (Supabase)
In your Supabase project's **SQL editor**, run the files in [`supabase/`](supabase/) in this order:
1. `schema.sql` — core tables
2. `migration_public_share.sql` — public blueprint sharing
3. `migration_article_feedback.sql` — Help Center feedback
4. `migration_rate_limits.sql` — cross-instance rate limiting

### 4. Run it
```bash
npm run dev
```
Open **http://localhost:3000**.

---

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Run the production build |
| `npm test` | Run the test suite (Vitest) |
| `npm run lint` | Lint |

*(`predev`/`prebuild` auto-regenerate the client-side catalog from the source catalog.)*

---

## Deployment (Vercel)

1. Push this repo to GitHub.
2. Import it in **Vercel** → New Project.
3. Add **every** environment variable from `.env.example` in the Vercel project settings
   (use your **production** Clerk keys).
4. Make sure the Supabase SQL from *Getting started · step 3* has been run on your project.
5. Deploy.

> Note: the app reads Supabase on every action, and the free Supabase tier pauses
> after ~7 days of zero activity — restore it from the Supabase dashboard if that
> ever happens.

---

## License

[MIT](LICENSE) — free to use, modify, and distribute.
