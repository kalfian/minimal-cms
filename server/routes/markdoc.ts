import { Hono } from 'hono';
import Markdoc from '@markdoc/markdoc';

/**
 * Render markdoc source to HTML so the editor can show a Preview pane.
 *
 * Phase 8 scope: plain markdoc render — same library the parent Astro
 * project uses. Code-block syntax highlighting (Shiki) is *not* applied
 * server-side here; the preview shows plain `<pre><code>` blocks. Parity
 * with production highlighting would require running Shiki in the renderer,
 * which is a Phase 9+ consideration.
 */
export function createMarkdocRouter() {
  const app = new Hono();

  app.post('/api/markdoc/render', async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON body' }, 400);
    }
    const input = body as { content?: unknown };
    if (typeof input.content !== 'string') {
      return c.json({ error: 'Missing or non-string `content`' }, 400);
    }

    try {
      const ast = Markdoc.parse(input.content);
      const transformed = Markdoc.transform(ast);
      const html = Markdoc.renderers.html(transformed);
      return c.json({ html });
    } catch (err) {
      return c.json({ error: `Render failed: ${(err as Error).message}` }, 500);
    }
  });

  return app;
}
