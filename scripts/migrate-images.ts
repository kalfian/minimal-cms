#!/usr/bin/env node
/**
 * One-shot migration: upload `public/images/blog/**` to R2 and rewrite
 * references in `src/content/**.{mdoc,json}`.
 *
 * Usage:
 *   npm run migrate:images           # actually upload + rewrite
 *   npm run migrate:images -- --dry  # report only, no I/O side-effects
 *
 * Env: standard R2_* vars (loaded via --env-file=.env in the npm script).
 * Skips uploads gracefully in dry-run mode.
 */

import { readFile, readdir, writeFile, stat, rename } from 'node:fs/promises';
import type { Dirent } from 'node:fs';
import { join, dirname, relative, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nanoid } from 'nanoid';
import { ROOTS } from '../server/lib/paths.ts';
import { createR2Client, loadR2ConfigFromEnv, buildPublicUrl } from '../server/lib/r2.ts';
import { optimizeImage, sanitizeSvg } from '../server/lib/image-pipeline.ts';
import {
  applyMapping,
  buildKey,
  buildOldUrls,
  emptySummary,
  extForFormat,
  fmtBytes,
  isRaster,
  isSvg,
  rewritesFromMappings,
  type ImageMapping,
  type MigrationSummary,
} from './lib/migrate.ts';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const SOURCE_ROOT = resolve(SCRIPT_DIR, '..', '..', 'public', 'images', 'blog');
const SOURCE_MOUNT = '/images/blog';
const CONTENT_ROOT = ROOTS.content;

const DRY = process.argv.includes('--dry') || process.argv.includes('--dry-run');

async function walkFiles(root: string, base = root, out: string[] = []): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = (await readdir(root, { withFileTypes: true })) as Dirent[];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return out;
    throw err;
  }
  for (const ent of entries) {
    if (ent.name.startsWith('.')) continue;
    const full = join(root, ent.name);
    if (ent.isDirectory()) await walkFiles(full, base, out);
    else if (ent.isFile()) out.push(relative(base, full));
  }
  return out;
}

async function walkContent(root: string, base = root, out: string[] = []): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = (await readdir(root, { withFileTypes: true })) as Dirent[];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return out;
    throw err;
  }
  for (const ent of entries) {
    if (ent.name.startsWith('.')) continue;
    const full = join(root, ent.name);
    if (ent.isDirectory()) await walkContent(full, base, out);
    else if (ent.isFile() && (full.endsWith('.mdoc') || full.endsWith('.json'))) {
      out.push(relative(base, full));
    }
  }
  return out;
}

