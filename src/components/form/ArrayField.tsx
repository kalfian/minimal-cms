import type { SchemaField } from '@/lib/api';
import { defaultFor } from './defaults';
import { FieldRenderer } from './FieldRenderer';

interface Props {
  field: SchemaField;
  value: unknown[] | undefined;
  onChange: (v: unknown[]) => void;
  path: string;
  errors?: Record<string, string>;
}

export function ArrayField({ field, value, onChange, path, errors }: Props): JSX.Element {
  const items = value ?? [];
  const of = field.of as SchemaField;
  const err = errors?.[path];

  const replace = (idx: number, v: unknown) => {
    onChange(items.map((it, i) => (i === idx ? v : it)));
  };
  const remove = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx));
  };
  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const next = items.slice();
    const a = next[idx];
    const b = next[target];
    if (a === undefined || b === undefined) return;
    next[idx] = b;
    next[target] = a;
    onChange(next);
  };
  const add = () => onChange([...items, defaultFor(of)]);

  const iconBtn =
    'inline-flex h-6 w-6 items-center justify-center rounded border border-rule text-[11px] text-cream-400 transition-colors hover:border-rule-strong hover:bg-ink-800 hover:text-cream-100 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-cream-400';

  return (
    <fieldset className="rounded-lg border border-rule bg-ink-925/40 p-5">
      <legend className="ml-1 flex items-center gap-2 px-2">
        <span className="eyebrow text-cream-400">{field.label}</span>
        <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent/15 px-1.5 font-mono text-[10px] font-semibold tabular-nums text-accent-soft">
          {items.length}
        </span>
      </legend>
      {err && (
        <p className="mb-3 inline-flex items-center gap-1.5 font-mono text-[11px] text-rose-300">
          <span aria-hidden className="h-1 w-1 rounded-full bg-rose-400" />
          {err}
        </p>
      )}
      <div className="flex flex-col gap-2.5">
        {items.length === 0 && (
          <p className="font-mono text-[11px] italic text-cream-600">No entries yet.</p>
        )}
        {items.map((item, idx) => (
          <div
            key={idx}
            className="rounded-md border border-rule bg-ink-900/60 p-3 transition-colors hover:border-rule-strong"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-cream-500">
                <span className="text-accent-soft">#</span>
                {String(idx + 1).padStart(2, '0')}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => move(idx, -1)}
                  disabled={idx === 0}
                  className={iconBtn}
                  title="Move up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => move(idx, 1)}
                  disabled={idx === items.length - 1}
                  className={iconBtn}
                  title="Move down"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => remove(idx)}
                  className="inline-flex h-6 items-center justify-center rounded border border-rose-900/60 px-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-rose-300 transition-colors hover:border-rose-500/70 hover:bg-rose-950/30 hover:text-rose-200"
                  title="Remove entry"
                >
                  Remove
                </button>
              </div>
            </div>
            <FieldRenderer
              field={of}
              value={item}
              onChange={(v) => replace(idx, v)}
              path={`${path}[${idx}]`}
              errors={errors}
            />
          </div>
        ))}
        <button
          type="button"
          onClick={add}
          className="self-start rounded-md border border-dashed border-rule-strong px-3 py-1.5 font-mono text-[12px] text-cream-400 transition-all hover:border-accent/50 hover:bg-accent/5 hover:text-accent-soft"
        >
          + Add {of.label}
        </button>
      </div>
    </fieldset>
  );
}
