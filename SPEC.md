# Custom CMS — Spec

Status: **Draft v0.1** — belum disetujui untuk implementasi. Banyak open questions di Section 16.

Lokasi project: `cms/` (folder ini). Semua kode, doc, dan asset CMS ada di sini.

---

## 1. Goal & non-goals

### Goal

CMS internal untuk `kalfian.com` yang:

1. Menulis & edit blog posts (`.mdoc` di `../src/content/blog/`) dengan editor markdoc yang nyaman.
2. **Upload image langsung ke R2** (bukan ke filesystem project) — drag-drop di editor langsung naik ke `kalfian-personal` bucket, public URL di-inject ke konten.
3. **Media library WordPress-style**: browse semua image di R2, search, reuse di post lain, hapus.
4. Edit JSON singletons (`site/`, `pages/home`, `pages/about`, dst.) dengan form yang sesuai schema.
5. Dev-friendly: jalan lokal, edit → save → langsung tertulis ke file di repo parent → tinggal `git commit && push`.

### Non-goals (sengaja tidak dibikin)

- **Multi-user / role-based auth.** Single-user, local-first.
- **Visual page builder (drag-drop block layout).** Kontennya markdoc, bukan blok visual.
- **Live deploy.** Tetap manual `git push` → CF Pages rebuild. CMS tidak push otomatis (Phase ≥2).
- **Mirror semua fitur Keystatic.** Hanya yang dipakai aktual (blog + singleton pages).
- **Hosted/cloud version.** Jalan di mesin lokal user. Hosting opsional (Phase ≥3).

---

## 2. Kenapa bukan Keystatic

Yang kurang dari Keystatic (yang jadi motivator bikin sendiri):

| Gap | Dampak |
|---|---|
| Tidak ada global media library | Tiap image field jadi dropzone terpisah; tidak bisa reuse image antar post |
| Image storage filesystem-only | Bloat repo; harus pakai watcher/sync untuk R2 |
| Schema didefinisikan di TypeScript | Tambah field = edit code, restart dev server |
| Editor Prosemirror-based, butuh hack untuk custom markdoc components | Kurang fleksibel untuk syntax markdoc lanjutan |

Yang **akan tetap hilang** kalau bikin sendiri (cost yang dibayar):

- Maintenance editor markdoc sendiri (Keystatic udah handle Prosemirror integration).
- Tidak ada community plugin/ecosystem.
- Update major-version markdoc/astro butuh patch CMS sendiri.

**Trade-off jujur:** bikin sendiri = full control + lebih cocok ke kebutuhan, tapi tambah ~2-3 ribu LOC yang harus dimaintain seumur project. Worth it kalau pemakaian aktif & lama; tidak worth kalau cuma "kepingin".

---

## 3. Arsitektur ringkas

```
┌──────────────────────────────────────────────────┐
│                Browser (localhost:5173)          │
│  ┌────────────────────────────────────────────┐  │
│  │  Admin SPA (React)                          │  │
│  │  - Posts list / editor                      │  │
│  │  - Media library                            │  │
│  │  - Singleton form editors                   │  │
│  └────────────────────────────────────────────┘  │
└────────────────────────┬─────────────────────────┘
                         │ HTTP (JSON + multipart)
                         ▼
┌──────────────────────────────────────────────────┐
│           Hono server (localhost:5174)            │
│  ┌────────────────────────────────────────────┐  │
│  │  /api/posts       file I/O ../src/content   │  │
│  │  /api/singletons  file I/O ../src/content   │  │
│  │  /api/media       R2 list/put/delete        │  │
│  │  /api/schema      serve schema definitions  │  │
│  └────────────────────────────────────────────┘  │
└──────────┬───────────────────────────────┬───────┘
           │ fs                            │ S3 API
           ▼                               ▼
  ../src/content/**                  Cloudflare R2
  (.mdoc, .json files)               (kalfian-personal)
```

**2 proses lokal:** Vite dev server (UI, port 5173) + Hono backend (API, port 5174). Vite proxy `/api/*` ke Hono. Output build SPA: static bundle, served oleh Hono di production (kalau di-host) atau dipakai lokal saja.

---

## 4. Struktur folder

