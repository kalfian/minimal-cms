import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { MediaLibrary } from './routes/MediaLibrary';
import { SingletonEditor } from './routes/SingletonEditor';
import { PostsList } from './routes/PostsList';
import { PostEditor } from './routes/PostEditor';
import { listSchemas, type SchemaSummary } from './lib/api';

const navItem = ({ isActive }: { isActive: boolean }) =>
  [
    'group relative flex items-center gap-2 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors duration-150',
    isActive
      ? 'bg-accent/10 text-accent-soft'
      : 'text-cream-400 hover:bg-ink-850 hover:text-cream-100',
  ].join(' ');

const sectionLabel = 'eyebrow mt-5 px-3 pb-2 first:mt-1';

interface NavRowProps {
  to: string;
  label: string;
  glyph?: string;
}

function NavRow({ to, label, glyph }: NavRowProps): JSX.Element {
  return (
    <NavLink to={to} className={navItem}>
      {({ isActive }) => (
        <>
          <span
            aria-hidden
            className={[
              'absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-r transition-all',
              isActive ? 'bg-accent opacity-100' : 'opacity-0 group-hover:opacity-30 bg-cream-500',
            ].join(' ')}
          />
          {glyph && (
            <span
              aria-hidden
              className={[
                'inline-block w-3.5 text-center font-mono text-[10px] leading-none',
                isActive ? 'text-accent' : 'text-cream-600 group-hover:text-cream-400',
              ].join(' ')}
            >
              {glyph}
            </span>
          )}
          <span className="truncate">{label}</span>
        </>
      )}
    </NavLink>
  );
}

export function App(): JSX.Element {
  const [singletons, setSingletons] = useState<SchemaSummary[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    listSchemas()
      .then((items) => { if (!cancelled) setSingletons(items.filter((s) => s.kind === 'singleton')); })
      .catch(() => {/* sidebar quietly empty on failure */});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key.toLowerCase() !== 'n') return;
      const target = e.target as HTMLElement | null;
      const inEditable = target?.matches('input, textarea, [contenteditable=true]') ?? false;
      if (inEditable) return;
      e.preventDefault();
      navigate('/posts/new');
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  return (
    <div className="flex h-full">
      <nav className="relative flex w-60 shrink-0 flex-col overflow-y-auto border-r border-rule bg-ink-975/60 px-2 pb-6 pt-4">
        {/* Brand */}
        <div className="mb-3 flex items-center gap-2.5 px-3 py-2">
          <div className="grid h-7 w-7 place-items-center rounded-md border border-accent/30 bg-accent/10 font-serif text-base font-semibold leading-none text-accent-soft">
            K
          </div>
          <div className="leading-tight">
            <div className="font-serif text-[15px] font-semibold tracking-tight text-cream-50">kalfian<span className="text-accent-soft">.</span>com</div>
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-cream-600">workbench</div>
          </div>
        </div>

        <div className="hairline mx-3 mb-1" />

        <div className={sectionLabel}>Content</div>
        <div className="flex flex-col gap-0.5 px-1">
          <NavRow to="/posts" label="Blog posts" glyph="§" />
          <NavRow to="/media" label="Media" glyph="◇" />
        </div>

        <div className={sectionLabel}>Singletons</div>
        <div className="flex flex-col gap-0.5 px-1">
          {singletons.length === 0 && (
            <div className="px-3 py-1 text-xs text-cream-600">Loading…</div>
          )}
          {singletons.map((s) => (
            <NavRow key={s.name} to={`/singletons/${s.name}`} label={s.label} glyph="·" />
          ))}
        </div>

        {/* Footer hint */}
        <div className="mt-auto px-3 pt-6">
          <div className="hairline mb-3" />
          <div className="font-mono text-[10px] leading-relaxed tracking-wide text-cream-600">
            <div><kbd>⌘</kbd> <kbd>N</kbd> &middot; new post</div>
            <div className="mt-0.5"><kbd>⌘</kbd> <kbd>S</kbd> &middot; save</div>
          </div>
        </div>
      </nav>

      <main className="relative flex-1 overflow-hidden">
        <Routes>
          <Route path="/" element={<Navigate to="/posts" replace />} />
          <Route path="/media" element={<MediaLibrary />} />
          <Route path="/posts" element={<PostsList />} />
          <Route path="/posts/new" element={<PostEditor />} />
          <Route path="/posts/:slug" element={<PostEditor />} />
          <Route path="/singletons/:name" element={<SingletonEditor />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  );
}

function NotFound(): JSX.Element {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
      <div className="font-serif text-3xl text-cream-50">404</div>
      <div className="font-mono text-xs uppercase tracking-[0.18em] text-cream-500">Page not found</div>
    </div>
  );
}
