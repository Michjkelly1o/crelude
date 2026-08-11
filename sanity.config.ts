'use client';

/**
 * Sanity Studio configuration for Crelude.
 *
 * The Studio (content admin UI) is embedded in this Next.js app at
 * `/studio` — one codebase, one deploy. Wires up the project (id +
 * dataset from env), the schema types (Help articles + categories),
 * the custom desk structure, and the Vision GROQ playground.
 *
 * `'use client'` because the Studio is a client-rendered React app,
 * mounted via `app/studio/[[...tool]]/page.tsx`.
 */
import { visionTool } from '@sanity/vision';
import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';

import { apiVersion, dataset, projectId } from './sanity/env';
import { schemaTypes } from './sanity/schemaTypes';
import { structure } from './sanity/structure';

export default defineConfig({
  basePath: '/studio',
  projectId,
  dataset,
  title: 'Crelude Content',
  schema: {
    types: schemaTypes,
  },
  plugins: [
    structureTool({ structure }),
    // Vision — an in-Studio GROQ query playground for testing queries
    // against live content. Behind the Studio's own auth.
    visionTool({ defaultApiVersion: apiVersion }),
  ],
});
