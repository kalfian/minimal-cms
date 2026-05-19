/**
 * Bidirectional conversion between Markdoc source and Tiptap (ProseMirror) JSON.
 *
 * Scope: core CommonMark-ish blocks + inlines that map cleanly between the two
 * worlds. Unknown markdoc `{% tag %}` extensions and custom components are
 * stored verbatim as `rawMarkdoc` atom nodes so toggling Source ↔ WYSIWYG
 * never loses data.
 *
 * Trade-offs:
 *   - Soft-break (single newline inside a paragraph) collapses to a space.
 *     CommonMark behavior; matches `markdown-it` output.
 *   - Bold marker normalizes to `**`, italic to `_`. Round-trip from `__bold__`
 *     or `*italic*` will drift to the canonical form. Documented as acceptable.
 *   - Markdoc tags (`{% callout %}` etc.) become atom blocks in Tiptap —
 *     editable only in Source mode. Phase 7d will add native renderers.
 */

import Markdoc, { type Node as MdNode } from '@markdoc/markdoc';

// ---------- Tiptap JSON shape ----------
export interface TiptapDoc {
  type: 'doc';
  content: TiptapBlock[];
}

export type TiptapBlock =
  | { type: 'paragraph'; content?: TiptapInline[] }
  | { type: 'heading'; attrs: { level: number }; content?: TiptapInline[] }
  | { type: 'bulletList'; content: TiptapBlock[] }
  | { type: 'orderedList'; attrs?: { start?: number }; content: TiptapBlock[] }
  | { type: 'listItem'; content: TiptapBlock[] }
  | { type: 'blockquote'; content: TiptapBlock[] }
  | { type: 'codeBlock'; attrs?: { language?: string | null }; content?: TiptapInline[] }
  | { type: 'horizontalRule' }
  | { type: 'image'; attrs: { src: string; alt?: string | null; title?: string | null } }
  | { type: 'rawMarkdoc'; attrs: { source: string } };

export type TiptapInline =
  | { type: 'text'; text: string; marks?: TiptapMark[] }
  | { type: 'hardBreak' };

export type TiptapMark =
  | { type: 'bold' }
  | { type: 'italic' }
  | { type: 'code' }
  | { type: 'strike' }
  | { type: 'link'; attrs: { href: string; title?: string | null } };

// ---------- Markdoc → Tiptap ----------

interface ParseCtx {
  /** Original source split by lines, for raw-source extraction of `{% tag %}` blocks. */
  sourceLines: string[];
}

export function markdocToTiptap(source: string): TiptapDoc {
  const ast = Markdoc.parse(source);
  const ctx: ParseCtx = { sourceLines: source.split('\n') };
  const blocks = (ast.children ?? []).flatMap((n) => parseBlock(n, ctx));
  return { type: 'doc', content: blocks };
}

function parseBlock(node: MdNode, ctx: ParseCtx): TiptapBlock[] {
  switch (node.type) {
    case 'inline': {
      // Bare inline (common inside list items) — wrap in paragraph.
      const inlines = parseInlines(node.children ?? [], []);
      if (inlines.length === 0) return [];
      return [{ type: 'paragraph', content: inlines }];
    }
    case 'heading': {
      const level = clampLevel(node.attributes?.['level'] ?? 1);
      return [{ type: 'heading', attrs: { level }, content: parseInlines(node.children ?? [], []) }];
    }
    case 'paragraph': {
      const inlines = parseInlines(node.children ?? [], []);
      if (inlines.length === 0) return [];
      return [{ type: 'paragraph', content: inlines }];
    }
    case 'list': {
      const ordered = node.attributes?.['ordered'] === true;
      const items = (node.children ?? []).flatMap((c) => parseBlock(c, ctx));
      if (ordered) {
        const start = typeof node.attributes?.['start'] === 'number' ? node.attributes['start'] : 1;
        const attrs = start !== 1 ? { start } : undefined;
        return [{ type: 'orderedList', ...(attrs ? { attrs } : {}), content: items }];
      }
      return [{ type: 'bulletList', content: items }];
    }
    case 'item': {
      const inner = (node.children ?? []).flatMap((c) => parseBlock(c, ctx));
      const wrapped = inner.length === 0 ? [{ type: 'paragraph' as const, content: [] as TiptapInline[] }] : inner;
      return [{ type: 'listItem', content: wrapped }];
    }
    case 'fence': {
      const text = String(node.attributes?.['content'] ?? '').replace(/\n$/, '');
      const lang = (node.attributes?.['language'] as string | undefined) ?? '';
      return [{
        type: 'codeBlock',
        attrs: { language: lang || null },
        content: text ? [{ type: 'text', text }] : [],
      }];
    }
    case 'blockquote': {
      const inner = (node.children ?? []).flatMap((c) => parseBlock(c, ctx));
      return [{ type: 'blockquote', content: inner }];
    }
    case 'hr':
      return [{ type: 'horizontalRule' }];
    case 'tag': {
      // Markdoc `{% ... %}` extension. Treat as opaque block: preserve raw
      // source from the original document.
      const source = sliceSource(node, ctx);
      return [{ type: 'rawMarkdoc', attrs: { source } }];
    }
    case 'image': {
      const src = String(node.attributes?.['src'] ?? '');
      const alt = node.attributes?.['alt'] as string | undefined;
      const title = node.attributes?.['title'] as string | undefined;
      return [{ type: 'image', attrs: { src, alt: alt ?? null, title: title ?? null } }];
    }
    default:
      return [];
  }
}

