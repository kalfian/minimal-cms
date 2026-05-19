import { describe, it, expect } from 'vitest';
import { createApp } from '../app.ts';

const app = createApp({});

describe('POST /api/markdoc/render', () => {
  it('renders a markdoc source to HTML', async () => {
    const res = await app.request('/api/markdoc/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: '# Hello\n\nBody **bold**.\n' }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { html: string };
    expect(body.html).toContain('<h1>Hello</h1>');
    expect(body.html).toContain('<strong>bold</strong>');
  });

  it('renders fenced code blocks (no Shiki, plain pre/code)', async () => {
    const res = await app.request('/api/markdoc/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: '```js\nconst x = 1;\n```\n' }),
    });
    const body = (await res.json()) as { html: string };
    expect(body.html).toMatch(/<pre[^>]*>/);
    expect(body.html).toContain('const x = 1;');
  });

  it('returns 400 when content is missing', async () => {
    const res = await app.request('/api/markdoc/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  it('returns 400 on non-JSON body', async () => {
    const res = await app.request('/api/markdoc/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not json',
    });
    expect(res.status).toBe(400);
  });
});
