import type { StructureResolver } from 'sanity/structure';

/**
 * Custom Studio desk structure — groups the Help Center content types
 * under one section so the left nav reads cleanly as the content
 * library grows (Help now; Blog / Changelog later).
 */
export const structure: StructureResolver = (S) =>
  S.list()
    .title('Content')
    .items([
      S.listItem()
        .title('Help Center')
        .child(
          S.list()
            .title('Help Center')
            .items([
              S.documentTypeListItem('helpArticle').title('Help Articles'),
              S.documentTypeListItem('helpCategory').title('Help Categories'),
            ]),
        ),
      S.divider(),
      ...S.documentTypeListItems().filter(
        (item) => !['helpArticle', 'helpCategory'].includes(item.getId() ?? ''),
      ),
    ]);
