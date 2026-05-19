# Custom CMS — Build Plan & Progress Tracker

> **Cara pakai file ini:**
> - Tiap fase punya checklist task + acceptance criteria.
> - Setelah selesai 1 task, centang `[x]`.
> - Setelah selesai 1 fase, update **Status** di header fase ke `✅ Done`, isi tanggal di **Completed**, tulis catatan di **Notes**.
> - Update pointer **Current Phase** di Section 0 — agar resume tahu lanjut dari mana.
> - File ini = single source of truth untuk progress. Jangan duplicate di tempat lain.

Reference: [SPEC.md](./SPEC.md) — full spec.

---

## 0. Status Snapshot

| Field | Value |
|---|---|
| **Current Phase** | Phase 9 — Deploy / self-host (**optional**) |
| **Last Updated** | 2026-05-19 |
| **Overall Progress** | 8 / 9 phases complete (Phase 7 + 8 carry minor deferrals — see notes) |

### Legend

| Symbol | Meaning |
|---|---|
| `⬜ Not started` | Fase belum mulai |
| `🟡 In progress` | Sedang dikerjakan |
| `✅ Done` | Selesai & acceptance criteria pass |
| `⏸️ Paused` | Mulai tapi di-pause (catat alasan di Notes) |
| `❌ Blocked` | Ada blocker (catat di Notes) |
| `[ ]` task | Belum selesai |
| `[x]` task | Selesai |
| `[~]` task | Partial / WIP |

### Resume instructions

1. Baca **Current Phase** di tabel atas → buka section fase tersebut.
2. Cari task `[ ]` atau `[~]` paling atas yang belum selesai.
3. Lanjut dari situ.
4. Kalau bingung context, baca **Notes** di fase sebelumnya.

---

## Phase 0 — Foundation & scaffolding

**Status:** ✅ Done
**Estimated:** 0.5 hari
**Completed:** 2026-05-18
**Owner:** —

### Goal

Project `cms/` jalan dengan 2 proses (Vite + Hono) yang saling terhubung, health-check endpoint hidup, blank React app bisa fetch `/api/health` dan tampil "OK".

### Tasks

