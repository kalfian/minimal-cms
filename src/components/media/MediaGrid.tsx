import type { MediaItem } from '@/lib/api';

export interface MediaGridProps {
  items: MediaItem[];
  onSelect: (item: MediaItem) => void;
  selectedKey?: string;
  loading?: boolean;
  emptyMessage?: string;
}

export function MediaGrid({
  items,
  onSelect,
  selectedKey,
  loading = false,
  emptyMessage = 'No media yet.',
}: MediaGridProps): JSX.Element {
  if (loading) {
    return (
      <div
        data-testid="media-grid-skeleton"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
      >
        {Array.from({ length: 12 }).map((_, i) => (
          <div
            key={i}
            className="aspect-square animate-pulse rounded-md border border-rule bg-ink-900/60"
            style={{ animationDelay: `${i * 60}ms` }}
          />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div
        role="status"
        className="grid place-items-center rounded-lg border border-dashed border-rule-strong bg-ink-925/40 px-6 py-16 text-center"
      >
        <div className="mb-3 grid h-11 w-11 place-items-center rounded-full border border-rule bg-ink-900 font-serif text-xl text-cream-500">
          ◇
        </div>
        <p className="font-serif text-[15px] text-cream-200">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {items.map((item) => {
        const filename = item.key.split('/').pop() ?? item.key;
        const isSelected = selectedKey === item.key;
        return (
          <button
            key={item.key}
            type="button"
            aria-label={item.key}
            onClick={() => onSelect(item)}
            className={[
              'group overflow-hidden rounded-md border bg-ink-925/60 text-left transition-all',
              isSelected
                ? 'border-accent shadow-[0_0_0_3px_rgba(212,165,116,0.18)]'
                : 'border-rule hover:border-accent/40 hover:shadow-panel',
            ].join(' ')}
          >
            <img
              src={item.url}
              alt={filename}
              loading="lazy"
              className="aspect-square w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
            <span
              className={[
                'block truncate border-t border-rule px-2 py-1.5 font-mono text-[10.5px] transition-colors',
                isSelected ? 'text-accent-soft' : 'text-cream-400 group-hover:text-cream-100',
              ].join(' ')}
            >
              {filename}
            </span>
          </button>
        );
      })}
    </div>
  );
}