```
cms/
├── SPEC.md                          ← file ini
├── README.md                        ← getting started (Phase 1+)
├── package.json                     ← deps & scripts terpisah dari parent
├── tsconfig.json
├── vite.config.ts
├── index.html                       ← SPA entry
│
├── server/                          ← Hono API
│   ├── main.ts                      ← bootstrap server
│   ├── routes/
│   │   ├── posts.ts                 ← CRUD .mdoc
│   │   ├── singletons.ts            ← CRUD JSON
│   │   ├── media.ts                 ← R2 proxy + listing
│   │   └── schema.ts                ← serve schema definitions
│   ├── lib/
│   │   ├── r2.ts                    ← aws4fetch wrapper
│   │   ├── markdoc.ts               ← parse/serialize .mdoc + frontmatter
│   │   └── paths.ts                 ← resolve ../src/content paths safely
│   └── schemas/                     ← TypeScript schemas (NOT runtime config)
│       ├── post.ts
│       ├── site.ts
│       ├── home.ts
│       └── ...
│
├── src/                             ← React admin SPA
│   ├── main.tsx
│   ├── App.tsx
│   ├── routes/
│   │   ├── PostsList.tsx
│   │   ├── PostEditor.tsx
│   │   ├── MediaLibrary.tsx
│   │   └── SingletonEditor.tsx
│   ├── components/
│   │   ├── editor/
│   │   │   ├── MarkdocEditor.tsx    ← CodeMirror wrapper
│   │   │   ├── MarkdocPreview.tsx
│   │   │   └── ImageInsertModal.tsx
│   │   ├── media/
│   │   │   ├── MediaGrid.tsx
│   │   │   ├── MediaUploader.tsx
│   │   │   └── MediaDetail.tsx
│   │   └── form/                    ← schema-driven form fields
│   │       ├── TextField.tsx
│   │       ├── ArrayField.tsx
│   │       ├── ObjectField.tsx
│   │       └── ImageField.tsx
│   ├── lib/
│   │   ├── api.ts                   ← fetch wrappers
│   │   └── schemas.ts               ← shared type defs
│   └── styles/
│       └── app.css
│
└── docs/
    ├── decisions.md                 ← ADR log
    ├── schema-format.md             ← cara nambah field/singleton baru
    └── deployment.md                ← (Phase ≥3) kalau mau host
```

---

## 5. Tech stack

| Layer | Pilihan | Alasan |
|---|---|---|
| **Backend** | Hono + Node 22 | Lightweight, fetch-based, gampang deploy ke berbagai runtime kalau nanti perlu |
| **Frontend** | React 19 + Vite | Konsisten dengan parent project (yang udah pakai `@astrojs/react`) |
| **Editor (source mode)** | CodeMirror 6 + markdoc syntax highlighting | Plain text editing, fast, predictable. Phase 1. |
| **Editor (WYSIWYG mode)** | Tiptap (Prosemirror-based) + markdoc serializer | Rich text seperti WP. Phase 2 — scope besar (lihat Section 8). |
| **Markdoc preview** | `@markdoc/markdoc` (server-side render → HTML) | Library official |
| **Form** | React Hook Form + Zod | Type-safe, sudah industry-standard |
| **R2 client** | `aws4fetch` | Tiny (~6KB), R2-friendly, fetch-based |
| **Image processing** | `sharp` | Native, fast (libvips). Resize/convert/compress pre-upload |
| **File I/O** | Native `node:fs/promises` | No deps |
| **Styling** | Tailwind 3 (config terpisah) | Konsisten dengan parent |
| **Dev orchestration** | `concurrently` | Run Vite + Hono paralel |

**Yang dihindari:**

- Next.js / SvelteKit — overkill untuk admin SPA single-user.
- Prosemirror / TipTap / Lexical — terlalu kompleks untuk markdoc (Phase 1).
- Drizzle / Prisma — gak ada database; semua file-based.
- Astro SSR adapter di parent — tetap pure SSG. CMS = project terpisah.

---

## 6. Content model & schema

CMS perlu tahu shape tiap content type. **Schema = TypeScript file** di `server/schemas/`, di-serve via `/api/schema/:name`. Form di-generate otomatis.

### Format schema (proposal — bukan Zod murni, lebih declarative)

```typescript
// server/schemas/post.ts
export default {
  type: 'collection',
  path: '../src/content/blog/*',
  format: 'mdoc',
  slugField: 'title',
  fields: {
    title:       { type: 'text', required: true },
    description: { type: 'text', multiline: true, min: 20, max: 200 },
    publishedAt: { type: 'date', default: 'today' },
    updatedAt:   { type: 'date' },
    coverImage:  { type: 'image', optional: true },
    tags:        { type: 'array', of: { type: 'text' } },
    draft:       { type: 'boolean', default: false },
    content:     { type: 'markdoc', primary: true },
  },
};
```

