// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { listMedia, deleteMedia, ApiError, type ListResp, type UploadResp } from '../api';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('listMedia', () => {
  it('GETs /api/media without query when no opts', async () => {
    const calls: string[] = [];
    const fake = (async (url: string) => {
      calls.push(url);
      return jsonResponse(200, { items: [], nextCursor: null } satisfies ListResp);
    }) as unknown as typeof fetch;
    const res = await listMedia({}, fake);
    expect(calls).toEqual(['/api/media']);
    expect(res).toEqual({ items: [], nextCursor: null });
  });

  it('serializes prefix/cursor/limit into the query string', async () => {
    const calls: string[] = [];
    const fake = (async (url: string) => {
      calls.push(url);
      return jsonResponse(200, { items: [], nextCursor: null });
    }) as unknown as typeof fetch;
    await listMedia({ prefix: 'blog/', cursor: 'abc', limit: 50 }, fake);
    expect(calls[0]).toBe('/api/media?prefix=blog%2F&cursor=abc&limit=50');
  });

  it('throws ApiError with status + server-provided error message on non-2xx', async () => {
    const fake = (async () =>
      jsonResponse(502, { error: 'R2 list failed: boom' })) as unknown as typeof fetch;
    await expect(listMedia({}, fake)).rejects.toMatchObject({
      name: 'ApiError',
      status: 502,
      message: 'R2 list failed: boom',
    });
  });

  it('falls back to statusText when response has no JSON error', async () => {
    const fake = (async () =>
      new Response('Internal Server Error', {
        status: 500,
        statusText: 'Server Error',
      })) as unknown as typeof fetch;
    await expect(listMedia({}, fake)).rejects.toMatchObject({
      status: 500,
      message: 'Server Error',
    });
  });
});

describe('deleteMedia', () => {
  it('DELETEs /api/media/<encoded-key>', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fake = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return jsonResponse(200, { ok: true });
    }) as unknown as typeof fetch;
    await deleteMedia('blog/foo bar.webp', fake);
    expect(calls[0]?.url).toBe('/api/media/blog%2Ffoo%20bar.webp');
    expect(calls[0]?.init?.method).toBe('DELETE');
  });

  it('throws ApiError on non-2xx', async () => {
    const fake = (async () =>
      jsonResponse(502, { error: 'gone' })) as unknown as typeof fetch;
    await expect(deleteMedia('x', fake)).rejects.toBeInstanceOf(ApiError);
  });
});

describe('uploadMedia (xhr-based)', () => {
  it('resolves with UploadResp on 200', async () => {
    const expected: UploadResp = {
      key: 'blog/x-abc.webp',
      url: 'https://cdn.example/blog/x-abc.webp',
      size: 1,
      originalSize: 1,
      width: 1,
      height: 1,
      format: 'webp',
    };

    class MockXHR {
      status = 200;
      statusText = 'OK';
      response: UploadResp | null = expected;
      responseType = '';
      upload = { addEventListener: vi.fn() };
      private listeners: Record<string, Array<() => void>> = {};
      open = vi.fn();
      send = vi.fn(() => {
        queueMicrotask(() => this.fire('load'));
      });
      abort = vi.fn();
      addEventListener(type: string, fn: () => void) {
        (this.listeners[type] ??= []).push(fn);
      }
      fire(type: string) {
        (this.listeners[type] ?? []).forEach((fn) => fn());
      }
    }

    const originalXHR = globalThis.XMLHttpRequest;
    (globalThis as { XMLHttpRequest: unknown }).XMLHttpRequest = MockXHR as unknown as typeof XMLHttpRequest;

    try {
      const { uploadMedia } = await import('../api');
      const result = await uploadMedia(new File(['x'], 'test.jpg', { type: 'image/jpeg' }));
      expect(result).toEqual(expected);
    } finally {
      (globalThis as { XMLHttpRequest: typeof XMLHttpRequest }).XMLHttpRequest = originalXHR;
    }
  });

  it('rejects with ApiError on non-2xx', async () => {
    class MockXHR {
      status = 415;
      statusText = 'Unsupported Media Type';
      response = { error: 'Unsupported mime type: text/plain' };
      responseType = '';
      upload = { addEventListener: vi.fn() };
      private listeners: Record<string, Array<() => void>> = {};
      open = vi.fn();
      send = vi.fn(() => {
        queueMicrotask(() => this.fire('load'));
      });
      abort = vi.fn();
      addEventListener(type: string, fn: () => void) {
        (this.listeners[type] ??= []).push(fn);
      }
      fire(type: string) {
        (this.listeners[type] ?? []).forEach((fn) => fn());
      }
    }

    const originalXHR = globalThis.XMLHttpRequest;
    (globalThis as { XMLHttpRequest: unknown }).XMLHttpRequest = MockXHR as unknown as typeof XMLHttpRequest;

    try {
      const { uploadMedia } = await import('../api');
      await expect(
        uploadMedia(new File(['x'], 'note.txt', { type: 'text/plain' })),
      ).rejects.toMatchObject({ status: 415, message: 'Unsupported mime type: text/plain' });
    } finally {
      (globalThis as { XMLHttpRequest: typeof XMLHttpRequest }).XMLHttpRequest = originalXHR;
    }
  });
});
