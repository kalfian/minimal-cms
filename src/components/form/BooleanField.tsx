import type { SchemaField } from '@/lib/api';

interface Props {
  field: SchemaField;
  value: boolean | undefined;
  onChange: (v: boolean) => void;
  path: string;
  errors?: Record<string, string>;
}

export function BooleanField({ field, value, onChange, path, errors }: Props): JSX.Element {
  const err = errors?.[path];
  const checked = value === true;
  return (
    <div className="flex flex-col gap-1.5">
      <label className="group inline-flex cursor-pointer items-center gap-2.5 text-[13px] text-cream-100 select-none">
        <span
          className={[
            'relative inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all',
            checked
              ? 'border-accent bg-accent shadow-[0_0_0_3px_rgba(212,165,116,0.15)]'
              : 'border-rule-strong bg-ink-925 group-hover:border-cream-500',
          ].join(' ')}
        >
          <input
            type="checkbox"
            className="peer sr-only"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
          />
          {checked && (
            <svg
              aria-hidden
              viewBox="0 0 12 12"
              className="h-3 w-3 text-accent-ink"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2.5 6.5L5 9L9.5 3.5" />
            </svg>
          )}
        </span>
        <span className="font-medium">{field.label}</span>
      </label>
      {field.hint && <p className="ml-7 font-mono text-[11px] text-cream-500">{field.hint}</p>}
      {err && <p className="ml-7 font-mono text-[11px] text-rose-300">{err}</p>}
    </div>
  );
}