```typescript
// server/schemas/site.ts
export default {
  type: 'singleton',
  path: '../src/content/site/index.json',
  format: 'json',
  fields: {
    name: { type: 'text' },
    url:  { type: 'url' },
    description: { type: 'text', multiline: true },
    author: {
      type: 'object',
      fields: {
        name: { type: 'text' },
        email: { type: 'text' },
        // ...
      },
    },
    // ...
  },
};
```

### Field types yang harus didukung (minimum)

- `text` (single-line / multiline)
- `url`
- `date`
- `boolean`
- `integer`
- `select` (options[])
- `image` (returns R2 URL string)
- `array` (of any field)
- `object` (nested fields)
- `markdoc` (rich editor)

### Penanganan content collections vs singletons

| Aspek | Collection (blog) | Singleton (site, home, about, ...) |
|---|---|---|
| Path | `../src/content/blog/<slug>/index.mdoc` | `../src/content/<name>/index.json` |
| Listing UI | Table view + create button | Direct edit |
| Slug | Auto dari `title` field | N/A |
| Frontmatter | YAML di `.mdoc` | Whole file = JSON |

---

## 7. Storage: filesystem + R2

### Filesystem (text content)

- CMS server **hanya** boleh read/write di `../src/content/**` (parent project). Validasi path di `server/lib/paths.ts` (cegah `..` traversal di luar allowed roots).
- Hapus file (delete post) = `fs.unlink` + cleanup folder kosong.
- Tidak ada git ops otomatis — user `git commit && git push` manual (Phase 1).

### R2 (binary assets)

- Bucket: `kalfian-personal`.
- Public URL: `https://cdn.kalfian.com/` (custom domain → bucket).
- Key convention (**flat structure**, no yyyy/mm hierarchy):
  - Blog images: `blog/<slug>-<hash>.<ext>`
  - Generic media: `media/<slug>-<hash>.<ext>`
- Hash: 6-char nanoid suffix → wajib (jaga uniqueness karena flat).
- Server pakai S3 API via `aws4fetch`. Credentials di `.env`:
  - `R2_ACCOUNT_ID`
  - `R2_ACCESS_KEY_ID`
  - `R2_SECRET_ACCESS_KEY`
  - `R2_BUCKET_NAME=kalfian-personal`
  - `R2_PUBLIC_URL=https://cdn.kalfian.com`

### Upload flow

```
Browser drag image → POST /api/media (multipart)
   │
   ▼
Hono receives file
   ├─ validate (mime, size, max raw size)
   ├─ OPTIMIZE via sharp (see Section 7.1)
   ├─ compute hash on OPTIMIZED bytes, build R2 key
   ├─ PUT optimized file to R2 via aws4fetch
   └─ return { url, key, size, originalSize, format, width, height }
   │
   ▼
Editor menerima URL → insert ke markdoc: `![alt](URL)`
```

### 7.1 Image optimization (pre-upload)

**R2 = pure storage, tidak punya transform-on-the-fly.** Optimization dilakukan di Hono server pakai `sharp` (libvips bindings — cepat, native).

**Default pipeline per upload:**

| Step | Aksi | Konfigurasi |
|---|---|---|
| 1. Decode | Auto-detect format input | jpg/png/webp/avif/gif → diterima; svg → passthrough (sudah text) |
| 2. Auto-rotate | EXIF orientation honor | `sharp().rotate()` |
| 3. Resize | Max dimension cap | `width <= MAX_WIDTH` (default 1920px), preserve aspect, no upscale |
| 4. Convert | Force format efisien | WebP default; AVIF opsional (lebih kecil, encode lebih lambat) |
| 5. Compress | Quality target | WebP `quality: 82`, effort 4. AVIF `quality: 60`, effort 4 |
| 6. Strip metadata | Hapus EXIF/IPTC | `.withMetadata({})` (only safe fields) |
| 7. Hash & upload | nanoid suffix, key build | Hash dari **optimized** bytes, bukan original |

**Default target:** ~70-150KB untuk cover image 1200×630 (vs raw 2-5MB). Untuk inline image 800px lebar: ~30-80KB.

**Hard limits (rejected dengan error):**

- Raw upload `> 20MB` → reject (jaga RAM server).
- Hasil optimized `> 2MB` → warning di response, tapi tetap upload.
- Mime di luar whitelist (`image/jpeg|png|webp|avif|gif|svg+xml`) → reject.

**Special cases:**