function parseInlines(nodes: MdNode[], marks: TiptapMark[]): TiptapInline[] {
  const out: TiptapInline[] = [];
  for (const c of nodes) {
    // Markdoc wraps a paragraph/heading body in an `inline` node — descend through it.
    if (c.type === 'inline') {
      out.push(...parseInlines(c.children ?? [], marks));
      continue;
    }
    switch (c.type) {
      case 'text': {
        const text = String(c.attributes?.['content'] ?? '');
        if (text) out.push(text2node(text, marks));
        break;
      }
      case 'strong':
        out.push(...parseInlines(c.children ?? [], appendMark(marks, { type: 'bold' })));
        break;
      case 'em':
        out.push(...parseInlines(c.children ?? [], appendMark(marks, { type: 'italic' })));
        break;
      case 's':
        out.push(...parseInlines(c.children ?? [], appendMark(marks, { type: 'strike' })));
        break;
      case 'code': {
        const text = String(c.attributes?.['content'] ?? '');
        if (text) out.push(text2node(text, appendMark(marks, { type: 'code' })));
        break;
      }
      case 'link': {
        const href = String(c.attributes?.['href'] ?? '');
        const title = c.attributes?.['title'] as string | undefined;
        const linkMark: TiptapMark = { type: 'link', attrs: { href, title: title ?? null } };
        out.push(...parseInlines(c.children ?? [], appendMark(marks, linkMark)));
        break;
      }
      case 'softbreak':
        out.push(text2node(' ', marks));
        break;
      case 'hardbreak':
        out.push({ type: 'hardBreak' });
        break;
      case 'image': {
        // Inline image inside paragraph — Tiptap Image is block-level; we
        // approximate by emitting the markdown form as plain text so it
        // round-trips. Alternative would be an inline-image node.
        const src = String(c.attributes?.['src'] ?? '');
        const alt = String(c.attributes?.['alt'] ?? '');
        out.push(text2node(`![${alt}](${src})`, marks));
        break;
      }
      default:
        break;
    }
  }
  return mergeAdjacentTextRuns(out);
}

function text2node(text: string, marks: TiptapMark[]): TiptapInline {
  return marks.length ? { type: 'text', text, marks: dedupeMarks(marks) } : { type: 'text', text };
}

function appendMark(marks: TiptapMark[], next: TiptapMark): TiptapMark[] {
  return [...marks, next];
}

function dedupeMarks(marks: TiptapMark[]): TiptapMark[] {
  const seen = new Map<string, TiptapMark>();
  for (const m of marks) {
    const key = m.type === 'link' ? `link:${m.attrs.href}` : m.type;
    seen.set(key, m);
  }
  return [...seen.values()];
}

function mergeAdjacentTextRuns(items: TiptapInline[]): TiptapInline[] {
  const out: TiptapInline[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (it.type === 'text' && last && last.type === 'text' && marksEqual(last.marks, it.marks)) {
      out[out.length - 1] = { type: 'text', text: last.text + it.text, ...(last.marks ? { marks: last.marks } : {}) };
    } else {
      out.push(it);
    }
  }
  return out;
}

