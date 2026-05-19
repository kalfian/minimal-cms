import { describe, it, expect } from 'vitest';
import {
  buildPublicUrl,
  createR2Client,
  loadR2ConfigFromEnv,
  type R2Config,
} from '../lib/r2.ts';

type Call = {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string | null;
};

function makeFakeFetch(
  handlers: { match: (req: Request) => boolean; respond: () => Response }[],
) {
  const calls: Call[] = [];
  const fn = async (
    input: Request | string | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const req = input instanceof Request ? input : new Request(input, init);
    const headers: Record<string, string> = {};
    req.headers.forEach((v, k) => {
      headers[k] = v;
    });
    const body =
      init?.body && typeof init.body === 'string' ? (init.body as string) : null;
    calls.push({ method: req.method, url: req.url, headers, body });
    const handler = handlers.find((h) => h.match(req));
    if (!handler) return new Response('no match', { status: 599 });
    return handler.respond();
  };
  return { fetch: fn as unknown as typeof fetch, calls };
}

const BASE_CONFIG: R2Config = {
  accountId: 'test-account-id',
  accessKeyId: 'fake-access-key',
  secretAccessKey: 'fake-secret-key',
  bucket: 'kalfian-personal',
  publicUrl: 'https://cdn.kalfian.com',
};

const ENDPOINT_BASE = `https://test-account-id.r2.cloudflarestorage.com`;

describe('buildPublicUrl', () => {
  it('combines publicUrl and key with slash', () => {
    expect(buildPublicUrl('https://cdn.kalfian.com', 'blog/foo.webp')).toBe(
      'https://cdn.kalfian.com/blog/foo.webp',
    );
  });

  it('trims trailing slash from publicUrl', () => {
    expect(buildPublicUrl('https://cdn.kalfian.com/', 'blog/foo.webp')).toBe(
      'https://cdn.kalfian.com/blog/foo.webp',
    );
  });

  it('encodes key segments individually but keeps the / separator', () => {
    expect(buildPublicUrl('https://cdn.kalfian.com', 'blog/hello world.webp')).toBe(
      'https://cdn.kalfian.com/blog/hello%20world.webp',
    );
  });

  it('handles multiple segments with special chars', () => {
    expect(buildPublicUrl('https://cdn.kalfian.com', 'a/b c/d&e.png')).toBe(
      'https://cdn.kalfian.com/a/b%20c/d%26e.png',
    );
  });
});

describe('keyToUrl', () => {
  it('returns same result as buildPublicUrl', () => {
    const { fetch: fakeFetch } = makeFakeFetch([]);
    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    expect(client.keyToUrl('blog/hello world.webp')).toBe(
      buildPublicUrl('https://cdn.kalfian.com', 'blog/hello world.webp'),
    );
  });
});

