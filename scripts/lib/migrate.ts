import { dirname, extname, basename, join, relative, sep } from 'node:path';
import { slugify } from '../../server/lib/slug.ts';

/**
 * Pure-function library backing the `migrate-images` CLI. Kept side-effect-free
 * so the rewrite + key-generation logic can be unit-tested without touching
 * the filesystem or R2.
 */

export interface ImageMapping {
  /** Path relative to the source root (e.g. `public/images/blog`). */
  relPath: string;
  /** R2 key after flattening + slugify + nanoid suffix. */
  key: string;
  /** Public URL (R2_PUBLIC_URL + '/' + key). */
  url: string;
  /** Original byte length on disk. */
  originalSize: number;
  /** Optimized byte length (== originalSize for SVG passthrough). */
  optimizedSize: number;
  /** Old URLs that should be rewritten when this mapping is applied. */
  oldUrls: string[];
}

/**
 * Convert a relative source path like `hello-world/cover.jpg` into a flat
 * R2 key fragment `hello-world-cover`. Multiple path segments collapse to
 * dashes; filename stem is slugified.
 */
export function flatStem(relPath: string): string {
  const noExt = relPath.replace(extname(relPath), '');
  const parts = noExt.split(/[\\/]/).filter(Boolean);
  return parts.map((p) => slugify(p)).filter(Boolean).join('-');
}

/**
 * Build the candidate old URLs that should be rewritten when this image
 * gets a new R2 home. Covers the common shapes found in markdoc/JSON:
 * - leading-slash absolute path (`/images/blog/<rel>`)
 * - bare relative (`images/blog/<rel>`)
 * - protocol-relative variants are NOT generated — we don't want to
 *   accidentally match an unrelated CDN.
 *
 * `sourceMount` is the web path where the file used to live (e.g. `/images/blog`).
 */
export function buildOldUrls(relPath: string, sourceMount = '/images/blog'): string[] {
  const cleaned = relPath.split(sep).join('/');
  const mountWithSlash = sourceMount.endsWith('/') ? sourceMount : `${sourceMount}/`;
  const mountNoSlash = mountWithSlash.slice(1);
  return [
    `${mountWithSlash}${cleaned}`,
    `${mountNoSlash}${cleaned}`,
  ];
}

/**
 * Apply a list of `oldUrl → newUrl` substitutions to a text blob. Returns
 * the rewritten text plus the number of replacements that fired. Uses
 * literal string replace (not regex) — paths can contain regex-special chars.
 */
export function applyMapping(
  text: string,
  rewrites: Array<{ from: string; to: string }>,
): { text: string; replacements: number } {
  let out = text;
  let count = 0;
  for (const { from, to } of rewrites) {
    if (!from) continue;
    let idx = out.indexOf(from);
    while (idx !== -1) {
      out = out.slice(0, idx) + to + out.slice(idx + from.length);
      count++;
      idx = out.indexOf(from, idx + to.length);
    }
  }
  return { text: out, replacements: count };
}

/**
 * Flatten a mapping list into the substitution pairs used by `applyMapping`.
 * Each mapping contributes 2 candidate `from`s (with/without leading slash).
 */
export function rewritesFromMappings(mappings: ImageMapping[]): Array<{ from: string; to: string }> {
  const out: Array<{ from: string; to: string }> = [];
  for (const m of mappings) {
    for (const from of m.oldUrls) {
      out.push({ from, to: m.url });
    }
  }
  // Sort by from-length DESC so longer paths get rewritten before shorter prefixes.
  out.sort((a, b) => b.from.length - a.from.length);
  return out;
}

/**
 * Build a key like `hello-world-cover-a1b2c3.webp` from the source path,
 * a 6-char nanoid suffix, and a target extension.
 */
export function buildKey(relPath: string, hash: string, ext: string, prefix = 'blog'): string {
  const stem = flatStem(relPath) || slugify(basename(relPath, extname(relPath))) || 'file';
  const cleanExt = ext.startsWith('.') ? ext.slice(1) : ext;
  return `${prefix}/${stem}-${hash}.${cleanExt}`;
}

/**
 * Convenience: combines a content root and a `relPath` to get the absolute
 * path. Exposed mostly so tests can stub `join` consistently.
 */
export function absSourcePath(sourceRoot: string, relPath: string): string {
  return join(sourceRoot, relPath);
}

/**
 * Determine the parent-relative content-file path so we report nice paths
 * in the migration summary regardless of cwd.
 */
export function relContentPath(contentRoot: string, absPath: string): string {
  return relative(contentRoot, absPath);
}

/** Mime → file ext used by the optimized output. Mirrors image-pipeline. */
export function extForFormat(format: string): string {
  if (format === 'jpeg') return 'jpg';
  return format;
}

/** True if the file extension is an SVG (handled via passthrough). */
export function isSvg(relPath: string): boolean {
  return extname(relPath).toLowerCase() === '.svg';
}

/** True if the file extension is a supported raster image. */
export function isRaster(relPath: string): boolean {
  const ext = extname(relPath).toLowerCase();
  return ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif'].includes(ext);
}

export interface MigrationSummary {
  filesScanned: number;
  filesUploaded: number;
  filesSkipped: number;
  contentFilesScanned: number;
  contentFilesRewritten: number;
  bytesBefore: number;
  bytesAfter: number;
  totalReplacements: number;
}

export function emptySummary(): MigrationSummary {
  return {
    filesScanned: 0,
    filesUploaded: 0,
    filesSkipped: 0,
    contentFilesScanned: 0,
    contentFilesRewritten: 0,
    bytesBefore: 0,
    bytesAfter: 0,
    totalReplacements: 0,
  };
}

/** Format byte count for human-readable summary output. */
export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

/** Helpful when dirname() returns '.' (cwd-relative paths). */
export function isRootPath(p: string): boolean {
  return p === '.' || p === '' || p === '/';
}

/** Re-export the imported dirname so the CLI doesn't reach into node:path itself. */
export { dirname };
