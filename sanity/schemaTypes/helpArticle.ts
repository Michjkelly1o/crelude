import { defineArrayMember, defineField, defineType } from 'sanity';

/**
 * Help Center article — the primary content type.
 *
 * The public `/help/[slug]` page reads:
 *   - title + description → h1 + meta description
 *   - category → breadcrumb + hub grouping
 *   - body → Portable Text (headings, lists, code, images, links)
 *   - featuredImage → OG card image
 *   - relatedArticles → hand-picked "you might also like"
 *   - readMinutes → shown under the title
 *
 * Sanity's `_updatedAt` / `_createdAt` are automatic (no field needed).
 * Draft vs published is built into Sanity — only published docs are
 * queried by the public site (`publishedAt` gate below adds explicit
 * control on top of Sanity's draft system).
 */
export const helpArticle = defineType({
  name: 'helpArticle',
  title: 'Help Article',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      description: 'Article title. Becomes the h1, page title, and og:title.',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      description: 'URL segment: /help/{slug}. Click "Generate" from the title. Avoid changing later — it breaks links.',
      options: { source: 'title', maxLength: 96 },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'description',
      title: 'Description',
      type: 'text',
      rows: 2,
      description: 'One-line summary shown on the hub card AND used as the meta description for SEO + link previews. Keep under 200 chars.',
      validation: (rule) => rule.required().max(200),
    }),
    defineField({
      name: 'category',
      title: 'Category',
      type: 'reference',
      to: [{ type: 'helpCategory' }],
      description: 'Which category this article belongs under on the hub.',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'featuredImage',
      title: 'Featured image',
      type: 'image',
      options: { hotspot: true },
      description: 'Optional image used for the OG card when this article is shared. Falls back to the Crelude logo.',
      fields: [
        defineField({
          name: 'alt',
          title: 'Alt text',
          type: 'string',
          description: 'Screen-reader description. Required for accessibility.',
        }),
      ],
    }),
    defineField({
      name: 'readMinutes',
      title: 'Read time (minutes)',
      type: 'number',
      description: 'Estimated read time, shown under the title.',
      initialValue: 3,
      validation: (rule) => rule.min(1).max(60),
    }),
    defineField({
      name: 'body',
      title: 'Body',
      type: 'array',
      description: 'Article content. Supports headings, lists, links, inline code, code blocks, images, and callouts.',
      of: [
        defineArrayMember({
          type: 'block',
          // Restrict heading styles to h2-h4 (h1 is the article title).
          styles: [
            { title: 'Normal', value: 'normal' },
            { title: 'Heading 2', value: 'h2' },
            { title: 'Heading 3', value: 'h3' },
            { title: 'Heading 4', value: 'h4' },
            { title: 'Quote', value: 'blockquote' },
          ],
          lists: [
            { title: 'Bullet', value: 'bullet' },
            { title: 'Numbered', value: 'number' },
          ],
          marks: {
            decorators: [
              { title: 'Bold', value: 'strong' },
              { title: 'Italic', value: 'em' },
              { title: 'Code', value: 'code' },
              { title: 'Underline', value: 'underline' },
              { title: 'Strike', value: 'strike-through' },
            ],
            annotations: [
              {
                name: 'link',
                type: 'object',
                title: 'Link',
                fields: [
                  {
                    name: 'href',
                    type: 'url',
                    title: 'URL',
                    validation: (rule) =>
                      rule.uri({ scheme: ['http', 'https', 'mailto'] }),
                  },
                ],
              },
            ],
          },
        }),
        // Inline images inside the article body (uploaded to Sanity's CDN).
        defineArrayMember({
          type: 'image',
          options: { hotspot: true },
          fields: [
            defineField({
              name: 'alt',
              title: 'Alt text',
              type: 'string',
              description: 'Screen-reader description. Required for accessibility.',
            }),
            defineField({
              name: 'caption',
              title: 'Caption',
              type: 'string',
              description: 'Optional caption shown under the image.',
            }),
          ],
        }),
        // Fenced code block with a language selector.
        defineArrayMember({
          type: 'object',
          name: 'codeBlock',
          title: 'Code block',
          fields: [
            defineField({
              name: 'language',
              title: 'Language',
              type: 'string',
              initialValue: 'typescript',
              options: {
                list: [
                  'typescript', 'javascript', 'tsx', 'jsx', 'json',
                  'bash', 'sql', 'html', 'css', 'text',
                ],
              },
            }),
            defineField({
              name: 'code',
              title: 'Code',
              type: 'text',
              rows: 8,
            }),
          ],
          preview: {
            select: { language: 'language', code: 'code' },
            prepare({ language, code }) {
              return {
                title: `Code (${language ?? 'text'})`,
                subtitle: (code ?? '').split('\n')[0],
              };
            },
          },
        }),
      ],
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'relatedArticles',
      title: 'Related articles',
      type: 'array',
      of: [
        defineArrayMember({
          type: 'reference',
          to: [{ type: 'helpArticle' }],
        }),
      ],
      description: 'Hand-picked "you might also like" links shown at the article footer. Aim for 2-4.',
      validation: (rule) => rule.max(4),
    }),
    defineField({
      name: 'publishedAt',
      title: 'Published at',
      type: 'datetime',
      description: 'Set this to make the article live. Articles without a publish date (or with a future one) are hidden from the public site.',
    }),
  ],
  orderings: [
    {
      title: 'Newest first',
      name: 'publishedDesc',
      by: [{ field: 'publishedAt', direction: 'desc' }],
    },
    {
      title: 'Title A-Z',
      name: 'titleAsc',
      by: [{ field: 'title', direction: 'asc' }],
    },
  ],
  preview: {
    select: { title: 'title', subtitle: 'category.name', media: 'featuredImage' },
  },
});
