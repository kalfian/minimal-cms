import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ApiError, listPosts, type PostSummary } from '@/lib/api';

type Filter = 'all' | 'published' | 'draft';

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return `${err.status}: ${err.message}`;
  if (err instanceof Error) return err.message;
  return String(err);
}

export function PostsList(): JSX.Element {
  const navigate = useNavigate();
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    listPosts()
      .then((p) => { if (!cancelled) setPosts(p); })
      .catch((err) => toast.error(`Failed to load posts: ${errorMessage(err)}`))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const filtered = posts.filter((p) =>
    filter === 'all' ? true : filter === 'draft' ? p.draft : !p.draft,
  );

  const filterPills: { value: Filter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'published', label: 'Published' },
    { value: 'draft', label: 'Drafts' },
  ];

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between gap-6 border-b border-rule bg-ink-975/40 px-8 py-5 backdrop-blur">
        <div>
          <div className="eyebrow mb-1.5">Library</div>
          <h1 className="font-serif text-[26px] font-semibold leading-tight tracking-editorial text-cream-50">
            Blog posts
          </h1>
          <p className="mt-1 font-mono text-[11px] text-cream-500">
            <span className="text-cream-300">{posts.length}</span> total &middot; drafts hidden from production
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-0.5 rounded-md border border-rule bg-ink-900 p-0.5">
            {filterPills.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setFilter(f.value)}
                className={[
                  'rounded px-2.5 py-1 text-[11px] font-medium transition-colors',
                  filter === f.value
                    ? 'bg-accent/15 text-accent-soft'
                    : 'text-cream-500 hover:text-cream-200',
                ].join(' ')}
              >
                {f.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => navigate('/posts/new')}
            className="btn-accent"
          >
            <span aria-hidden>+</span> New post
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-8 py-6">
        {loading && (
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-cream-500">
            <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-accent" />
            Loading posts
          </div>
        )}
        {!loading && filtered.length === 0 && (
          <div className="grid place-items-center rounded-lg border border-dashed border-rule-strong bg-ink-925/40 px-6 py-16 text-center">
            <div className="mb-3 grid h-12 w-12 place-items-center rounded-full border border-rule bg-ink-900 font-serif text-2xl text-cream-500">
              §
            </div>
            <p className="font-serif text-base text-cream-200">No posts to show.</p>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-cream-500">
              Press <kbd>⌘N</kbd> to start writing
            </p>
          </div>
        )}
        <ul className="flex flex-col gap-2">
          {filtered.map((p) => (
            <li key={p.slug}>
              <Link
                to={`/posts/${encodeURIComponent(p.slug)}`}
                className="group block rounded-lg border border-rule bg-ink-925/40 px-5 py-4 transition-all duration-150 hover:border-accent/40 hover:bg-ink-900 hover:shadow-panel"
              >
                <div className="flex items-start justify-between gap-6">
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-serif text-[17px] font-semibold leading-snug tracking-tight text-cream-50 transition-colors group-hover:text-accent-soft">
                      {p.title}
                    </h2>
                    {p.description && (
                      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-cream-400">
                        {p.description}
                      </p>
                    )}
                    <p className="mt-2 font-mono text-[11px] text-cream-600">{p.filePath}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {p.draft && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-300">
                        <span className="h-1 w-1 rounded-full bg-amber-400" />
                        Draft
                      </span>
                    )}
                    <p className="font-mono text-[11px] text-cream-500">{p.publishedAt ?? '—'}</p>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
