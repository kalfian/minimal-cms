# Integrating minimal-cms into an Astro site

> **Audience**: humans setting up the CMS in a new Astro project, **and AI coding agents** (Claude Code, Cursor, Aider, …) driving the integration on their behalf.
>
> **How to read this doc as an AI agent**:
> 1. Read this file end-to-end before writing any code.
> 2. The TL;DR section is the "happy path". Deviations are documented in **Constraints** and **Patterns**.
> 3. Whenever a step says **"adapt"** or **"customize"**, the schema files in `server/schemas/` are the source of truth — they must mirror the *actual* content shape of the host site. Read the host site's `src/content/` first and update schemas to match.
> 4. Do **not** invent new architecture. The CMS is opinionated; respect the **Decision log** in [README.md](./README.md).
> 5. If a constraint conflicts with what the user asked, stop and surface the conflict before writing code.

---

## TL;DR (happy path)

```bash
# In the host Astro project root:

# 1. Add CMS as a submodule
git submodule add git@github.com:kalfian/minimal-cms.git cms

# 2. Install deps
cd cms
npm install

# 3. Configure
cp .env.example .env
$EDITOR .env   # fill R2 creds (or skip if media-less)

# 4. Make schemas match your content shape
$EDITOR server/schemas/*.ts
$EDITOR server/schemas/index.ts

# 5. Verify before running
npm run check
# → green = ready · yellow = degraded · red = fix before starting

# 6. Run
npm run dev
# → web :5173, api :5174 (auto-runs `check` first)
```

If step 4 is non-trivial (most cases), skip ahead to **§3 — Aligning schemas to your content**.

### What `npm run check` verifies

Run it any time. Output is colorized and lists exactly what's missing with a suggested fix:

```
  ✓ Node version            22.12.0
  ✓ .env file               present
  ! Host Astro project      no package.json at /path
    → The CMS expects to live as a subdirectory of an Astro project.
  ✓ Content collections     src/content
  ✓ Schemas                 3 singletons registered · site, home, about
  !   ↳ Site                target file does not exist yet
    → Create src/content/site/index.json in the host project, or save once via the CMS.
  ! R2 (media uploads)      disabled — no R2 credentials
```

Severity model: `✓ ok`, `! warn` (start anyway), `✗ critical` (block). `npm run dev` runs `check` first and aborts on critical.

---

## §1 — Prerequisites

Verify before starting. An AI agent should check each box explicitly.

| Requirement | How to verify |
|---|---|
| **Astro 5.x** in host project | `cat package.json \| grep '"astro"'` — must be `5.x` (not 6) |
| **Content collections** in `src/content/` | `ls src/content/` — at minimum a `blog/` collection |
| **Markdoc integration** in host | `cat package.json \| grep markdoc` — `@astrojs/markdoc` present |
| **`.mdoc` files** in blog collection | `ls src/content/blog/*.mdoc` — glob should match |
| **Node 22.12+** locally | `node --version` |
| **R2 bucket** with public URL configured | Cloudflare dashboard: bucket exists, public URL or `cdn.yourdomain.com` mapped |
| **Git** working tree clean | `git status` — submodule add fails with uncommitted changes |

**If any item fails**, fix it before proceeding. Common gaps:
- No markdoc → install `@astrojs/markdoc` and configure it in `astro.config.mjs` first.
- No content collection → create `src/content/config.ts` with the shape you'll mirror in CMS schemas.
- No R2 → either set one up (free tier is generous), or run media-less by leaving R2 env vars empty.

---

## §2 — Add as submodule

```bash
# From the host project root:
git submodule add git@github.com:kalfian/minimal-cms.git cms
git commit -m "chore: add minimal-cms submodule"
```

Now `cms/` is a separate git checkout. Updates flow:

```bash
# Pull upstream CMS changes
cd cms
git pull origin master
cd ..
git add cms
git commit -m "chore: bump cms submodule"
```

**Path coupling**: the CMS expects `../src/content/` (from inside `cms/`). As a submodule this is automatic. If you ever need to move it, update the `CONTENT_ROOT` resolution in `server/lib/paths.ts`.

---

## §3 — Aligning schemas to your content

This is the part that requires reading the host site carefully. **An AI agent should do this**:

1. Read every file under `src/content/` of the host site.
2. For each JSON file → write a singleton schema in `cms/server/schemas/`.
3. For each markdown/markdoc collection → write a collection schema (currently only `post` is implemented).
4. Register them in `cms/server/schemas/index.ts`.