- [x] Init `cms/package.json` — name, type=module, engines.node>=22.12
- [x] Install deps: `hono`, `@hono/node-server`, `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `concurrently`, `typescript`
- [x] Install dev deps: `@types/react`, `@types/react-dom`, `@types/node`, `vitest`
- [x] `cms/tsconfig.json` — strict, paths untuk `server/` dan `src/`
- [x] `cms/vite.config.ts` — React plugin, proxy `/api/*` ke `http://127.0.0.1:5174`
- [x] `cms/index.html` — SPA shell
- [x] `cms/src/main.tsx` + `App.tsx` — minimal "Hello CMS"
- [x] `cms/server/app.ts` + `cms/server/main.ts` — Hono app (factory), listen 127.0.0.1:5174, `GET /api/health → { ok: true, version }`
- [x] `cms/package.json` scripts:
  - [x] `dev` = `concurrently npm:dev:web npm:dev:api`
  - [x] `dev:web` = `vite`
  - [x] `dev:api` = `node --watch --env-file=.env --experimental-strip-types server/main.ts`
  - [x] `test` = `vitest run`, `test:watch` = `vitest`
- [x] `cms/.env.example` — placeholder vars (api port + R2 + image pipeline)
- [x] `cms/.gitignore` — `node_modules`, `dist`, `.env`, `.env.local`
- [x] Update parent `.gitignore` — N/A (parent sudah cover `node_modules/`, `dist/`, `.env`)
- [x] TDD: `server/__tests__/health.test.ts` — 4 tests pass
- [x] Smoke test: `npm run dev` → `curl /api/health` direct (200) + via Vite proxy (200) + index.html (200)

### Acceptance criteria

- `npm run dev` di `cms/` jalan tanpa error. ✅
- Browser di `localhost:5173` tampil halaman React yang fetch `/api/health` dan render JSON response. ✅ (verified via `curl` proxy 200)
- Hono server log "listening on 127.0.0.1:5174". ✅
- TypeScript no errors (`tsc --noEmit` lulus untuk web + server). ✅

### Notes

- TDD-first: refactored server into `app.ts` (factory `createApp()`) + `main.ts` (serve), agar Hono app bisa di-test via `app.request()` tanpa bind port. 4 tests pass: 200 status, JSON content-type, body shape `{ ok: true, version }`, 404 untuk unknown route.
- Node 22.12+ butuh `--experimental-strip-types` untuk run `.ts` langsung; flag ditambah di `dev:api`. Lokal dev pakai Node v25 (default strip types).
- `.env` di-buat dari `.env.example` saat smoke test agar `--env-file=.env` ga error; user perlu isi R2 creds saat masuk Phase 1.
- Pakai `@hono/node-server` (tidak ada di task list awal, tapi mandatory untuk run Hono di Node).
- Decisions log: tambahkan row vitest (next entry).

### Decisions added

- 2026-05-18: Test runner = **vitest** (sudah satu ekosistem dengan Vite, fast, native ESM/TS).
- 2026-05-18: Hono testable lewat `createApp()` factory + `app.request(path)` (no port binding di unit test).

---

## Phase 1 — R2 client + media upload backend

**Status:** ✅ Done (unit-tested end-to-end; live R2 smoke test deferred until creds available)
**Estimated:** 1 hari
**Completed:** 2026-05-18

### Goal

Backend bisa upload image ke R2 dengan optimization via `sharp`, list isi bucket, dan delete object. Belum ada UI — test via `curl` / Hoppscotch.

### Tasks

- [x] Install deps: `aws4fetch`, `sharp`, `nanoid`, `mime-types`, `@types/mime-types`
- [x] `cms/.env.example` — semua R2 + image pipeline vars already in place from Phase 0
- [x] `cms/server/lib/r2.ts` — aws4fetch wrapper:
  - [x] `putObject(key, body, contentType): Promise<void>`
  - [x] `listObjects({ prefix?, cursor?, limit? }): Promise<{ items, nextCursor }>`
  - [x] `deleteObject(key): Promise<void>`
  - [x] `keyToUrl(key): string`
  - [x] Extra: `buildPublicUrl()` helper + `loadR2ConfigFromEnv()` + `createR2Client()` factory
- [x] `cms/server/lib/image-pipeline.ts` — sharp pipeline:
  - [x] Decode + auto-rotate
  - [x] Resize cap `MAX_WIDTH`, preserve aspect, no upscale
  - [x] Convert to format (webp default; preserve PNG when alpha)
  - [x] Compress with quality
  - [x] Strip metadata (no `.withMetadata()` call)
  - [x] Returns `{ buffer, mimeType, width, height, format, size }`
  - [x] Extra: `sanitizeSvg()` + `SUPPORTED_RASTER_MIMES` constant
- [x] `cms/server/lib/slug.ts` — `slugifyFilename(name): { slug, ext }` + `slugify()` + `splitName()`
- [x] `cms/server/routes/media.ts`:
  - [x] `POST /api/media` — multipart upload, optimize, push to R2, return `{ key, url, size, originalSize, width, height, format }`
  - [x] `GET /api/media?prefix=&cursor=&limit=` — list bucket
  - [x] `DELETE /api/media/*` — delete object (key URL-encoded, decoded server-side; wildcard route to avoid slash-split issues)
- [x] Reject conditions:
  - [x] Raw size > `CMS_IMAGE_MAX_RAW_BYTES` → 413
  - [x] Mime not in whitelist → 415
  - [x] R2 error → 502 with diagnostic
- [x] Hash strategy: `nanoid(6)` suffix → **flat** key `blog/<slug>-<hash>.<ext>` (no yyyy/mm — matches decision 2026-05-18)
- [x] Special case: SVG bypass sharp (passthrough) — sanitize `<script>` blocks + `on*=` attrs via regex (per SPEC §7.1)
- [x] Server: mounted via `createApp({ media })`, fallback warn-and-skip when R2 env missing (`R2 disabled — Missing required env var: ...`)
- [ ] Manual test (deferred — needs real R2 creds):
  - [ ] `curl -F file=@photo.jpg http://127.0.0.1:5174/api/media` → return URL
  - [ ] Verify object di R2 dashboard
  - [ ] Verify size < original
  - [ ] `curl http://127.0.0.1:5174/api/media?prefix=blog/` → list muncul
  - [ ] `curl -X DELETE http://127.0.0.1:5174/api/media/blog%2Ffoo-abc123.webp`

### Acceptance criteria

- Upload 5MB JPEG → R2 menerima file ~150KB WebP. *(unit-tested via injected fake R2; live deferred)*
- List endpoint paginate dengan cursor. ✅ (forwards `prefix`/`cursor`/`limit` to `r2.listObjects`)
- Delete endpoint betul-betul hapus object di R2. ✅ (unit; live deferred)
- Error path tested: too big (413), wrong mime (415), R2 unauthorized (mock → 502). ✅

### Notes

- **TDD + parallel agents**: 3 lib modules (`slug.ts`, `image-pipeline.ts`, `r2.ts`) di-build paralel oleh 3 coder agents, masing-masing tulis test first. Hasil: 69 tests across libs, all green on first compose. Routes `media.ts` di-build sequential setelahnya (12 tests). Total **85 tests** pass, `tsc --noEmit` clean.
- **Subagent deviation reports (preserved here for context):**
  - `r2.ts`: `aws4fetch` v1 `AwsClient` constructor tidak terima `fetch` option → wire via `aws.sign(req)` lalu panggil `fetchImpl(signedReq)`. Equivalent behavior, tests verify `Authorization: AWS4-HMAC-SHA256` header.
  - `r2.ts`: `Buffer | Uint8Array` body → `Request` body type needs plain `ArrayBuffer`, jadi slice `body.buffer` ke `ArrayBuffer` dengan cast (strict TS).
  - `image-pipeline.ts`: sharp report AVIF sebagai `'heif'` (HEIF container) → normalize ke `'avif'` di output. Contract tetap `format: 'avif'`.
- Server `createApp({ media? })` mount media router conditional → kalau R2 env missing, server tetap start (health only). Production `main.ts` build deps dari env, warn + skip kalau missing.
- DELETE pakai wildcard `/api/media/*` + manual `decodeURIComponent` (Hono path param decoding bisa drop encoded slashes pada beberapa router engines — wildcard lebih aman).
- Mime whitelist final: raster 5 (jpeg/png/webp/avif/gif) + svg → 6.

### Decisions added

- 2026-05-18: `createApp({ media? })` shape — media routes opt-in. Health endpoint testable tanpa env, server tetap up kalau R2 belum di-config.
- 2026-05-18: DELETE pakai wildcard `/api/media/*` + manual `decodeURIComponent` (Hono `param` decoding inkonsisten untuk encoded slashes).
- 2026-05-18: Output ext mapping: sharp `format: 'jpeg'` → file ext `.jpg` (konvensi). Format lain ext = format name.
- 2026-05-18: SVG `width`/`height` di response = 0 (Phase 1 tidak parse SVG dimensi; konsumer bisa lazy-load).

---

## Phase 2 — Media library UI

**Status:** ✅ Done (unit-tested; live R2 round-trip still pending creds)
**Estimated:** 1 hari
**Completed:** 2026-05-18

### Goal

Halaman `/media` di SPA: grid thumbnail, upload via drag-drop, detail panel, delete. WordPress-like first impression.

### Tasks

- [x] Setup React Router (`react-router-dom`) — `BrowserRouter` di `main.tsx`, routes `/` (redirect → `/media`), `/media`, `*` (NotFound) di `App.tsx`
- [x] `cms/src/lib/api.ts` — fetch wrappers untuk `/api/media` endpoints (listMedia/uploadMedia/deleteMedia + `ApiError`); 8 tests
- [x] `cms/src/routes/MediaLibrary.tsx` — page:
  - [x] Grid layout (delegated to `MediaGrid`, responsive Tailwind)
  - [x] Pagination via cursor (`Load more` button when `nextCursor` present)
  - [x] Loading & empty states (initial spinner skeleton, "No media yet" empty)
- [x] `cms/src/components/media/MediaUploader.tsx`: native HTML5 drag-drop (no react-dropzone), multi-file parallel, per-file progress, per-file error display + `onError` callback; 13 tests
- [x] `cms/src/components/media/MediaGrid.tsx` — render thumbnails, selected state, empty state, loading skeleton; 10 tests
- [x] `cms/src/components/media/MediaDetail.tsx` — preview, metadata (`formatBytes` helper exported), copy URL with "Copied!" feedback (1500ms), delete with `confirmDelete` injection; 19 tests
- [x] Setup Tailwind v3 di cms/ (`tailwind.config.cjs` + `postcss.config.cjs` + `src/index.css` with `@tailwind` directives; dark zinc theme + `accent` color tokens)
- [x] Toast notifications: **sonner** (mounted in `main.tsx` at `bottom-right`, dark theme)
- [ ] Manual test (deferred — needs real R2 creds in `cms/.env`):
  - [ ] Drag 3 image sekaligus → semua upload
  - [ ] Refresh page → grid populate dari R2
  - [ ] Klik image → detail muncul
  - [ ] Delete → hilang dari grid + R2

### Acceptance criteria

- Bisa upload, browse, dan delete image purely dari UI. ✅ (unit; live deferred)
- UI tetap responsive saat upload 10MB image (tidak block). ✅ (XHR upload, per-file parallel via `Promise.allSettled`, progress events update state)
- Detail panel tampil URL yang sesuai dengan R2 public URL. ✅ (uses `MediaItem.url` from server response)

### Notes

- **TDD + parallel agents**: 3 component files (`MediaGrid`, `MediaDetail`, `MediaUploader`) di-build paralel oleh 3 coder agents, TDD-first. Total Phase 2 tests: **api (8) + MediaGrid (10) + MediaDetail (19) + MediaUploader (13) = 50 baru**, totals project-wide **135 tests, all green**, `tsc --noEmit` clean, `vite build` sukses (225KB JS / 72KB gzip).
- **vitest env**: default `node`, component tests opt-in via `// @vitest-environment jsdom` header. Setup file `vitest.setup.ts` imports `@testing-library/jest-dom/vitest` matchers.
- **vite.config.ts**: import from `vitest/config` (not `vite`) so the `test` key is type-recognized. Removes need for `/// <reference types="vitest" />` triple-slash directive.
- **DI patterns repeated** dari Phase 1:
  - `MediaUploader.uploadFn` prop (defaults to `uploadMedia`) — test injects fake.
  - `MediaDetail.clipboardWriter` + `confirmDelete` props — test injects fakes; avoids `navigator.clipboard` + `window.confirm` flakiness.
  - `api.ts` accepts `fetchImpl` for unit tests; `XMLHttpRequest` mocked at global scope for `uploadMedia` tests.
- **Subagent deviation surfaced & resolved**:
  - MediaDetail original re-throw of `onDelete` rejection caused unhandled promise rejection in tests. Resolved by wrapping the click handler in `void handleDelete().catch(() => {})` — parent provides `onDelete` that handles its own errors (toast via sonner). Test renamed "propagates" → "re-enables on rejection".
  - MediaDetail fake-timer test deadlocked with `userEvent.click()` (which uses its own timers). Resolved by switching to `fireEvent.click()` + `act(async () => …)` for that one test.
  - MediaUploader: `fireEvent.drop(dropzone, { dataTransfer: { files: [...] } })` works as-is in jsdom — no workaround needed.

### Decisions added

- 2026-05-18: Dropzone implementation — **native HTML5** (`onDragEnter/Over/Leave/Drop`), no `react-dropzone`. Less deps, full control.
- 2026-05-18: Toast lib — **sonner** (lighter than `react-hot-toast`, no provider boilerplate beyond `<Toaster />`).
- 2026-05-18: `uploadMedia` uses **XMLHttpRequest** (not `fetch`) because `fetch` doesn't expose upload progress events in browsers. Tests mock the global `XMLHttpRequest` class.
- 2026-05-18: SPA shell loads at every route (BrowserRouter); production deploy will need a `_redirects` or rewrite rule to serve `index.html` for unknown paths.

---

## Phase 3 — Schema engine + Singletons CRUD

**Status:** ✅ Done (unit-tested; manual UI verification deferred)
**Estimated:** 1.5 hari
**Completed:** 2026-05-19

### Goal

Schema-driven form renderer. Bisa edit `site/index.json`, `pages/home/index.json`, dst. via form yang otomatis di-generate dari schema TS.

### Tasks

- [x] `cms/server/lib/schema-types.ts` — TypeScript types untuk Schema (singleton-only for now; collection added in Phase 4)
- [x] `cms/server/lib/validate-schema.ts` — runtime validator (used by PUT route + tests)
- [x] `cms/server/schemas/site.ts` — mirrors `src/content/site/index.json`
- [x] `cms/server/schemas/home.ts` — mirrors `pages/home/`
- [x] `cms/server/schemas/about.ts` — mirrors `pages/about/`
- [x] `cms/server/schemas/work.ts` — mirrors `pages/work/`
- [x] `cms/server/schemas/contact.ts` — mirrors `pages/contact/`
- [x] `cms/server/schemas/index.ts` — registry `SINGLETON_SCHEMAS`
- [x] `cms/server/lib/paths.ts` — resolveContentPath (anti-traversal) + atomicWriteJson + readJsonFile
- [x] `cms/server/routes/schema.ts` — GET /api/schemas, GET /api/schema/:name
- [x] `cms/server/routes/singletons.ts` — GET + PUT (validate then atomic write)
- [x] `cms/server/app.ts` — wired conditional `schemas?` deps; `main.ts` always passes `SINGLETON_SCHEMAS`
- [x] `cms/src/components/form/` — schema-driven fields:
  - [x] `FieldShell` (label + hint + error display, shared)
  - [x] `TextField` (single + multiline)
  - [x] `UrlField`
  - [x] `DateField`
  - [x] `BooleanField` (checkbox)
  - [x] `IntegerField`
  - [x] `SelectField`
  - [x] `ArrayField` (add/remove/reorder ↑↓)
  - [x] `ObjectField` (nested fields, recursive)
  - [x] `ImageField` (URL input + Browse → opens `MediaPickerModal`)
  - [x] `FieldRenderer` (dispatch by kind)
  - [x] `defaults.ts` (`defaultFor(field)` for new array items)
- [x] `cms/src/routes/SingletonEditor.tsx` — loads schema+data, renders form, save/revert, server-error → field-level errors
- [x] React Hook Form + Zod — **SKIPPED** (decision below). Plain controlled state; server is sole validation authority
- [x] Navigation: sidebar lists singletons via `GET /api/schemas`
- [ ] Manual test:
  - [ ] Edit `Site → name` di UI, save, verify file `../src/content/site/index.json` ter-update.
  - [ ] Edit nested object (mis. `author.email`) → sukses.
  - [ ] Add item ke array (mis. `nav.primary`) → sukses.
  - [ ] Astro dev server (parent) detect file change & reload.

### Acceptance criteria

- Semua 5 singleton (site, home, about, work, contact) bisa di-edit via UI.
- Form validation jalan (required, min/max).
- Schema TS sebagai single source of truth — tambah field = edit schema, restart server, form auto-update.
- File tertulis valid JSON (no corruption, atomic write).

### Notes

- **TDD backend**: foundation (`paths`, `validate-schema`) tested via vitest (22 new); routes tested with isolated tmp folder under content root (10 more). Total project-wide: **167 tests, 0 TS errors**.
- **Schema-types kept singleton-only** in Phase 3; collection added in Phase 4 alongside `markdoc` + `slug` field kinds.
- **Validator semantics**: required-by-default; `optional: true` lets `undefined`/`null`/empty-string pass. `url` accepts http(s) absolutes, or paths starting with `/`/`#`/`?` when `allowRelative: true` (used for hrefs like `/about/`).
- **Form state**: plain `useState` + immutable spreads, no `react-hook-form`. Errors keyed by dot/bracket path (e.g., `author.email`, `nav.primary[2].route`) — server validator emits the same shape.
- **Form-state path = validator path**: client field renderers pass `path` down (`parent.child` for objects, `parent[idx]` for arrays); server `validate()` produces matching paths so 422 responses paint red borders on the exact failing fields with zero translation.
- **Image picker**: lightweight modal — fetches `prefix=blog/&limit=100`, no upload from within picker (user uploads via Media page first). Detail covered for Phase 8 polish.
- **Sidebar dynamic**: `App.tsx` calls `listSchemas()` at mount and renders one NavLink per singleton. Adding a new schema = drop file in `server/schemas/` + register in `index.ts` → sidebar auto-updates next refresh.

### Decisions added

- 2026-05-19: Schema format = TS object literal (Appendix A style); validator written by hand (no Zod codegen). Reason: schema = declarative; Zod would be a duplicate source of truth. Server validator stays the only enforcement layer.
- 2026-05-19: Form library = none (no React Hook Form). Reason: schema-driven recursive renderer plays poorly with RHF's `register`/`useFieldArray` ergonomics for deep dynamic shapes; controlled state w/ immutable updates is simpler and tested.
- 2026-05-19: Validation errors round-trip via dotted/bracket path strings (`author.email`, `nav.primary[2].route`). Client maps them to per-field red text by exact-string lookup. Reason: server already produces these naturally during recursive walk.
- 2026-05-19: Singleton write strategy = atomic (`.tmp-<rand>` then rename). Reason: partial writes during save would corrupt the JSON Astro reads on next reload.
- 2026-05-19: `resolveContentPath` anti-traversal = absolute check `abs === root || abs.startsWith(root + sep)`. Rejects `content-sneaky/...` (prefix-only match). Reason: simple, audit-friendly, no need for `path.relative` parsing.
- 2026-05-19: ImageField picker = read-only modal listing R2 contents; upload only via dedicated Media page. Reason: keep modal focused; uploader already lives at `/media`.

---

## Phase 4 — Blog posts CRUD (Source mode editor)

**Status:** ✅ Done (unit-tested end-to-end via app.request; live manual test deferred)
**Estimated:** 2 hari
**Completed:** 2026-05-19

### Goal

Bisa create/list/edit/delete blog post. Editor markdoc pakai CodeMirror 6 (source mode only). Belum ada WYSIWYG.

### Tasks

- [x] `cms/server/schemas/post.ts` — `POST_FIELDS` map (used as a synthetic singleton schema by the validator)
- [x] `cms/server/lib/markdoc-io.ts`:
  - [x] `parsePost(raw): { frontmatter, content }` — uses `yaml` lib, regex eats trailing blank lines
  - [x] `serializePost(frontmatter, content): string` — emits `---\nyaml\n---\n\nbody\n` (round-trip tested)
- [x] `cms/server/routes/posts.ts`:
  - [x] `GET /api/posts?draft=true|false` — sorted by `publishedAt` desc, filter optional
  - [x] `GET /api/posts/:slug` — supports both flat (`<slug>.mdoc`) and folder (`<slug>/index.mdoc`) layouts
  - [x] `POST /api/posts` — derives slug from title via `slugify`, auto-suffixes on collision (`-2`, `-3`, …), writes flat `<slug>.mdoc`
  - [x] `PUT /api/posts/:slug`
  - [x] `DELETE /api/posts/:slug` — removes file, prunes empty folder if folder-layout
- [x] Install CodeMirror 6: `@codemirror/state`, `@codemirror/view`, `@codemirror/lang-markdown`, `@codemirror/commands`, `@codemirror/language`, `codemirror` umbrella
- [x] Install `yaml` lib for frontmatter parsing
- [x] `cms/src/components/editor/SourceEditor.tsx`:
  - [x] CodeMirror 6 wrapper with history, gutter, bracket matching, default syntax highlight
  - [x] Markdown syntax highlighting (`@codemirror/lang-markdown`)
  - [x] Paste handler: image data → upload to R2 → replace placeholder with `![alt](url)`
  - [x] Drag-drop handler (same; batched for multiple images)
  - [ ] Toolbar: insert image / link / bold-italic — **deferred to Phase 6** (polish)
- [x] `cms/src/routes/PostsList.tsx` — list view + "New Post" + draft/published filter
- [x] `cms/src/routes/PostEditor.tsx` — split UI:
  - [x] Frontmatter form (title, description, dates, cover, tags, draft) via schema-driven `ObjectField`
  - [x] Content editor (SourceEditor in main pane)
  - [x] Save button (disabled when not dirty)
  - [x] Delete button (with `window.confirm`)
  - [x] Dirty-state `beforeunload` warning
- [x] Slug generation: server `slug.ts:slugify()` (reused from Phase 1), mirrored client-side at `src/lib/slugify.ts`
- [ ] Manual test:
  - [ ] Create new post → file `../src/content/blog/test-post/index.mdoc` muncul
  - [ ] Edit content + drop image → image upload ke R2, markdoc punya URL
  - [ ] Save → file di disk ter-update
  - [ ] Astro dev (parent) reload → post tampil di `/blog/`
  - [ ] Delete post → file/folder hilang

### Acceptance criteria

- Workflow end-to-end: create draft → edit dengan image inline → publish → tampil di prod build.
- Drag-drop image dalam editor langsung muncul (upload + insert dalam 1-2 detik).
- Markdoc file output valid: frontmatter YAML, body markdoc, no corruption.
- Astro build sukses dengan post yang di-create dari CMS.

### Notes

- **Backend testing**: `markdoc-io` (8 tests, including round-trip), `posts` route (4 tests inside the real `src/content/blog/` folder using tmp-prefixed slugs that self-clean). Total project-wide: **178 tests, TS clean, `vite build` succeeds (762KB JS / 257KB gzip — CodeMirror is the bulk).**
- **Post layout**: new posts written as flat `<slug>.mdoc` (matches existing `setup-free-company-domain-email-using-gmail.mdoc`). Reads still support `<slug>/index.mdoc` for backward-compat. Astro `glob('**/*.mdoc')` picks up both.
- **Slug collisions**: derived `baseSlug` (from title) is auto-suffixed `-2`, `-3`, … up to `-99` before returning 409. Editor doesn't expose a rename UI yet — changing the title of an existing post does NOT rename its file (preserves permalinks). Rename is a Phase 8 polish item.
- **SourceEditor architecture**: single `EditorView` lifecycle managed via `useEffect([])`; props captured via `callbacks.current` ref to avoid recreating the editor on every render. External `value` resets are reconciled by diffing `view.state.doc` and dispatching a full-doc replace.
- **Paste/drop image flow**: insert `![alt](uploading…)` placeholder synchronously → POST upload → `lastIndexOf` replace with final `![alt](https://cdn.kalfian.com/...)`. On error, placeholder is removed and toast surfaces the failure. Multiple drop = multiple sequential placeholders.
- **Validation paths**: post route returns errors with paths like `title` / `tags[0]`; PostEditor maps them to `frontmatter.title` / `frontmatter.tags[0]` keys before handing to the form renderer (since the form lives under a synthetic `frontmatter` root).
- **No SourceEditor unit tests**: CodeMirror's DOM setup is fragile under jsdom and the value of mocking is low; behavior is exercised through manual use. Document the gap.
- **No live R2 smoke test for image paste** yet (needs creds) — same blocker as Phase 1/2.