- **SVG**: bypass `sharp`, upload as-is dengan sanitization (strip `<script>`, `onerror=`, dll. pakai `dompurify` — security karena R2 file di-serve dari `cdn.kalfian.com` yang share cookie domain dengan kalfian.com).
- **GIF (animated)**: convert ke WebP animated (`sharp` supports). Atau bypass kalau user toggle "keep original" di uploader.
- **PNG dengan transparency**: **preserve PNG** (no auto-convert). Sharp tetap optimize (resize + recompress) tapi output extension tetap `.png`. Decision basis: jaga predictability — kalau user upload PNG, file di R2 tetap PNG.

**Filename & extension:**

- Original: `holiday-photo.JPG` → optimized: `holiday-photo-a1b2c3.webp` (extension berubah sesuai output format).
- Original filename slug-ified (`Holiday Photo!.JPG` → `holiday-photo-a1b2c3.webp`).

**Konfigurasi via env:**

```bash
# .env
CMS_IMAGE_MAX_WIDTH=1920       # max long-edge (px)
CMS_IMAGE_FORMAT=webp          # webp | avif | keep
CMS_IMAGE_QUALITY=82           # 1-100
CMS_IMAGE_MAX_RAW_BYTES=20971520  # 20MB reject threshold
```

**Per-upload override (Phase 2):** uploader UI bisa expose "Keep original format" / "Higher quality" checkbox untuk case khusus (mis. ilustrasi yang quality sensitive).

**Responsive variants (Phase ≥2, bukan Phase 1):**

Saat ini Phase 1: **1 file per upload** (optimized version saja). Tidak generate `@2x` / `@3x` atau multiple widths.

Phase ≥2 opsi:

- Generate 3 width variants (mis. 480 / 960 / 1920), build srcset di renderer.
- Atau: tetap 1 file, switch ke Cloudflare Image Resizing kalau pengen variants on-the-fly.

**Kenapa bukan Cloudflare Images / Image Resizing?**

- CF Images = $5/mo + $1 per 100k delivery. Untuk personal blog dengan traffic rendah, overkill.
- CF Image Resizing butuh Pro plan ($20/mo).
- Sharp pre-upload = $0, predictable, R2 tetap simple. Trade-off: ada CPU di server saat upload (sub-detik di laptop modern untuk image normal).
- Migrasi ke CF Images nanti tetap mungkin (just point `R2_PUBLIC_URL` ke CF Images URL pattern).

**Kenapa proxy lewat server, bukan presigned PUT URL?**

- Server bisa validasi mime/size sebelum upload (tidak buang slot R2 untuk upload invalid).
- Server bisa compute hash & rename consistent.
- Browser tidak pernah pegang R2 credentials atau signed URL — cleaner threat model.
- Trade-off: file lewat 2 hop. Untuk image kecil (sub-MB) gak terasa di lokal.

### List media flow

```
Frontend → GET /api/media?prefix=blog/&limit=50
   │
   ▼
Hono → aws4fetch S3 ListObjectsV2
   ├─ paginate
   └─ return [{ key, size, lastModified, url }]
```

---

## 8. Editor markdoc (dual-mode: Source + WYSIWYG)

Editor punya **2 mode**, user bisa toggle anytime (seperti WP block editor ↔ code editor):

```
┌─────────────────────────────────────────────────┐
│  Post: Hello World         [✎ WYSIWYG] [</> Source] │
├─────────────────────────────────────────────────┤
│                                                  │
│   (konten — render sesuai mode aktif)            │
│                                                  │
└─────────────────────────────────────────────────┘
```

Single source of truth: **markdoc string** di file `.mdoc`. Kedua mode bidirectional serialize ke string yang sama.

### 8.1 Source mode (CodeMirror 6) — **Phase 1**

- Plain text markdoc syntax — user nulis `{% callout %}...{% /callout %}` langsung.
- Syntax highlighting: markdown grammar (bawaan CodeMirror) + custom rule untuk markdoc tags (`{% %}`).
- **Slash commands** (ketik `/` di awal baris): menu — Heading, Image, Callout, Code block, dst.
- **Paste/drag image**: intercept → upload ke R2 → replace dengan `![alt](url)` markdoc.
- **Insert from gallery** button di toolbar: buka MediaLibrary modal → klik image → insert.
- Resizable, line numbers optional.

### 8.2 WYSIWYG mode (Tiptap) — **Phase 2**

WordPress block-editor style. Block-based, rich rendering.

**Library: Tiptap (Prosemirror-based).** Alasan:
- Mature, well-documented.
- Schema extensible — bisa define node type untuk tiap markdoc component.
- Bundle size acceptable (~80KB gzip core, modular).
- Active maintenance.

**Block types** (map 1:1 dengan markdoc AST):

