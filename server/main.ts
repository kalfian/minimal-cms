import { serve } from '@hono/node-server';
import { createApp, type AppDeps } from './app.ts';
import { createR2Client, loadR2ConfigFromEnv } from './lib/r2.ts';
import type { PipelineFormat } from './lib/image-pipeline.ts';
import { SINGLETON_SCHEMAS } from './schemas/index.ts';

const HOST = '127.0.0.1';
const PORT = Number(process.env['CMS_API_PORT'] ?? 5174);

function parseFormat(v: string | undefined): PipelineFormat {
  if (v === 'avif' || v === 'keep') return v;
  return 'webp';
}

function buildDeps(): AppDeps {
  const deps: AppDeps = { schemas: SINGLETON_SCHEMAS, posts: true };
  try {
    const r2 = createR2Client(loadR2ConfigFromEnv());
    deps.media = {
      r2,
      imageMaxRawBytes: Number(process.env['CMS_IMAGE_MAX_RAW_BYTES'] ?? 20_971_520),
      imageMaxWidth: Number(process.env['CMS_IMAGE_MAX_WIDTH'] ?? 1920),
      imageFormat: parseFormat(process.env['CMS_IMAGE_FORMAT']),
      imageQuality: Number(process.env['CMS_IMAGE_QUALITY'] ?? 82),
      keyPrefix: 'blog',
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[cms-api] R2 disabled — ${message}`);
  }
  return deps;
}

serve({ fetch: createApp(buildDeps()).fetch, hostname: HOST, port: PORT }, (info) => {
  console.log(`[cms-api] listening on ${HOST}:${info.port}`);
});
