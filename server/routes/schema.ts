import { Hono } from 'hono';
import type { SingletonSchema } from '../lib/schema-types.ts';

export interface SchemaRouterDeps {
  schemas: Record<string, SingletonSchema>;
}

export function createSchemaRouter(deps: SchemaRouterDeps) {
  const app = new Hono();

  app.get('/api/schemas', (c) => {
    const list = Object.values(deps.schemas).map((s) => ({
      name: s.name,
      label: s.label,
      kind: s.kind,
    }));
    return c.json({ schemas: list });
  });

  app.get('/api/schema/:name', (c) => {
    const name = c.req.param('name');
    const schema = deps.schemas[name];
    if (!schema) return c.json({ error: `Unknown schema: ${name}` }, 404);
    return c.json(schema);
  });

  return app;
}