### Schema kinds

A schema is a TypeScript object literal. Field kinds available:

| Kind | Use for |
|---|---|
| `text` | Single-line or `multiline: true` text. Supports `validation: { min, max, pattern }` |
| `url` | URL. Use `allowRelative: true` to permit `/path/` or `#anchor` |
| `date` | `YYYY-MM-DD` |
| `boolean` | Checkbox |
| `integer` | Number input. Supports `validation: { min, max }` |
| `select` | Dropdown. Provide `options: [{ value, label }]` |
| `image` | URL input + "Browse" button opens R2 gallery |
| `array` | Repeating list. Provide `of: <field>` |
| `object` | Nested fieldset. Provide `fields: { … }` |

All field kinds support: `label`, `hint`, `optional` (defaults to required).

### Example singleton schema

```ts
// cms/server/schemas/site.ts
import type { SingletonSchema } from '../lib/schema-types.ts';

const schema: SingletonSchema = {
  kind: 'singleton',
  name: 'site',
  label: 'Site',
  path: '../src/content/site/index.json',   // relative to cms/
  format: 'json',
  fields: {
    name: { kind: 'text', label: 'Name' },
    description: { kind: 'text', label: 'Description', multiline: true },
    author: {
      kind: 'object', label: 'Author', fields: {
        email: {
          kind: 'text', label: 'Email',
          validation: { pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$' },
        },
      },
    },
    nav: {
      kind: 'object', label: 'Navigation', fields: {
        primary: {
          kind: 'array', label: 'Primary links',
          of: {
            kind: 'object', label: 'Link', fields: {
              label: { kind: 'text', label: 'Label' },
              href: { kind: 'url', label: 'Href', allowRelative: true },
            },
          },
        },
      },
    },
  },
};

export default schema;
```

### Register the schema

```ts
// cms/server/schemas/index.ts
import site from './site.ts';
import home from './home.ts';
import about from './about.ts';
// add yours…

export const SINGLETON_SCHEMAS = { site, home, about };
```

The sidebar in the SPA auto-renders one nav entry per registered singleton — no UI changes needed.

### Collection schema (for blog posts)

`server/schemas/post.ts` defines the frontmatter shape for blog posts. The post body is plain markdoc (no schema). To customize what frontmatter fields appear in the editor sidebar, edit this file. Common additions: `category`, `series`, `ogImage`, `canonicalUrl`.

The post collection layout the CMS expects:

```
src/content/blog/
  hello-world.mdoc          ← flat layout (preferred for new posts)
  legacy-post/
    index.mdoc              ← folder layout also supported on read
```

---

## §4 — Configure R2

The CMS uploads all images to a single bucket prefix (`blog/` by default). You need:

1. **Bucket**: any R2 bucket. The CMS doesn't care about region.
2. **API token** with read+write on that bucket. Cloudflare dashboard → R2 → Manage R2 API Tokens.
3. **Public URL**: either the auto-provided `pub-<hash>.r2.dev` URL, or a custom domain like `cdn.yourdomain.com` mapped to the bucket.

Fill in `cms/.env`:

```sh
R2_ACCOUNT_ID=…              # Cloudflare account ID
R2_ACCESS_KEY_ID=…
R2_SECRET_ACCESS_KEY=…
R2_BUCKET_NAME=your-bucket
R2_PUBLIC_URL=https://cdn.yourdomain.com   # no trailing slash
```

**Test it**:
```bash
cd cms && npm run dev
curl -F file=@/path/to/test.jpg http://127.0.0.1:5174/api/media
# expect 200 JSON with { key, url, size, ... }
```

If `R2_PUBLIC_URL` doesn't actually serve files (e.g. CORS or DNS misconfig), uploads succeed but `<img>` tags in your Astro blog 404. The CMS doesn't validate this — verify manually after first upload.

### Content schema in your Astro site

When the CMS rewrites image URLs to `cdn.yourdomain.com/blog/…`, your blog's content collection schema must **accept arbitrary URLs**, not require Astro's `image()` helper:

```ts
// src/content/config.ts in the host Astro project
import { defineCollection, z } from 'astro:content';

const blog = defineCollection({
  schema: z.object({
    title: z.string(),
    coverImage: z.string().optional(),   // NOT image() — must accept R2 URL
    // …
  }),
});
```

And render with plain `<img>`, not Astro `<Image>`:

```astro
{coverImage && <img src={coverImage} alt="" />}
```

---

## §5 — First run

```bash
cd cms
npm install
npm run dev
```

