import { AwsClient } from 'aws4fetch';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
  fetchImpl?: typeof fetch;
}

export interface R2Object {
  key: string;
  size: number;
  lastModified: string;
  url: string;
}

export interface ListResult {
  items: R2Object[];
  nextCursor: string | null;
}

export interface R2Client {
  putObject(key: string, body: Buffer | Uint8Array, contentType: string): Promise<void>;
  listObjects(opts?: { prefix?: string; cursor?: string; limit?: number }): Promise<ListResult>;
  deleteObject(key: string): Promise<void>;
  keyToUrl(key: string): string;
}

export function buildPublicUrl(publicUrl: string, key: string): string {
  const base = publicUrl.replace(/\/$/, '');
  const encoded = key.split('/').map(encodeURIComponent).join('/');
  return `${base}/${encoded}`;
}

function encodeKey(key: string): string {
  return key.split('/').map(encodeURIComponent).join('/');
}

function extractBetweenTags(xml: string, tag: string): string | null {
  const open = `<${tag}>`;
  const close = `</${tag}>`;
  const start = xml.indexOf(open);
  if (start === -1) return null;
  const end = xml.indexOf(close, start);
  if (end === -1) return null;
  return xml.slice(start + open.length, end);
}

function parseListXml(xml: string, publicUrl: string): ListResult {
  const items: R2Object[] = [];
  const contentsPattern = /<Contents>([\s\S]*?)<\/Contents>/g;
  let match: RegExpExecArray | null;

  while ((match = contentsPattern.exec(xml)) !== null) {
    const block = match[1]!;
    const key = extractBetweenTags(block, 'Key') ?? '';
    const sizeStr = extractBetweenTags(block, 'Size') ?? '0';
    const lastModified = extractBetweenTags(block, 'LastModified') ?? '';
    items.push({
      key,
      size: parseInt(sizeStr, 10),
      lastModified,
      url: buildPublicUrl(publicUrl, key),
    });
  }

  const nextCursor = extractBetweenTags(xml, 'NextContinuationToken');

  return { items, nextCursor };
}

export function createR2Client(config: R2Config): R2Client {
  const { accountId, accessKeyId, secretAccessKey, bucket, publicUrl } = config;
  const fetchImpl = config.fetchImpl ?? fetch;
  const endpointBase = `https://${accountId}.r2.cloudflarestorage.com`;

  const aws = new AwsClient({
    accessKeyId,
    secretAccessKey,
    service: 's3',
    region: 'auto',
  });

  async function signedFetch(input: Request): Promise<Response> {
    const signed = await aws.sign(input);
    return fetchImpl(signed);
  }

  return {
    async putObject(key, body, contentType) {
      const url = `${endpointBase}/${bucket}/${encodeKey(key)}`;
      const arrayBuf = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer;
      const req = new Request(url, {
        method: 'PUT',
        body: arrayBuf,
        headers: { 'Content-Type': contentType },
      });
      const res = await signedFetch(req);
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`R2 putObject failed: ${res.status} ${text}`);
      }
    },

    async listObjects(opts = {}) {
      const url = new URL(`${endpointBase}/${bucket}`);
      url.searchParams.set('list-type', '2');
      if (opts.prefix !== undefined) url.searchParams.set('prefix', opts.prefix);
      if (opts.cursor !== undefined) url.searchParams.set('continuation-token', opts.cursor);
      if (opts.limit !== undefined) url.searchParams.set('max-keys', String(opts.limit));

      const req = new Request(url.toString(), { method: 'GET' });
      const res = await signedFetch(req);
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`R2 listObjects failed: ${res.status} ${text}`);
      }
      const xml = await res.text();
      return parseListXml(xml, publicUrl);
    },

    async deleteObject(key) {
      const url = `${endpointBase}/${bucket}/${encodeKey(key)}`;
      const req = new Request(url, { method: 'DELETE' });
      const res = await signedFetch(req);
      if (res.status === 204 || res.status === 404) return;
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`R2 deleteObject failed: ${res.status} ${text}`);
      }
    },

    keyToUrl(key) {
      return buildPublicUrl(publicUrl, key);
    },
  };
}

export function loadR2ConfigFromEnv(env: NodeJS.ProcessEnv = process.env): R2Config {
  const required: Record<string, string> = {
    R2_ACCOUNT_ID: 'accountId',
    R2_ACCESS_KEY_ID: 'accessKeyId',
    R2_SECRET_ACCESS_KEY: 'secretAccessKey',
    R2_BUCKET_NAME: 'bucket',
    R2_PUBLIC_URL: 'publicUrl',
  };

  for (const varName of Object.keys(required)) {
    if (!env[varName]) {
      throw new Error(`Missing required env var: ${varName}`);
    }
  }

  return {
    accountId: env['R2_ACCOUNT_ID']!,
    accessKeyId: env['R2_ACCESS_KEY_ID']!,
    secretAccessKey: env['R2_SECRET_ACCESS_KEY']!,
    bucket: env['R2_BUCKET_NAME']!,
    publicUrl: env['R2_PUBLIC_URL']!,
  };
}
