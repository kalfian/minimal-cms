import { Hono } from 'hono';
import { readdir, readFile, writeFile, unlink, rmdir, mkdir, rename, stat } from 'node:fs/promises';
import type { Dirent } from 'node:fs';
import { join, dirname, basename, relative } from 'node:path';
import { resolveContentPath } from '../lib/paths.ts';
import { parsePost, serializePost } from '../lib/markdoc-io.ts';
import { slugify } from '../lib/slug.ts';
import { validate } from '../lib/validate-schema.ts';
import type { SingletonSchema } from '../lib/schema-types.ts';
import { POST_FIELDS } from '../schemas/post.ts';

const BLOG_REL = '../src/content/blog';

/** Synthetic schema reused for validating frontmatter on POST/PUT. */
const POST_FM_SCHEMA: SingletonSchema = {
  kind: 'singleton', name: 'post', label: 'Post',
  path: BLOG_REL, format: 'json', fields: POST_FIELDS,
};

interface PostSummary {
  slug: string;
  title: string;
  description: string;
  publishedAt: string | null;
  updatedAt: string | null;
  draft: boolean;
  filePath: string;
}

async function walkMdoc(dir: string, root: string, out: string[]): Promise<void> {
  let entries: Dirent[];
  try {
    entries = (await readdir(dir, { withFileTypes: true })) as Dirent[];
  } catch (err) {
    const e = err as NodeJS.ErrnoException;
    if (e.code === 'ENOENT') return;
    throw err;
  }
  for (const ent of entries) {
    if (ent.name.startsWith('.')) continue;
    const full = join(dir, ent.name);
    if (ent.isDirectory()) {
      await walkMdoc(full, root, out);
    } else if (ent.isFile() && ent.name.endsWith('.mdoc')) {
      out.push(relative(root, full));
    }
  }
}

/** Derive slug from a path under blog/: `foo.mdoc` → `foo`, `foo/index.mdoc` → `foo`. */
function slugFromRel(rel: string): string {
  if (rel.endsWith('/index.mdoc')) return rel.slice(0, -'/index.mdoc'.length);
  if (rel.endsWith('.mdoc')) return rel.slice(0, -'.mdoc'.length);
  return rel;
}

function asDate(v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return null;
}

async function summarize(blogRoot: string, rel: string): Promise<PostSummary | null> {
  const abs = join(blogRoot, rel);
  let raw: string;
  try { raw = await readFile(abs, 'utf8'); } catch { return null; }
  const { frontmatter } = parsePost(raw);
  return {
    slug: slugFromRel(rel),
    title: typeof frontmatter['title'] === 'string' ? frontmatter['title'] : '(untitled)',
    description: typeof frontmatter['description'] === 'string' ? frontmatter['description'] : '',
    publishedAt: asDate(frontmatter['publishedAt']),
    updatedAt: asDate(frontmatter['updatedAt']),
    draft: frontmatter['draft'] === true,
    filePath: rel,
  };
}

async function resolveSlugFile(blogRoot: string, slug: string): Promise<string | null> {
  const candidates = [join(blogRoot, `${slug}.mdoc`), join(blogRoot, slug, 'index.mdoc')];
  for (const c of candidates) {
    try { await stat(c); return c; } catch { /* not here */ }
  }
  return null;
}

async function fileExists(p: string): Promise<boolean> {
  try { await stat(p); return true; } catch { return false; }
}

async function atomicWriteText(absPath: string, body: string): Promise<void> {
  await mkdir(dirname(absPath), { recursive: true });
  const tmp = `${absPath}.tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await writeFile(tmp, body, 'utf8');
  await rename(tmp, absPath);
}

export function createPostsRouter() {
  const app = new Hono();
  const blogRoot = resolveContentPath(BLOG_REL);

  app.get('/api/posts', async (c) => {
    const draftParam = c.req.query('draft');
    const rels: string[] = [];
    await walkMdoc(blogRoot, blogRoot, rels);
    const summaries = (await Promise.all(rels.map((r) => summarize(blogRoot, r))))
      .filter((s): s is PostSummary => s !== null);
    summaries.sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
    const filtered = draftParam == null
      ? summaries
      : summaries.filter((p) => p.draft === (draftParam === 'true'));
    return c.json({ posts: filtered });
  });

  app.get('/api/posts/:slug', async (c) => {
    const slug = c.req.param('slug');
    const file = await resolveSlugFile(blogRoot, slug);
    if (!file) return c.json({ error: `Post not found: ${slug}` }, 404);
    const raw = await readFile(file, 'utf8');
    const { frontmatter, content } = parsePost(raw);
    return c.json({ slug, frontmatter, content, filePath: relative(blogRoot, file) });
  });

  app.post('/api/posts', async (c) => {
    let body: unknown;
    try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON body' }, 400); }
    const input = body as { frontmatter?: Record<string, unknown>; content?: string; slug?: string };
    const fm = input.frontmatter ?? {};

    const v = validate(POST_FM_SCHEMA, fm);
    if (!v.ok) return c.json({ error: 'Validation failed', errors: v.errors }, 422);

    const baseSlug = (input.slug && input.slug.trim())
      || (typeof fm['title'] === 'string' ? slugify(fm['title']) : '');
    if (!baseSlug || baseSlug === 'file') {
      return c.json({ error: 'Cannot derive slug from title' }, 422);
    }
    let slug = baseSlug;
    let target = join(blogRoot, `${slug}.mdoc`);
    let suffix = 2;
    while (await fileExists(target) || await fileExists(join(blogRoot, slug, 'index.mdoc'))) {
      slug = `${baseSlug}-${suffix++}`;
      target = join(blogRoot, `${slug}.mdoc`);
      if (suffix > 99) return c.json({ error: 'Too many slug collisions' }, 409);
    }
    await atomicWriteText(target, serializePost(fm, input.content ?? ''));
    return c.json({ slug, filePath: relative(blogRoot, target) }, 201);
  });

  app.put('/api/posts/:slug', async (c) => {
    const slug = c.req.param('slug');
    const file = await resolveSlugFile(blogRoot, slug);
    if (!file) return c.json({ error: `Post not found: ${slug}` }, 404);

    let body: unknown;
    try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid JSON body' }, 400); }
    const input = body as { frontmatter?: Record<string, unknown>; content?: string };
    const fm = input.frontmatter ?? {};

    const v = validate(POST_FM_SCHEMA, fm);
    if (!v.ok) return c.json({ error: 'Validation failed', errors: v.errors }, 422);

    await atomicWriteText(file, serializePost(fm, input.content ?? ''));
    return c.json({ slug, filePath: relative(blogRoot, file) });
  });

  app.delete('/api/posts/:slug', async (c) => {
    const slug = c.req.param('slug');
    const file = await resolveSlugFile(blogRoot, slug);
    if (!file) return c.json({ error: `Post not found: ${slug}` }, 404);
    await unlink(file);
    // If post was folder-based (`<slug>/index.mdoc`), try to remove empty folder.
    if (basename(file) === 'index.mdoc') {
      try {
        const folder = dirname(file);
        const remaining = await readdir(folder);
        if (remaining.length === 0) await rmdir(folder).catch(() => {});
      } catch { /* ignore */ }
    }
    return c.json({ ok: true, slug });
  });

  return app;
}