function marksEqual(a?: TiptapMark[], b?: TiptapMark[]): boolean {
  const A = a ?? [], B = b ?? [];
  if (A.length !== B.length) return false;
  for (let i = 0; i < A.length; i++) {
    const aa = A[i]!, bb = B[i]!;
    if (aa.type !== bb.type) return false;
    if (aa.type === 'link' && bb.type === 'link') {
      if (aa.attrs.href !== bb.attrs.href) return false;
    }
  }
  return true;
}

function clampLevel(v: unknown): number {
  const n = typeof v === 'number' ? v : 1;
  return Math.min(6, Math.max(1, Math.floor(n)));
}

function sliceSource(node: MdNode, ctx: ParseCtx): string {
  const lines = node.lines ?? [];
  if (lines.length === 0) return '';
  const start = Math.min(...lines);
  const end = Math.max(...lines);
  return ctx.sourceLines.slice(start, end + 1).join('\n');
}

// ---------- Tiptap → Markdoc ----------

export function tiptapToMarkdoc(doc: TiptapDoc): string {
  const blocks = (doc.content ?? []).map(serializeBlock).filter((s) => s.length > 0);
  return blocks.join('\n\n').trimEnd() + '\n';
}

function serializeBlock(node: TiptapBlock): string {
  switch (node.type) {
    case 'paragraph':
      return serializeInlines(node.content ?? []);
    case 'heading':
      return `${'#'.repeat(node.attrs.level)} ${serializeInlines(node.content ?? [])}`;
    case 'bulletList':
      return (node.content ?? []).map((item) => `- ${indentContinuation(serializeBlock(item))}`).join('\n');
    case 'orderedList': {
      const start = node.attrs?.start ?? 1;
      return (node.content ?? []).map((item, i) => `${start + i}. ${indentContinuation(serializeBlock(item))}`).join('\n');
    }
    case 'listItem': {
      const inner = (node.content ?? []).map(serializeBlock).filter((s) => s.length > 0);
      return inner.join('\n\n');
    }
    case 'blockquote': {
      const inner = (node.content ?? []).map(serializeBlock).filter((s) => s.length > 0).join('\n\n');
      return inner.split('\n').map((l) => (l.length === 0 ? '>' : `> ${l}`)).join('\n');
    }
    case 'codeBlock': {
      const text = (node.content ?? []).map((c) => (c.type === 'text' ? c.text : '')).join('');
      const lang = node.attrs?.language ?? '';
      return `\`\`\`${lang}\n${text}\n\`\`\``;
    }
    case 'horizontalRule':
      return '---';
    case 'image':
      return `![${node.attrs.alt ?? ''}](${node.attrs.src})`;
    case 'rawMarkdoc':
      return node.attrs.source;
  }
}

function serializeInlines(items: TiptapInline[]): string {
  return items.map((it) => {
    if (it.type === 'hardBreak') return '  \n';
    let s = it.text;
    const marks = it.marks ?? [];
    // Apply marks in a stable order: innermost = code, then bold/italic/strike, then link.
    const sorted = sortMarks(marks);
    for (const m of sorted) {
      switch (m.type) {
        case 'code': s = `\`${s}\``; break;
        case 'bold': s = `**${s}**`; break;
        case 'italic': s = `_${s}_`; break;
        case 'strike': s = `~~${s}~~`; break;
        case 'link': s = `[${s}](${m.attrs.href})`; break;
      }
    }
    return s;
  }).join('');
}

const MARK_ORDER: Record<TiptapMark['type'], number> = {
  code: 0, bold: 1, italic: 2, strike: 3, link: 4,
};

function sortMarks(marks: TiptapMark[]): TiptapMark[] {
  return [...marks].sort((a, b) => (MARK_ORDER[a.type] ?? 99) - (MARK_ORDER[b.type] ?? 99));
}

/** Indent continuation lines so nested blocks under list items stay nested. */
function indentContinuation(s: string): string {
  const [first = '', ...rest] = s.split('\n');
  if (rest.length === 0) return first;
  return [first, ...rest.map((l) => (l.length === 0 ? '' : `  ${l}`))].join('\n');
}
