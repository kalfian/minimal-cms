import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createApp } from '../app.ts';

const CONTENT_ROOT = '/Users/kalfian/Developments/www/personal/src/content';

const app = createApp({});

describe('GET /api/media/usage', () => {
  let testDir: string;
  beforeEach(async () => {
    // No leading dot — the walker skips dotted entries by design.
    testDir = join(CONTENT_ROOT, `_test-usage-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
    await mkdir(testDir, { recursive: true });
  });
  afterEach(async () => {
    await rm(testDir, { recursive: true, force: true });
  });

  it('returns 400 when url query param missing', async () => {
    const res = await app.request('/api/media/usage');
    expect(res.status).toBe(400);
  });

  it('returns empty matches when url is not referenced', async () => {
    await writeFile(join(testDir, 'a.json'), JSON.stringify({ x: 1 }));
    const res = await app.request('/api/media/usage?url=https://cdn.example.com/missing.png');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { matches: unknown[] };
    expect(body.matches).toEqual([]);
  });

  it('reports files that reference the URL with occurrence count', async () => {
    const url = 'https://cdn.example.com/hello-abc.webp';
    await writeFile(join(testDir, 'post.mdoc'), `# Hi\n\nSee ![alt](${url}) and again ${url}.\n`);
    await writeFile(join(testDir, 'meta.json'), JSON.stringify({ cover: url, gallery: [url] }));
    await writeFile(join(testDir, 'unrelated.json'), JSON.stringify({ x: 1 }));

    const res = await app.request(`/api/media/usage?url=${encodeURIComponent(url)}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { matches: Array<{ file: string; occurrences: number }> };
    const fileNames = body.matches.map((m) => m.file.split('/').pop());
    expect(fileNames).toContain('post.mdoc');
    expect(fileNames).toContain('meta.json');
    expect(fileNames).not.toContain('unrelated.json');
    const postMatch = body.matches.find((m) => m.file.endsWith('post.mdoc'));
    expect(postMatch?.occurrences).toBe(2);
  });
});
