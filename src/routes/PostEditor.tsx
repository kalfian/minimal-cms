import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ApiError,
  createPost,
  deletePost,
  getPost,
  updatePost,
  type ValidationError,
} from '@/lib/api';
import type { SchemaField } from '@/lib/api';
import { ObjectField } from '@/components/form/ObjectField';
import { SourceEditor, type SourceEditorHandle } from '@/components/editor/SourceEditor';
import type { WysiwygEditorHandle } from '@/components/editor/WysiwygEditor';
import { EditorToolbar } from '@/components/editor/EditorToolbar';
import { MediaPickerModal } from '@/components/form/MediaPickerModal';
import { PreviewModal } from '@/components/editor/PreviewModal';
import { slugify } from '@/lib/slugify';

// Code-split: Tiptap + ProseMirror + @markdoc/markdoc only load when the user
// switches to WYSIWYG mode. Source-mode authoring stays on the lightweight
// CodeMirror bundle.
const WysiwygEditor = lazy(() =>
  import('@/components/editor/WysiwygEditor').then((m) => ({ default: m.WysiwygEditor })),
);

type EditorMode = 'source' | 'wysiwyg';
const MODE_KEY = 'cms.postEditor.mode';

const POST_FRONTMATTER_SCHEMA: SchemaField = {
  kind: 'object', label: 'Frontmatter', fields: {
    title: { kind: 'text', label: 'Title', validation: { min: 1, max: 120 } },
    description: { kind: 'text', label: 'Description', multiline: true, validation: { min: 1, max: 300 } },
    publishedAt: { kind: 'date', label: 'Published at' },
    updatedAt: { kind: 'date', label: 'Updated at', optional: true },
    coverImage: { kind: 'image', label: 'Cover image', optional: true, hint: '1200×630 recommended' },
    tags: { kind: 'array', label: 'Tags', of: { kind: 'text', label: 'Tag' } },
    draft: { kind: 'boolean', label: 'Draft' },
  },
};

const TODAY = new Date().toISOString().slice(0, 10);

function emptyFrontmatter(): Record<string, unknown> {
  return { title: '', description: '', publishedAt: TODAY, tags: [], draft: true };
}

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return `${err.status}: ${err.message}`;
  if (err instanceof Error) return err.message;
  return String(err);
}

function errorsToMap(errors: ValidationError[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of errors) out[`frontmatter.${e.path}` || 'frontmatter'] = e.message;
  return out;
}

function formatRelative(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const sec = Math.round(diffMs / 1000);
  if (sec < 5) return 'just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}m ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  return date.toLocaleString();
}

function getInitialMode(): EditorMode {
  try {
    const v = localStorage.getItem(MODE_KEY);
    if (v === 'wysiwyg' || v === 'source') return v;
  } catch { /* localStorage unavailable */ }
  return 'source';
}

