import { describe, it, expect } from 'vitest';
import { markdocToTiptap, tiptapToMarkdoc, type TiptapDoc } from '@/lib/markdoc-tiptap';

function roundtrip(src: string): string {
  return tiptapToMarkdoc(markdocToTiptap(src));
}

describe('markdocToTiptap — block parsing', () => {
  it('parses headings 1-3', () => {
    const doc = markdocToTiptap('# H1\n\n## H2\n\n### H3\n');
    expect(doc.content.map((b) => (b.type === 'heading' ? b.attrs.level : null))).toEqual([1, 2, 3]);
  });

  it('parses a paragraph of plain text', () => {
    const doc = markdocToTiptap('Hello world.\n');
    expect(doc).toEqual<TiptapDoc>({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello world.' }] }],
    });
  });

  it('parses bullet list', () => {
    const doc = markdocToTiptap('- one\n- two\n');
    expect(doc.content[0]?.type).toBe('bulletList');
  });

  it('parses ordered list', () => {
    const doc = markdocToTiptap('1. one\n2. two\n');
    expect(doc.content[0]?.type).toBe('orderedList');
  });

  it('parses fenced code block with language', () => {
    const doc = markdocToTiptap('```js\nconst x = 1;\n```\n');
    const block = doc.content[0];
    expect(block?.type).toBe('codeBlock');
    if (block?.type === 'codeBlock') {
      expect(block.attrs?.language).toBe('js');
      expect((block.content?.[0] as { text: string }).text).toBe('const x = 1;');
    }
  });

  it('parses blockquote', () => {
    const doc = markdocToTiptap('> quoted\n');
    expect(doc.content[0]?.type).toBe('blockquote');
  });

  it('parses horizontal rule', () => {
    const doc = markdocToTiptap('---\n');
    expect(doc.content[0]?.type).toBe('horizontalRule');
  });

  it('preserves markdoc {% tag %} as rawMarkdoc', () => {
    const src = '{% callout type="info" %}\nBody text\n{% /callout %}\n';
    const doc = markdocToTiptap(src);
    expect(doc.content[0]?.type).toBe('rawMarkdoc');
    if (doc.content[0]?.type === 'rawMarkdoc') {
      expect(doc.content[0].attrs.source).toContain('{% callout');
      expect(doc.content[0].attrs.source).toContain('Body text');
      expect(doc.content[0].attrs.source).toContain('{% /callout %}');
    }
  });
});

describe('markdocToTiptap — inline marks', () => {
  it('parses bold', () => {
    const doc = markdocToTiptap('**bold** text\n');
    const content = (doc.content[0] as { content: Array<{ text: string; marks?: Array<{ type: string }> }> }).content;
    expect(content[0]?.marks?.[0]?.type).toBe('bold');
  });

  it('parses italic', () => {
    const doc = markdocToTiptap('_italic_\n');
    const content = (doc.content[0] as { content: Array<{ marks?: Array<{ type: string }> }> }).content;
    expect(content[0]?.marks?.[0]?.type).toBe('italic');
  });

  it('parses inline code', () => {
    const doc = markdocToTiptap('here is `code`\n');
    const content = (doc.content[0] as { content: Array<{ text: string; marks?: Array<{ type: string }> }> }).content;
    const codeMark = content.find((c) => c.marks?.some((m) => m.type === 'code'));
    expect(codeMark?.text).toBe('code');
  });

  it('parses link', () => {
    const doc = markdocToTiptap('See [the docs](https://example.com).\n');
    const content = (doc.content[0] as { content: Array<{ marks?: Array<{ type: string; attrs?: { href?: string } }> }> }).content;
    const linked = content.find((c) => c.marks?.some((m) => m.type === 'link'));
    expect(linked?.marks?.[0]?.attrs?.href).toBe('https://example.com');
  });
});

