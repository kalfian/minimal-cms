import { describe, it, expect } from 'vitest';
import { parsePost, serializePost } from '../lib/markdoc-io.ts';

describe('parsePost', () => {
  it('parses YAML frontmatter + body', () => {
    const raw = `---\ntitle: Hello\ndraft: false\ntags:\n  - a\n  - b\n---\n\n# Body\n\nText.\n`;
    const r = parsePost(raw);
    expect(r.frontmatter).toEqual({ title: 'Hello', draft: false, tags: ['a', 'b'] });
    expect(r.content).toBe('# Body\n\nText.\n');
  });

  it('returns whole input as content when no frontmatter', () => {
    const raw = 'just body\n';
    const r = parsePost(raw);
    expect(r.frontmatter).toEqual({});
    expect(r.content).toBe(raw);
  });

  it('handles empty body', () => {
    const raw = `---\ntitle: X\n---\n`;
    const r = parsePost(raw);
    expect(r.frontmatter).toEqual({ title: 'X' });
    expect(r.content).toBe('');
  });
});

describe('serializePost', () => {
  it('emits `---\\nYAML\\n---\\n\\nbody` shape', () => {
    const out = serializePost({ title: 'Hello', draft: false }, '# Body\n');
    expect(out.startsWith('---\n')).toBe(true);
    expect(out).toContain('title: Hello');
    expect(out).toContain('draft: false');
    expect(out).toMatch(/\n---\n\n# Body\n$/);
  });

  it('round-trips through parse', () => {
    const fm = { title: 'Round', publishedAt: '2026-05-19', tags: ['x', 'y'], draft: false };
    const body = '# Heading\n\nPara.\n';
    const parsed = parsePost(serializePost(fm, body));
    expect(parsed.frontmatter).toEqual(fm);
    expect(parsed.content).toBe(body);
  });

  it('ensures trailing newline on body', () => {
    const out = serializePost({ title: 'X' }, 'no newline');
    expect(out.endsWith('\n')).toBe(true);
  });
});