| Tiptap Node | Markdoc |
|---|---|
| `heading` (h1-h6) | `# … ###### …` |
| `paragraph` | `text paragraph` |
| `bulletList` / `orderedList` | `- …` / `1. …` |
| `image` | `![alt](url)` |
| `codeBlock` (with language) | `` ```lang … ``` `` |
| `blockquote` | `> …` |
| `horizontalRule` | `---` |
| `link` (inline mark) | `[text](url)` |
| `strong` / `em` / `code` (inline) | `**` / `_` / `` ` `` |
| `callout` (custom node) | `{% callout type="info" %} … {% /callout %}` |
| `youtube` (custom node) | `{% youtube videoId="…" /%}` |

**Serializer/parser:**

- **Parse** (markdoc → Tiptap doc): pakai `@markdoc/markdoc` parse → AST → walk → emit Tiptap JSON. Sekali, saat enter WYSIWYG mode.
- **Serialize** (Tiptap → markdoc): walk Tiptap doc → emit markdoc string. Setiap save / saat toggle ke source mode.
- **Roundtrip safety**: harus lossless untuk node types yang didukung. Kalau ada markdoc tag yang TIDAK didukung WYSIWYG (mis. custom component baru), tampilkan sebagai "Unknown block" placeholder yang preserve raw markdoc — gak hilang saat save.

**WordPress-like UX:**

- Block menu: klik `+` di antara block → pilih block type
- Slash commands juga jalan: `/heading`, `/image`, `/callout`
- Drag handle di kiri tiap block (reorder)
- Floating toolbar untuk inline formatting (bold/italic/link)
- Image block: dropzone built-in + "Replace from gallery" button

### 8.3 Toggle mode

- Toggle button di toolbar.
- **Source → WYSIWYG**: parse markdoc; kalau parse error, tampilkan toast & tahan di source mode.
- **WYSIWYG → Source**: serialize ke markdoc; show diff kalau roundtrip menghasilkan perubahan formatting unintended.
- User preference (last-used mode) di-save ke localStorage.

### 8.4 Preview pane (terpisah dari edit mode) — **Phase 2**

- Tombol "Preview" buka tab/iframe yang render markdoc dengan **CSS production** (`/assets/css/style.css` dari parent).
- Server endpoint `POST /api/markdoc/render` terima body markdoc, return HTML.
- Pakai `@markdoc/markdoc` + Shiki untuk code blocks (sama dengan parent `markdoc.config.mjs`).
- Berbeda dengan WYSIWYG: preview itu read-only & match style produksi 100%; WYSIWYG editable tapi style-nya editor (bukan production CSS).

### 8.5 Custom components

- Schema CMS define komponen apa saja yang allowed di `markdoc` field (Callout, YouTube, dst.).
- **Source mode**: expose component palette → user pilih → insert markdoc tag.
- **WYSIWYG mode**: tiap allowed component = registered Tiptap node dengan custom render. Definisi node di `src/components/editor/wysiwyg-nodes/`.
- Definisi shared dengan parent `../markdoc.config.mjs` (Phase ≥2: extract ke `cms/shared/markdoc-components.ts` agar SSOT).

### 8.6 Honest trade-off WYSIWYG

WYSIWYG markdoc is the **single biggest scope item** di CMS ini:

- Tiptap schema design + custom nodes untuk tiap markdoc component: ~2-4 hari.
- Bidirectional serializer (markdoc ↔ Tiptap JSON) lossless: ~3-5 hari, edge case banyak.
- "Unknown block" passthrough untuk forward-compat: ~1 hari.
- Block menu + slash commands + floating toolbar UI: ~2-3 hari.
- Testing roundtrip integrity: ongoing.

Total realistic untuk Phase 2: **~2 minggu fokus**.

**Risiko utama:** roundtrip data loss. Kalau user pakai markdoc syntax kompleks di source mode, toggle ke WYSIWYG, lalu balik ke source — formatting bisa berubah (whitespace, attribute order, dst.). Mitigasi: write extensive roundtrip tests sebelum release WYSIWYG.

**Fallback strategy:** kalau Tiptap markdoc-aware terlalu mahal, downgrade ke "markdown-only WYSIWYG" (Tiptap dengan StarterKit + Markdown extension dari `@tiptap/markdown`) — drop markdoc-specific components di WYSIWYG mode (tetap edit-able di source mode). User akui keterbatasan & lanjut.

---

## 9. Media library (WordPress-style)

### Halaman `/media`

Layout:

```
┌──────────────────────────────────────────────────┐
│ Media Library                       [+ Upload]   │
├──────────────────────────────────────────────────┤
│ Search: [______]   Filter: [Date▾] [Type▾]       │
├──────────────────────────────────────────────────┤
│ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐       │
│ │img1│ │img2│ │img3│ │img4│ │img5│ │img6│  ...  │
│ └────┘ └────┘ └────┘ └────┘ └────┘ └────┘       │
│                                                   │
│ Page 1 of 5  ◀ ▶                                 │
└──────────────────────────────────────────────────┘
```

Click image → detail panel (right sidebar atau modal):

- Preview gede
- Metadata: filename, size, dimensions, uploaded date
- Public URL (copy button)
- "Used in" — scan content files untuk reference URL ini (Phase 2)
- Delete button (warning kalau "used in" non-empty)

### Picker mode (modal dari editor)

Same UI tapi click image = "Insert" callback, bukan navigate ke detail. Dipakai dari:

- `image` field di form (replace dropzone Keystatic-style)
- Insert button di markdoc editor

### Upload behavior

- Drag-drop area di top page
- Multiple file upload paralel (progress bar per file)
- After upload: refresh grid (atau optimistic append)

### Filter & search

- **Search** (Phase 1): client-side filter by filename.
- **Date filter** (Phase 1): year/month dropdown dari listing.
- **Type filter** (Phase 2): image/video/etc.
- **Tags pada media** (Phase ≥3): butuh sidecar metadata file di R2 atau small SQLite. Tidak Phase 1.

---

## 10. UX / flow utama

### Buat post baru

1. `/posts` → klik **+ New Post**
2. Form: title (auto-slug), description, draft toggle, cover image (gallery picker), tags
3. Klik **Create Draft** → file `../src/content/blog/<slug>/index.mdoc` dibuat dengan frontmatter
4. Redirect ke `/posts/<slug>/edit` → editor markdoc penuh
5. Drag image ke editor → upload ke R2 → muncul di konten
6. Klik **Save** → file terupdate di disk
7. Klik **Publish** → toggle `draft: false`, set `publishedAt`
8. Manual `git commit && git push`

### Edit singleton (mis. About page)

1. `/pages/about` → langsung muncul form (schema-driven)
2. Edit field → klik **Save**
3. File `../src/content/pages/about/index.json` ter-update
4. Manual commit/push

### Browse & reuse image

1. `/media` → grid semua image di R2
2. Search "hero" → filter
3. Klik image → detail → copy URL → paste manual
4. ATAU dari dalam editor: toolbar "Insert" → modal → pilih → auto-insert

---

## 11. API endpoints (Hono)

```
GET    /api/health                          → { ok: true }
GET    /api/schema/:name                    → schema JSON
GET    /api/schemas                         → list of available schemas

