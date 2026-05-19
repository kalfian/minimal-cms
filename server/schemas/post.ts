import type { Field } from '../lib/schema-types.ts';

/**
 * Blog post schema. Phase 4 only uses the field map for frontmatter
 * validation; the route layer adds the `content` body separately because
 * markdoc serialization lives outside the JSON write path.
 */
export const POST_FIELDS: Record<string, Field> = {
  title: { kind: 'text', label: 'Title', validation: { min: 1, max: 120 } },
  description: { kind: 'text', label: 'Description', multiline: true, validation: { min: 1, max: 300 } },
  publishedAt: { kind: 'date', label: 'Published at' },
  updatedAt: { kind: 'date', label: 'Updated at', optional: true },
  coverImage: { kind: 'image', label: 'Cover image', optional: true, hint: '1200×630 recommended' },
  tags: { kind: 'array', label: 'Tags', of: { kind: 'text', label: 'Tag' } },
  draft: { kind: 'boolean', label: 'Draft' },
};

export const POST_COLLECTION = {
  name: 'post',
  label: 'Blog post',
  path: '../src/content/blog',
  extension: 'mdoc' as const,
  contentField: 'content',
  slugField: 'title',
  fields: POST_FIELDS,
} as const;
