interface Props {
  onGalleryClick: () => void;
  onBoldClick: () => void;
  onItalicClick: () => void;
  onLinkClick: () => void;
  onHeadingClick: () => void;
  onCodeClick: () => void;
}

const btn =
  'inline-flex h-7 min-w-[28px] items-center justify-center rounded-md px-2 text-[12px] font-medium text-cream-300 transition-all hover:bg-ink-800 hover:text-cream-50 active:bg-ink-750';

export function EditorToolbar({
  onGalleryClick,
  onBoldClick,
  onItalicClick,
  onLinkClick,
  onHeadingClick,
  onCodeClick,
}: Props): JSX.Element {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-0.5 rounded-md border border-rule bg-ink-900/60 px-1.5 py-1 backdrop-blur">
      <button type="button" className={btn} onClick={onHeadingClick} title="Heading (## )">
        <span className="font-serif text-[13px] font-semibold leading-none">H</span>
      </button>
      <button type="button" className={`${btn} font-bold`} onClick={onBoldClick} title="Bold (⌘B)">
        B
      </button>
      <button type="button" className={`${btn} italic`} onClick={onItalicClick} title="Italic (⌘I)">
        I
      </button>
      <button type="button" className={btn} onClick={onLinkClick} title="Link">
        <span className="leading-none">↗</span>
      </button>
      <button type="button" className={`${btn} font-mono`} onClick={onCodeClick} title="Code block">
        {'{ }'}
      </button>

      <span aria-hidden className="mx-1 h-4 w-px bg-rule" />

      <button
        type="button"
        onClick={onGalleryClick}
        title="Insert image from gallery"
        className="inline-flex h-7 items-center gap-1.5 rounded-md border border-accent/30 bg-accent/10 px-2.5 text-[11px] font-medium text-accent-soft transition-colors hover:border-accent/50 hover:bg-accent/15"
      >
        <span aria-hidden>◇</span> Gallery
      </button>

      <div className="ml-auto hidden items-center gap-3 pr-1 font-mono text-[10px] uppercase tracking-[0.14em] text-cream-600 md:flex">
        <span>
          <kbd>/</kbd> commands
        </span>
        <span>
          <kbd>⌘S</kbd> save
        </span>
      </div>
    </div>
  );
}