GET    /api/posts                           → [{ slug, title, draft, publishedAt }]
GET    /api/posts/:slug                     → full post (frontmatter + content)
POST   /api/posts                           → create post (body: frontmatter)
PUT    /api/posts/:slug                     → update post
DELETE /api/posts/:slug                     → delete post + folder

GET    /api/singletons/:name                → full JSON
PUT    /api/singletons/:name                → write JSON

GET    /api/media                           → list (query: prefix, cursor, limit)
POST   /api/media                           → upload (multipart, returns URL)
DELETE /api/media/:key                      → delete from R2
GET    /api/media/usage?key=<key>           → find references in content (Phase 2)

POST   /api/markdoc/render                  → render markdoc string to HTML (Phase 2)
```

**Tidak ada auth di Phase 1** — server bind ke `127.0.0.1` only (tidak listen di 0.0.0.0).

---

## 12. Auth & deployment posture

### Phase 1: Local-only

- Server bind ke `127.0.0.1:5174`. Tidak reachable dari LAN.
- Tidak ada auth. Asumsi mesin sendiri.
- Sama posture-nya dengan `npm run dev` Keystatic sekarang.

### Phase ≥3 (optional): Self-hosted

Kalau mau di-host (mis. di Palkia server seperti rencana docker-compose existing):

- Basic auth (env var `CMS_USER`/`CMS_PASSWORD`)
- HTTPS via Cloudflare Tunnel
- Atau: Cloudflare Access (Zero Trust SSO)
- Tidak Phase 1 — fokus dulu yang lokal.

---

## 13. Dev workflow

### Setup awal

```bash
cd cms
npm install
cp ../.env.example .env       # isi R2 credentials
npm run dev                   # Vite + Hono paralel
```

→ Open `http://localhost:5173`.

### Scripts

