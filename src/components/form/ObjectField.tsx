import type { SchemaField } from '@/lib/api';
import { FieldRenderer } from './FieldRenderer';

interface Props {
  field: SchemaField;
  value: Record<string, unknown> | undefined;
  onChange: (v: Record<string, unknown>) => void;
  path: string;
  errors?: Record<string, string>;
  topLevel?: boolean;
}

export function ObjectField({ field, value, onChange, path, errors, topLevel = false }: Props): JSX.Element {
  const obj = (value ?? {}) as Record<string, unknown>;
  const entries = Object.entries(field.fields ?? {});

  const body = (
    <div className="flex flex-col gap-5">
      {entries.map(([key, child]) => (
        <FieldRenderer
          key={key}
          field={child}
          value={obj[key]}
          onChange={(v) => onChange({ ...obj, [key]: v })}
          path={path ? `${path}.${key}` : key}
          errors={errors}
        />
      ))}
    </div>
  );

  if (topLevel) return body;

  return (
    <fieldset className="rounded-lg border border-rule bg-ink-925/40 p-5">
      <legend className="eyebrow ml-1 px-2 text-cream-400">{field.label}</legend>
      {body}
    </fieldset>
  );
}
