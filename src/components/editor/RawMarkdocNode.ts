import { Node, mergeAttributes } from '@tiptap/core';

/**
 * Atom block that holds the raw source for a markdoc tag (e.g.
 * `{% callout %} … {% /callout %}`) the WYSIWYG editor doesn't know how to
 * render natively. The body is preserved verbatim so toggling back to Source
 * mode is lossless.
 */
export const RawMarkdocNode = Node.create({
  name: 'rawMarkdoc',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      source: { default: '' },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'pre[data-raw-markdoc]',
        getAttrs: (el) => ({ source: (el as HTMLElement).textContent ?? '' }),
      },
    ];
  },

  renderHTML({ HTMLAttributes, node }) {
    return [
      'pre',
      mergeAttributes(HTMLAttributes, {
        'data-raw-markdoc': '',
        class: 'wysiwyg-unknown-block',
      }),
      String(node.attrs['source'] ?? ''),
    ];
  },
});