```json
{
  "dev":      "concurrently 'npm:dev:*'",
  "dev:web":  "vite",
  "dev:api":  "node --watch --env-file=.env server/main.ts",
  "build":    "vite build && tsc -p server",
  "preview":  "node server/main.ts --serve-dist",
  "lint":     "tsc --noEmit && tsc --noEmit -p server"
}
```

### Integration dengan parent project

- CMS **tidak** punya pengaruh ke build parent. Astro tetap baca `src/content/` apa adanya.
- Image references di `.mdoc` adalah absolute URL `https://cdn.kalfian.com/...`. Tidak perlu Astro image processing.
- `coverImage` field di parent schema (`src/content/config.ts`) tetap `z.string()`, accept R2 URL.
- Saat CMS jalan, parent Astro dev server **boleh** jalan paralel di port lain untuk live preview hasil edit (dev hot reload baca file change).

### Conflict dengan Keystatic existing

- Pilihan:
  - **(A) Hapus Keystatic** setelah CMS Phase 1 stabil. Bersih.
  - **(B) Coexist** sementara. Keystatic tetap di parent (dev-only), CMS jadi alternative. User pilih mau pakai mana.
- Rekomendasi: **(B) sampai feature parity tercapai, lalu (A)**.

---

## 14. Migration dari Keystatic

### Konten

Tidak ada migrasi data. CMS baca/tulis file yang sama persis (`.mdoc` + JSON). Schema CMS harus mirror struktur JSON yang ada agar form-nya muncul benar.

### Image

Existing image di `public/images/blog/` perlu diupload ke R2 sekali:

```bash
cd cms
npm run migrate:images   # script one-shot: walk public/images/blog/, upload ke R2, rewrite refs di .mdoc
```

Script ini:

1. List semua file di `../public/images/blog/`.
2. Upload tiap file ke R2 dengan key map: `public/images/blog/foo.jpg` → `blog/foo.jpg`.
3. Grep semua `.mdoc` & `.json` di `../src/content/`, replace `/images/blog/` → `https://cdn.kalfian.com/blog/`.
4. Output diff summary; user review → commit.
5. Setelah verifikasi, `public/images/blog/` di-gitignore (atau dihapus dari git).

---

## 15. Phasing / roadmap

### Phase 1 — MVP (target: bisa replace Keystatic untuk blog editing)

- [ ] Server skeleton (Hono + routes stub)
- [ ] Schema loader (TS schemas di `server/schemas/`)
- [ ] CRUD posts (list, create, edit, delete) via API
- [ ] CRUD singletons via API
- [ ] R2 client (`aws4fetch`) + upload/list/delete
- [ ] Frontend SPA shell (routing, navigation)
- [ ] PostsList page
- [ ] PostEditor: form (frontmatter) + CodeMirror (content) — **no preview yet**
- [ ] MediaLibrary: grid + upload + delete
- [ ] Image picker modal (dipakai dari coverImage field + editor toolbar)
- [ ] Singleton form renderer (text, url, date, array, object, image fields)
- [ ] Migration script (`migrate:images`)

**Definition of done Phase 1:** bisa nulis blog post lengkap dengan cover + 2-3 inline image, semua image di R2, file `.mdoc` clean, Astro build sukses, post tampil di prod.

### Phase 2 — WYSIWYG + Polish

- **WYSIWYG editor (Tiptap)** — block-based, WP-style. Bidirectional markdoc ↔ Tiptap. Toggle Source/WYSIWYG. **Scope besar (~2 minggu).**
- Markdoc preview pane (terpisah dari edit mode, render dengan production CSS)
- Custom markdoc components palette (kedua mode)
- Slash commands di kedua mode
- Media "Used in" detection
- Search di media library
- Per-upload optimization overrides (keep original, higher quality)
- Optimistic UI updates
- Better error handling & toast notifications

### Phase 3 — Optional / nice-to-have

