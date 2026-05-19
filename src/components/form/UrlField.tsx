import type { SchemaField } from '@/lib/api';
import { FieldShell } from './FieldShell';

interface Props {
  field: SchemaField;
  value: string | undefined;
  onChange: (v: string) => void;
  path: string;
  errors?: Record<string, string>;
}

export function UrlField({ field, value, onChange, path, errors }: Props): JSX.Element {
  return (
    <FieldShell field={field} path={path} errors={errors}>
      <input
        type="url"
        className="input-base font-mono text-[12.5px]"
        placeholder={field.allowRelative ? 'https://… or /path/' : 'https://…'}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
    </FieldShell>
  );
}
