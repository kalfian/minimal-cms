import { describe, it, expect } from 'vitest';
import { slugify, splitName, slugifyFilename } from '../lib/slug.ts';

describe('slugify', () => {
  it('lowercases and replaces spaces with hyphens', () => {
    expect(slugify('Hello World')).toBe('hello-world');
  });

  it('collapses underscores, multiple spaces, and non-alnum into single hyphen', () => {
    expect(slugify('foo___bar  baz')).toBe('foo-bar-baz');
  });

  it('trims leading and trailing hyphens', () => {
    expect(slugify('---foo---')).toBe('foo');
  });

  it('returns fallback "file" when result is empty', () => {
    expect(slugify('!!!')).toBe('file');
  });

  it('strips diacritics', () => {
    expect(slugify('café')).toBe('cafe');
  });

  it('handles mixed diacritics and spaces', () => {
    expect(slugify('café 2025')).toBe('cafe-2025');
  });

  it('handles already-clean slug', () => {
    expect(slugify('hello-world')).toBe('hello-world');
  });

  it('handles all numeric input', () => {
    expect(slugify('2025')).toBe('2025');
  });

  it('handles empty string', () => {
    expect(slugify('')).toBe('file');
  });

  it('handles only whitespace', () => {
    expect(slugify('   ')).toBe('file');
  });

  it('handles only symbols', () => {
    expect(slugify('$$$')).toBe('file');
  });

  it('idempotence: slugify(slugify(x)) === slugify(x)', () => {
    const inputs = ['Hello World', 'café', 'foo___bar  baz', '---foo---', 'hello-world', '!!!'];
    for (const x of inputs) {
      expect(slugify(slugify(x))).toBe(slugify(x));
    }
  });
});

describe('splitName', () => {
  it('splits stem and lowercased extension', () => {
    expect(splitName('Holiday Photo!.JPG')).toEqual({ stem: 'Holiday Photo!', ext: 'jpg' });
  });

  it('takes only the last extension (archive.tar.gz)', () => {
    expect(splitName('archive.tar.gz')).toEqual({ stem: 'archive.tar', ext: 'gz' });
  });

  it('returns empty ext for no extension', () => {
    expect(splitName('no-extension')).toEqual({ stem: 'no-extension', ext: '' });
  });

  it('treats dotfiles as having no extension', () => {
    expect(splitName('.hidden')).toEqual({ stem: '.hidden', ext: '' });
  });

  it('returns empty stem and ext for empty string', () => {
    expect(splitName('')).toEqual({ stem: '', ext: '' });
  });

  it('handles filename with only a dot', () => {
    expect(splitName('.')).toEqual({ stem: '.', ext: '' });
  });
});

describe('slugifyFilename', () => {
  it('slugifies stem and lowercases extension', () => {
    expect(slugifyFilename('Holiday Photo!.JPG')).toEqual({ slug: 'holiday-photo', ext: 'jpg' });
  });

  it('strips diacritics from stem', () => {
    expect(slugifyFilename('café 2025.PNG')).toEqual({ slug: 'cafe-2025', ext: 'png' });
  });

  it('uses fallback slug when stem slugifies to empty', () => {
    expect(slugifyFilename('  ___.webp')).toEqual({ slug: 'file', ext: 'webp' });
  });

  it('handles no extension', () => {
    expect(slugifyFilename('My Document')).toEqual({ slug: 'my-document', ext: '' });
  });

  it('handles dotfile', () => {
    expect(slugifyFilename('.hidden')).toEqual({ slug: 'hidden', ext: '' });
  });

  it('handles empty input', () => {
    expect(slugifyFilename('')).toEqual({ slug: 'file', ext: '' });
  });
});
