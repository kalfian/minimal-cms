import { slugify } from './slug.ts';

/**
 * Generate a URL-safe slug from a post title. Strips diacritics, lowercases,
 * collapses non-alphanumerics to dashes. Returns empty string for empty input.
 */
export function slugFromTitle(title: string): string {
  return slugify(title);
}