async function atomicWriteText(absPath: string, body: string): Promise<void> {
  const tmp = `${absPath}.tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await writeFile(tmp, body, 'utf8');
  await rename(tmp, absPath);
}

interface Plan {
  uploads: Array<{
    relPath: string;
    absPath: string;
    originalSize: number;
    mapping: ImageMapping;
    optimizedBuffer: Buffer;
    mimeType: string;
  }>;
  skipped: Array<{ relPath: string; reason: string }>;
}

async function buildPlan(): Promise<Plan> {
  const files = await walkFiles(SOURCE_ROOT);
  const uploads: Plan['uploads'] = [];
  const skipped: Plan['skipped'] = [];

  for (const relPath of files) {
    const absPath = join(SOURCE_ROOT, relPath);
    const ext = extname(relPath).toLowerCase();

    if (!isRaster(relPath) && !isSvg(relPath)) {
      skipped.push({ relPath, reason: `Unsupported extension: ${ext}` });
      continue;
    }

    const raw = await readFile(absPath);
    const originalSize = raw.byteLength;
    const hash = nanoid(6);

    if (isSvg(relPath)) {
      const text = raw.toString('utf8');
      const sanitized = sanitizeSvg(text);
      const buf = Buffer.from(sanitized, 'utf8');
      const key = buildKey(relPath, hash, 'svg');
      const publicBase = process.env['R2_PUBLIC_URL'] ?? 'https://cdn.kalfian.com';
      const url = buildPublicUrl(publicBase, key);
      uploads.push({
        relPath, absPath, originalSize,
        mapping: {
          relPath, key, url, originalSize, optimizedSize: buf.byteLength,
          oldUrls: buildOldUrls(relPath, SOURCE_MOUNT),
        },
        optimizedBuffer: buf,
        mimeType: 'image/svg+xml',
      });
      continue;
    }

    try {
      const result = await optimizeImage(raw, {
        maxWidth: Number(process.env['CMS_IMAGE_MAX_WIDTH'] ?? 1920),
        quality: Number(process.env['CMS_IMAGE_QUALITY'] ?? 82),
      });
      const outExt = extForFormat(result.format);
      const key = buildKey(relPath, hash, outExt);
      const publicBase = process.env['R2_PUBLIC_URL'] ?? 'https://cdn.kalfian.com';
      const url = buildPublicUrl(publicBase, key);
      uploads.push({
        relPath, absPath, originalSize,
        mapping: {
          relPath, key, url, originalSize, optimizedSize: result.size,
          oldUrls: buildOldUrls(relPath, SOURCE_MOUNT),
        },
        optimizedBuffer: result.buffer,
        mimeType: result.mimeType,
      });
    } catch (err) {
      skipped.push({ relPath, reason: `Pipeline error: ${(err as Error).message}` });
    }
  }

  return { uploads, skipped };
}

async function executePlan(plan: Plan, summary: MigrationSummary): Promise<ImageMapping[]> {
  if (plan.uploads.length === 0) return [];
  if (DRY) {
    return plan.uploads.map((u) => u.mapping);
  }

  // Late-load R2 client to avoid the env-var requirement during dry-run.
  const r2 = createR2Client(loadR2ConfigFromEnv());

  for (const u of plan.uploads) {
    await r2.putObject(u.mapping.key, u.optimizedBuffer, u.mimeType);
    summary.filesUploaded += 1;
    summary.bytesBefore += u.originalSize;
    summary.bytesAfter += u.mapping.optimizedSize;
  }
  return plan.uploads.map((u) => u.mapping);
}

async function rewriteContent(mappings: ImageMapping[], summary: MigrationSummary): Promise<void> {
  if (mappings.length === 0) return;
  const rewrites = rewritesFromMappings(mappings);
  const files = await walkContent(CONTENT_ROOT);
  for (const rel of files) {
    const abs = join(CONTENT_ROOT, rel);
    const raw = await readFile(abs, 'utf8');
    const { text, replacements } = applyMapping(raw, rewrites);
    summary.contentFilesScanned += 1;
    summary.totalReplacements += replacements;
    if (replacements > 0) {
      summary.contentFilesRewritten += 1;
      if (!DRY) await atomicWriteText(abs, text);
    }
  }
}

function printSummary(summary: MigrationSummary, mappings: ImageMapping[], plan: Plan): void {
  console.log('');
  console.log(`${DRY ? '🔎 DRY-RUN' : '✅ Migration complete'}`);
  console.log('─'.repeat(48));
  console.log(`Source root:    ${SOURCE_ROOT}`);
  console.log(`Files scanned:  ${summary.filesScanned}`);
  console.log(`Files uploaded: ${summary.filesUploaded}${DRY ? ' (would upload)' : ''}`);
  console.log(`Files skipped:  ${summary.filesSkipped}`);
  if (plan.skipped.length > 0) {
    for (const s of plan.skipped) console.log(`  · skip ${s.relPath}: ${s.reason}`);
  }
  console.log(`Content scanned:   ${summary.contentFilesScanned} files`);
  console.log(`Content rewritten: ${summary.contentFilesRewritten} files (${summary.totalReplacements} replacements)`);
  console.log(`Bytes before:   ${fmtBytes(summary.bytesBefore)}`);
  console.log(`Bytes after:    ${fmtBytes(summary.bytesAfter)}`);
  if (summary.bytesBefore > 0) {
    const ratio = (summary.bytesAfter / summary.bytesBefore) * 100;
    console.log(`Reduction:      ${(100 - ratio).toFixed(1)}% (kept ${ratio.toFixed(1)}%)`);
  }
  if (mappings.length > 0) {
    console.log('');
    console.log('Mappings:');
    for (const m of mappings) {
      const arrow = DRY ? '→ (would write)' : '→';
      console.log(`  ${SOURCE_MOUNT}/${m.relPath} ${arrow} ${m.url}`);
    }
  }
}

async function main(): Promise<void> {
  const sourceExists = await stat(SOURCE_ROOT).then(() => true).catch(() => false);
  if (!sourceExists) {
    console.log(`Source directory does not exist: ${SOURCE_ROOT}`);
    console.log('Nothing to migrate.');
    return;
  }

  const summary = emptySummary();
  const plan = await buildPlan();
  summary.filesScanned = plan.uploads.length + plan.skipped.length;
  summary.filesSkipped = plan.skipped.length;

  if (plan.uploads.length === 0) {
    printSummary(summary, [], plan);
    console.log('');
    console.log('No raster/SVG files found under source root. Migration is a no-op.');
    return;
  }

  const mappings = await executePlan(plan, summary);

  // Even in dry-run we report what *would* be uploaded.
  if (DRY) {
    summary.filesUploaded = mappings.length;
    for (const u of plan.uploads) {
      summary.bytesBefore += u.originalSize;
      summary.bytesAfter += u.mapping.optimizedSize;
    }
  }

  await rewriteContent(mappings, summary);
  printSummary(summary, mappings, plan);
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exitCode = 1;
});
