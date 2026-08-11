import type { SchemaTypeDefinition } from 'sanity';

import { helpArticle } from './helpArticle';
import { helpCategory } from './helpCategory';

/**
 * Registered schema types for the Crelude Sanity Studio.
 *
 * Add future content types here (BlogPost, Changelog, etc.) — they'll
 * appear in the Studio automatically and reuse the same Sanity project,
 * image CDN, and Portable Text editor.
 */
export const schemaTypes: SchemaTypeDefinition[] = [helpCategory, helpArticle];
