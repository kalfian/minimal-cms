import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SingletonSchema } from '../lib/schema-types.ts';
import { createApp } from '../app.ts';

/**
 * Build an isolated schema that points at a tmp file *inside* the real
 * content root. We use a unique nested folder we create just for the test,
 * because resolveContentPath() locks paths to `../src/content/`.
 */
async function setup() {
  const root = '/Users/kalfian/Developments/www/personal/src/content';
  const folder = join(root, `.test-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  await mkdir(folder, { recursive: true });
  const filePath = join(folder, 'index.json');
  await writeFile(filePath, JSON.stringify({ name: 'Initial', count: 1 }, null, 2) + '\n', 'utf8');
  const schemaPath = `../src/content/${folder.slice(root.length + 1)}/index.json`;

  const schema: SingletonSchema = {
    kind: 'singleton',
    name: 'tmp',
    label: 'Tmp',
    path: schemaPath,
    format: 'json',
    fields: {
      name: { kind: 'text', label: 'Name', validation: { min: 2 } },
      count: { kind: 'integer', label: 'Count' },
    },
  };
  const app = createApp({ schemas: { tmp: schema } });
  return { app, folder, filePath };
}

describe('GET /api/singletons/:name', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => { ctx = await setup(); });
  afterEach(async () => { await rm(ctx.folder, { recursive: true, force: true }); });

  it('returns the parsed file', async () => {
    const res = await ctx.app.request('/api/singletons/tmp');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { name: string; data: unknown };
    expect(body.data).toEqual({ name: 'Initial', count: 1 });
  });

  it('returns 404 for unknown singleton', async () => {
    const res = await ctx.app.request('/api/singletons/nope');
    expect(res.status).toBe(404);
  });
});

describe('PUT /api/singletons/:name', () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => { ctx = await setup(); });
  afterEach(async () => { await rm(ctx.folder, { recursive: true, force: true }); });

  it('writes valid JSON to disk', async () => {
    const next = { name: 'Updated', count: 42 };
    const res = await ctx.app.request('/api/singletons/tmp', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
    expect(res.status).toBe(200);
    const onDisk = JSON.parse(await readFile(ctx.filePath, 'utf8'));
    expect(onDisk).toEqual(next);
  });

  it('returns 422 with validation errors on invalid body', async () => {
    const res = await ctx.app.request('/api/singletons/tmp', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'x', count: 'oops' }),
    });
    expect(res.status).toBe(422);
    const body = (await res.json()) as { errors: Array<{ path: string }> };
    const paths = body.errors.map((e) => e.path);
    expect(paths).toContain('name');
    expect(paths).toContain('count');
  });

  it('returns 400 on non-JSON body', async () => {
    const res = await ctx.app.request('/api/singletons/tmp', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: 'not json',
    });
    expect(res.status).toBe(400);
  });

  it('returns 404 for unknown singleton', async () => {
    const res = await ctx.app.request('/api/singletons/nope', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(404);
  });
});
