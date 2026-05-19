import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import sharp from 'sharp';
import { createMediaRouter, type MediaRouterDeps } from '../routes/media.ts';
import type { R2Client, ListResult, R2Object } from '../lib/r2.ts';

function makeFakeR2() {
  const puts: Array<{ key: string; body: Uint8Array; contentType: string }> = [];
  const deletes: string[] = [];
  const listCalls: Array<{ prefix?: string; cursor?: string; limit?: number }> = [];

  const state: {
    putError: Error | null;
    deleteError: Error | null;
    listError: Error | null;
    listResult: ListResult;
  } = {
    putError: null,
    deleteError: null,
    listError: null,
    listResult: { items: [], nextCursor: null },
  };

  const client: R2Client = {
    async putObject(key, body, contentType) {
      if (state.putError) throw state.putError;
      puts.push({ key, body: new Uint8Array(body), contentType });
    },
    async deleteObject(key) {
      if (state.deleteError) throw state.deleteError;
      deletes.push(key);
    },
    async listObjects(opts = {}) {
      if (state.listError) throw state.listError;
      listCalls.push({ ...opts });
      return state.listResult;
    },
    keyToUrl(key) {
      return `https://cdn.example.test/${key
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;
    },
  };

  return { client, puts, deletes, listCalls, state };
}

async function buildJpeg(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 100, b: 50 } },
  })
    .jpeg({ quality: 90 })
    .toBuffer();
}

function buildSvg(body = '<rect width="10" height="10" fill="red"/>'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${body}</svg>`;
}

function mountRouter(overrides: Partial<MediaRouterDeps> = {}) {
  const fake = makeFakeR2();
  const deps: MediaRouterDeps = {
    r2: fake.client,
    imageMaxRawBytes: 5_000_000,
    imageMaxWidth: 1920,
    imageFormat: 'webp',
    imageQuality: 82,
    keyPrefix: 'blog',
    generateHash: () => 'abc123',
    ...overrides,
  };
  const app = new Hono();
  app.route('/', createMediaRouter(deps));
  return { app, fake, deps };
}

describe('POST /api/media — raster upload', () => {
  it('uploads a JPEG and returns optimized result', async () => {
    const { app, fake } = mountRouter();
    const jpeg = await buildJpeg(800, 600);

    const fd = new FormData();
    fd.append('file', new Blob([Uint8Array.from(jpeg)], { type: 'image/jpeg' }), 'Holiday Photo!.JPG');

    const res = await app.request('/api/media', { method: 'POST', body: fd });
    expect(res.status).toBe(200);

    const body = (await res.json()) as Record<string, unknown>;
    expect(body['key']).toBe('blog/holiday-photo-abc123.webp');
    expect(body['url']).toBe('https://cdn.example.test/blog/holiday-photo-abc123.webp');
    expect(body['format']).toBe('webp');
    expect(body['width']).toBe(800);
    expect(body['height']).toBe(600);
    expect(typeof body['size']).toBe('number');
    expect(body['originalSize']).toBe(jpeg.byteLength);

    expect(fake.puts).toHaveLength(1);
    expect(fake.puts[0]!.key).toBe('blog/holiday-photo-abc123.webp');
    expect(fake.puts[0]!.contentType).toBe('image/webp');
    expect(fake.puts[0]!.body.byteLength).toBeGreaterThan(0);
  });

  it('resizes oversized images down to imageMaxWidth', async () => {
    const { app, fake } = mountRouter({ imageMaxWidth: 1024 });
    const jpeg = await buildJpeg(3000, 2000);

    const fd = new FormData();
    fd.append('file', new Blob([Uint8Array.from(jpeg)], { type: 'image/jpeg' }), 'huge.jpg');

    const res = await app.request('/api/media', { method: 'POST', body: fd });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { width: number; height: number };
    expect(body.width).toBe(1024);
    expect(body.height).toBe(Math.round(2000 * (1024 / 3000)));
    expect(fake.puts).toHaveLength(1);
  });
});

describe('POST /api/media — SVG passthrough', () => {
  it('uploads a sanitized SVG with image/svg+xml content type', async () => {
    const { app, fake } = mountRouter();
    const svg = buildSvg('<rect/><script>alert(1)</script><g onclick="x()"></g>');
    const fd = new FormData();
    fd.append('file', new Blob([svg], { type: 'image/svg+xml' }), 'Icon Logo.SVG');

    const res = await app.request('/api/media', { method: 'POST', body: fd });
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;

    expect(body['key']).toBe('blog/icon-logo-abc123.svg');
    expect(body['format']).toBe('svg');
    expect(body['width']).toBe(0);
    expect(body['height']).toBe(0);
    expect(body['originalSize']).toBe(new TextEncoder().encode(svg).byteLength);

    expect(fake.puts).toHaveLength(1);
    expect(fake.puts[0]!.contentType).toBe('image/svg+xml');
    const sanitized = new TextDecoder().decode(fake.puts[0]!.body);
    expect(sanitized).not.toContain('<script');
    expect(sanitized).not.toContain('onclick');
    expect(sanitized).toContain('<rect');
  });
});

describe('POST /api/media — validation', () => {
  it('returns 400 when no file is present', async () => {
    const { app } = mountRouter();
    const fd = new FormData();
    const res = await app.request('/api/media', { method: 'POST', body: fd });
    expect(res.status).toBe(400);
  });

  it('returns 415 for unsupported mime types', async () => {
    const { app } = mountRouter();
    const fd = new FormData();
    fd.append('file', new Blob(['hello'], { type: 'text/plain' }), 'note.txt');
    const res = await app.request('/api/media', { method: 'POST', body: fd });
    expect(res.status).toBe(415);
  });

  it('returns 413 when the raw file exceeds imageMaxRawBytes', async () => {
    const { app } = mountRouter({ imageMaxRawBytes: 1024 });
    const jpeg = await buildJpeg(2000, 2000);
    expect(jpeg.byteLength).toBeGreaterThan(1024);
    const fd = new FormData();
    fd.append('file', new Blob([Uint8Array.from(jpeg)], { type: 'image/jpeg' }), 'big.jpg');
    const res = await app.request('/api/media', { method: 'POST', body: fd });
    expect(res.status).toBe(413);
  });

  it('returns 502 when R2 putObject fails', async () => {
    const { app, fake } = mountRouter();
    fake.state.putError = new Error('R2 putObject failed: 500 boom');
    const jpeg = await buildJpeg(400, 400);
    const fd = new FormData();
    fd.append('file', new Blob([Uint8Array.from(jpeg)], { type: 'image/jpeg' }), 'x.jpg');
    const res = await app.request('/api/media', { method: 'POST', body: fd });
    expect(res.status).toBe(502);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain('R2');
  });
});

describe('GET /api/media — list', () => {
  it('forwards prefix, cursor and limit to r2.listObjects', async () => {
    const { app, fake } = mountRouter();
    fake.state.listResult = {
      items: [
        {
          key: 'blog/foo-abc123.webp',
          size: 1234,
          lastModified: '2026-05-18T10:00:00.000Z',
          url: 'https://cdn.example.test/blog/foo-abc123.webp',
        } satisfies R2Object,
      ],
      nextCursor: 'tok',
    };

    const res = await app.request(
      '/api/media?prefix=blog/&cursor=opaque&limit=25',
      { method: 'GET' },
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as ListResult;
    expect(body.items).toHaveLength(1);
    expect(body.nextCursor).toBe('tok');

    expect(fake.listCalls).toHaveLength(1);
    expect(fake.listCalls[0]).toEqual({ prefix: 'blog/', cursor: 'opaque', limit: 25 });
  });

  it('returns 502 when listObjects throws', async () => {
    const { app, fake } = mountRouter();
    fake.state.listError = new Error('boom');
    const res = await app.request('/api/media', { method: 'GET' });
    expect(res.status).toBe(502);
  });
});

describe('DELETE /api/media/:key', () => {
  let helper: ReturnType<typeof mountRouter>;
  beforeEach(() => {
    helper = mountRouter();
  });

  it('decodes a URL-encoded key and forwards it to r2.deleteObject', async () => {
    const res = await helper.app.request(
      '/api/media/blog%2Ffoo-abc123.webp',
      { method: 'DELETE' },
    );
    expect(res.status).toBe(200);
    expect(helper.fake.deletes).toEqual(['blog/foo-abc123.webp']);
  });

  it('returns 502 when deleteObject throws', async () => {
    helper.fake.state.deleteError = new Error('boom');
    const res = await helper.app.request(
      '/api/media/blog%2Ffoo.webp',
      { method: 'DELETE' },
    );
    expect(res.status).toBe(502);
  });

  it('returns 400 when key is empty', async () => {
    const res = await helper.app.request('/api/media/', { method: 'DELETE' });
    expect(res.status).toBe(400);
  });
});
