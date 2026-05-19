import { forwardRef, useEffect, useImperativeHandle } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { RawMarkdocNode } from './RawMarkdocNode';
import { markdocToTiptap, tiptapToMarkdoc, type TiptapDoc } from '@/lib/markdoc-tiptap';
import { uploadMedia, type UploadResp } from '@/lib/api';

export interface WysiwygEditorHandle {
  /** Read the editor's current document as markdoc source. */
  getMarkdoc: () => string;
  /** Replace the editor's content from a markdoc source string. */
  setMarkdoc: (source: string) => void;
  /** Insert raw text at the cursor (markdoc inserted as a rawMarkdoc atom). */
  insertImage: (src: string, alt?: string) => void;
  focus: () => void;
}

interface Props {
  initialMarkdoc: string;
  onChange?: (markdoc: string) => void;
  onUpload?: (resp: UploadResp) => void;
  onUploadError?: (file: File, err: Error) => void;
}

async function uploadAndInsertImage(
  editor: ReturnType<typeof useEditor>,
  file: File,
  onUpload?: Props['onUpload'],
  onError?: Props['onUploadError'],
): Promise<void> {
  if (!editor) return;
  try {
    const resp = await uploadMedia(file);
    const altBase = file.name.replace(/\.[^.]+$/, '');
    editor.chain().focus().setImage({ src: resp.url, alt: altBase }).run();
    onUpload?.(resp);
  } catch (err) {
    onError?.(file, err instanceof Error ? err : new Error(String(err)));
  }
}

export const WysiwygEditor = forwardRef<WysiwygEditorHandle, Props>(function WysiwygEditor(
  { initialMarkdoc, onChange, onUpload, onUploadError },
  ref,
) {
  const editor = useEditor({
    content: markdocToTiptap(initialMarkdoc) as unknown as object,
    extensions: [
      StarterKit.configure({
        codeBlock: { HTMLAttributes: { class: 'wysiwyg-codeblock' } },
        heading: { levels: [1, 2, 3, 4, 5, 6] },
      }),
      Image.configure({ inline: false, allowBase64: false }),
      Link.configure({ openOnClick: false, HTMLAttributes: { class: 'wysiwyg-link' } }),
      Placeholder.configure({
        placeholder: 'Type / for commands, or just write…',
      }),
      RawMarkdocNode,
    ],
    editorProps: {
      attributes: {
        class: 'wysiwyg-prose focus:outline-none',
      },
      handleDrop(view, event) {
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) return false;
        const images = Array.from(files).filter((f) => f.type.startsWith('image/'));
        if (images.length === 0) return false;
        event.preventDefault();
        for (const f of images) void uploadAndInsertImage(editor, f, onUpload, onUploadError);
        return true;
      },
      handlePaste(view, event) {
        const items = event.clipboardData?.items;
        if (!items) return false;
        for (const item of items) {
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              event.preventDefault();
              void uploadAndInsertImage(editor, file, onUpload, onUploadError);
              return true;
            }
          }
        }
        return false;
      },
    },
    onUpdate({ editor }) {
      const json = editor.getJSON() as unknown as TiptapDoc;
      onChange?.(tiptapToMarkdoc(json));
    },
  });

  useImperativeHandle(ref, () => ({
    getMarkdoc() {
      if (!editor) return initialMarkdoc;
      return tiptapToMarkdoc(editor.getJSON() as unknown as TiptapDoc);
    },
    setMarkdoc(source) {
      if (!editor) return;
      editor.commands.setContent(markdocToTiptap(source) as unknown as object, false);
    },
    insertImage(src, alt) {
      if (!editor) return;
      editor.chain().focus().setImage({ src, alt: alt ?? '' }).run();
    },
    focus() {
      editor?.commands.focus();
    },
  }), [editor, initialMarkdoc]);

  // If `initialMarkdoc` changes after first mount (e.g. parent reloads the post),
  // sync the editor to the new content.
  useEffect(() => {
    if (!editor) return;
    const current = tiptapToMarkdoc(editor.getJSON() as unknown as TiptapDoc);
    if (current !== initialMarkdoc) {
      editor.commands.setContent(markdocToTiptap(initialMarkdoc) as unknown as object, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMarkdoc, editor]);

  return (
    <div className="relative h-full overflow-auto rounded-lg border border-rule bg-ink-925/50 px-8 shadow-panel">
      {/* subtle gutter rule on the left edge mimicking a manuscript margin */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-6 left-6 w-px bg-gradient-to-b from-transparent via-rule to-transparent"
      />
      <EditorContent editor={editor} className="relative h-full" />
    </div>
  );
});
