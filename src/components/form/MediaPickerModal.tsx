import { useEffect, useState } from 'react';
import { ApiError, listMedia, type MediaItem, type UploadResp } from '@/lib/api';
import { MediaUploader } from '@/components/media/MediaUploader';

interface Props {
  onClose: () => void;
  onPick: (item: MediaItem) => void;
}

function uploadRespToItem(resp: UploadResp): MediaItem {
  return {
    key: resp.key,
    size: resp.size,
    url: resp.url,
    lastModified: new Date().toISOString(),
  };
}

export function MediaPickerModal({ onClose, onPick }: Props): JSX.Element {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    listMedia({ prefix: 'blog/', limit: 100 })
      .then((res) => { if (!cancelled) setItems(res.items); })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : String(err));
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const filtered = query
    ? items.filter((it) => it.key.toLowerCase().includes(query.toLowerCase()))
    : items;

  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-black/75 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-5xl animate-slide-up flex-col overflow-hidden rounded-xl border border-rule-strong bg-ink-925 shadow-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-rule px-5 py-3.5">
          <div>
            <div className="eyebrow mb-0.5">Gallery</div>
            <h2 className="font-serif text-[17px] font-semibold leading-tight text-cream-50">Choose an image</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-cream-500 transition-colors hover:bg-ink-800 hover:text-cream-100"
            title="Close (Esc)"
          >
            ✕
          </button>
        </header>

        <div className="border-b border-rule bg-ink-950/40 p-4">
          <MediaUploader
            onUploaded={(resp) => {
              setItems((prev) => [uploadRespToItem(resp), ...prev]);
            }}
            onError={(file, err) => setError(`${file.name}: ${err.message}`)}
          />
        </div>

        <div className="border-b border-rule px-4 py-2.5">
          <div className="relative">
            <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-cream-600">⌕</span>
            <input
              type="search"
              placeholder="Filter by filename…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="input-base pl-8"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading && (
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-cream-500">
              <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-accent" />
              Loading
            </div>
          )}
          {error && (
            <p className="mb-3 inline-flex items-start gap-2 rounded-md border border-rose-900/60 bg-rose-950/30 px-3 py-2 text-[12px] text-rose-300">
              <span aria-hidden className="mt-1 h-1 w-1 shrink-0 rounded-full bg-rose-400" />
              {error}
            </p>
          )}
          {!loading && filtered.length === 0 && (
            <p className="py-10 text-center font-mono text-[12px] text-cream-500">
              {query ? 'No matches.' : 'No media yet. Upload some above to start.'}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {filtered.map((it) => (
              <button
                key={it.key}
                type="button"
                onClick={() => onPick(it)}
                className="group overflow-hidden rounded-md border border-rule bg-ink-950 text-left transition-all hover:border-accent/50 hover:shadow-panel"
              >
                <img src={it.url} alt="" className="aspect-square w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]" />
                <div className="truncate border-t border-rule px-2 py-1.5 font-mono text-[10.5px] text-cream-400 group-hover:text-accent-soft">{it.key}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
