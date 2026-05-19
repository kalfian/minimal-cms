import { Hono } from 'hono';
import type { SingletonSchema } from '../lib/schema-types.ts';
import { resolveContentPath, readJsonFile, atomicWriteJson } from '../lib/paths.ts';
import { validate } from '../lib/validate-schema.ts';

export interface SingletonsRouterDeps {
  schemas: Record<string, SingletonSchema>;
}

export function createSingletonsRouter(deps: SingletonsRouterDeps) {
  const app = new Hono();

  app.get('/api/singletons/:name', async (c) => {
    const name = c.req.param('name');
    const schema = deps.schemas[name];
    if (!schema) return c.json({ error: `Unknown singleton: ${name}` }, 404);

    let abs: string;
    try {
      abs = resolveContentPath(schema.path);
    } catch (err) {
      return c.json({ error: (err as Error).message }, 500);
    }
    try {
      const data = await readJsonFile(abs);
      return c.json({ name: schema.name, data });
    } catch (err) {
      const e = err as NodeJS.ErrnoException;
      if (e.code === 'ENOENT') return c.json({ error: `File not found: ${schema.path}` }, 404);
      return c.json({ error: `Failed to read ${schema.path}: ${e.message}` }, 500);
    }
  });

  app.put('/api/singletons/:name', async (c) => {
    const name = c.req.param('name');
    const schema = deps.schemas[name];
    if (!schema) return c.json({ error: `Unknown singleton: ${name}` }, 404);

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Invalid JSON body' }, 400);
    }

    const result = validate(schema, body);
    if (!result.ok) return c.json({ error: 'Validation failed', errors: result.errors }, 422);

    let abs: string;
    try {
      abs = resolveContentPath(schema.path);
    } catch (err) {
      return c.json({ error: (err as Error).message }, 500);
    }
    try {
      await atomicWriteJson(abs, body);
      return c.json({ ok: true, name: schema.name });
    } catch (err) {
      return c.json({ error: `Failed to write ${schema.path}: ${(err as Error).message}` }, 500);
    }
  });

  return app;
}