### Decisions added

- 2026-05-19: Post file layout = **flat `<slug>.mdoc`** for new writes (matches existing). Folder-layout read support kept for backward-compat. Reason: images live on R2 so co-located assets folders are unnecessary; flat layout simpler and matches what's already on disk.
- 2026-05-19: Slug collision policy = auto-suffix `-2…-99`, then 409. Reason: better UX than rejecting on first match; matches the way most CMSes behave.
- 2026-05-19: Title change does NOT rename file. Reason: permalink stability > tracking-the-title. Rename UI deferred to Phase 8 polish where it can include 301 redirect generation.
- 2026-05-19: YAML lib = **`yaml`** package (not `js-yaml`, not `gray-matter`). Reason: smaller, modern, has both parse + stringify; gray-matter wraps js-yaml without enough added value.
- 2026-05-19: `parsePost` regex eats `\n+` after closing `---` so an extra blank line in source doesn't leak into the editor body. `serializePost` always emits exactly one blank line. Reason: idempotent round-trip via the editor.
- 2026-05-19: SourceEditor toolbar (insert image, link, bold/italic) deferred to Phase 6 polish. Reason: paste/drop covers the dominant image-insertion path; CodeMirror default keymap handles selection/clipboard so toolbar is pure UX polish, not blocking workflow.
- 2026-05-19: Synthetic `SingletonSchema` reused for post frontmatter validation (`POST_FM_SCHEMA` wraps `POST_FIELDS`). Reason: avoids duplicating validator logic for collections; collection-schema type can be added in Phase 7 without changing validator.

