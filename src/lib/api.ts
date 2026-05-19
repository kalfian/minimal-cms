export interface MediaItem {
  key: string;
  size: number;
  lastModified: string;
  url: string;
}

export interface ListResp {
  items: MediaItem[];
  nextCursor: string | null;
}

export interface UploadResp {
  key: string;
  url: string;
  size: number;
  originalSize: number;
  width: number;
  height: number;
  format: string;
}

export class ApiError extends Error {
  override readonly name = 'ApiError';
  constructor(public readonly status: number, message: string, public readonly errors?: ValidationError[]) {
    super(message);
  }
}

async function readError(res: Response): Promise<{ message: string; errors?: ValidationError[] }> {
  try {
    const body = (await res.json()) as { error?: string; errors?: ValidationError[] };
    return {
      message: typeof body.error === 'string' ? body.error : res.statusText || `HTTP ${res.status}`,
      ...(body.errors ? { errors: body.errors } : {}),
    };
  } catch {
    return { message: res.statusText || `HTTP ${res.status}` };
  }
}

async function throwIfError(res: Response): Promise<void> {
  if (res.ok) return;
  const { message, errors } = await readError(res);
  throw new ApiError(res.status, message, errors);
}

export async function listMedia(
  opts: { prefix?: string; cursor?: string; limit?: number } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<ListResp> {
  const params = new URLSearchParams();
  if (opts.prefix !== undefined) params.set('prefix', opts.prefix);
  if (opts.cursor !== undefined) params.set('cursor', opts.cursor);
  if (opts.limit !== undefined) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const url = qs ? `/api/media?${qs}` : '/api/media';
  const res = await fetchImpl(url);
  await throwIfError(res);
  return (await res.json()) as ListResp;
}

export async function deleteMedia(
  key: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const encoded = encodeURIComponent(key);
  const res = await fetchImpl(`/api/media/${encoded}`, { method: 'DELETE' });
  await throwIfError(res);
}

export interface UploadOptions {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export function uploadMedia(file: File, opts: UploadOptions = {}): Promise<UploadResp> {
  return new Promise<UploadResp>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media');
    xhr.responseType = 'json';

    if (opts.onProgress) {
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          opts.onProgress!(Math.round((e.loaded / e.total) * 100));
        }
      });
    }

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(xhr.response as UploadResp);
      } else {
        const body = xhr.response as { error?: string } | null;
        const message = body && typeof body.error === 'string' ? body.error : xhr.statusText || `HTTP ${xhr.status}`;
        reject(new ApiError(xhr.status, message));
      }
    });

    xhr.addEventListener('error', () => {
      reject(new ApiError(0, 'Network error'));
    });

    xhr.addEventListener('abort', () => {
      reject(new ApiError(0, 'Upload aborted'));
    });

    if (opts.signal) {
      if (opts.signal.aborted) {
        xhr.abort();
      } else {
        opts.signal.addEventListener('abort', () => xhr.abort(), { once: true });
      }
    }

    const form = new FormData();
    form.append('file', file);
    xhr.send(form);
  });
}

// ---------- Schemas + Singletons ----------

export interface ValidationError {
  path: string;
  message: string;
}

export interface SchemaSummary {
  name: string;
  label: string;
  kind: 'singleton' | 'collection';
}

// Field shapes match server/lib/schema-types.ts. Kept loose on the client side —
// only `kind` is used to dispatch; other props are read defensively.
export type SchemaField = {
  kind:
    | 'text' | 'url' | 'date' | 'boolean' | 'integer'
    | 'select' | 'image' | 'array' | 'object'
    | 'markdoc' | 'slug';
  label: string;
  optional?: boolean;
  hint?: string;
  multiline?: boolean;
  defaultValue?: unknown;
  validation?: { min?: number; max?: number; pattern?: string };
  allowRelative?: boolean;
  options?: ReadonlyArray<{ value: string; label: string }>;
  of?: SchemaField;
  min?: number;
  max?: number;
  fields?: Record<string, SchemaField>;
};

export interface SingletonSchemaDoc {
  kind: 'singleton';
  name: string;
  label: string;
  path: string;
  format: 'json';
  fields: Record<string, SchemaField>;
}

export async function listSchemas(fetchImpl: typeof fetch = fetch): Promise<SchemaSummary[]> {
  const res = await fetchImpl('/api/schemas');
  await throwIfError(res);
  const body = (await res.json()) as { schemas: SchemaSummary[] };
  return body.schemas;
}

export async function getSchema(name: string, fetchImpl: typeof fetch = fetch): Promise<SingletonSchemaDoc> {
  const res = await fetchImpl(`/api/schema/${encodeURIComponent(name)}`);
  await throwIfError(res);
  return (await res.json()) as SingletonSchemaDoc;
}

export async function getSingleton(name: string, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  const res = await fetchImpl(`/api/singletons/${encodeURIComponent(name)}`);
  await throwIfError(res);
  const body = (await res.json()) as { name: string; data: unknown };
  return body.data;
}

export async function putSingleton(name: string, data: unknown, fetchImpl: typeof fetch = fetch): Promise<void> {
  const res = await fetchImpl(`/api/singletons/${encodeURIComponent(name)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  await throwIfError(res);
}

// ---------- Posts ----------

export interface PostSummary {
  slug: string;
  title: string;
  description: string;
  publishedAt: string | null;
  updatedAt: string | null;
  draft: boolean;
  filePath: string;
}

export interface PostDetail {
  slug: string;
  filePath: string;
  frontmatter: Record<string, unknown>;
  content: string;
}

export async function listPosts(
  opts: { draft?: boolean } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<PostSummary[]> {
  const params = new URLSearchParams();
  if (opts.draft !== undefined) params.set('draft', String(opts.draft));
  const qs = params.toString();
  const res = await fetchImpl(qs ? `/api/posts?${qs}` : '/api/posts');
  await throwIfError(res);
  const body = (await res.json()) as { posts: PostSummary[] };
  return body.posts;
}

export async function getPost(slug: string, fetchImpl: typeof fetch = fetch): Promise<PostDetail> {
  const res = await fetchImpl(`/api/posts/${encodeURIComponent(slug)}`);
  await throwIfError(res);
  return (await res.json()) as PostDetail;
}

export async function createPost(
  payload: { frontmatter: Record<string, unknown>; content: string; slug?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<{ slug: string; filePath: string }> {
  const res = await fetchImpl('/api/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  await throwIfError(res);
  return (await res.json()) as { slug: string; filePath: string };
}

export async function updatePost(
  slug: string,
  payload: { frontmatter: Record<string, unknown>; content: string },
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  const res = await fetchImpl(`/api/posts/${encodeURIComponent(slug)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  await throwIfError(res);
}

export async function deletePost(slug: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  const res = await fetchImpl(`/api/posts/${encodeURIComponent(slug)}`, { method: 'DELETE' });
  await throwIfError(res);
}

// ---------- Markdoc preview ----------

export async function renderMarkdoc(content: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  const res = await fetchImpl('/api/markdoc/render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  await throwIfError(res);
  const body = (await res.json()) as { html: string };
  return body.html;
}

// ---------- Media usage ----------

export interface MediaUsage {
  url: string;
  matches: Array<{ file: string; occurrences: number }>;
}

export async function getMediaUsage(url: string, fetchImpl: typeof fetch = fetch): Promise<MediaUsage> {
  const res = await fetchImpl(`/api/media/usage?url=${encodeURIComponent(url)}`);
  await throwIfError(res);
  return (await res.json()) as MediaUsage;
}
