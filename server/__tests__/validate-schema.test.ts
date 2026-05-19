import { describe, it, expect } from 'vitest';
import type { Schema } from '../lib/schema-types.ts';
import { validate } from '../lib/validate-schema.ts';

const schema: Schema = {
  kind: 'singleton',
  name: 'sample',
  label: 'Sample',
  path: '../src/content/site/index.json',
  format: 'json',
  fields: {
    name: { kind: 'text', label: 'Name', validation: { min: 2, max: 20 } },
    bio: { kind: 'text', label: 'Bio', multiline: true, optional: true },
    url: { kind: 'url', label: 'URL' },
    homepage: { kind: 'url', label: 'Home', allowRelative: true },
    publishedAt: { kind: 'date', label: 'Published' },
    draft: { kind: 'boolean', label: 'Draft' },
    count: { kind: 'integer', label: 'Count', validation: { min: 0, max: 100 } },
    variant: { kind: 'select', label: 'Variant', options: [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ] },
    cover: { kind: 'image', label: 'Cover', optional: true },
    tags: { kind: 'array', label: 'Tags', of: { kind: 'text', label: 'Tag' }, min: 1 },
    author: { kind: 'object', label: 'Author', fields: {
      email: { kind: 'text', label: 'Email', validation: { pattern: '^[^@]+@[^@]+$' } },
    } },
  },
};

const good = {
  name: 'Kalfian',
  url: 'https://example.com',
  homepage: '/home/',
  publishedAt: '2026-05-19',
  draft: false,
  count: 5,
  variant: 'a',
  tags: ['x'],
  author: { email: 'hi@kalfian.com' },
};

describe('validate', () => {
  it('passes on a fully-valid value', () => {
    const r = validate(schema, good);
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual([]);
  });

  it('reports missing required fields', () => {
    const r = validate(schema, {});
    expect(r.ok).toBe(false);
    expect(r.errors.map((e) => e.path)).toContain('name');
    expect(r.errors.map((e) => e.path)).toContain('url');
  });

  it('skips optional fields when missing', () => {
    const r = validate(schema, good);
    expect(r.ok).toBe(true);
  });

  it('enforces text min/max', () => {
    const r = validate(schema, { ...good, name: 'x' });
    expect(r.errors.find((e) => e.path === 'name')?.message).toMatch(/at least 2/);
  });

  it('enforces text regex pattern', () => {
    const r = validate(schema, { ...good, author: { email: 'not-an-email' } });
    expect(r.errors.find((e) => e.path === 'author.email')).toBeDefined();
  });

  it('rejects non-URL strings', () => {
    const r = validate(schema, { ...good, url: 'not a url' });
    expect(r.errors.find((e) => e.path === 'url')).toBeDefined();
  });

  it('accepts relative path when allowRelative is true', () => {
    const r = validate(schema, { ...good, homepage: '/about/' });
    expect(r.errors.find((e) => e.path === 'homepage')).toBeUndefined();
  });

  it('enforces YYYY-MM-DD date format', () => {
    const r = validate(schema, { ...good, publishedAt: '19/05/2026' });
    expect(r.errors.find((e) => e.path === 'publishedAt')).toBeDefined();
  });

  it('enforces integer min/max', () => {
    const r = validate(schema, { ...good, count: 999 });
    expect(r.errors.find((e) => e.path === 'count')?.message).toMatch(/<= 100/);
  });

  it('rejects select values not in options', () => {
    const r = validate(schema, { ...good, variant: 'c' });
    expect(r.errors.find((e) => e.path === 'variant')).toBeDefined();
  });

  it('rejects array shorter than min', () => {
    const r = validate(schema, { ...good, tags: [] });
    expect(r.errors.find((e) => e.path === 'tags')?.message).toMatch(/at least 1/);
  });

  it('reports array item path with brackets', () => {
    const r = validate(schema, { ...good, tags: [42] });
    expect(r.errors.find((e) => e.path === 'tags[0]')).toBeDefined();
  });

  it('rejects non-object root', () => {
    const r = validate(schema, 'string');
    expect(r.ok).toBe(false);
    expect(r.errors[0]?.message).toMatch(/Root must be an object/);
  });
});
