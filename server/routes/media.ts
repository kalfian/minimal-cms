import { Hono } from 'hono';
import { nanoid } from 'nanoid';
import {
  optimizeImage,
  sanitizeSvg,
  SUPPORTED_RASTER_MIMES,
  type PipelineFormat,
} from '../lib/image-pipeline.ts';
import { slugifyFilename } from '../lib/slug.ts';
import type { R2Client } from '../lib/r2.ts';

const SVG_MIME = 'image/svg+xml';

export interface MediaRouterDeps {
  r2: R2Client;
  imageMaxRawBytes: number;
  imageMaxWidth: number;
  imageFormat: PipelineFormat;
  imageQuality: number;
  keyPrefix?: string;
  generateHash?: () => string;
}

interface UploadResponse {
  key: string;
  url: string;
  size: number;
  originalSize: number;
  width: number;
  height: number;
  format: string;
}

function isSupportedMime(mime: string): boolean {
  return mime === SVG_MIME || (SUPPORTED_RASTER_MIMES as readonly string[]).includes(mime);
}

export function createMediaRouter(deps: MediaRouterDeps): Hono {
  const app = new Hono();
  const prefix = deps.keyPrefix ?? 'blog';
  const hash = deps.generateHash ?? (() => nanoid(6));

  app.post('/api/media', async (c) => {
    let form: FormData;
    try {
      form = await c.req.formData();
    } catch {
      return c.json({ error: 'Invalid multipart body' }, 400);
    }

    const file = form.get('file');
    if (!(file instanceof File)) {
      return c.json({ error: 'Missing file field' }, 400);
    }

    const mime = file.type || 'application/octet-stream';
    if (!isSupportedMime(mime)) {
      return c.json({ error: `Unsupported mime type: ${mime}` }, 415);
    }
    if (file.size > deps.imageMaxRawBytes) {
      return c.json(
        { error: `File too large: ${file.size} > ${deps.imageMaxRawBytes}` },
        413,
      );
    }

    const raw = Buffer.from(await file.arrayBuffer());
    const { slug } = slugifyFilename(file.name || 'file');
    const id = hash();

    let body: Buffer;
    let contentType: string;
    let outExt: string;
    let outFormat: string;
    let width = 0;
    let height = 0;

    if (mime === SVG_MIME) {
      const cleaned = sanitizeSvg(raw.toString('utf8'));
      body = Buffer.from(cleaned, 'utf8');
      contentType = SVG_MIME;
      outExt = 'svg';
      outFormat = 'svg';
    } else {
      try {
        const result = await optimizeImage(raw, {
          maxWidth: deps.imageMaxWidth,
          format: deps.imageFormat,
          quality: deps.imageQuality,
        });
        body = result.buffer;
        contentType = result.mimeType;
        outExt = result.format === 'jpeg' ? 'jpg' : result.format;
        outFormat = result.format;
        width = result.width;
        height = result.height;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return c.json({ error: `Image processing failed: ${message}` }, 400);
      }
    }

    const key = `${prefix}/${slug}-${id}.${outExt}`;

    try {
      await deps.r2.putObject(key, body, contentType);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return c.json({ error: `R2 upload failed: ${message}` }, 502);
    }

    const payload: UploadResponse = {
      key,
      url: deps.r2.keyToUrl(key),
      size: body.byteLength,
      originalSize: raw.byteLength,
      width,
      height,
      format: outFormat,
    };
    return c.json(payload);
  });

  app.get('/api/media', async (c) => {
    const prefixParam = c.req.query('prefix');
    const cursorParam = c.req.query('cursor');
    const limitParam = c.req.query('limit');

    const opts: { prefix?: string; cursor?: string; limit?: number } = {};
    if (prefixParam !== undefined) opts.prefix = prefixParam;
    if (cursorParam !== undefined) opts.cursor = cursorParam;
    if (limitParam !== undefined) {
      const n = parseInt(limitParam, 10);
      if (Number.isFinite(n) && n > 0) opts.limit = n;
    }

    try {
      const result = await deps.r2.listObjects(opts);
      return c.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return c.json({ error: `R2 list failed: ${message}` }, 502);
    }
  });

  app.delete('/api/media/*', async (c) => {
    const pathname = new URL(c.req.url).pathname;
    const raw = pathname.replace(/^\/api\/media\//, '');
    if (raw === '') {
      return c.json({ error: 'Missing key' }, 400);
    }
    const key = decodeURIComponent(raw);
    try {
      await deps.r2.deleteObject(key);
      return c.json({ ok: true, key });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return c.json({ error: `R2 delete failed: ${message}` }, 502);
    }
  });

  return app;
}
