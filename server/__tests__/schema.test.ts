import { describe, it, expect } from 'vitest';
import { createApp } from '../app.ts';
import { SINGLETON_SCHEMAS } from '../schemas/index.ts';

const app = createApp({ schemas: SINGLETON_SCHEMAS });

describe('GET /api/schemas', () => {
  it('returns the list of available singletons', async () => {
    const res = await app.request('/api/schemas');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { schemas: Array<{ name: string; label: string; kind: string }> };
    const names = body.schemas.map((s) => s.name).sort();
    expect(names).toEqual(['about', 'contact', 'home', 'site', 'work']);
    expect(body.schemas.every((s) => s.kind === 'singleton')).toBe(true);
  });
});

describe('GET /api/schema/:name', () => {
  it('returns the schema for a known singleton', async () => {
    const res = await app.request('/api/schema/site');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { name: string; fields: Record<string, unknown> };
    expect(body.name).toBe('site');
    expect(body.fields).toHaveProperty('name');
    expect(body.fields).toHaveProperty('author');
    expect(body.fields).toHaveProperty('nav');
  });

  it('returns 404 for an unknown name', async () => {
    const res = await app.request('/api/schema/nope');
    expect(res.status).toBe(404);
  });
});

describe('routes disabled when schemas omitted', () => {
  it('returns 404 on /api/schemas without schemas dep', async () => {
    const bare = createApp({});
    const res = await bare.request('/api/schemas');
    expect(res.status).toBe(404);
  });
});