- Self-host setup (auth + Docker)
- Auto-commit & push button (use parent's `auto-push.mjs` pattern)
- Image cropping / variant generation pre-upload (multiple widths, srcset)
- AVIF output option (alongside WebP) — `sharp` supports, encode lebih lambat
- Bulk operations (delete multiple media, batch tag)
- Diff view (compare current vs saved)
- Roundtrip integrity test suite untuk WYSIWYG (auto-detect lossy serialization)

---

## 16. Open questions / decisions needed

Sebelum coding Phase 1, harus disetujui:

1. **Confirm tech stack.** Setuju dengan Hono + Vite + React + CodeMirror 6? Atau ada preferensi lain (mis. SvelteKit, Astro SSR)?
2. **Schema format.** OK pakai TS object literal seperti contoh di Section 6, atau prefer Zod / JSON Schema?
3. **R2 key structure.** `blog/<yyyy>/<mm>/<slug>-<hash>.<ext>` vs `blog/<filename>` flat? Year/month bikin organize lebih bagus, tapi flat lebih simple.
4. **Auth Phase 1.** Setuju localhost-only no-auth? Atau langsung basic-auth dari awal?
5. **Image proxy vs presigned URL.** Proxy lewat Hono (default rekomendasi) atau presigned PUT URL ke browser (lebih cepat, butuh signing logic)?
6. **Coexist vs replace Keystatic.** Pakai keduanya sampai Phase 1 stabil, atau langsung deprecate Keystatic sebelum CMS jadi (high risk, no fallback)?
7. **Naming.** Folder `cms/` cukup, atau mau brand-name (`studio/`, `panel/`, dst.)?
8. ~~Editor: plain vs rich~~ → **DECIDED**: dual-mode. Phase 1 = CodeMirror source mode; Phase 2 = Tiptap WYSIWYG + toggle. Lihat Section 8.
9. **Custom markdoc components dukungan.** Schema CMS harus tahu komponen apa yang allowed (Callout, dst.). Definisi-nya di mana — share dengan `../markdoc.config.mjs` atau duplicate?
10. **Deployment scope.** Confirm Phase 1 = local-only. Hosting dipikirin nanti / tidak sama sekali?
11. **WYSIWYG roundtrip strictness.** Saat toggle Source → WYSIWYG → Source, kalau ada formatting drift (mis. `**bold**` jadi `__bold__`), terima atau hard-error & blokir toggle?
12. **WYSIWYG fallback.** Kalau full markdoc-aware Tiptap kemahalan, OK fallback ke "markdown-only WYSIWYG" (drop component support di WYSIWYG mode, source mode tetap full)?
13. **Image optimization defaults.** Setuju default WebP @ quality 82, max width 1920px? Atau prefer AVIF (lebih kecil ~30%, encode lebih lambat ~5×)?
14. **Image format passthrough.** Untuk PNG dengan transparency atau ilustrasi vector-like — auto-convert ke WebP, atau preserve PNG? Trade-off: WebP lossless masih lebih kecil tapi browser support sedikit lebih sempit (akun untuk &lt;1% audience).

---

## Appendix A: contoh schema lengkap (post)

```typescript
// cms/server/schemas/post.ts
import type { Schema } from '../lib/schema-types';

const schema: Schema = {
  kind: 'collection',
  label: 'Blog Posts',
  path: '../src/content/blog/*',
  format: { contentField: 'content', extension: 'mdoc' },
  slugField: 'title',
  fields: {
    title: {
      kind: 'slug',
      label: 'Title',
      slugSource: true,
    },
    description: {
      kind: 'text',
      label: 'Description',
      multiline: true,
      validation: { min: 20, max: 200 },
    },
    publishedAt: {
      kind: 'date',
      label: 'Published at',
      defaultValue: 'today',
    },
    updatedAt: {
      kind: 'date',
      label: 'Updated at',
      optional: true,
    },
    coverImage: {
      kind: 'image',
      label: 'Cover image',
      optional: true,
      hint: '1200×630 recommended for OG share.',
    },
    tags: {
      kind: 'array',
      label: 'Tags',
      of: { kind: 'text' },
    },
    draft: {
      kind: 'boolean',
      label: 'Draft',
      defaultValue: false,
    },
    content: {
      kind: 'markdoc',
      label: 'Content',
      primary: true,
      allowedComponents: ['Callout', 'YouTube'],
    },
  },
};

export default schema;
```

## Appendix B: contoh API response

`GET /api/posts/hello-world`:

```json
{
  "slug": "hello-world",
  "frontmatter": {
    "title": "Hello World",
    "description": "First post on the new CMS.",
    "publishedAt": "2026-05-01",
    "updatedAt": null,
    "coverImage": "https://cdn.kalfian.com/blog/2026/05/hello-cover-a1b2c3.jpg",
    "tags": ["meta", "launch"],
    "draft": false
  },
  "content": "# Hello\n\nThis is markdoc content with ![inline](https://cdn.kalfian.com/blog/2026/05/inline-d4e5f6.png).\n"
}
```

`POST /api/media` response:

```json
{
  "key": "blog/2026/05/photo-9z8y7x.jpg",
  "url": "https://cdn.kalfian.com/blog/2026/05/photo-9z8y7x.jpg",
  "size": 184320,
  "mimeType": "image/jpeg",
  "uploadedAt": "2026-05-18T10:23:45Z"
}
```