Open `http://127.0.0.1:5173`:

- Sidebar lists "Blog posts", "Media", and one entry per registered singleton.
- Click into any singleton → fill fields → Save → check the corresponding JSON file on disk changed.
- Create a new post → drop an image into the editor → wait ~2s → markdoc reference updated to R2 URL.
- Run your Astro dev server (in the host project) in parallel — file changes hot-reload.

---

## §6 — Constraints (do not violate)

These constraints are load-bearing. Violating them breaks invariants the rest of the system depends on.

1. **The CMS must live one directory below the host Astro project root.**
   Hardcoded in `server/lib/paths.ts` as `CMS_ROOT/..`. Workaround for unusual layouts: edit `paths.ts` directly.

2. **All content writes go through `resolveContentPath()`**.
   Don't add file I/O that bypasses it. The anti-traversal check is the only thing preventing a schema with a path like `../../../etc/passwd` from being catastrophic.

3. **Schemas are the form's source of truth**.
   Don't write a one-off form component for a singleton. Add the missing field kind (in `src/components/form/`) and let the schema declare it.

4. **Atomic writes only**.
   `atomicWriteJson` (and the markdoc equivalent in `markdoc-io.ts`) write to `.tmp-<rand>` then rename. Partial writes during save would corrupt the file the host Astro process is watching.

5. **Validation paths are dotted/bracket strings** (`author.email`, `nav.primary[2].href`).
   Server validator and client form renderer agree on this format with zero translation. Don't change one without the other.

6. **R2 keys are flat**: `blog/<slug>-<nanoid6>.<ext>`. No year/month subdirectories.
   Migrations and "used in" detection rely on this.

7. **Markdoc body is text, not AST**.
   The post route reads/writes the body as a string. The WYSIWYG converter is a UI-only concern that round-trips through text.

8. **No auth in core**. The API binds to `127.0.0.1`. If you deploy this somewhere reachable, add auth at the reverse proxy / Hono middleware layer — the CMS itself trusts every request.

---

## §7 — Patterns

Common modifications and how to do them.

### Add a new singleton

1. Create `src/content/<name>/index.json` in the **host** project with the initial data shape.
2. Write `cms/server/schemas/<name>.ts` mirroring that shape (see §3 example).
3. Register in `cms/server/schemas/index.ts`.
4. Restart the API (`npm run dev` will hot-reload via `--watch`).
5. New nav entry appears in the sidebar on next page refresh.

### Add a new field kind

1. Add the field interface in `server/lib/schema-types.ts`.
2. Extend the runtime validator in `server/lib/validate-schema.ts`.
3. Create `src/components/form/<Kind>Field.tsx` mirroring `TextField` shape.
4. Register it in `src/components/form/FieldRenderer.tsx` (the dispatch).
5. Add a `defaultFor` case in `src/components/form/defaults.ts`.

### Add a new field to an existing schema

Just edit the schema file. The form regenerates on next page load. The JSON file on disk **does not** get the new field automatically — it's left undefined until the user saves. Provide a `defaultFor` if you want a sensible blank value on first load.

### Add a custom markdoc tag (e.g., `{% youtube id="..." %}`)

The CMS WYSIWYG renders unknown tags as a "raw" passthrough block (amber callout, "edit in source mode"). To add native support:

1. Register the tag in your **host Astro project's** `markdoc.config.mjs` (production rendering).
2. Optionally extend `cms/src/lib/markdoc-tiptap.ts` with a parser+serializer for the tag (advanced; only if WYSIWYG editing of that tag is important).

The CMS does **not** import the host's `markdoc.config.mjs` — that's intentional. The host owns production rendering; the CMS owns the editor.

### Run media-less (no R2)

Leave R2 env vars empty. `createApp()` will warn and skip mounting media routes. The "Media" sidebar entry and `ImageField` "Browse" button still render but list / pick will fail with 404 from the API. Authors can still type URLs manually.

### Add auth before deploying

```ts
// cms/server/main.ts — add before app.use:
import { basicAuth } from 'hono/basic-auth';
app.use('*', basicAuth({
  username: process.env.CMS_USER!,
  password: process.env.CMS_PASS!,
}));
```

This is the minimum. For anything real (multi-user, audit log, etc.), the CMS is the wrong tool.

---

