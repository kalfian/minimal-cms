import type { ReactNode } from 'react';
import type { SchemaField } from '@/lib/api';

interface Props {
  field: SchemaField;
  path: string;
  errors?: Record<string, string>;
  children: ReactNode;
  inline?: boolean;
}

export function FieldShell({ field, path, errors, children, inline = false }: Props): JSX.Element {
  const err = errors?.[path];
  return (
    <div className={inline ? 'flex items-center gap-3' : 'flex flex-col gap-1.5'}>
      <label className="eyebrow flex items-center gap-1.5 text-cream-400">
        <span>{field.label}</span>
        {!field.optional && <span className="text-rose-400/80" aria-hidden>*</span>}
      </label>
      {children}
      {field.hint && (
        <p className="font-mono text-[11px] leading-relaxed text-cream-500">{field.hint}</p>
      )}
      {err && (
        <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-rose-300">
          <span aria-hidden className="h-1 w-1 rounded-full bg-rose-400" />
          {err}
        </p>
      )}
    </div>
  );
}
