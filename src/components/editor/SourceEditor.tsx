import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, keymap, drawSelection, highlightActiveLine, lineNumbers } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { syntaxHighlighting, defaultHighlightStyle, bracketMatching } from '@codemirror/language';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';
import { uploadMedia, type UploadResp } from '@/lib/api';

export interface SourceEditorHandle {
  insertAtCursor: (text: string, selectionOffset?: number) => void;
  focus: () => void;
}

interface Props {
  value: string;
  onChange: (next: string) => void;
  onUpload?: (resp: UploadResp) => void;
  onUploadError?: (file: File, err: Error) => void;
  onSaveRequest?: () => void;
  onGalleryRequest?: () => void;
}

function insertText(view: EditorView, text: string, selectionOffset?: number): void {
  const { from, to } = view.state.selection.main;
  const anchor = selectionOffset === undefined ? from + text.length : from + selectionOffset;
  view.dispatch({
    changes: { from, to, insert: text },
    selection: { anchor },
  });
  view.focus();
}

async function uploadAndInsert(
  view: EditorView,
  file: File,
  onUpload?: Props['onUpload'],
  onError?: Props['onUploadError'],
): Promise<void> {
  const altBase = file.name.replace(/\.[^.]+$/, '');
  const placeholder = `![${altBase}](uploading…)`;
  insertText(view, placeholder);
  try {
    const resp = await uploadMedia(file);
    const replacement = `![${altBase}](${resp.url})`;
    const current = view.state.doc.toString();
    const idx = current.lastIndexOf(placeholder);
    if (idx >= 0) {
      view.dispatch({ changes: { from: idx, to: idx + placeholder.length, insert: replacement } });
    }
    onUpload?.(resp);
  } catch (err) {
    const current = view.state.doc.toString();
    const idx = current.lastIndexOf(placeholder);
    if (idx >= 0) {
      view.dispatch({ changes: { from: idx, to: idx + placeholder.length, insert: '' } });
    }
    onError?.(file, err instanceof Error ? err : new Error(String(err)));
  }
}

interface SlashOption {
  label: string;
  detail: string;
  /** Static template (use `|` as cursor placeholder). */
  template?: string;
  /** Imperative action — runs after the slash text is removed. */
  action?: (view: EditorView) => void;
}

function makeSlashCompletions(galleryRef: { current: () => void }): (ctx: CompletionContext) => CompletionResult | null {
  const items: SlashOption[] = [
    { label: '/h1',      detail: 'Heading 1',      template: '# |' },
    { label: '/h2',      detail: 'Heading 2',      template: '## |' },
    { label: '/h3',      detail: 'Heading 3',      template: '### |' },
    { label: '/quote',   detail: 'Block quote',    template: '> |' },
    { label: '/list',    detail: 'Bullet list',    template: '- |' },
    { label: '/code',    detail: 'Code block',     template: '```\n|\n```\n' },
    { label: '/callout', detail: 'Callout block',  template: '{% callout type="info" %}\n|\n{% /callout %}\n' },
    { label: '/link',    detail: 'Link',           template: '[|](url)' },
    { label: '/divider', detail: 'Horizontal rule', template: '\n---\n\n|' },
    { label: '/image',   detail: 'Insert from gallery', action: (_v) => galleryRef.current() },
  ];

  const options: Completion[] = items.map((it) => ({
    label: it.label,
    detail: it.detail,
    type: 'keyword',
    apply: (view, _completion, from, to) => {
      // Remove the `/word` trigger
      view.dispatch({ changes: { from, to, insert: '' } });
      if (it.template) {
        const placeholderIdx = it.template.indexOf('|');
        const inserted = placeholderIdx >= 0 ? it.template.replace('|', '') : it.template;
        const offset = placeholderIdx >= 0 ? placeholderIdx : inserted.length;
        insertText(view, inserted, offset);
      } else if (it.action) {
        it.action(view);
      }
    },
  }));

  return (ctx) => {
    const lineStart = ctx.state.doc.lineAt(ctx.pos).from;
    const before = ctx.state.sliceDoc(lineStart, ctx.pos);
    const match = before.match(/^\s*\/(\w*)$/);
    if (!match) return null;
    return {
      from: lineStart + (match.index ?? 0) + before.length - match[0].length + before.indexOf('/'),
      options,
      validFor: /^\/\w*$/,
    };
  };
}