## §8 — Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `npm run dev` errors `--experimental-strip-types` unrecognized | Node < 22.12 | `nvm install 22.12` |
| API logs `R2 disabled — Missing required env var: …` | `.env` missing or incomplete | Fill in all `R2_*` vars |
| Upload returns 502 with "R2 error" | Bad creds, bucket name, or CORS on R2 | Check creds in Cloudflare; verify bucket exists |
| `astro check` warns about schema | Host content config doesn't match what CMS writes | Update `src/content/config.ts` in host project |
| Singleton form is empty | JSON file doesn't exist on disk yet | The CMS creates it on first Save. Or scaffold it manually. |
| Sidebar singletons list says "Loading…" forever | API isn't reachable | Check `:5174/api/schemas` directly; verify Vite proxy in `vite.config.ts` |
| Image dropped into editor inserts `(uploading…)` and never resolves | R2 reachable, but the response URL doesn't 200 in browser | `R2_PUBLIC_URL` mismatch; verify the URL serves objects |
| WYSIWYG mode shows "Cannot open WYSIWYG: …" | Markdoc body has syntax markdoc parser rejects | Open Source mode, fix the markdoc, toggle again |
| `git submodule update` after pull doesn't refresh | Working tree dirty inside cms/ | `cd cms && git stash` then `git submodule update --remote --merge` |

---

## §9 — AI-agent prompt templates

Copy-paste prompts for common integration jobs. Replace `{{...}}` with project specifics.

### "Add the CMS to my existing Astro site"

```
The repo at {{path}} is an Astro 5 personal site. I want to add the minimal-cms
submodule from git@github.com:kalfian/minimal-cms.git. Please:

1. Verify prerequisites from cms/INTEGRATION.md §1.
2. Add the submodule.
3. Read every file in src/content/ and adapt cms/server/schemas/*.ts to match
   the actual shape (don't keep kalfian.com's schemas if they don't match).
4. Update src/content/config.ts so coverImage and any URL-typed field accepts
   z.string() (not Astro's image() helper) — required because the CMS writes
   R2 URLs.
5. Write a setup checklist to STATUS.md listing remaining manual steps
   (creating R2 bucket, filling .env, etc.).

Constraints: respect everything in cms/INTEGRATION.md §6.
Do not edit anything inside cms/ except server/schemas/*.ts and
server/schemas/index.ts.
```

### "Add a new singleton called X"

```
Add a new singleton "{{name}}" that edits {{path-in-src-content}}.
Follow INTEGRATION.md §7 "Add a new singleton".
The data shape lives in: {{cite an example file}}.
Mirror that shape exactly. Use kind: 'image' for any URL field that points to
a CDN-hosted image.
```

### "Convert a content type from frontmatter-only to having a body"

```
The host site has a content type at src/content/{{name}}/ that currently uses
JSON files. I want to convert it to markdoc with frontmatter + body.
Follow the pattern of cms/server/schemas/post.ts and cms/server/routes/posts.ts.
You'll need to: define POST_FM_SCHEMA equivalent, add server/routes/{{name}}.ts,
wire it into createApp() in server/app.ts, add UI route in src/App.tsx + a
list page and editor page mirroring PostsList / PostEditor.
This is non-trivial — produce a plan in PLAN.md first and pause for review
before writing code.
```

---

## §10 — When to extend vs fork

| If you need… | Recommended action |
|---|---|
| Different singletons / fields / labels | **Extend** — edit `server/schemas/`, never touch core |
| Different content paths (not `src/content/`) | **Fork** — patch `server/lib/paths.ts` |
| Database storage instead of files | **Fork** — replace the content I/O layer; this is not a small change |
| Multi-user auth | **Extend** — add Hono middleware in `server/main.ts`; UI stays single-user |
| Different markdoc tag set | **Extend** in your host project's `markdoc.config.mjs`. CMS WYSIWYG falls back to raw passthrough automatically. |
| Different image pipeline (e.g., CF Images) | **Fork** — replace `server/lib/image-pipeline.ts` |
| Inline custom UI for one specific singleton | **Fork or PR upstream** — discuss first; the schema-driven approach is intentional |

Default to **extend**. The CMS surface area was kept narrow so personal-blog forks stay small and rebasable.

---

## §11 — Where to look next

- [README.md](./README.md) — architecture overview, stack, conventions.
- [PLAN.md](./PLAN.md) — historical build phases and decisions for the original kalfian.com integration. Useful context for what the CMS *was* trying to solve.
- [SPEC.md](./SPEC.md) — original product spec (more detail on individual features).
- `server/schemas/*.ts` — example schemas to copy.
- `server/lib/paths.ts` — only file that hardcodes the host project layout. Modify here for non-standard layouts.
