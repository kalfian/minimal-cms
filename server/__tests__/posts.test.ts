import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, readFile, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app.ts';

const BLOG_ABS = '/Users/kalfian/Developments/www/personal/src/content/blog';

/**
 * These tests write into the *real* blog folder under a unique slug, so they
 * coexist with the actual post(s) and clean up after themselves. We can't
 * easily redirect the route to a tmp dir because BLOG_REL is resolved against
 * the parent content root via `resolveContentPath()`.
 */
async function withCleanSlug(work: (slug: string) => Promise<void>): Promise<void> {
  const slug = `test-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    await work(slug);
  } finally {
    await rm(join(BLOG_ABS, `${slug}.mdoc`), { force: true });
    await rm(join(BLOG_ABS, slug), { force: true, recursive: true });
  }
}

const app = createApp({ posts: true });

const goodFm = {
  title: 'Phase 4 Smoke Test',
  description: 'A throwaway post used by the integration test suite.',
  publishedAt: '2026-05-19',
  tags: ['test'],
  draft: true,
};

describe('POST /api/posts', () => {
  it('creates a new post and derives slug from title', async () => {
    await withCleanSlug(async () => {
      const res = await app.request('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ frontmatter: goodFm, content: '# Hello\n' }),
      });
      expect(res.status).toBe(201);
      const body = (await res.json()) as { slug: string; filePath: string };
      expect(body.slug).toBe('phase-4-smoke-test');
      const raw = await readFile(join(BLOG_ABS, body.filePath), 'utf8');
      expect(raw).toContain('title: Phase 4 Smoke Test');
      expect(raw).toContain('# Hello');
      // Cleanup keyed off the derived slug:
      await rm(join(BLOG_ABS, body.filePath), { force: true });
    });
  });

  it('returns 422 on invalid frontmatter', async () => {
    const res = await app.request('/api/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ frontmatter: { title: '' }, content: '' }),
    });
    expect(res.status).toBe(422);
  });
});

describe('GET / PUT / DELETE /api/posts/:slug', () => {
  it('round-trips create → get → update → delete', async () => {
    const slug = `roundtrip-${Date.now().toString(36)}`;
    try {
      // Create directly (faster than POST with derived slug)
      const create = await app.request('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, frontmatter: { ...goodFm, title: slug }, content: '# Initial\n' }),
      });
      expect(create.status).toBe(201);

      // Get
      const got = await app.request(`/api/posts/${slug}`);
      expect(got.status).toBe(200);
      const gotBody = (await got.json()) as { content: string };
      expect(gotBody.content).toContain('Initial');

      // Update
      const upd = await app.request(`/api/posts/${slug}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ frontmatter: { ...goodFm, title: slug }, content: '# Updated\n' }),
      });
      expect(upd.status).toBe(200);
      const got2 = await app.request(`/api/posts/${slug}`);
      const got2Body = (await got2.json()) as { content: string };
      expect(got2Body.content).toContain('Updated');

      // Delete
      const del = await app.request(`/api/posts/${slug}`, { method: 'DELETE' });
      expect(del.status).toBe(200);
      const after = await app.request(`/api/posts/${slug}`);
      expect(after.status).toBe(404);
    } finally {
      await rm(join(BLOG_ABS, `${slug}.mdoc`), { force: true });
    }
  });

  it('returns 404 for missing slug', async () => {
    const res = await app.request('/api/posts/definitely-not-a-real-slug-xyz');
    expect(res.status).toBe(404);
  });
});

describe('GET /api/posts (list)', () => {
  it('lists existing posts sorted by publishedAt desc', async () => {
    const res = await app.request('/api/posts');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { posts: Array<{ slug: string; publishedAt: string | null }> };
    expect(Array.isArray(body.posts)).toBe(true);
    for (let i = 1; i < body.posts.length; i++) {
      const a = body.posts[i - 1]?.publishedAt ?? '';
      const b = body.posts[i]?.publishedAt ?? '';
      expect(a >= b).toBe(true);
    }
  });
});