export const SourceEditor = forwardRef<SourceEditorHandle, Props>(function SourceEditor(
  { value, onChange, onUpload, onUploadError, onSaveRequest, onGalleryRequest },
  ref,
) {
  const host = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const callbacks = useRef({ onChange, onUpload, onUploadError, onSaveRequest, onGalleryRequest });
  callbacks.current = { onChange, onUpload, onUploadError, onSaveRequest, onGalleryRequest };
  const galleryRef = useRef<() => void>(() => callbacks.current.onGalleryRequest?.());
  galleryRef.current = () => callbacks.current.onGalleryRequest?.();
  const themeCompartment = useRef(new Compartment());

  useImperativeHandle(ref, () => ({
    insertAtCursor: (text, offset) => {
      const v = viewRef.current;
      if (v) insertText(v, text, offset);
    },
    focus: () => viewRef.current?.focus(),
  }), []);

  useEffect(() => {
    if (!host.current) return;

    const updateListener = EditorView.updateListener.of((u) => {
      if (u.docChanged) callbacks.current.onChange(u.state.doc.toString());
    });

    const pasteHandler = EditorView.domEventHandlers({
      paste(event, view) {
        const items = event.clipboardData?.items;
        if (!items) return false;
        for (const item of items) {
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              event.preventDefault();
              void uploadAndInsert(view, file, callbacks.current.onUpload, callbacks.current.onUploadError);
              return true;
            }
          }
        }
        return false;
      },
      drop(event, view) {
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) return false;
        const images = Array.from(files).filter((f) => f.type.startsWith('image/'));
        if (images.length === 0) return false;
        event.preventDefault();
        for (const f of images) {
          void uploadAndInsert(view, f, callbacks.current.onUpload, callbacks.current.onUploadError);
        }
        return true;
      },
    });

    const saveKeymap = keymap.of([
      {
        key: 'Mod-s',
        preventDefault: true,
        run: () => {
          callbacks.current.onSaveRequest?.();
          return true;
        },
      },
    ]);

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        history(),
        drawSelection(),
        highlightActiveLine(),
        bracketMatching(),
        closeBrackets(),
        syntaxHighlighting(defaultHighlightStyle),
        markdown(),
        autocompletion({ override: [makeSlashCompletions(galleryRef)] }),
        saveKeymap,
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...historyKeymap,
          ...completionKeymap,
        ]),
        updateListener,
        pasteHandler,
        themeCompartment.current.of(EditorView.theme({
          '&': { backgroundColor: 'transparent', color: '#d4d4d8', height: '100%' },
          '.cm-content': {
            fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: '13.5px',
            lineHeight: '1.7',
            padding: '16px 4px 60px',
            caretColor: '#d4a574',
          },
          '.cm-cursor': { borderLeft: '2px solid #d4a574' },
          '.cm-gutters': {
            backgroundColor: 'transparent',
            color: '#3f3f46',
            border: 'none',
            paddingRight: '8px',
            fontFamily: '"JetBrains Mono", ui-monospace, monospace',
            fontSize: '11px',
          },
          '.cm-lineNumbers .cm-gutterElement': { padding: '0 4px 0 12px' },
          '.cm-activeLine': { backgroundColor: 'rgba(212, 165, 116, 0.04)' },
          '.cm-activeLineGutter': { backgroundColor: 'transparent', color: '#d4a574' },
          '.cm-selectionBackground, ::selection': { backgroundColor: 'rgba(212, 165, 116, 0.22)' },
          '.cm-focused .cm-selectionBackground, .cm-focused ::selection': { backgroundColor: 'rgba(212, 165, 116, 0.28)' },
          '.cm-tooltip': {
            backgroundColor: '#101013',
            border: '1px solid rgba(255,255,255,0.10)',
            color: '#e4e4e7',
            borderRadius: '8px',
            boxShadow: '0 12px 28px -16px rgba(0,0,0,0.6)',
            overflow: 'hidden',
          },
          '.cm-tooltip-autocomplete > ul': { fontFamily: '"Geist", ui-sans-serif, sans-serif', maxHeight: '280px' },
          '.cm-tooltip-autocomplete > ul > li': { padding: '4px 10px' },
          '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
            backgroundColor: 'rgba(212, 165, 116, 0.16)',
            color: '#f4d6ad',
          },
          '.cm-completionLabel': { fontFamily: '"JetBrains Mono", ui-monospace, monospace', fontSize: '12px' },
          '.cm-completionDetail': { color: '#71717a', fontStyle: 'normal', fontSize: '11px', marginLeft: '12px' },
          '.cm-matchingBracket, .cm-nonmatchingBracket': { backgroundColor: 'rgba(212, 165, 116, 0.18)', color: '#f4d6ad' },
        }, { dark: true })),
      ],
    });

    const view = new EditorView({ state, parent: host.current });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({ changes: { from: 0, to: current.length, insert: value } });
    }
  }, [value]);

  return (
    <div
      ref={host}
      className="h-full overflow-auto rounded-lg border border-rule bg-ink-925/50 shadow-panel"
    />
  );
});
