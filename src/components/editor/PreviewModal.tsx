import { useEffect, useState } from 'react';
import { ApiError, renderMarkdoc } from '@/lib/api';

interface Props {
  content: string;
  onClose: () => void;
}

export function PreviewModal({ content, onClose }: Props): JSX.Element {
  const [html, setHtml] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    renderMarkdoc(content)
      .then((h) => { if (!cancelled) setHtml(h); })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : String(err));
      })
      .finally(() => { if (!cancelled) setLoading(false); });
  }, [content]);

  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-black/75 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl animate-slide-up flex-col overflow-hidden rounded-xl border border-rule-strong bg-ink-925 shadow-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-rule px-5 py-3.5">
          <div>
            <div className="eyebrow mb-0.5">Preview</div>
            <h2 className="font-serif text-[17px] font-semibold leading-tight text-cream-50">Rendered output</h2>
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
        <div className="flex-1 overflow-y-auto bg-ink-950/40 px-8 py-6">
          {loading && (
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-cream-500">
              <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-accent" />
              Rendering
            </div>
          )}
          {error && (
            <p className="rounded-md border border-rose-900/60 bg-rose-950/30 px-3 py-2 text-[12px] text-rose-300">
              {error}
            </p>
          )}
          {!loading && !error && (
            <div
              className="wysiwyg-prose wysiwyg-preview"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
