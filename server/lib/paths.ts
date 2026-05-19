import { resolve, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir, rename, writeFile, readFile } from 'node:fs/promises';

const SERVER_LIB_DIR = dirname(fileURLToPath(import.meta.url));
const CMS_ROOT = resolve(SERVER_LIB_DIR, '..', '..');
const PARENT_ROOT = resolve(CMS_ROOT, '..');
const CONTENT_ROOT = resolve(PARENT_ROOT, 'src', 'content');

export const ROOTS = {
  cms: CMS_ROOT,
  parent: PARENT_ROOT,
  content: CONTENT_ROOT,
} as const;

/**
 * Resolve a path relative to the cms/ directory and assert it stays inside
 * the parent project's `src/content/` tree. Throws on traversal.
 */
export function resolveContentPath(relPath: string): string {
  if (typeof relPath !== 'string' || relPath.length === 0) {
    throw new Error('resolveContentPath: empty path');
  }
  const abs = resolve(CMS_ROOT, relPath);
  if (abs !== CONTENT_ROOT && !abs.startsWith(CONTENT_ROOT + sep)) {
    throw new Error(`resolveContentPath: path escapes content root: ${relPath}`);
  }
  return abs;
}

/**
 * Read JSON file. Throws if missing or invalid.
 */
export async function readJsonFile<T = unknown>(absPath: string): Promise<T> {
  const raw = await readFile(absPath, 'utf8');
  return JSON.parse(raw) as T;
}

/**
 * Atomic write: write to `<path>.tmp-<rand>` in same dir, then rename.
 * Preserves an existing file on partial write failure.
 */
export async function atomicWriteJson(absPath: string, data: unknown): Promise<void> {
  const dir = dirname(absPath);
  await mkdir(dir, { recursive: true });
  const tmp = `${absPath}.tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const body = JSON.stringify(data, null, 2) + '\n';
  await writeFile(tmp, body, 'utf8');
  await rename(tmp, absPath);
}