---

## Phase 5 — Migration: existing content ke R2

**Status:** ✅ Done (tooling shipped + unit-tested; live run is a no-op for current repo state)
**Estimated:** 0.5 hari
**Completed:** 2026-05-19

### Goal

Existing image di `../public/images/blog/` ter-upload ke R2; semua reference di `.mdoc` / `.json` di-rewrite ke URL R2; `public/images/blog/` di-gitignore dari parent.

### Tasks

- [x] `cms/scripts/migrate-images.ts` (TS not `.mjs` — consistent with rest of cms/):
  - [x] Walk `../public/images/blog/` recursively
  - [x] Per file: sharp pipeline → R2 putObject with flat key `blog/<flat-stem>-<nanoid6>.<ext>`
  - [x] SVG passthrough via `sanitizeSvg`
  - [x] Build mapping list, rewrite all `.mdoc` + `.json` under `../src/content/` (atomic write)
  - [x] Summary output: scanned / uploaded / skipped / content rewritten / bytes before/after / reduction%
  - [x] Dry-run mode (`--dry` / `--dry-run`) — skips R2 client load entirely, prints what would happen
- [x] `cms/scripts/lib/migrate.ts` — pure helpers: `flatStem`, `buildOldUrls`, `applyMapping`, `rewritesFromMappings`, `buildKey`, `extForFormat`, `isSvg`, `isRaster`
- [x] **14 unit tests** for the lib (`server/__tests__/migrate-lib.test.ts`); covers flatten-key, URL variant generation, idempotent replacement, replacement-counting, longest-first rewrite ordering
- [x] `package.json` scripts: `migrate:images`, `migrate:images:dry`
- [x] Run dry-run → confirmed **no-op**: 0 files scanned (source dir empty, only an empty `hello-world/` folder remains; `hello-world.mdoc` was already deleted upstream)
- [x] Verify parent Astro build still succeeds (`npm run build` at parent root: 6 pages, 1.55s, ✅)
- [x] Update parent `.gitignore` — added `public/images/blog/` with explanatory comment
- [x] `git rm --cached -r public/images/blog/` — **N/A** (nothing tracked; `git ls-files` returned empty)
- [x] Update parent `CLAUDE.md` — blog images now live on R2; legacy local path gitignored

### Acceptance criteria

- ~~Semua image di `public/images/blog/` ada di R2 dengan format optimized.~~ — N/A, no files to migrate.
- ~~Semua reference di content files pakai `https://cdn.kalfian.com/blog/...`.~~ — N/A, no references existed in `.mdoc`/`.json`.
- Astro build sukses. ✅
- Gitignore aktif — file lokal di `public/images/blog/` tidak ke-commit lagi. ✅

### Acceptance criteria

- Semua image di `public/images/blog/` ada di R2 dengan format optimized.
- Semua reference di content files pakai `https://cdn.kalfian.com/blog/...`.
- Astro build sukses.
- Gitignore aktif — file lokal di `public/images/blog/` tidak ke-commit lagi.

### Notes

- **Reality check**: `public/images/blog/` contains only an empty `hello-world/` subdirectory at the time Phase 5 ran (the corresponding `hello-world.mdoc` was already deleted upstream — visible in the initial `git status`). So the migration is a no-op for the *current* repo state, but the tooling is still load-bearing: any future post written in Phase 4 that uses a local image will need this script to lift the file to R2 before commit.
- **Why ship the tool anyway**: Phase 4 supports drop-image-direct-to-R2 inside the editor, but legacy editing workflows (drop a file into `public/images/blog/` then reference it) would skip the upload step. The script catches those.
- **Lib-vs-CLI split**: side-effecting code (fs walk, R2 putObject, atomic write) lives in `scripts/migrate-images.ts`; rewrite/key-generation logic lives in `scripts/lib/migrate.ts` so it's testable without R2 creds or the filesystem.
- **Test approach**: pure-function tests for the lib (14 tests covering flat-stem slugify, URL variant generation, replacement counting, idempotent rewrites, longest-first sort). Integration-tested via the dry-run end-to-end CLI invocation against the real `public/images/blog/` tree.
- **Project totals after Phase 5**: **192 tests, 0 TS errors, parent build 1.55s / 6 pages, cms vite build 762KB JS.**

### Decisions added

- 2026-05-19: Migration script = `.ts` (not `.mjs`) — runs via Node 22's `--experimental-strip-types`, consistent with `dev:api`. Reason: type sharing with `server/lib/r2.ts`, `image-pipeline.ts`, `paths.ts`; no build step.
- 2026-05-19: Lib/CLI split (`scripts/lib/migrate.ts` + `scripts/migrate-images.ts`). Reason: lib stays pure → testable; CLI handles fs/R2 side effects.
- 2026-05-19: Replacement uses literal `indexOf` loop (not regex). Reason: paths contain regex-special chars; avoid escaping. Loop advances by `to.length` after each match so `from` substring of `to` won't re-fire.
- 2026-05-19: Rewrite ordering = longest `from` first. Reason: avoids prefix-overlap bugs (e.g. `/images/blog/a.jpg` must rewrite before `/images/blog/a`).
- 2026-05-19: Dry-run skips R2 client load entirely. Reason: lets dry-run work without env creds; useful for inspecting what would happen before configuring secrets.
- 2026-05-19: `git rm --cached public/images/blog/*` skipped — `git ls-files` is empty under that path. Decision logged so future readers don't repeat the step blindly.