describe('putObject', () => {
  it('sends PUT to the correct URL with Content-Type header', async () => {
    const { fetch: fakeFetch, calls } = makeFakeFetch([
      {
        match: (req) => req.method === 'PUT',
        respond: () => new Response(null, { status: 200 }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    const body = Buffer.from('image-data');
    await client.putObject('blog/test.webp', body, 'image/webp');

    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.method).toBe('PUT');
    expect(call.url).toBe(
      `${ENDPOINT_BASE}/kalfian-personal/blog/test.webp`,
    );
    expect(call.headers['content-type']).toBe('image/webp');
  });

  it('includes AWS4-HMAC-SHA256 Authorization header', async () => {
    const { fetch: fakeFetch, calls } = makeFakeFetch([
      {
        match: (req) => req.method === 'PUT',
        respond: () => new Response(null, { status: 200 }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    await client.putObject('blog/test.webp', Buffer.from('data'), 'image/webp');

    const call = calls[0]!;
    expect(typeof call.headers['authorization']).toBe('string');
    expect(call.headers['authorization']!.startsWith('AWS4-HMAC-SHA256')).toBe(true);
  });

  it('encodes key segments in the URL', async () => {
    const { fetch: fakeFetch, calls } = makeFakeFetch([
      {
        match: () => true,
        respond: () => new Response(null, { status: 200 }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    await client.putObject('blog/hello world.webp', Buffer.from('data'), 'image/webp');

    expect(calls[0]!.url).toBe(
      `${ENDPOINT_BASE}/kalfian-personal/blog/hello%20world.webp`,
    );
  });

  it('throws with response text on non-2xx', async () => {
    const { fetch: fakeFetch } = makeFakeFetch([
      {
        match: () => true,
        respond: () => new Response('Internal Server Error', { status: 500 }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    await expect(
      client.putObject('blog/test.webp', Buffer.from('data'), 'image/webp'),
    ).rejects.toThrow(/500/);
  });
});

const LIST_XML_FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<ListBucketResult>
  <NextContinuationToken>next-token</NextContinuationToken>
  <Contents>
    <Key>blog/foo-abc123.webp</Key>
    <Size>12345</Size>
    <LastModified>2026-05-18T10:00:00.000Z</LastModified>
  </Contents>
  <Contents>
    <Key>blog/bar baz-def456.webp</Key>
    <Size>6789</Size>
    <LastModified>2026-05-18T11:00:00.000Z</LastModified>
  </Contents>
</ListBucketResult>`;

const LIST_XML_NO_TOKEN = `<?xml version="1.0" encoding="UTF-8"?>
<ListBucketResult>
  <Contents>
    <Key>blog/only-item.webp</Key>
    <Size>100</Size>
    <LastModified>2026-05-18T12:00:00.000Z</LastModified>
  </Contents>
</ListBucketResult>`;

describe('listObjects', () => {
  it('sends GET with list-type=2 query param', async () => {
    const { fetch: fakeFetch, calls } = makeFakeFetch([
      {
        match: (req) => req.method === 'GET',
        respond: () =>
          new Response(LIST_XML_FIXTURE, {
            status: 200,
            headers: { 'content-type': 'application/xml' },
          }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    await client.listObjects();

    const url = new URL(calls[0]!.url);
    expect(url.searchParams.get('list-type')).toBe('2');
  });

  it('includes prefix, continuation-token, max-keys when provided', async () => {
    const { fetch: fakeFetch, calls } = makeFakeFetch([
      {
        match: () => true,
        respond: () =>
          new Response(LIST_XML_FIXTURE, {
            status: 200,
            headers: { 'content-type': 'application/xml' },
          }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    await client.listObjects({ prefix: 'blog/', cursor: 'abc', limit: 10 });

    const url = new URL(calls[0]!.url);
    expect(url.searchParams.get('prefix')).toBe('blog/');
    expect(url.searchParams.get('continuation-token')).toBe('abc');
    expect(url.searchParams.get('max-keys')).toBe('10');
  });

  it('parses XML fixture correctly', async () => {
    const { fetch: fakeFetch } = makeFakeFetch([
      {
        match: () => true,
        respond: () =>
          new Response(LIST_XML_FIXTURE, {
            status: 200,
            headers: { 'content-type': 'application/xml' },
          }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    const result = await client.listObjects({ prefix: 'blog/' });

    expect(result.items).toHaveLength(2);
    expect(result.nextCursor).toBe('next-token');

    const first = result.items[0]!;
    expect(first.key).toBe('blog/foo-abc123.webp');
    expect(first.size).toBe(12345);
    expect(first.lastModified).toBe('2026-05-18T10:00:00.000Z');
    expect(first.url).toBe('https://cdn.kalfian.com/blog/foo-abc123.webp');

    const second = result.items[1]!;
    expect(second.key).toBe('blog/bar baz-def456.webp');
    expect(second.url).toBe('https://cdn.kalfian.com/blog/bar%20baz-def456.webp');
  });

  it('returns nextCursor null when no NextContinuationToken in XML', async () => {
    const { fetch: fakeFetch } = makeFakeFetch([
      {
        match: () => true,
        respond: () =>
          new Response(LIST_XML_NO_TOKEN, {
            status: 200,
            headers: { 'content-type': 'application/xml' },
          }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    const result = await client.listObjects();

    expect(result.items).toHaveLength(1);
    expect(result.nextCursor).toBeNull();
  });

  it('throws on non-2xx response', async () => {
    const { fetch: fakeFetch } = makeFakeFetch([
      {
        match: () => true,
        respond: () => new Response('Forbidden', { status: 403 }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    await expect(client.listObjects()).rejects.toThrow(/403/);
  });
});

describe('deleteObject', () => {
  it('sends DELETE to the correct URL', async () => {
    const { fetch: fakeFetch, calls } = makeFakeFetch([
      {
        match: (req) => req.method === 'DELETE',
        respond: () => new Response(null, { status: 204 }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    await client.deleteObject('blog/test.webp');

    expect(calls[0]!.method).toBe('DELETE');
    expect(calls[0]!.url).toBe(
      `${ENDPOINT_BASE}/kalfian-personal/blog/test.webp`,
    );
  });

  it('resolves on 204', async () => {
    const { fetch: fakeFetch } = makeFakeFetch([
      {
        match: () => true,
        respond: () => new Response(null, { status: 204 }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    await expect(client.deleteObject('blog/test.webp')).resolves.toBeUndefined();
  });

  it('resolves on 404 (idempotent)', async () => {
    const { fetch: fakeFetch } = makeFakeFetch([
      {
        match: () => true,
        respond: () => new Response('Not Found', { status: 404 }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    await expect(client.deleteObject('blog/test.webp')).resolves.toBeUndefined();
  });

  it('throws on 500', async () => {
    const { fetch: fakeFetch } = makeFakeFetch([
      {
        match: () => true,
        respond: () => new Response('Server Error', { status: 500 }),
      },
    ]);

    const client = createR2Client({ ...BASE_CONFIG, fetchImpl: fakeFetch });
    await expect(client.deleteObject('blog/test.webp')).rejects.toThrow(/500/);
  });
});

describe('loadR2ConfigFromEnv', () => {
  const FULL_ENV: Record<string, string> = {
    R2_ACCOUNT_ID: 'acc123',
    R2_ACCESS_KEY_ID: 'key123',
    R2_SECRET_ACCESS_KEY: 'secret123',
    R2_BUCKET_NAME: 'my-bucket',
    R2_PUBLIC_URL: 'https://cdn.example.com',
  };

  it('returns config from a fully-populated env object', () => {
    const config = loadR2ConfigFromEnv(FULL_ENV);
    expect(config.accountId).toBe('acc123');
    expect(config.accessKeyId).toBe('key123');
    expect(config.secretAccessKey).toBe('secret123');
    expect(config.bucket).toBe('my-bucket');
    expect(config.publicUrl).toBe('https://cdn.example.com');
  });

  it('throws if R2_ACCOUNT_ID is missing', () => {
    const env = { ...FULL_ENV };
    delete env['R2_ACCOUNT_ID'];
    expect(() => loadR2ConfigFromEnv(env)).toThrow('R2_ACCOUNT_ID');
  });

  it('throws if R2_ACCESS_KEY_ID is missing', () => {
    const env = { ...FULL_ENV };
    delete env['R2_ACCESS_KEY_ID'];
    expect(() => loadR2ConfigFromEnv(env)).toThrow('R2_ACCESS_KEY_ID');
  });

  it('throws if R2_SECRET_ACCESS_KEY is missing', () => {
    const env = { ...FULL_ENV };
    delete env['R2_SECRET_ACCESS_KEY'];
    expect(() => loadR2ConfigFromEnv(env)).toThrow('R2_SECRET_ACCESS_KEY');
  });

  it('throws if R2_BUCKET_NAME is missing', () => {
    const env = { ...FULL_ENV };
    delete env['R2_BUCKET_NAME'];
    expect(() => loadR2ConfigFromEnv(env)).toThrow('R2_BUCKET_NAME');
  });

  it('throws if R2_PUBLIC_URL is missing', () => {
    const env = { ...FULL_ENV };
    delete env['R2_PUBLIC_URL'];
    expect(() => loadR2ConfigFromEnv(env)).toThrow('R2_PUBLIC_URL');
  });

  it('throws if a var is present but empty', () => {
    const env = { ...FULL_ENV, R2_ACCOUNT_ID: '' };
    expect(() => loadR2ConfigFromEnv(env)).toThrow('R2_ACCOUNT_ID');
  });
});
