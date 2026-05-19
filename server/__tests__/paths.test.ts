import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, readFile, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOTS, resolveContentPath, atomicWriteJson, readJsonFile } from '../lib/paths.ts';

describe('resolveContentPath', () => {
  it('allows path under ../src/content/', () => {
    const p = resolveContentPath('../src/content/site/index.json');
    expect(p).toBe(join(ROOTS.content, 'site', 'index.json'));
  });

  it('allows the content root itself', () => {
    const p = resolveContentPath('../src/content');
    expect(p).toBe(ROOTS.content);
  });

  it('rejects traversal outside content root', () => {
    expect(() => resolveContentPath('../../etc/passwd')).toThrow(/escapes content root/);
  });

  it('rejects empty path', () => {
    expect(() => resolveContentPath('')).toThrow();
  });

  it('rejects sibling dir starting with content prefix (e.g. content-sneaky)', () => {
    expect(() => resolveContentPath('../src/content-sneaky/x.json')).toThrow(/escapes content root/);
  });
});

describe('atomicWriteJson + readJsonFile', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cms-paths-test-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('writes pretty JSON with trailing newline', async () => {
    const f = join(dir, 'a.json');
    await atomicWriteJson(f, { a: 1, b: ['x'] });
    const raw = await readFile(f, 'utf8');
    expect(raw.endsWith('\n')).toBe(true);
    expect(raw).toContain('\n  "a": 1');
  });

  it('round-trips via readJsonFile', async () => {
    const f = join(dir, 'b.json');
    const data = { x: 1, nested: { y: [1, 2] } };
    await atomicWriteJson(f, data);
    expect(await readJsonFile(f)).toEqual(data);
  });

  it('creates parent dirs if missing', async () => {
    const f = join(dir, 'nested', 'deeper', 'c.json');
    await atomicWriteJson(f, { ok: true });
    expect(await readJsonFile(f)).toEqual({ ok: true });
  });

  it('overwrites existing file atomically', async () => {
    const f = join(dir, 'd.json');
    await writeFile(f, '{"old":true}\n', 'utf8');
    await atomicWriteJson(f, { fresh: 1 });
    expect(await readJsonFile(f)).toEqual({ fresh: 1 });
  });
});