export function PostEditor(): JSX.Element {
  const { slug } = useParams<{ slug: string }>();
  const isNew = slug === undefined || slug === 'new';
  const navigate = useNavigate();
  const sourceRef = useRef<SourceEditorHandle | null>(null);
  const wysiwygRef = useRef<WysiwygEditorHandle | null>(null);

  const [mode, setMode] = useState<EditorMode>(getInitialMode);
  const [frontmatter, setFrontmatter] = useState<Record<string, unknown>>(emptyFrontmatter);
  const [content, setContent] = useState<string>('');
  const [initial, setInitial] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [, force] = useState({});

  useEffect(() => {
    if (isNew) {
      const fm = emptyFrontmatter();
      setFrontmatter(fm);
      setContent('');
      setInitial(JSON.stringify({ frontmatter: fm, content: '' }));
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setErrors({});
    getPost(slug as string)
      .then((p) => {
        if (cancelled) return;
        setFrontmatter(p.frontmatter);
        setContent(p.content);
        setInitial(JSON.stringify({ frontmatter: p.frontmatter, content: p.content }));
      })
      .catch((err) => toast.error(`Failed to load post: ${errorMessage(err)}`))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [slug, isNew]);

  const isDirty = JSON.stringify({ frontmatter, content }) !== initial;

  useEffect(() => {
    const prefix = isDirty ? '* ' : '';
    const label = isNew ? 'New post' : (slug ?? 'post');
    const prev = document.title;
    document.title = `${prefix}${label} — CMS`;
    return () => { document.title = prev; };
  }, [isDirty, isNew, slug]);

  useEffect(() => {
    if (!lastSavedAt) return;
    const id = window.setInterval(() => force({}), 30_000);
    return () => window.clearInterval(id);
  }, [lastSavedAt]);

  useEffect(() => {
    function beforeUnload(e: BeforeUnloadEvent): void {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [isDirty]);

  async function switchMode(next: EditorMode) {
    if (next === mode) return;
    // Source → WYSIWYG: validate that we can parse the current source.
    // Dynamic import keeps Tiptap + markdoc out of the Source-mode bundle.
    if (next === 'wysiwyg') {
      try {
        const { markdocToTiptap } = await import('@/lib/markdoc-tiptap');
        markdocToTiptap(content);
      } catch (err) {
        toast.error(`Cannot open WYSIWYG: ${(err as Error).message}`);
        return;
      }
    }
    if (mode === 'wysiwyg' && wysiwygRef.current) {
      const fromEditor = wysiwygRef.current.getMarkdoc();
      if (fromEditor !== content) setContent(fromEditor);
    }
    setMode(next);
    try { localStorage.setItem(MODE_KEY, next); } catch { /* ignore */ }
  }

  async function handleSave() {
    if (saving) return;
    // If in WYSIWYG, pull latest markdoc before saving.
    let toSave = content;
    if (mode === 'wysiwyg' && wysiwygRef.current) {
      toSave = wysiwygRef.current.getMarkdoc();
      if (toSave !== content) setContent(toSave);
    }
    setSaving(true);
    setErrors({});
    try {
      if (isNew) {
        const derivedSlug = typeof frontmatter['title'] === 'string'
          ? slugify(frontmatter['title'] as string)
          : '';
        const { slug: newSlug } = await createPost({
          frontmatter,
          content: toSave,
          ...(derivedSlug ? { slug: derivedSlug } : {}),
        });
        toast.success(`Created ${newSlug}`);
        setLastSavedAt(new Date());
        navigate(`/posts/${encodeURIComponent(newSlug)}`, { replace: true });
      } else {
        await updatePost(slug as string, { frontmatter, content: toSave });
        setInitial(JSON.stringify({ frontmatter, content: toSave }));
        setLastSavedAt(new Date());
        toast.success('Saved');
      }
    } catch (err) {
      if (err instanceof ApiError && err.errors) {
        setErrors(errorsToMap(err.errors));
        toast.error(`Validation failed (${err.errors.length} issue${err.errors.length === 1 ? '' : 's'})`);
      } else {
        toast.error(`Save failed: ${errorMessage(err)}`);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (isNew || !slug) return;
    if (!window.confirm(`Delete post "${slug}"? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      await deletePost(slug);
      toast.success(`Deleted ${slug}`);
      navigate('/posts', { replace: true });
    } catch (err) {
      toast.error(`Delete failed: ${errorMessage(err)}`);
    } finally {
      setDeleting(false);
    }
  }

  function insertAtCursorSource(text: string, selectionOffset?: number) {
    sourceRef.current?.insertAtCursor(text, selectionOffset);
  }
  function insertImageWysiwyg(src: string, alt?: string) {
    wysiwygRef.current?.insertImage(src, alt);
  }

  const handleGallery = () => setPickerOpen(true);
  const handleBold = () => insertAtCursorSource('**text**', 2);
  const handleItalic = () => insertAtCursorSource('_text_', 1);
  const handleLink = () => insertAtCursorSource('[text](url)', 1);
  const handleHeading = () => insertAtCursorSource('\n## ', 4);
  const handleCode = () => insertAtCursorSource('```\n\n```\n', 4);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-cream-500">
          <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-accent" />
          Loading post
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-ink-950">
      <header className="flex items-center justify-between gap-6 border-b border-rule bg-ink-975/40 px-6 py-3.5 backdrop-blur">
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-serif text-[20px] font-semibold leading-tight tracking-editorial text-cream-50">
            {isNew ? 'New post' : (frontmatter['title'] as string) || slug}
          </h1>
          {!isNew && (
            <p className="mt-0.5 font-mono text-[11px] uppercase tracking-[0.08em] text-cream-600">
              blog/{slug}.mdoc
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          {lastSavedAt && !isDirty && (
            <span className="hidden items-center gap-1.5 font-mono text-[11px] text-cream-500 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/70" />
              Saved {formatRelative(lastSavedAt)}
            </span>
          )}
          {isDirty && (
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-amber-400">
              <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-amber-400" />
              Unsaved
            </span>
          )}

          {/* Mode toggle — segmented pill */}
          <div className="flex items-center gap-0.5 rounded-md border border-rule bg-ink-900 p-0.5">
            <button
              type="button"
              onClick={() => void switchMode('source')}
              className={[
                'rounded px-2.5 py-1 font-mono text-[11px] font-semibold transition-all',
                mode === 'source'
                  ? 'bg-accent/15 text-accent-soft'
                  : 'text-cream-500 hover:text-cream-200',
              ].join(' ')}
              title="Source mode (markdoc)"
            >
              {'</>'} Source
            </button>
            <button
              type="button"
              onClick={() => void switchMode('wysiwyg')}
              className={[
                'rounded px-2.5 py-1 font-mono text-[11px] font-semibold transition-all',
                mode === 'wysiwyg'
                  ? 'bg-accent/15 text-accent-soft'
                  : 'text-cream-500 hover:text-cream-200',
              ].join(' ')}
              title="WYSIWYG mode"
            >
              ✎ WYSIWYG
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="btn-ghost"
            title="Preview rendered markdoc"
          >
            Preview
          </button>

          {!isNew && (
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={deleting || saving}
              className="btn-danger"
            >
              {deleting ? 'Deleting…' : 'Delete'}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/posts')}
            className="btn-ghost"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={!isDirty || saving}
            className="btn-accent"
          >
            {saving ? 'Saving…' : isNew ? 'Create' : 'Save'}
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-[22rem] shrink-0 overflow-y-auto border-r border-rule bg-ink-925/40 px-5 py-5">
          <div className="eyebrow mb-3 flex items-center gap-2">
            <span className="h-1 w-1 rounded-full bg-accent" />
            Frontmatter
          </div>
          <ObjectField
            field={POST_FRONTMATTER_SCHEMA}
            value={frontmatter}
            onChange={(v) => setFrontmatter(v)}
            path="frontmatter"
            errors={errors}
            topLevel
          />
        </aside>
        <section className="flex flex-1 flex-col overflow-hidden bg-ink-950 px-5 py-4">
          {mode === 'source' ? (
            <>
              <EditorToolbar
                onGalleryClick={handleGallery}
                onBoldClick={handleBold}
                onItalicClick={handleItalic}
                onLinkClick={handleLink}
                onHeadingClick={handleHeading}
                onCodeClick={handleCode}
              />
              <div className="flex-1 overflow-hidden">
                <SourceEditor
                  ref={sourceRef}
                  value={content}
                  onChange={setContent}
                  onSaveRequest={() => void handleSave()}
                  onGalleryRequest={handleGallery}
                  onUpload={(r) => toast.success(`Inserted ${r.key}`)}
                  onUploadError={(f, err) => toast.error(`${f.name}: ${err.message}`)}
                />
              </div>
            </>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between rounded-md border border-rule bg-ink-900/60 px-3 py-2 text-xs">
                <span className="flex items-center gap-2 font-mono text-[11px] text-cream-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent/70" />
                  WYSIWYG · <kbd>⌘B</kbd> <kbd>⌘I</kbd> <kbd>⌘Z</kbd> · drag image to upload
                </span>
                <button
                  type="button"
                  onClick={handleGallery}
                  className="rounded-md border border-accent/30 bg-accent/10 px-2.5 py-1 text-[11px] font-medium text-accent-soft transition-colors hover:border-accent/50 hover:bg-accent/15"
                >
                  + Gallery
                </button>
              </div>
              <div className="flex-1 overflow-hidden">
                <Suspense fallback={<div className="p-4 font-mono text-xs text-cream-500">Loading WYSIWYG editor…</div>}>
                  <WysiwygEditor
                    ref={wysiwygRef}
                    initialMarkdoc={content}
                    onChange={setContent}
                    onUpload={(r) => toast.success(`Inserted ${r.key}`)}
                    onUploadError={(f, err) => toast.error(`${f.name}: ${err.message}`)}
                  />
                </Suspense>
              </div>
            </>
          )}
        </section>
      </div>

      {pickerOpen && (
        <MediaPickerModal
          onClose={() => setPickerOpen(false)}
          onPick={(item) => {
            const alt = item.key.split('/').pop()?.replace(/\.[^.]+$/, '') ?? 'image';
            if (mode === 'source') {
              insertAtCursorSource(`![${alt}](${item.url})\n`);
            } else {
              insertImageWysiwyg(item.url, alt);
            }
            setPickerOpen(false);
          }}
        />
      )}

      {previewOpen && (
        <PreviewModal content={content} onClose={() => setPreviewOpen(false)} />
      )}
    </div>
  );
}
