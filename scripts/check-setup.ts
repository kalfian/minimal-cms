/**
 * minimal-cms — pre-flight setup check.
 *
 * Runs at `npm run dev` start (and on demand via `npm run check`). Verifies
 * everything the CMS expects about its host environment and reports a
 * settable, color-coded summary so the user knows exactly what to configure
 * before the editor opens.
 *
 * Severity model:
 *   - CRITICAL → cannot run. Exits 1.
 *   - WARN     → can run, but feature may be unavailable.
 *   - INFO     → contextual notice, no action required.
 *
 * Flags:
 *   --strict   exit 1 on any WARN
 *   --quiet    only print failures
 *   --json     emit machine-readable summary
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const CMS_ROOT = resolve(SCRIPT_DIR, '..');
const PARENT_ROOT = resolve(CMS_ROOT, '..');
const CONTENT_ROOT = resolve(PARENT_ROOT, 'src', 'content');

// --- arg parsing ---------------------------------------------------------

const args = new Set(process.argv.slice(2));
const STRICT = args.has('--strict');
const QUIET = args.has('--quiet');
const JSON_OUT = args.has('--json');

// --- ANSI helpers (zero-dep) --------------------------------------------

const isTTY = process.stdout.isTTY && !JSON_OUT;
const ansi = {
  dim: (s: string) => (isTTY ? `\x1b[2m${s}\x1b[22m` : s),
  bold: (s: string) => (isTTY ? `\x1b[1m${s}\x1b[22m` : s),
  red: (s: string) => (isTTY ? `\x1b[31m${s}\x1b[39m` : s),
  yellow: (s: string) => (isTTY ? `\x1b[33m${s}\x1b[39m` : s),
  green: (s: string) => (isTTY ? `\x1b[32m${s}\x1b[39m` : s),
  cyan: (s: string) => (isTTY ? `\x1b[36m${s}\x1b[39m` : s),
  gray: (s: string) => (isTTY ? `\x1b[90m${s}\x1b[39m` : s),
};

// --- types ---------------------------------------------------------------

type Severity = 'ok' | 'info' | 'warn' | 'critical';

interface Check {
  id: string;
  label: string;
  severity: Severity;
  message: string;
  fix?: string;
}

const results: Check[] = [];

function record(c: Check): void {
  results.push(c);
}

// --- individual checks ---------------------------------------------------

function checkNodeVersion(): void {
  const required = '22.12.0';
  const current = process.versions.node;
  const [rMaj, rMin] = required.split('.').map(Number);
  const [cMaj, cMin] = current.split('.').map(Number);
  const ok =
    (cMaj ?? 0) > (rMaj ?? 0) ||
    ((cMaj ?? 0) === (rMaj ?? 0) && (cMin ?? 0) >= (rMin ?? 0));
  record({
    id: 'node-version',
    label: 'Node version',
    severity: ok ? 'ok' : 'critical',
    message: ok ? `${current}` : `${current} — need >= ${required}`,
    ...(ok ? {} : { fix: 'Install Node 22.12+ (e.g. `nvm install 22`).' }),
  });
}

function checkEnvFile(): void {
  const envPath = resolve(CMS_ROOT, '.env');
  const examplePath = resolve(CMS_ROOT, '.env.example');
  const envExists = existsSync(envPath);
  const exampleExists = existsSync(examplePath);

  if (envExists) {
    record({ id: 'env-file', label: '.env file', severity: 'ok', message: 'present' });
  } else {
    record({
      id: 'env-file',
      label: '.env file',
      severity: 'warn',
      message: 'not found',
      fix: exampleExists
        ? 'Run `cp .env.example .env` then fill in R2 credentials.'
        : 'Create `.env` with R2 credentials (see README §Configuration).',
    });
  }
}

function readEnvFile(): Record<string, string> {
  const envPath = resolve(CMS_ROOT, '.env');
  if (!existsSync(envPath)) return {};
  const raw = readFileSync(envPath, 'utf8');
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

function checkR2Config(env: Record<string, string>): void {
  const required = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME', 'R2_PUBLIC_URL'];
  const missing = required.filter((k) => !env[k]);

  if (missing.length === 0) {
    record({
      id: 'r2-config',
      label: 'R2 (media uploads)',
      severity: 'ok',
      message: `enabled · bucket ${ansi.cyan(env['R2_BUCKET_NAME'] ?? '?')} · public ${ansi.cyan(env['R2_PUBLIC_URL'] ?? '?')}`,
    });
    return;
  }
  if (missing.length === required.length) {
    record({
      id: 'r2-config',
      label: 'R2 (media uploads)',
      severity: 'warn',
      message: 'disabled — no R2 credentials',
      fix: 'Fill all R2_* vars in .env to enable media uploads. CMS still works without it; uploads will 404.',
    });
    return;
  }
  record({
    id: 'r2-config',
    label: 'R2 (media uploads)',
    severity: 'warn',
    message: `partial — missing ${missing.join(', ')}`,
    fix: 'All five R2_* vars must be set together. Fill the rest in .env.',
  });
}

function checkParentProject(): void {
  const parentPkg = resolve(PARENT_ROOT, 'package.json');
  if (!existsSync(parentPkg)) {
    record({
      id: 'parent-project',
      label: 'Host Astro project',
      severity: 'critical',
      message: `no package.json at ${ansi.gray(PARENT_ROOT)}`,
      fix: 'The CMS expects to live as a subdirectory of an Astro project. See INTEGRATION.md §2.',
    });
    return;
  }
  try {
    const pkg = JSON.parse(readFileSync(parentPkg, 'utf8')) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string>; name?: string };
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const astroVer = deps['astro'] ?? null;
    const hasMarkdoc = '@astrojs/markdoc' in deps;
    const hostName = pkg.name ?? '(unnamed)';
    if (!astroVer) {
      record({
        id: 'parent-project',
        label: 'Host Astro project',
        severity: 'critical',
        message: `${hostName} — astro not in dependencies`,
        fix: 'Install Astro in the host project: `npm install astro@5`.',
      });
      return;
    }
    record({
      id: 'parent-project',
      label: 'Host Astro project',
      severity: 'ok',
      message: `${hostName} · astro ${astroVer}${hasMarkdoc ? ' · markdoc ✓' : ''}`,
    });
    if (!hasMarkdoc) {
      record({
        id: 'parent-markdoc',
        label: 'Markdoc integration',
        severity: 'warn',
        message: 'not installed in host',
        fix: 'Install in host: `npm install @astrojs/markdoc` and register in astro.config. Posts feature requires markdoc.',
      });
    }
  } catch (err) {
    record({
      id: 'parent-project',
      label: 'Host Astro project',
      severity: 'warn',
      message: `package.json unparseable — ${(err as Error).message}`,
    });
  }
}

function checkContentRoot(): void {
  if (!existsSync(CONTENT_ROOT)) {
    record({
      id: 'content-root',
      label: 'Content collections',
      severity: 'critical',
      message: `${ansi.gray(CONTENT_ROOT)} not found`,
      fix: 'Create the content collection directory in the host project. See INTEGRATION.md §1.',
    });
    return;
  }
  record({
    id: 'content-root',
    label: 'Content collections',
    severity: 'ok',
    message: `${ansi.gray(CONTENT_ROOT.replace(PARENT_ROOT + '/', ''))}`,
  });
}

async function checkSchemas(): Promise<void> {
  const indexPath = resolve(CMS_ROOT, 'server/schemas/index.ts');
  if (!existsSync(indexPath)) {
    record({
      id: 'schemas',
      label: 'Schemas',
      severity: 'critical',
      message: 'server/schemas/index.ts missing',
      fix: 'Reinstall or restore from git. The schema registry is core.',
    });
    return;
  }
  try {
    const mod = (await import('../server/schemas/index.ts')) as {
      SINGLETON_SCHEMAS: Record<string, { name: string; path: string; label: string }>;
    };
    const schemas = mod.SINGLETON_SCHEMAS;
    const names = Object.keys(schemas);
    if (names.length === 0) {
      record({
        id: 'schemas',
        label: 'Schemas',
        severity: 'warn',
        message: 'no singleton schemas registered',
        fix: 'Add schemas in server/schemas/ and register them in index.ts. See INTEGRATION.md §3.',
      });
      return;
    }
    record({
      id: 'schemas',
      label: 'Schemas',
      severity: 'ok',
      message: `${names.length} singleton${names.length === 1 ? '' : 's'} registered · ${ansi.gray(names.join(', '))}`,
    });

    // Per-schema path existence
    for (const [key, schema] of Object.entries(schemas)) {
      const abs = resolve(CMS_ROOT, schema.path);
      if (!existsSync(abs)) {
        record({
          id: `schema-${key}`,
          label: `  ↳ ${schema.label}`,
          severity: 'warn',
          message: `target file does not exist yet`,
          fix: `Create ${ansi.gray(schema.path.replace(/^\.\.\//, ''))} in the host project, or save once via the CMS to scaffold it.`,
        });
      }
    }

    // Blog folder check (the only collection currently)
    const blogDir = resolve(CONTENT_ROOT, 'blog');
    if (existsSync(blogDir)) {
      record({
        id: 'blog-collection',
        label: 'Blog collection',
        severity: 'ok',
        message: `${ansi.gray('src/content/blog/')}`,
      });
    } else {
      record({
        id: 'blog-collection',
        label: 'Blog collection',
        severity: 'warn',
        message: 'src/content/blog/ does not exist',
        fix: 'Create the folder in the host project. CMS will write *.mdoc into it on first post save.',
      });
    }
  } catch (err) {
    record({
      id: 'schemas',
      label: 'Schemas',
      severity: 'critical',
      message: `failed to import: ${(err as Error).message}`,
      fix: 'Check for TypeScript errors in server/schemas/*.ts.',
    });
  }
}

function checkVitePort(env: Record<string, string>): void {
  const vitePath = resolve(CMS_ROOT, 'vite.config.ts');
  if (!existsSync(vitePath)) return;
  const raw = readFileSync(vitePath, 'utf8');
  const m = raw.match(/127\.0\.0\.1:(\d{4,5})/);
  const viteProxyPort = m ? parseInt(m[1] ?? '0', 10) : null;
  const apiPort = parseInt(env['CMS_API_PORT'] ?? '5174', 10);
  if (viteProxyPort && viteProxyPort !== apiPort) {
    record({
      id: 'port-mismatch',
      label: 'Vite proxy ↔ API port',
      severity: 'warn',
      message: `proxy expects ${viteProxyPort}, API will bind ${apiPort}`,
      fix: 'Align CMS_API_PORT in .env with the proxy target in vite.config.ts.',
    });
  } else if (viteProxyPort) {
    record({
      id: 'port-mismatch',
      label: 'Vite proxy ↔ API port',
      severity: 'ok',
      message: `${viteProxyPort}`,
    });
  }
}

// --- reporter ------------------------------------------------------------

const symbol: Record<Severity, string> = {
  ok: '✓',
  info: '·',
  warn: '!',
  critical: '✗',
};

const sevColor: Record<Severity, (s: string) => string> = {
  ok: ansi.green,
  info: ansi.cyan,
  warn: ansi.yellow,
  critical: ansi.red,
};

function report(): void {
  if (JSON_OUT) {
    process.stdout.write(JSON.stringify({ results, strict: STRICT }, null, 2) + '\n');
    return;
  }

  const labelWidth = Math.min(28, Math.max(...results.map((r) => r.label.length)) + 2);

  if (!QUIET) {
    process.stdout.write('\n');
    process.stdout.write(`  ${ansi.bold('minimal-cms')} ${ansi.dim('setup check')}\n`);
    process.stdout.write(`  ${ansi.gray('─'.repeat(56))}\n`);
  }

  for (const r of results) {
    if (QUIET && r.severity === 'ok') continue;
    const sym = sevColor[r.severity](symbol[r.severity]);
    const label = r.label.padEnd(labelWidth);
    process.stdout.write(`  ${sym} ${label} ${r.message}\n`);
    if (r.fix && (r.severity === 'critical' || r.severity === 'warn')) {
      process.stdout.write(`    ${ansi.gray('→')} ${ansi.dim(r.fix)}\n`);
    }
  }

  const counts = {
    critical: results.filter((r) => r.severity === 'critical').length,
    warn: results.filter((r) => r.severity === 'warn').length,
    ok: results.filter((r) => r.severity === 'ok').length,
  };

  if (!QUIET) {
    process.stdout.write(`  ${ansi.gray('─'.repeat(56))}\n`);
    const parts: string[] = [];
    if (counts.ok) parts.push(ansi.green(`${counts.ok} ok`));
    if (counts.warn) parts.push(ansi.yellow(`${counts.warn} warning${counts.warn === 1 ? '' : 's'}`));
    if (counts.critical) parts.push(ansi.red(`${counts.critical} critical`));
    process.stdout.write(`  ${parts.join(ansi.gray(' · '))}\n\n`);

    if (counts.critical > 0) {
      process.stdout.write(`  ${ansi.red('✗')} Cannot start. Fix the critical issues above first.\n\n`);
    } else if (counts.warn > 0 && !STRICT) {
      process.stdout.write(`  ${ansi.yellow('!')} Some features may be unavailable. ${ansi.dim('Run `npm run check` after fixes.')}\n\n`);
    } else if (counts.warn === 0 && counts.critical === 0) {
      process.stdout.write(`  ${ansi.green('✓')} All checks passed. Starting dev servers…\n\n`);
    }
  }
}

// --- run -----------------------------------------------------------------

async function main(): Promise<void> {
  checkNodeVersion();
  checkEnvFile();
  const env = readEnvFile();
  checkParentProject();
  checkContentRoot();
  await checkSchemas();
  checkR2Config(env);
  checkVitePort(env);

  report();

  const hasCritical = results.some((r) => r.severity === 'critical');
  const hasWarn = results.some((r) => r.severity === 'warn');
  if (hasCritical) process.exit(1);
  if (STRICT && hasWarn) process.exit(1);
  process.exit(0);
}

void main().catch((err) => {
  process.stderr.write(`\n  ${ansi.red('✗')} Setup check crashed: ${(err as Error).message}\n\n`);
  process.exit(1);
});
