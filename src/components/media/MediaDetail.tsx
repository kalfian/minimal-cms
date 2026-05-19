import { useEffect, useState } from 'react';
import type { MediaItem, MediaUsage } from '@/lib/api';
import { getMediaUsage } from '@/lib/api';

export interface MediaDetailProps {
  item: MediaItem;
  onClose: () => void;
  onDelete: (item: MediaItem) => Promise<void> | void;
  clipboardWriter?: (text: string) => Promise<void>;
  confirmDelete?: (item: MediaItem) => boolean | Promise<boolean>;
  fetchUsage?: (url: string) => Promise<MediaUsage>;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function MediaDetail({
  item,
  onClose,
  onDelete,
  clipboardWriter,
  confirmDelete,
  fetchUsage,
}: MediaDetailProps): JSX.Element {
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [usage, setUsage] = useState<MediaUsage | null>(null);

  const filename = item.key.split('/').pop() ?? item.key;
  const usageCount = usage?.matches.length ?? 0;

  useEffect(() => {
    let cancelled = false;
    const fn = fetchUsage ?? getMediaUsage;
    fn(item.url)
      .then((u) => { if (!cancelled) setUsage(u); })
      .catch(() => { /* silent */ });
    return () => { cancelled = true; };
  }, [item.url, fetchUsage]);

  async function handleCopy() {
    const writer = clipboardWriter ?? navigator.clipboard.writeText.bind(navigator.clipboard);
    await writer(item.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function handleDelete() {
    const doConfirm = confirmDelete ?? ((it: MediaItem) => {
      const warning = usageCount > 0
        ? `Heads up: this image is referenced in ${usageCount} file(s). Delete anyway?`
        : `Delete ${it.key}?`;
      return window.confirm(warning);
    });
    const confirmed = await doConfirm(item);
    if (!confirmed) return;
    setDeleting(true);
    try {
      await onDelete(item);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex h-full flex-col gap-5 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="eyebrow mb-1">Asset</div>
          <h2 className="truncate font-serif text-[17px] font-semibold leading-tight tracking-editorial text-cream-50">
            {filename}
          </h2>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-cream-500 transition-colors hover:bg-ink-800 hover:text-cream-100"
        >
          ✕
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-rule bg-ink-950">
        <img
          src={item.url}
          alt={item.key}
          className="block max-h-[55vh] w-full object-contain"
        />
      </div>

      <dl className="flex flex-col gap-3.5 text-[12.5px]">
        <Detail label="Key" mono>{item.key}</Detail>
        <Detail label="Size">{formatBytes(item.size)}</Detail>
        <Detail label="Modified">{new Date(item.lastModified).toLocaleString()}</Detail>
        <Detail label="URL" mono>
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-accent-soft underline decoration-accent/40 underline-offset-2 hover:decoration-accent">
            {item.url}
          </a>
        </Detail>
        {usage && (
          <Detail label="Used in">
            {usageCount === 0 ? (
              <span className="font-mono text-cream-500">not referenced</span>
            ) : (
              <ul className="space-y-1 font-mono text-[11.5px]">
                {usage.matches.map((m) => (
                  <li key={m.file} className="flex items-baseline justify-between gap-2 rounded border border-rule bg-ink-900/60 px-2 py-1">
                    <span className="truncate text-cream-200">{m.file}</span>
                    {m.occurrences > 1 && (
                      <span className="shrink-0 text-cream-500 tabular-nums">×{m.occurrences}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Detail>
        )}
      </dl>

      <div className="mt-auto flex flex-col gap-2 pt-2">
        <button
          type="button"
          aria-label={copied ? 'Copied!' : 'Copy URL'}
          onClick={handleCopy}
          className={[
            'btn w-full justify-center border',
            copied
              ? 'border-emerald-700/60 bg-emerald-950/30 text-emerald-300'
              : 'border-rule bg-transparent text-cream-200 hover:border-rule-strong hover:bg-ink-850 hover:text-cream-50',
          ].join(' ')}
        >
          {copied ? '✓ Copied' : 'Copy URL'}
        </button>
        <button
          type="button"
          aria-label={deleting ? 'Deleting…' : 'Delete media'}
          onClick={() => { void handleDelete().catch(() => {}); }}
          disabled={deleting}
          className="btn-danger w-full justify-center"
        >
          {deleting ? 'Deleting…' : 'Delete asset'}
        </button>
      </div>
    </div>
  );
}

function Detail({ label, mono = false, children }: { label: string; mono?: boolean; children: React.ReactNode }): JSX.Element {
  return (
    <div className="flex flex-col gap-1">
      <dt className="eyebrow text-cream-500">{label}</dt>
      <dd className={['break-all text-cream-200', mono ? 'font-mono text-[11.5px]' : ''].join(' ')}>
        {children}
      </dd>
    </div>
  );
}
