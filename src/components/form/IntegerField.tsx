import type { SchemaField } from '@/lib/api';
import { FieldShell } from './FieldShell';

interface Props {
  field: SchemaField;
  value: number | undefined;
  onChange: (v: number) => void;
  path: string;
  errors?: Record<string, string>;
}

export function IntegerField({ field, value, onChange, path, errors }: Props): JSX.Element {
  return (
    <FieldShell field={field} path={path} errors={errors}>
      <input
        type="number"
        step={1}
        className="input-base font-mono text-[12.5px] tabular-nums"
        value={value ?? ''}
        {...(field.validation?.min !== undefined ? { min: field.validation.min } : {})}
        {...(field.validation?.max !== undefined ? { max: field.validation.max } : {})}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === '' ? 0 : parseInt(v, 10));
        }}
      />
    </FieldShell>
  );
}
