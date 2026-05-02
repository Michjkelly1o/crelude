import { TOOL_CATEGORIES } from '@/lib/catalog/types';

/**
 * JSON Schema (draft-style) **fragment** for one item of `canonical_stack` in a future
 * Step A `response_format.json_schema`. Keep in sync with
 * [project-plan.ts](project-plan.ts) and `z.union([catalogStackIdSchema, stackCustomToolSchema])`.
 */
/**
 * OpenAI `strict: true` schemas allow only a **subset** of JSON Schema (no `oneOf`, no
 * `pattern`, etc. — see platform docs). Use `anyOf` for catalog id vs custom object; validate
 * id shape with Zod in [project-plan.ts](project-plan.ts).
 */
export const openAiCanonicalStackEntryItemSchema = {
  anyOf: [
    {
      type: 'string',
      minLength: 1,
      maxLength: 80,
    },
    {
      type: 'object',
      additionalProperties: false,
      required: ['is_custom', 'name', 'category', 'website', 'reason'],
      properties: {
        is_custom: { const: true },
        name: { type: 'string', minLength: 1, maxLength: 120 },
        category: { type: 'string', enum: [...TOOL_CATEGORIES] },
        website: { type: 'string', maxLength: 500 },
        reason: { type: 'string', minLength: 1, maxLength: 2000 },
      },
    },
  ],
} as const;
