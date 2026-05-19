import type { SchemaField } from '@/lib/api';
import { FieldShell } from './FieldShell';

interface Props {
  field: SchemaField;
  value: string | undefined;
  onChange: (v: string) => void;
  path: string;
  errors?: Record<string, string>;
}

export function DateField({ field, value, onChange, path, errors }: Props): JSX.Element {
  return (
    <FieldShell field={field} path={path} errors={errors}>
      <input
        type="date"
        className="input-base font-mono text-[12.5px]"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
    </FieldShell>
  );
}
