# tech-architect-blueprint

SaaS **Tech Blueprint Architect** — Next.js app that generates architecture blueprints (stack, workflow diagram, financial forecast) via a split OpenAI pipeline.

**Maintainers:** catalog, prompts, few-shot docs, schemas, and guardrails are documented in [`docs/MAINTAINER_GUIDE.md`](docs/MAINTAINER_GUIDE.md).

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## GitHub and Vercel (this repo)

**Prerequisites:** Git is configured with your name and email (run `git config user.name` / `user.email` in this folder or use `--global`).

### Remote

This repo is hosted at [github.com/Michjkelly1o/tech-architect-blueprint](https://github.com/Michjkelly1o/tech-architect-blueprint).

```bash
git remote add origin https://github.com/Michjkelly1o/tech-architect-blueprint.git
git push -u origin main
```

Use SSH if you prefer: `git@github.com:Michjkelly1o/tech-architect-blueprint.git`.

### Deploy on Vercel

1. Import this repository in [Vercel](https://vercel.com/new).
2. Framework preset: **Next.js** (default). Root directory: repo root.
3. **Environment variables:** add `OPENAI_API_KEY` (required for `/api/generate`). Do not commit `.env.local`; set the key only in the Vercel dashboard.
4. Deploy. Production URL will be shown after the first build.

Run `npm run build` locally before pushing when you change dependencies or configuration.