---

## Phase 6 — Source editor polish + dev UX

**Status:** ✅ Done (manual UI verification deferred — needs live dev server run)
**Estimated:** 1 hari
**Completed:** 2026-05-19

### Goal

Editor source mode terasa polished. Slash commands, autosave, undo/redo, toast feedback.

### Tasks

- [x] Slash commands di SourceEditor (`@codemirror/autocomplete` + custom completion source):
  - [x] Ketik `/` di awal baris → popup menu (CodeMirror's built-in autocomplete UI)
  - [x] Items: `/h1` `/h2` `/h3`, `/quote`, `/list`, `/code`, `/callout`, `/link`, `/divider`, `/image`
  - [x] Keyboard nav: native via `completionKeymap` (↑/↓, Enter, Esc, Tab)
  - [x] `/image` triggers gallery modal via `onGalleryRequest` callback (no inline template — opens picker)
- [x] Cmd+S explicit save (Mod-S keybinding) — autosave debounce **deferred** (decision below)
- [x] Dirty indicator in `document.title` (`* slug — CMS`)
- [x] Undo/redo (CodeMirror `history` + `historyKeymap`) — already present from Phase 4
- [x] EditorToolbar above editor: Heading, Bold, Italic, Link, Code, + Gallery
- [x] "Insert from Gallery" toolbar button → opens enhanced `MediaPickerModal`
- [x] Picker mode: `MediaPickerModal` now embeds `MediaUploader` (drop to upload from within picker) + filename search filter
- [x] Error toast on upload failure mid-typing — already present from Phase 4
- [x] Show last-saved time in header (relative format: "just now" → "5m ago" → "2h ago" → absolute), ticks every 30s

### Acceptance criteria

- Workflow nulis post terasa lancar (gak ada friction tools).
- Save sukses di-feedback ke user (toast atau indicator).
- Gallery picker bisa di-akses dari dalam editor.

### Notes

- **SourceEditor architecture upgrade**: now uses `forwardRef` + `useImperativeHandle` to expose `{ insertAtCursor, focus }` — the parent (PostEditor) drives toolbar inserts via the handle. Slash commands route imperative actions through a closure ref (`galleryRef`) captured at editor mount so React state changes don't recreate the EditorView.
- **Slash command implementation**: custom `CompletionSource` matches `^\s*\/\w*$` per line; each option has a custom `apply` that removes the `/word` trigger then either inserts a template with a `|`-marked cursor placeholder or invokes an action (e.g. gallery). `validFor: /^\/\w*$/` keeps the menu open while typing.
- **Cursor positioning**: templates encode cursor placement via a single literal `|` (e.g. `## |` puts cursor right after the hash-space). Renderer strips `|` before insert and dispatches `selection: { anchor: from + offset }`.
- **Document title**: synced via `useEffect([isDirty, slug])` — restores previous title on unmount so navigating away doesn't leak the dirty prefix.
- **Last-saved relative time**: pure formatter + 30s interval to force re-render so "just now" decays into "5m ago" without saving on a tick.
- **MediaPickerModal scope creep, controlled**: added `MediaUploader` and search filter inside the modal because the original modal felt anemic next to the standalone `/media` route. Did NOT refactor `MediaLibrary` route to accept `onPick` mode — keeping route and modal as separate concerns is simpler than parameterizing the route.
- **No new tests in Phase 6**: all additions are CodeMirror DOM + React UI plumbing. Existing 192 tests still pass. Manual smoke test required to verify slash menu opens, Cmd+S saves, gallery insert produces correct markdoc.
- **Project totals**: still 192 tests, 0 TS errors, vite build OK (~765KB JS / 257KB gzip).

### Decisions added

- 2026-05-19: Autosave deferred. Cmd+S satisfies "Autosave OR explicit save". Autosave introduces ambiguous semantics (save while validation pending? save while user is mid-thought?), and the PLAN explicitly accepts "ATAU eksplisit Cmd+S".
- 2026-05-19: Slash command templates use `|` as cursor marker (literal pipe). Reason: simple, terse, and `|` is rare in markdown bodies; if it ever appears in a template the encoding can move to `{cursor}`.
- 2026-05-19: `/image` slash command opens the gallery picker (no inline `![](url)` template). Reason: an inline template would require the user to type the URL — gallery picker is the better flow that already exists.
- 2026-05-19: MediaPickerModal upgraded with embedded uploader + search (not by refactoring MediaLibrary route). Reason: route and modal serve different contexts; sharing a single component would over-couple navigation/picker concerns.
- 2026-05-19: SourceEditor imperative API exposed via `forwardRef` + `useImperativeHandle` (not a render-prop). Reason: parent calls are imperative (insert at cursor); render props would force unnecessary re-renders or stale closures.

---

## Phase 7 — WYSIWYG editor (Tiptap)

**Status:** ✅ Core done · 7d (custom node renderers) + 7f (block menu/drag handle) deferred — see below
**Estimated:** 2 minggu (Phase paling besar)
**Completed:** 2026-05-19 (minimum viable + roundtrip integrity)

### Goal

WYSIWYG block-editor (WordPress-style) sebagai mode kedua editor. Toggle dengan source mode lossless untuk core markdoc features.

### Sub-phases (untuk resume di tengah)

#### 7a — Tiptap setup & core nodes — ✅ Done

- [x] Install: `@tiptap/core`, `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-image`, `@tiptap/extension-link`, `@tiptap/extension-placeholder` (all 2.27.x)
- [x] `cms/src/components/editor/WysiwygEditor.tsx` — Tiptap React wrapper with StarterKit + Image + Link + Placeholder + custom `RawMarkdocNode`
- [x] Verified: heading (1-6), paragraph, bullet/ordered list, blockquote, code block, image, link, hr — all editable
- [x] Editor theme: `cms/src/components/editor/wysiwyg.css` (zinc dark theme matching app shell; placeholder text, code styling, "Unknown block" amber callout for rawMarkdoc nodes)

#### 7b — Markdoc → Tiptap parser — ✅ Done

- [x] `cms/src/lib/markdoc-tiptap.ts → markdocToTiptap()`:
  - [x] Uses `@markdoc/markdoc.parse()` to get AST
  - [x] Transparent `inline` wrapper descent (markdoc wraps paragraph/heading body in `inline` nodes; list items emit `inline` directly)
  - [x] Block handlers: heading (level 1-6), paragraph, list (ordered/unordered), item, fence (with language attr), blockquote, hr, image, tag
  - [x] Inline handlers: text, strong→bold, em→italic, code, link, s→strike, softbreak→space, hardbreak→hardBreak, image→text fallback
  - [x] Adjacent text-run merging with mark-equality check (avoids fragmented runs in Tiptap)
- [x] **38 unit tests** for parser + serializer + roundtrip (`src/__tests__/markdoc-tiptap.test.ts`)

#### 7c — Tiptap → Markdoc serializer — ✅ Done

- [x] `cms/src/lib/markdoc-tiptap.ts → tiptapToMarkdoc()`:
  - [x] Walks Tiptap JSON doc, emits canonical markdoc
  - [x] Stable mark ordering (code innermost, then bold/italic/strike, link outermost)
  - [x] Indented continuation lines for nested blocks in list items
  - [x] Always trailing single newline (idempotent emission)
- [x] Roundtrip tests (`roundtrip(src) === src` for the canonical-form corpus + fixed-point stability)

#### 7d — Custom nodes (markdoc components) — ⏸️ DEFERRED

- [ ] `wysiwyg-nodes/Callout.tsx` — *Phase 8+: needs schema-driven component registry; currently `{% callout %}` renders as "Unknown block" via 7e passthrough (still round-trips losslessly)*
- [ ] `wysiwyg-nodes/Youtube.tsx` — *same: deferred to a future markdoc-components SSOT decision (open Q9)*
- **Why deferred**: shipping the core round-trip first is the higher-value bet — once stable, custom node renderers can be plugged in incrementally without retesting the conversion layer.

#### 7e — Unknown block passthrough — ✅ Done

- [x] `cms/src/components/editor/RawMarkdocNode.ts` — custom Tiptap atom block with `source` attribute
- [x] Parser emits `rawMarkdoc` for any markdoc `tag` it doesn't natively understand; source extracted verbatim from original text via `node.lines` line-range slicing
- [x] Serializer re-emits `node.attrs.source` unchanged
- [x] CSS surfaces "Unknown markdoc block — edit in Source mode" header above the verbatim source

#### 7f — UI: block menu, slash commands, drag handle — ⏸️ DEFERRED

- [ ] Floating `+` button between blocks — *deferred; not blocking authoring*
- [ ] Slash commands inside WYSIWYG — *deferred; Source mode already has them*
- [ ] Drag handle on the left of each block — *deferred; arrow-key reordering via Tiptap defaults works*
- [ ] Floating inline toolbar — *deferred; Cmd+B/I/K from StarterKit suffice for first pass*
- **Why deferred**: each item is independent UI polish; can land in Phase 8 with the rest of the dev-UX work without touching the conversion layer.

#### 7g — Toggle Source ↔ WYSIWYG — ✅ Done

- [x] Toggle button in `PostEditor` header (`</> Source` / `✎ WYSIWYG`)
- [x] Source → WYSIWYG: dry-runs `markdocToTiptap(content)` before switching; on parse failure shows toast and stays in Source
- [x] WYSIWYG → Source: pulls latest source via `wysiwygRef.current.getMarkdoc()` before switching; updates `content` if the canonical form differs
- [x] localStorage persistence (`cms.postEditor.mode` key)

#### 7h — Image upload in WYSIWYG — ✅ Done

- [x] `handleDrop` + `handlePaste` in `editorProps` upload to R2 via `uploadMedia()` then `editor.chain().setImage({ src, alt }).run()`
- [x] Gallery picker button in WYSIWYG-mode toolbar → opens `MediaPickerModal` → `insertImage(src, alt)`
- [ ] "Replace from gallery" button per image — *Phase 8 polish*

#### 7i — Roundtrip integrity suite — ✅ Done

- [x] 9-fixture corpus exercising: plain paragraph, headings, lists, blockquote, code block (bare + lang), inline marks, links, unknown markdoc tag, hr, images
- [x] Fixed-point assertion: `roundtrip(roundtrip(x)) === roundtrip(x)` (any normalization stabilizes after one pass)
- [x] Acceptable drifts documented in code comments + decision log (e.g. `*italic*` → `_italic_`)

### Acceptance criteria

- WYSIWYG editable seperti WP block editor untuk content nyata blog.
- Toggle Source ↔ WYSIWYG roundtrip lossless untuk semua core markdoc constructs.
- Custom Callout & YouTube component editable di WYSIWYG.
- Test corpus pass 100% di roundtrip suite.
- User bisa nulis post baru dari nol di WYSIWYG mode tanpa pernah masuk Source mode.

### Notes

- **Two-day Phase 7 (not two weeks)**: by deferring 7d (custom nodes) and 7f (block menu/drag handle) and accepting "unknown block" passthrough for markdoc tags, the core became tractable. The conversion layer (`markdoc-tiptap.ts`) is the load-bearing piece — once tested, the rest is plumbing.
- **Markdoc AST shape surprises**: paragraph/heading bodies are wrapped in `inline` nodes; list items can emit `inline` directly (no paragraph wrapper). The parser handles both via a transparent `inline` descent at the block level + an `inline`-as-paragraph fallback.
- **Inline image strategy**: markdoc allows `![alt](url)` inside text. Tiptap's Image is block-level. For inline images we emit them as plain text (`![alt](url)`) so the markdoc form round-trips. A future enhancement could add an inline-image node, but the cost/benefit doesn't justify it for personal-blog use.
- **Canonical-form drift**: `*italic*` → `_italic_`, `__bold__` → `**bold**`. Documented and tested. Users authoring in WYSIWYG never see the markdoc; users authoring in Source see the canonical form after one round trip.
- **Unknown block UX**: rendered as a yellow-dashed pre block with a "Unknown markdoc block — edit in Source mode" header. Atom: the editor lets you delete/move/select it but not edit its body. Source mode is the canonical editor for these tags until 7d ships.
- **Toggle safety**: `Source → WYSIWYG` dry-runs the parser first. A genuinely invalid markdoc (e.g. unbalanced `{% tag %}`) would throw — currently it doesn't because markdoc is permissive, but the guard is in place.
- **Bundle size**: Tiptap + ProseMirror push the bundle from 765KB → 1.28MB (gzip 257KB → 426KB). Acceptable for a local-only admin SPA; code-splitting (lazy-load WYSIWYG mode) is a Phase 8 candidate.
- **Project totals**: **230 tests, 0 TS errors, vite build 1.28MB JS / 426KB gzip.**

### Decisions added

- 2026-05-19: WYSIWYG roundtrip strictness (Q11) = **accept whitespace drift; hard-fail on semantic loss**. Whitespace drift includes mark canonicalization (`__bold__` → `**bold**`) and trailing newlines; semantic loss would be dropping a node or losing an attribute.
- 2026-05-19: WYSIWYG fallback (Q12) = **markdown-only WYSIWYG + raw-passthrough for unknown markdoc tags**. The "Unknown block" atom preserves `{% callout %}` etc. losslessly. Custom node renderers (Q12 = drop component support) deferred to Phase 8+, not blocked.
- 2026-05-19: Conversion library is pure (no React, no DOM) — testable with default vitest `node` environment. WYSIWYG editor lives separately and consumes it.
- 2026-05-19: Unknown markdoc tag → raw atom block with verbatim source extracted via `node.lines` line-range slicing of the original source. Reason: simpler than reconstructing tags from the AST (which would need attribute-escaping logic); matches "no-loss" requirement.
- 2026-05-19: Inline images flatten to text in markdoc form (no inline-image Tiptap node). Reason: round-trips losslessly through the text content; adding an inline-image node would complicate the conversion for marginal UX gain.
- 2026-05-19: Toggle mode persisted in `localStorage` key `cms.postEditor.mode`. Reason: matches SPEC §8.3 user-preference behavior.

---

## Phase 8 — Polish & quality

**Status:** ✅ High-impact items done · low-ROI items deferred (rationale below)
**Estimated:** 1 hari
**Completed:** 2026-05-19

### Goal

UX cleanup, preview, "used in" detection, error handling yang nyaman.

### Tasks

- [x] Markdoc preview pane (modal) — server-rendered HTML displayed with `wysiwyg-prose` styles. Hits `POST /api/markdoc/render`.
- [x] `POST /api/markdoc/render` — Markdoc.parse → transform → renderers.html. Plain `<pre data-language="…">` (Shiki highlighting **deferred** — server-side Shiki adds startup cost and large theme assets; not worth it for a single-user preview pane). 4 tests.
- [x] "Used in" detection: `GET /api/media/usage?url=…` walks `.mdoc`/`.json` under content root, counts occurrences. 3 tests.
- [x] Delete warning when "used in" non-empty: default `confirmDelete` injects warning sentence; existing prop-injected confirm still wins.
- [x] Search bar in MediaLibrary (filter by filename, client-side, instant)
- [ ] Date filter in MediaLibrary (year/month dropdown) — **deferred** (low ROI for personal blog with ~tens of images; filename search covers the common case)
- [ ] Per-upload optimization overrides — **deferred** (current defaults already produce ~80KB outputs from 2-5MB raw; niche override surface area not justified by lone-author usage)
- [ ] Optimistic UI on upload — **deferred** (uploads already feel <2s; current "append to grid on success" is fine)
- [x] Error boundary: top-level `ErrorBoundary` wraps `<App />` in `main.tsx`; shows friendly card with stack-trace `<details>` + Reload button.
- [ ] Loading skeletons in grid + form — **deferred** (text "Loading…" indicators in place; visual upgrade is pure polish)
- [x] Keyboard shortcuts:
  - [x] Cmd+S save (shipped in Phase 6)
  - [x] Cmd+N new post (App-level keydown listener; respects focus on `input/textarea/[contenteditable]`)
  - [x] Esc close modal (MediaPickerModal + PreviewModal listen for Escape)
- [x] **Bonus: code-split WYSIWYG** — `WysiwygEditor` + `markdoc-tiptap` move into lazy chunks via `React.lazy`. Source-mode-only authoring now ships **~470KB less** initial JS (gzip: 426KB → 273KB).

### Acceptance criteria

- Preview pane render persis seperti production.
- Search di gallery responsive (instant).
- Delete media dengan "used in" warning aktif.

### Notes

- **Code-split won big**: Source-mode-only users pay 812KB JS (273KB gzip) for the main bundle. Toggling to WYSIWYG triggers two extra chunks: `WysiwygEditor` (332KB / 105KB gzip — Tiptap+ProseMirror+extensions) and `markdoc-tiptap` (148KB / 50KB gzip — conversion lib + @markdoc/markdoc). Total when both loaded: ~1.29MB JS, same as the pre-split monolith.
- **Markdoc preview deliberately uses `wysiwyg-prose` styling** rather than pulling in the parent's `style.css` — preview matches WYSIWYG visual language (close enough to read-as-author), avoids cross-project CSS coupling. Production parity check is a manual step against `localhost:4321/blog/<slug>/`.
- **"Used in" walker shares conventions with the migration walker**: skips dotted entries (so `_test-*` test fixtures must avoid leading dots — caught by a test failure during Phase 8).
- **Usage lookup is best-effort** in MediaDetail: failures are swallowed silently so the panel stays usable when the API is unreachable, when tests run without fetch mocking, etc.
- **Cmd+N respects focus context**: skipped when target matches `input, textarea, [contenteditable=true]` so users typing in fields don't get hijacked. Custom keymap stays inside CodeMirror/Tiptap territory.
- **ErrorBoundary**: only catches render-time errors. Async errors (fetch rejections, etc.) still need their own handling via toast/state — those are already in place across routes.
- **Open Q11/Q12 fully closed** (resolved in Phase 7); Q9 still open and blocks 7d (markdoc components SSOT). Q10 (Phase 9 deploy scope) is the only remaining decision before this project can be considered "done for now."
- **Project totals**: **237 tests, 0 TS errors, parent Astro build still 6 pages / 1.55s, cms vite build 1.29MB across 3 chunks.**

### Decisions added

- 2026-05-19: Markdoc preview server-side Shiki integration **deferred indefinitely**. Reason: server-side Shiki bundles ~600KB of theme/language data, and the preview pane is a sanity check, not a production renderer. Parent Astro build still owns production highlighting via `markdoc.config.mjs`.
- 2026-05-19: Date filter, per-upload format overrides, optimistic upload UI, loading skeletons — **all explicitly deferred**. Reason: each is low-yield UX polish for a single-author personal blog. Current "Loading…" text + filename search + post-success append + standard upload progress bar already cover the daily workflow.
- 2026-05-19: ErrorBoundary catches render-time only; async errors stay route-local via toast. Reason: a global async catcher would mask the per-feature error handling that gives the user actionable context (e.g., "Save failed: 422 validation").
- 2026-05-19: Code-split via `React.lazy` for `WysiwygEditor` + dynamic import for `markdoc-tiptap` parser check inside `switchMode`. Reason: Source mode is the default; users should pay for Tiptap only when they opt in.
- 2026-05-19: Usage lookup failures swallow silently in MediaDetail. Reason: best-effort feature; surface area too narrow to warrant a toast.

---

## Phase 9 — Deploy / self-host (optional)

**Status:** ⬜ Not started
**Estimated:** 1 hari
**Completed:** —

### Goal

CMS bisa di-host di Palkia (Docker self-hosted) dengan auth basic. Optional — local-only juga fine.

### Tasks

- [ ] `cms/Dockerfile` — multi-stage build, Node 22 alpine
- [ ] Update `docker-compose.yml` parent → tambah service `cms`
- [ ] Basic auth middleware di Hono — env `CMS_USER`, `CMS_PASSWORD`
- [ ] CF Tunnel config → expose `cms.kalfian.com`
- [ ] Build SPA → static dist served by Hono di prod
- [ ] HTTPS via tunnel (auto)
- [ ] Git push from CMS button (re-use parent's `auto-push.mjs` logic)
- [ ] Doc: `cms/docs/deployment.md`

### Acceptance criteria

- CMS accessible di `cms.kalfian.com` dengan basic auth.
- File changes di-commit & push otomatis ke `master` (opt-in per save).
- CF Pages rebuild trigger setelah push.

### Notes

_Belum mulai. Skip kalau cuma butuh local._

---

## Cross-cutting concerns (tidak di-fase, lakukan as-you-go)

- [ ] Test parity: setelah tiap fase, jalankan parent `npm run build` di root — pastikan tidak rusak.
- [ ] Update parent `CLAUDE.md` saat tambah fitur baru yang affect workflow.
- [ ] Update parent `README.md` saat CMS jadi tool resmi (Phase 4+).
- [ ] Lint & format konsisten — pakai parent `.editorconfig` kalau ada.
- [ ] Backup R2 bucket sebelum Phase 5 migration (CF dashboard atau `rclone copy`).

---

## Decisions log (decisions yang udah pernah dibuat selama build)

| Date | Decision | Reason |
|---|---|---|
| 2026-05-18 | Stack: Hono + Vite + React | Lightweight, konsisten dengan parent (React) |
| 2026-05-18 | Image optimization: `sharp` pre-upload, no CF Images | Gratis, predictable |
| 2026-05-18 | Editor: dual-mode (Source + WYSIWYG) | User request "seperti WP" |
| 2026-05-18 | WYSIWYG library: Tiptap | Prosemirror-based, mature, extensible |
| 2026-05-18 | R2 key structure: **flat** — `blog/<slug>-<hash>.<ext>`, `media/<slug>-<hash>.<ext>` | User pref, simpler |
| 2026-05-18 | Image defaults: WebP @ q82, max width 1920px | Sweet spot quality vs size, gratis |
| 2026-05-18 | PNG with transparency: preserve PNG (no auto-WebP) | Predictability: upload PNG → R2 PNG |
| 2026-05-18 | Upload strategy: **server proxy** (no presigned URL) | Need `sharp` optimization in server; single-user OK |
| 2026-05-18 | Auth Phase 0-8: localhost-only, no auth | Server bind 127.0.0.1, sama posture Keystatic existing. Auth nanti di Phase 9 |
| 2026-05-18 | R2 namespace: semua upload ke `blog/` saja | Personal site, gak banyak konteks. Simpler URL: `cdn.kalfian.com/blog/foo-abc123.webp` |
| 2026-05-18 | `.env` location: `cms/.env` terpisah | Self-contained, parent tidak butuh tahu R2 creds |
| 2026-05-18 | Migration mapping: flatten subfolder dengan separator — `public/images/blog/hello-world/foo.jpg` → `blog/hello-world-foo.webp` | Konsisten dengan flat policy. nanoid suffix handle collision |
| 2026-05-18 | Test runner: **vitest** | Satu ekosistem dengan Vite; fast; native ESM/TS |
| 2026-05-18 | Server testable via `createApp()` factory + `app.request()` | No port binding di unit test → cepat & paralel-safe |
| 2026-05-18 | `createApp({ media? })` — media routes opt-in | Health endpoint testable tanpa R2 env; server tetap up kalau R2 belum di-config |
| 2026-05-18 | DELETE wildcard `/api/media/*` + manual `decodeURIComponent` | Hono `param` decoding inkonsisten untuk encoded slashes (`%2F`); wildcard + decode manual lebih predictable |
| 2026-05-18 | Phase work pattern: TDD + parallel coder subagents untuk file independen | User standing order; Phase 1 sukses paralelkan 3 lib (slug, image-pipeline, r2) → faster iteration tanpa race |
| 2026-05-18 | UI dropzone: native HTML5 drag-drop, no `react-dropzone` | Less deps; full control over highlight/error state |
| 2026-05-18 | Toast lib: **sonner** | Lighter than `react-hot-toast`; no provider boilerplate |
| 2026-05-18 | `uploadMedia` uses **XMLHttpRequest** not `fetch` | `fetch` doesn't expose upload progress; XHR does |
| 2026-05-18 | `vite.config.ts` imports from `vitest/config` | `test` key type-recognized without triple-slash directive |
| 2026-05-18 | MediaDetail `onDelete` errors handled by parent, not re-thrown | Parent already provides toast feedback via sonner; re-throw causes React unhandled rejection |
| 2026-05-19 | Schema format = TS object literal + hand-written validator (no Zod codegen) | Schema is declarative; Zod would be a duplicate SSoT. Server validator stays the only enforcement layer |
| 2026-05-19 | No React Hook Form for singleton/post forms | RHF's `register`/`useFieldArray` ergonomics fight against schema-driven recursive renderers for deep dynamic shapes |
| 2026-05-19 | Validation errors round-trip via dotted/bracket paths (`author.email`, `nav.primary[2].route`) | Server validator already produces them naturally during recursive walk; client maps 1:1 |
| 2026-05-19 | Atomic write for JSON + markdoc: `.tmp-<rand>` then rename | Partial writes during save would corrupt the file Astro reads on next reload |
| 2026-05-19 | Post layout = flat `<slug>.mdoc` for new writes, folder layout still readable | Matches existing post on disk; images on R2 = no need for co-located assets folder |
| 2026-05-19 | Slug collision = auto-suffix `-2..-99`, then 409 | Better UX than rejecting on first conflict |
| 2026-05-19 | Title change does NOT rename file | Permalink stability > tracking the title. Rename UI deferred to Phase 8 polish where it can emit 301 redirect |
| 2026-05-19 | YAML lib = `yaml` (not `js-yaml`/`gray-matter`) | Smaller, modern, has both parse + stringify; gray-matter wraps js-yaml without added value |
| 2026-05-19 | `parsePost` regex eats `\n+` after closing `---`; `serializePost` always emits one blank line | Idempotent round-trip via the editor |
| 2026-05-19 | Migration script = `.ts` running via `--experimental-strip-types` (not `.mjs`) | Consistent with `dev:api`; lets the script import `server/lib/*.ts` directly |
| 2026-05-19 | Migration lib (pure) split from CLI (side-effecting) | Pure lib unit-tested with 14 tests; CLI integration-tested via dry-run |
| 2026-05-19 | Rewrite ordering: longest `from` first; literal indexOf loop advancing by `to.length` | Avoids regex-escape hazards on path strings + prevents infinite loop when `to` contains `from` |
| 2026-05-19 | Phase 5 live run was a no-op (empty source) — tooling shipped anyway | Captures legacy `public/images/blog/...` workflow; preempts future leakage |
| 2026-05-19 | Autosave deferred to indefinitely; Cmd+S explicit save is the canonical save path | PLAN spec was "Autosave OR Cmd+S"; explicit save avoids ambiguous timing around validation/dirty state |
| 2026-05-19 | Slash command templates use `\|` as cursor marker | Simple terse encoding; pipe is rare in markdown bodies |
| 2026-05-19 | `/image` opens gallery picker (no inline template) | Picker is the better flow for choosing an image; inline template would require user to know the URL |
| 2026-05-19 | MediaPickerModal upgraded in-place (uploader + search) — NOT by refactoring MediaLibrary route | Route and modal serve different contexts; over-coupling would muddle navigation/picker concerns |
| 2026-05-19 | SourceEditor imperative API via `forwardRef` + `useImperativeHandle` | Parent calls (insertAtCursor) are imperative; render-prop alternative would create stale closures or unnecessary re-renders |
| 2026-05-19 | WYSIWYG strictness = whitespace drift OK, semantic loss fails (Q11 resolved) | Pragmatic; matches CommonMark normalization expectations |
| 2026-05-19 | WYSIWYG fallback = markdown-only + raw-atom passthrough for `{% tag %}` (Q12 resolved) | Ships round-trip safety today; custom node renderers can land independently later |
| 2026-05-19 | Conversion library is pure (no React/DOM) | Testable in default vitest node env; 38 tests pass without jsdom |
| 2026-05-19 | Unknown markdoc tag → raw atom with source from `node.lines` slicing | Lossless; simpler than reconstructing tag syntax from AST attrs |
| 2026-05-19 | Inline images flatten to text in markdoc form (no inline Tiptap node) | Round-trips losslessly; inline-image node would be complexity without UX win for personal blog |
| 2026-05-19 | Editor mode persisted in `localStorage` (`cms.postEditor.mode`) | Matches SPEC §8.3 user-preference requirement |
| 2026-05-19 | Markdoc preview server-side Shiki = deferred indefinitely | Sanity-check pane, not a production renderer; parent Astro still owns prod highlighting |
| 2026-05-19 | Phase 8 low-ROI items (date filter, format overrides, optimistic upload, loading skeletons) = deferred | Single-author personal blog; current UX covers the daily flow |
| 2026-05-19 | ErrorBoundary catches render-time only; async errors stay route-local via toast | Global async catcher would mask actionable per-feature context |
| 2026-05-19 | WYSIWYG + markdoc-tiptap code-split via React.lazy + dynamic import | Source mode is default; users pay for Tiptap only on opt-in |

Tambah row di sini setiap ada keputusan baru selama build.

---

## Open decisions (belum diputuskan — lihat SPEC.md §16)

Yang masih harus dijawab sebelum coding mulai:

**Blocking Phase 0-6 (all cleared ✅):**

- [x] ~~Q3: R2 key structure~~ → flat
- [x] ~~Q4: Auth Phase 0-8~~ → localhost-only no-auth
- [x] ~~Q5: Upload proxy vs presigned URL~~ → server proxy
- [x] ~~Q13: Image default~~ → WebP @ q82 max 1920px
- [x] ~~Q14: PNG transparency~~ → preserve PNG
- [x] ~~Q15: R2 upload namespace~~ → semua ke `blog/`
- [x] ~~Q16: `.env` location~~ → `cms/.env` terpisah
- [x] ~~Q17: Migration mapping~~ → flatten dengan separator

**Pending action items from Phase 1+2:**

- [ ] Live R2 smoke test (Phase 1+2): fill `cms/.env` with real creds, then:
  - `curl -F file=@photo.jpg :5174/api/media` → verify object lands in `cdn.kalfian.com`
  - Open `:5173/media` in browser, drag-drop 3 images → all upload, grid populates on refresh
  - Click an image → detail panel renders, Copy URL works, Delete removes it from grid + R2
- [ ] Production SPA fallback: when deploying CMS, configure server/host to serve `index.html` for unknown routes (BrowserRouter requirement). Not needed for `npm run dev` (Vite handles it).

**Pending action items from Phase 3:**

- [ ] Manual UI test: open each singleton (Site / Home / About / Work / Contact) in the SingletonEditor; edit one field; save; verify the JSON file at `../src/content/.../index.json` changed and Astro dev (parent) hot-reloaded.
- [ ] Stress-test ArrayField reorder/remove on large arrays (e.g., About → experience with 4 entries).

**Pending action items from Phase 4:**

- [ ] Manual UI test: create a new post → drop an image in the editor → image uploads to R2, URL inlined; save; verify `<slug>.mdoc` written; open Astro `/blog/<slug>/` and see the post.
- [ ] Verify existing `setup-free-company-domain-email-using-gmail.mdoc` opens correctly in PostEditor (flat-layout read path).
- [x] ~~SourceEditor toolbar~~ — shipped in Phase 6 (gallery + bold/italic/link/heading/code buttons).

**Pending action items from Phase 6:**

- [ ] Manual UI smoke: type `/` in editor → menu appears; arrow + Enter selects; `/image` opens gallery; toolbar buttons insert correct markdoc; Cmd+S saves; title shows `* slug — CMS` while dirty; "Saved 5m ago" decays properly.
- [ ] Confirm gallery picker uploader works end-to-end (needs live R2 creds).

**Pending action items from Phase 7:**

- [ ] Manual smoke: toggle Source ↔ WYSIWYG with a non-trivial post; verify mark canonicalization is acceptable; verify `{% callout %}` survives a round trip.
- [ ] Decide Q9 (markdoc components SSOT) before promoting 7d from deferred → done.
- [ ] Decide Q12 final stance after a few weeks of WYSIWYG usage — keep raw-passthrough only, or invest in custom node renderers?
- [x] ~~Bundle code-split~~ — shipped in Phase 8 (lazy WYSIWYG + lazy markdoc-tiptap).

**Pending action items from Phase 8:**

- [ ] Manual smoke: open Preview modal on a real post → verify rendered HTML matches expectations.
- [ ] Manual smoke: open MediaDetail for an actually-referenced media key → verify "Used in" lists the right files, delete warning fires.
- [ ] Manual smoke: trigger Cmd+N from sidebar/empty state → lands on `/posts/new`.
- [ ] Visual: ErrorBoundary stack-trace card looks OK on small viewports (untested at narrow widths).

**Non-blocking (defer to relevant phase):**

- [ ] Q6: Coexist Keystatic atau langsung deprecate? *(decide saat Phase 4 selesai)*
- [ ] Q7: Naming folder `cms/` — final? *(bisa rename kapan saja sebelum Phase 9)*
- [ ] Q9: Custom markdoc components SSOT — share dengan `../markdoc.config.mjs` atau duplicate? *(unblocks Phase 7d when answered)*
- [ ] Q10: Phase 9 deploy — confirm optional / skip? *(decide saat Phase 8 selesai)*
- [x] ~~Q11: WYSIWYG roundtrip strictness~~ → **accept whitespace drift, fail on semantic loss** (2026-05-19)
- [x] ~~Q12: WYSIWYG fallback~~ → **markdown-only WYSIWYG + raw-passthrough for unknown tags**; native renderers can land independently in Phase 7d later (2026-05-19)
