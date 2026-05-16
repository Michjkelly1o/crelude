---
name: app-maintenance
description: Guidelines and standard operating procedures for maintaining, debugging, and adding features to the Tech Blueprint Architect project. Covers state management, API integration, graph engine debugging, and testing.
---

# App Maintenance & Development Guidelines

When adding features, debugging, or maintaining the codebase for the Tech Blueprint Architect, adhere to these architectural guidelines to ensure stability, performance, and consistency.

## 1. Adding New Features
- **Routing:** Use Next.js App Router conventions. Define `layout.tsx`, `loading.tsx`, and `error.tsx` boundaries in the `app/` directory.
- **State Management:** 
  - Use React standard state (`useState`, `useContext`) for local component state.
  - For complex global state or workflow generation state, ensure proper client/server boundary separation.
- **Data Fetching & Mutations:** Prefer server-side data fetching where possible. Use Server Actions for mutations to keep logic close to the backend and reduce client bundle size.

## 2. Debugging and Fixing Issues
- **Workflow Engine (`elkjs` & React Flow):** 
  - Many visual and layout issues stem from the Elk graph building logic. Check `lib/elk/elk-graph-builder.ts` and port utilities when nodes overlap or edges route incorrectly.
  - Use specific search tools (`grep_search`) to find where node types, edge routing, and dimensions are defined.
- **API & OpenAI Generation Pipelines:** 
  - The project uses OpenAI structured outputs (strict mode). If parsing fails or runtime errors occur during blueprint generation, check the Zod schemas in the pipeline (`lib/pipeline/`).
  - Ensure any new fields added to the UI are accurately reflected in the corresponding Zod schema for strict validation.
- **Hydration Errors:** Ensure that components relying on browser APIs (`window`, `localStorage`, etc.) are dynamically imported with `ssr: false` or gated behind `useEffect` / `isMounted` checks.

## 3. Maintaining Code & Data
- **Type Safety:** The project is strictly typed using TypeScript. Do not use `any`. Define clear interfaces or Zod schemas for all data models.
- **Component Reusability:** Before building a new UI component from scratch, check `components.json` and `components/ui/` to see if a `shadcn/ui` component already exists that can be adapted.
- **Performance Optimization:** 
  - For large workflow graphs, aggressively use memoization (`React.memo`, `useMemo`, `useCallback`) to prevent unnecessary React Flow re-renders.
  - Follow Next.js best practices for image (`next/image`) and font (`next/font`) optimization.

## 4. Testing & Validation
- The project uses `vitest` for unit and integration testing.
- When adding critical pipeline logic, catalog migrations, or data transformation functions, add or update the corresponding tests in the `tests/` directory.
- Run `npm run test` or `npm run test:watch` to verify logic changes locally before committing.
