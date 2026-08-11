import { defineField, defineType } from 'sanity';

/**
 * Help Center category — top-level grouping for articles.
 *
 * Every help article belongs to one category. Categories drive the
 * section grouping on `/help` and the middle segment of article
 * breadcrumbs (Home › Help › {Category} › {Article}).
 */
export const helpCategory = defineType({
  name: 'helpCategory',
  title: 'Help Category',
  type: 'document',
  fields: [
    defineField({
      name: 'name',
      title: 'Name',
      type: 'string',
      description: 'Display name shown in the hub section header (e.g. "Getting Started").',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      description: 'URL-safe id used as the breadcrumb anchor. Click "Generate" from the name.',
      options: { source: 'name', maxLength: 96 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'description',
      title: 'Description',
      type: 'string',
      description: 'Optional one-line explanation shown under the category name on the hub.',
    }),
    defineField({
      name: 'order',
      title: 'Order',
      type: 'number',
      description: 'Sort order on the hub (lower = higher up). Leave gaps (10, 20, 30) so future categories slot in.',
      initialValue: 100,
      validation: (rule) => rule.required(),
    }),
  ],
  orderings: [
    {
      title: 'Display order',
      name: 'orderAsc',
      by: [{ field: 'order', direction: 'asc' }],
    },
  ],
  preview: {
    select: { title: 'name', subtitle: 'slug.current' },
  },
});
