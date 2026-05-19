import { describe, it, expect } from 'vitest';
import {
  applyMapping,
  buildKey,
  buildOldUrls,
  extForFormat,
  flatStem,
  isRaster,
  isSvg,
  rewritesFromMappings,
  type ImageMapping,
} from '../../scripts/lib/migrate.ts';

describe('flatStem', () => {
  it('flattens nested folder + filename into dash-joined slug', () => {
    expect(flatStem('hello-world/cover.jpg')).toBe('hello-world-cover');
    expect(flatStem('deep/nested/folder/file.png')).toBe('deep-nested-folder-file');
  });

  it('slugifies non-ascii segments (diacritics stripped by NFKD)', () => {
    expect(flatStem('Café Photos/Holiday Pic.JPG')).toBe('cafe-photos-holiday-pic');
  });

  it('handles a top-level file (no folder)', () => {
    expect(flatStem('photo.png')).toBe('photo');
  });
});

describe('buildOldUrls', () => {
  it('returns absolute + bare variants', () => {
    expect(buildOldUrls('foo.jpg')).toEqual(['/images/blog/foo.jpg', 'images/blog/foo.jpg']);
  });

  it('respects custom source mount', () => {
    expect(buildOldUrls('hello/cover.jpg', '/static/uploads')).toEqual([
      '/static/uploads/hello/cover.jpg',
      'static/uploads/hello/cover.jpg',
    ]);
  });

});

describe('applyMapping', () => {
  it('replaces all occurrences and counts them', () => {
    const text = 'See ![x](/images/blog/foo.jpg) and again /images/blog/foo.jpg.';
    const r = applyMapping(text, [{ from: '/images/blog/foo.jpg', to: 'https://cdn/blog/foo-abc.webp' }]);
    expect(r.replacements).toBe(2);
    expect(r.text).not.toContain('/images/blog/foo.jpg');
    expect(r.text.match(/https:\/\/cdn\/blog\/foo-abc\.webp/g)?.length).toBe(2);
  });

  it('is a no-op when no `from` matches', () => {
    const r = applyMapping('no match here', [{ from: '/x', to: '/y' }]);
    expect(r.replacements).toBe(0);
    expect(r.text).toBe('no match here');
  });

  it('does not loop forever when `to` contains `from`', () => {
    // 'foo' → 'foobar' must not retrigger on the newly inserted text.
    const r = applyMapping('foo', [{ from: 'foo', to: 'foobar' }]);
    expect(r.text).toBe('foobar');
    expect(r.replacements).toBe(1);
  });
});

describe('rewritesFromMappings', () => {
  it('emits two entries per mapping (slash + no-slash), sorted longest-first', () => {
    const mappings: ImageMapping[] = [
      {
        relPath: 'a.jpg', key: 'blog/a-x.webp', url: 'https://cdn/blog/a-x.webp',
        originalSize: 10, optimizedSize: 5,
        oldUrls: ['/images/blog/a.jpg', 'images/blog/a.jpg'],
      },
      {
        relPath: 'longer-path/file.png', key: 'blog/longer-path-file-y.webp',
        url: 'https://cdn/blog/longer-path-file-y.webp',
        originalSize: 20, optimizedSize: 8,
        oldUrls: ['/images/blog/longer-path/file.png', 'images/blog/longer-path/file.png'],
      },
    ];
    const r = rewritesFromMappings(mappings);
    expect(r.length).toBe(4);
    // Longest first
    expect(r[0]!.from.length).toBeGreaterThanOrEqual(r[1]!.from.length);
    expect(r[1]!.from.length).toBeGreaterThanOrEqual(r[2]!.from.length);
  });
});

describe('buildKey', () => {
  it('builds blog/<stem>-<hash>.<ext>', () => {
    expect(buildKey('hello-world/cover.jpg', 'abc123', 'webp')).toBe('blog/hello-world-cover-abc123.webp');
  });

  it('handles top-level files', () => {
    expect(buildKey('photo.png', 'def456', 'webp')).toBe('blog/photo-def456.webp');
  });

  it('strips leading dot on ext if passed', () => {
    expect(buildKey('a.jpg', 'h', '.webp')).toBe('blog/a-h.webp');
  });
});

describe('extForFormat', () => {
  it('maps jpeg → jpg, others identity', () => {
    expect(extForFormat('jpeg')).toBe('jpg');
    expect(extForFormat('webp')).toBe('webp');
    expect(extForFormat('avif')).toBe('avif');
  });
});

describe('isSvg / isRaster', () => {
  it('detects supported types', () => {
    expect(isSvg('logo.svg')).toBe(true);
    expect(isSvg('logo.SVG')).toBe(true);
    expect(isSvg('a.png')).toBe(false);
    expect(isRaster('a.png')).toBe(true);
    expect(isRaster('a.jpg')).toBe(true);
    expect(isRaster('a.txt')).toBe(false);
  });
});
