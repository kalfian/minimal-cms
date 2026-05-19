import type { SchemaField } from '@/lib/api';
import { FieldShell } from './FieldShell';

interface Props {
  field: SchemaField;
  value: string | undefined;
  onChange: (v: string) => void;
  path: string;
  errors?: Record<string, string>;
}

export function TextField({ field, value, onChange, path, errors }: Props): JSX.Element {
  return (
    <FieldShell field={field} path={path} errors={errors}>
      {field.multiline ? (
        <textarea
          className="input-base min-h-24 resize-y font-sans leading-relaxed"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          type="text"
          className="input-base"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </FieldShell>
  );
}
