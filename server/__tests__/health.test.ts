import { describe, it, expect } from 'vitest';
import { createApp } from '../app.ts';
import pkg from '../../package.json' with { type: 'json' };

describe('GET /api/health', () => {
  const app = createApp();

  it('returns 200 OK', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
  });

  it('returns JSON content-type', async () => {
    const res = await app.request('/api/health');
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
  });

  it('returns { ok: true, version: <package version> }', async () => {
    const res = await app.request('/api/health');
    const body = (await res.json()) as { ok: unknown; version: unknown };
    expect(body.ok).toBe(true);
    expect(body.version).toBe(pkg.version);
    expect(typeof body.version).toBe('string');
  });
});

describe('unknown route', () => {
  it('returns 404 for unmapped paths', async () => {
    const app = createApp();
    const res = await app.request('/api/does-not-exist');
    expect(res.status).toBe(404);
  });
});
