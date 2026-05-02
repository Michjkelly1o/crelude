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

**Prerequisites:** Git is configured with your name and email (this repo used a local identity for the first commit; run `git config user.name` / `user.email` in this folder or use `--global` if you want a different author).

### Push to GitHub

1. Create a **new empty** repository on GitHub (no README/license), e.g. `tech-blueprint-architect`.
2. In this project directory:

```bash
git branch -M main
git remote add origin https://github.com/YOUR_USER/YOUR_REPO.git
git push -u origin main
```

Use SSH if you prefer: `git@github.com:YOUR_USER/YOUR_REPO.git`.

### Deploy on Vercel

1. Import the same GitHub repository in [Vercel](https://vercel.com/new).
2. Framework preset: **Next.js** (default). Root directory: repo root.
3. **Environment variables:** add `OPENAI_API_KEY` (required for `/api/generate`). Do not commit `.env.local`; set the key only in the Vercel dashboard.
4. Deploy. Production URL will be shown after the first build.

`npm run build` should pass locally before pushing (already verified for this snapshot).
