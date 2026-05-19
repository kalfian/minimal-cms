import { Hono } from 'hono';
import { readdir, readFile } from 'node:fs/promises';
import type { Dirent } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOTS } from '../lib/paths.ts';

/**
 * `GET /api/media/usage?url=<public-url>` returns the list of content files
 * (`.mdoc` / `.json`) under `src/content/` that reference the given URL.
 *
 * Used by MediaDetail to warn before deleting a media item that's in use.
 */
export function createMediaUsageRouter() {
  const app = new Hono();

  app.get('/api/media/usage', async (c) => {
    const url = c.req.query('url');
    if (!url) return c.json({ error: 'Missing url query param' }, 400);

    const files: string[] = [];
    await walk(ROOTS.content, ROOTS.content, files);

    const matches: Array<{ file: string; occurrences: number }> = [];
    for (const rel of files) {
      const abs = join(ROOTS.content, rel);
      let text: string;
      try { text = await readFile(abs, 'utf8'); } catch { continue; }
      const occurrences = countOccurrences(text, url);
      if (occurrences > 0) matches.push({ file: rel, occurrences });
    }
    return c.json({ url, matches });
  });

  return app;
}

async function walk(root: string, base: string, out: string[]): Promise<void> {
  let entries: Dirent[];
  try {
    entries = (await readdir(root, { withFileTypes: true })) as Dirent[];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw err;
  }
  for (const ent of entries) {
    if (ent.name.startsWith('.')) continue;
    const full = join(root, ent.name);
    if (ent.isDirectory()) await walk(full, base, out);
    else if (ent.isFile() && (ent.name.endsWith('.mdoc') || ent.name.endsWith('.json'))) {
      out.push(relative(base, full));
    }
  }
}

function countOccurrences(text: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let idx = text.indexOf(needle);
  while (idx !== -1) {
    count++;
    idx = text.indexOf(needle, idx + needle.length);
  }
  return count;
}
