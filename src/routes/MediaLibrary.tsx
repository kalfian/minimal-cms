import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { MediaGrid } from '@/components/media/MediaGrid';
import { MediaDetail } from '@/components/media/MediaDetail';
import { MediaUploader } from '@/components/media/MediaUploader';
import {
  ApiError,
  deleteMedia,
  listMedia,
  type MediaItem,
  type UploadResp,
} from '@/lib/api';

const PAGE_SIZE = 60;

type Loading = 'idle' | 'initial' | 'more';

function uploadRespToItem(resp: UploadResp): MediaItem {
  return {
    key: resp.key,
    size: resp.size,
    url: resp.url,
    lastModified: new Date().toISOString(),
  };
}

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return `${err.status}: ${err.message}`;
  if (err instanceof Error) return err.message;
  return String(err);
}

export function MediaLibrary(): JSX.Element {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState<Loading>('initial');
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [query, setQuery] = useState('');

  const fetchPage = useCallback(async (cursorArg: string | null, mode: Loading) => {
    setLoading(mode);
    try {
      const res = await listMedia({
        prefix: 'blog/',
        limit: PAGE_SIZE,
        ...(cursorArg ? { cursor: cursorArg } : {}),
      });
      setItems((prev) => (mode === 'more' ? [...prev, ...res.items] : res.items));
      setCursor(res.nextCursor);
    } catch (err) {
      toast.error(`Failed to load media: ${errorMessage(err)}`);
    } finally {
      setLoading('idle');
    }
  }, []);

  useEffect(() => {
    void fetchPage(null, 'initial');
  }, [fetchPage]);

  const handleUploaded = useCallback((resp: UploadResp) => {
    setItems((prev) => [uploadRespToItem(resp), ...prev]);
    toast.success(`Uploaded ${resp.key}`);
  }, []);

  const handleUploadError = useCallback((file: File, err: Error) => {
    toast.error(`${file.name}: ${err.message}`);
  }, []);

  const handleDelete = useCallback(async (item: MediaItem) => {
    try {
      await deleteMedia(item.key);
      setItems((prev) => prev.filter((it) => it.key !== item.key));
      setSelected((current) => (current?.key === item.key ? null : current));
      toast.success(`Deleted ${item.key}`);
    } catch (err) {
      toast.error(`Delete failed: ${errorMessage(err)}`);
    }
  }, []);

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-rule bg-ink-975/40 px-8 py-5 backdrop-blur">
        <div className="eyebrow mb-1.5">Library</div>
        <h1 className="font-serif text-[26px] font-semibold leading-tight tracking-editorial text-cream-50">
          Media library
        </h1>
        <p className="mt-1 font-mono text-[11px] text-cream-500">
          Drop images to upload to R2 &middot; files appear at{' '}
          <code className="rounded bg-ink-850 px-1.5 py-0.5 text-cream-300">cdn.kalfian.com/blog/</code>
        </p>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-8 py-6">
          <MediaUploader onUploaded={handleUploaded} onError={handleUploadError} />

          <div className="flex items-center gap-3">
            <div className="relative w-full max-w-sm">
              <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-cream-600">⌕</span>
              <input
                type="search"
                placeholder="Filter by filename…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="input-base pl-8"
              />
            </div>
            {query && (
              <span className="font-mono text-[11px] text-cream-500">
                <span className="text-accent-soft">
                  {items.filter((it) => it.key.toLowerCase().includes(query.toLowerCase())).length}
                </span>
                {' / '}
                {items.length}
              </span>
            )}
          </div>

          <MediaGrid
            items={query ? items.filter((it) => it.key.toLowerCase().includes(query.toLowerCase())) : items}
            onSelect={setSelected}
            {...(selected ? { selectedKey: selected.key } : {})}
            loading={loading === 'initial'}
            emptyMessage={query ? 'No matches for that filter.' : 'No media yet. Drop an image above to upload.'}
          />

          {cursor && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => void fetchPage(cursor, 'more')}
                disabled={loading === 'more'}
                className="btn-ghost"
              >
                {loading === 'more' ? 'Loading…' : 'Load more'}
              </button>
            </div>
          )}
        </div>

        {selected && (
          <aside className="w-96 shrink-0 overflow-y-auto border-l border-rule bg-ink-925/40">
            <MediaDetail
              item={selected}
              onClose={() => setSelected(null)}
              onDelete={handleDelete}
            />
          </aside>
        )}
      </div>
    </div>
  );
}
