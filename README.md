# minimal-cms

A small, opinionated CMS for content-collection-based Astro sites (markdoc + JSON). Local-first, schema-driven, dual-mode editor (Source + WYSIWYG), media library backed by Cloudflare R2.

Built originally for [kalfian.com](https://kalfian.com); designed to drop in as a git submodule on any Astro 5 blog that follows the same content shape.

```
┌──────────────────────────────────────────────────────────────┐
│  Your Astro site (host repo)                                 │
│  ├── src/content/                                            │
│  │   ├── blog/*.mdoc          ← edited via /posts            │
│  │   ├── site/index.json      ← edited via /singletons/site  │
│  │   └── pages/*/index.json   ← edited via /singletons/*     │
│  ├── public/                                                 │
│  └── cms/  ← THIS SUBMODULE                                  │
│      ├── src/   (React SPA — :5173)                          │
│      └── server/ (Hono API — :5174)                          │
└──────────────────────────────────────────────────────────────┘
```

The CMS reads and writes the host site's content files directly. No database. No runtime auth. Edit → save → file changes on disk → Astro dev/build picks it up.

---

## Why

- **Pure SSG-friendly**: writes plain files (markdoc + JSON). The host site stays a static build with no runtime CMS dependency.
- **No vendor lock-in**: content lives in your repo. The CMS is just a fancy editor over filesystem + R2.
- **Schema as code**: editors are auto-generated from TypeScript schema files. Add a field → restart server → form updates.
- **Dual-mode editor**: write in markdoc source or WYSIWYG; toggle losslessly.
- **Media on R2**: pre-upload optimization via `sharp`; images served from `cdn.<yourdomain>` via your bucket's public URL.

---

## Stack

| Layer | Tech | Notes |
|---|---|---|
| API | Hono on Node 22 | `127.0.0.1:5174`, run via `--experimental-strip-types` |
| Web | React 18 + Vite 6 + Tailwind 3 | SPA at `127.0.0.1:5173`, proxies `/api/*` to API |
| Editor (source) | CodeMirror 6 | Markdown grammar, slash commands |
| Editor (WYSIWYG) | Tiptap 2 (ProseMirror) | Lossless markdoc ⇄ Tiptap conversion |
| Markdoc | `@markdoc/markdoc` | parser + renderer for preview pane |
| Storage (media) | Cloudflare R2 via `aws4fetch` | + `sharp` for image pipeline |
| Tests | Vitest + Testing Library | 237 tests, no live R2 dependency |

---

## Quick start

```bash
# 1. Clone (or add as submodule — see INTEGRATION.md)
git clone <repo-url> cms
cd cms

# 2. Install
npm install

# 3. Configure
cp .env.example .env
# fill in R2 credentials (or leave empty to run media-less)

# 4. (optional) Pre-flight check — confirms host project layout, schemas, R2
npm run check

# 5. Run (concurrent web + api)
npm run dev
# → http://127.0.0.1:5173
```

`npm run dev` automatically runs `npm run check` first. The check verifies:
- Node version (need ≥22.12)
- `.env` presence and R2 config
- Host Astro project at `../` (and that it has `astro` + `@astrojs/markdoc` deps)
- `../src/content/` exists
- All registered schemas point to writeable paths
- Vite proxy port matches `CMS_API_PORT`

Critical failures exit with code 1 before any server starts. Warnings are shown but allow the dev servers to boot. Use `npm run dev:nocheck` to bypass.

The CMS expects to find your Astro project's `src/content/` **one directory up** (`../src/content/`). See **Architecture → Path coupling** below.

---

## Architecture

### Process model

Two processes, started together by `npm run dev`:
- **API** (`server/main.ts`, port 5174) — Hono server. Reads/writes content files; proxies media to R2.
- **Web** (Vite dev server, port 5173) — React SPA. All `/api/*` requests proxy to the API.

For unit tests, the API is exercised via `app.request()` against a `createApp()` factory — no port binding, no R2 creds required.

### Path coupling

The CMS resolves paths relative to its own location. Specifically:

```
CMS_ROOT       = .../cms/                  ← this folder
PARENT_ROOT    = .../  (one level up)      ← your Astro site root
CONTENT_ROOT   = PARENT_ROOT/src/content/  ← content collections live here
```

This is hardcoded in `server/lib/paths.ts`. The CMS **must** sit one level below your Astro project root. As a git submodule that's the natural shape; as a separate clone you'd need to symlink or relocate.

Anti-traversal: every content write goes through `resolveContentPath()`, which asserts the resolved absolute path stays inside `CONTENT_ROOT`.

### Schemas

Five singleton schemas (mirrors of kalfian.com's content shape) live in `server/schemas/`:

- `site.ts` ↔ `src/content/site/index.json`
- `home.ts` ↔ `src/content/pages/home/index.json`
- `about.ts` ↔ `src/content/pages/about/index.json`
- `work.ts` ↔ `src/content/pages/work/index.json`
- `contact.ts` ↔ `src/content/pages/contact/index.json`

Plus one collection schema:

- `post.ts` ↔ `src/content/blog/<slug>.mdoc` (frontmatter only — body is the markdoc text)

**To use this CMS on a different site, you adapt these schema files** to match your content shape. See [INTEGRATION.md](./INTEGRATION.md).

### Content I/O

- **JSON singletons**: atomic write via `<path>.tmp-<rand>` then rename. Validation runs before write.
- **Markdoc posts**: frontmatter parsed via the `yaml` package, body kept verbatim. Round-trip is idempotent.
- **Media uploads**: client → API (multipart) → `sharp` pipeline (auto-rotate, resize cap, WebP encode, strip metadata) → R2 `putObject`. Server returns `{ key, url, size, width, height, format }`.

### Routes

- `/` → redirect `/posts`
- `/posts` — list
- `/posts/new` and `/posts/:slug` — editor (Source + WYSIWYG toggle)
- `/media` — gallery (drop to upload, filter, detail panel)
- `/singletons/:name` — generated form for any registered singleton

---

## Commands

| Command | Purpose |
|---|---|
| `npm run check` | Pre-flight setup check (host project, schemas, R2 config, ports) |
| `npm run check:strict` | Same, but exits 1 on warnings (for CI) |
| `npm run dev` | Run `check` first, then start web (`:5173`) + API (`:5174`) concurrently |
| `npm run dev:nocheck` | Skip the check (for when you know what's missing) |
| `npm run dev:web` | Web only |
| `npm run dev:api` | API only |
| `npm run build` | Production build of the SPA → `dist/` |
| `npm run preview` | Vite preview of the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest run (237 tests) |
| `npm run test:watch` | Vitest watch mode |
| `npm run migrate:images` | Walk parent's `public/images/blog/`, upload to R2, rewrite all `.mdoc`/`.json` references |
| `npm run migrate:images:dry` | Same, but log only — no writes |

---

## Configuration (`.env`)

Copy `.env.example` and fill in:

| Var | Required | Notes |
|---|---|---|
| `CMS_API_PORT` | no | Default `5174`. Must match the Vite proxy in `vite.config.ts`. |
| `R2_ACCOUNT_ID` | yes (for media) | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | yes (for media) | R2 access key |
| `R2_SECRET_ACCESS_KEY` | yes (for media) | R2 secret |
| `R2_BUCKET_NAME` | yes (for media) | Bucket name |
| `R2_PUBLIC_URL` | yes (for media) | e.g. `https://cdn.yourdomain.com` (root, no trailing slash) |
| `CMS_IMAGE_MAX_WIDTH` | no | Default `1920`. Cap on resize. |
| `CMS_IMAGE_FORMAT` | no | Default `webp`. `png` preserved for transparent inputs. |
| `CMS_IMAGE_QUALITY` | no | Default `82`. |
| `CMS_IMAGE_MAX_RAW_BYTES` | no | Default `20971520` (20 MB). 413 above this. |

If R2 vars are missing the server still starts; media routes are simply not mounted. Health check (`GET /api/health`) works without R2.

---

## Customizing for your site

The short version: edit `server/schemas/*.ts` and `server/schemas/index.ts`.

The long version: [INTEGRATION.md](./INTEGRATION.md) — full step-by-step guide written so a coding agent (Claude Code, Cursor, etc.) can drive the integration without further context.

---

## Development conventions

- **No SSR**, no runtime DB. All persistence is filesystem + R2.
- **Atomic writes** for both JSON and markdoc (`.tmp-<rand>` rename).
- **Validation errors round-trip** via dotted/bracket paths (`author.email`, `nav.primary[2].route`) so the client can paint per-field errors without translation.
- **TDD-first** on `server/lib/*` and `src/components/**`. Routes get integration tests via `app.request()`.
- **No mocks of R2** in test files — the lib accepts injected `fetchImpl`/`R2Client` so tests use deterministic fakes.
- **Schema is the SSoT** for form shape. Avoid adding ad-hoc form components — extend the field renderer if a new kind is needed.
- **Code style**: TypeScript strict, no Zod, no React Hook Form. Plain `useState` + immutable updates.

---

## Tests

```bash
npm test         # 237 tests, ~1.4s
npm run test:watch
```

Coverage spans:
- **Backend**: R2 client, image pipeline, slug utils, paths, validator, schema, posts, singletons, media, markdoc render, usage walker, migrate lib.
- **Frontend**: API wrappers, MediaGrid, MediaDetail, MediaUploader, markdoc ⇄ Tiptap roundtrip (38 cases incl. fixed-point stability).

CodeMirror DOM and Tiptap editor are intentionally **not** unit-tested — fragile under jsdom, low signal. Smoke-tested manually.

---

## Decisions log

Selected architectural choices that you'd otherwise have to reverse-engineer:

| Decision | Why |
|---|---|
| Single accent color (warm parchment cream `#d4a574`) | Editorial workbench aesthetic; reads as ink on paper in dark mode |
| Source Serif 4 for prose, Geist for chrome, JetBrains Mono for code | Distinctive but available everywhere via Google Fonts |
| WYSIWYG ⇄ markdoc roundtrip canonicalizes `*italic*` → `_italic_`, `__bold__` → `**bold**` | Acceptable whitespace drift; semantic loss is hard-failed |
| Unknown `{% tag %}` rendered as raw atom (passthrough) | Round-trip stays lossless without writing a custom renderer per tag |
| Flat post layout `<slug>.mdoc` | Images live on R2 — no need for co-located folders |
| Atomic writes (`.tmp-<rand>` rename) | Partial writes would corrupt files Astro reads on next reload |
| Title change does NOT rename file | Permalink stability > tracking-the-title |
| Image pipeline is **pre-upload** server-side (no CF Images) | Predictable, free, runs locally |
| No auth in core | localhost-bound; auth layer is for self-hosted deploy (out of scope) |

---

## License

MIT. Personal-blog scope; if you fork it for your own site you're on your own — issues / PRs welcome but no SLA.
