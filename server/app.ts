import { Hono } from 'hono';
import pkg from '../package.json' with { type: 'json' };
import { createMediaRouter, type MediaRouterDeps } from './routes/media.ts';
import { createSchemaRouter, type SchemaRouterDeps } from './routes/schema.ts';
import { createSingletonsRouter } from './routes/singletons.ts';
import { createPostsRouter } from './routes/posts.ts';
import { createMarkdocRouter } from './routes/markdoc.ts';
import { createMediaUsageRouter } from './routes/media-usage.ts';

export interface AppDeps {
  media?: MediaRouterDeps;
  schemas?: SchemaRouterDeps['schemas'];
  posts?: boolean;
}

export function createApp(deps: AppDeps = {}) {
  const app = new Hono();
  app.get('/api/health', (c) => c.json({ ok: true, version: pkg.version }));
  if (deps.media) {
    app.route('/', createMediaRouter(deps.media));
  }
  if (deps.schemas) {
    app.route('/', createSchemaRouter({ schemas: deps.schemas }));
    app.route('/', createSingletonsRouter({ schemas: deps.schemas }));
  }
  if (deps.posts) {
    app.route('/', createPostsRouter());
  }
  // Markdoc preview + media usage are always-on utilities (no env deps).
  app.route('/', createMarkdocRouter());
  app.route('/', createMediaUsageRouter());
  return app;
}

export type AppType = ReturnType<typeof createApp>;
