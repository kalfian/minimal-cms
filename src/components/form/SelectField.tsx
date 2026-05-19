import type { SchemaField } from '@/lib/api';
import { FieldShell } from './FieldShell';

interface Props {
  field: SchemaField;
  value: string | undefined;
  onChange: (v: string) => void;
  path: string;
  errors?: Record<string, string>;
}

export function SelectField({ field, value, onChange, path, errors }: Props): JSX.Element {
  const options = field.options ?? [];
  return (
    <FieldShell field={field} path={path} errors={errors}>
      <select
        className="input-base cursor-pointer appearance-none bg-[length:1em_1em] bg-[right_0.75rem_center] bg-no-repeat pr-9"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg width='10' height='6' viewBox='0 0 10 6' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1L5 5L9 1' stroke='%23a87f4f' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")",
        }}
        value={value ?? options[0]?.value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </FieldShell>
  );
}