describe('tiptapToMarkdoc — block emission', () => {
  it('emits headings and paragraphs', () => {
    const out = tiptapToMarkdoc({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Title' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Body.' }] },
      ],
    });
    expect(out).toBe('# Title\n\nBody.\n');
  });

  it('emits bullet list', () => {
    const out = tiptapToMarkdoc({
      type: 'doc',
      content: [
        {
          type: 'bulletList', content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'b' }] }] },
          ],
        },
      ],
    });
    expect(out).toBe('- a\n- b\n');
  });

  it('emits code block with language', () => {
    const out = tiptapToMarkdoc({
      type: 'doc',
      content: [
        { type: 'codeBlock', attrs: { language: 'js' }, content: [{ type: 'text', text: 'const x = 1;' }] },
      ],
    });
    expect(out).toBe('```js\nconst x = 1;\n```\n');
  });

  it('emits horizontal rule', () => {
    const out = tiptapToMarkdoc({
      type: 'doc',
      content: [{ type: 'horizontalRule' }],
    });
    expect(out).toBe('---\n');
  });

  it('emits image', () => {
    const out = tiptapToMarkdoc({
      type: 'doc',
      content: [{ type: 'image', attrs: { src: 'https://example.com/x.jpg', alt: 'Alt' } }],
    });
    expect(out).toBe('![Alt](https://example.com/x.jpg)\n');
  });

  it('re-emits rawMarkdoc verbatim', () => {
    const src = '{% callout type="info" %}\nhi\n{% /callout %}';
    const out = tiptapToMarkdoc({
      type: 'doc',
      content: [{ type: 'rawMarkdoc', attrs: { source: src } }],
    });
    expect(out).toBe(`${src}\n`);
  });
});

describe('roundtrip — markdoc → Tiptap → markdoc', () => {
  it('preserves a simple paragraph', () => {
    expect(roundtrip('Hello world.\n')).toBe('Hello world.\n');
  });

  it('preserves a heading + body', () => {
    expect(roundtrip('# Title\n\nBody paragraph.\n')).toBe('# Title\n\nBody paragraph.\n');
  });

  it('preserves bold and italic in canonical form', () => {
    // Input uses `*italic*` and `**bold**`; canonical emits `_italic_` + `**bold**`.
    expect(roundtrip('**bold** and *italic*\n')).toBe('**bold** and _italic_\n');
  });

  it('preserves links', () => {
    expect(roundtrip('A [link](https://example.com) here.\n')).toBe('A [link](https://example.com) here.\n');
  });

  it('preserves inline code', () => {
    expect(roundtrip('Run `npm test` now.\n')).toBe('Run `npm test` now.\n');
  });

  it('preserves a fenced code block', () => {
    const src = '```js\nconst x = 1;\nconst y = 2;\n```\n';
    expect(roundtrip(src)).toBe(src);
  });

  it('preserves a bullet list', () => {
    const src = '- one\n- two\n- three\n';
    expect(roundtrip(src)).toBe(src);
  });

  it('preserves a blockquote', () => {
    const src = '> a quote\n';
    expect(roundtrip(src)).toBe(src);
  });

  it('preserves an unknown markdoc tag verbatim through the round trip', () => {
    const src = '{% callout type="info" %}\nBody.\n{% /callout %}\n';
    expect(roundtrip(src)).toBe(src);
  });

  it('preserves images', () => {
    const src = '![alt](https://cdn.example.com/x.png)\n';
    expect(roundtrip(src)).toBe(src);
  });

  it('preserves horizontal rule', () => {
    expect(roundtrip('---\n')).toBe('---\n');
  });
});

describe('roundtrip stability (parse→serialize→parse→serialize === step 2)', () => {
  // The CommonMark normalizations mean step1 may differ from step2; what we
  // require is that the *fixed point* is reached after one normalization.
  const corpus = [
    'Hello.\n',
    '# A\n\n## B\n\nText.\n',
    '- one\n- two\n',
    '> note\n',
    '```\nbare code\n```\n',
    '**bold** _italic_ `code` [link](https://x)\n',
    '{% callout %}\nbody\n{% /callout %}\n',
    '---\n',
    '![](https://cdn/x.png)\n',
  ];

  for (const src of corpus) {
    it(`stabilizes: ${JSON.stringify(src).slice(0, 40)}`, () => {
      const step1 = roundtrip(src);
      const step2 = roundtrip(step1);
      expect(step2).toBe(step1);
    });
  }
});
