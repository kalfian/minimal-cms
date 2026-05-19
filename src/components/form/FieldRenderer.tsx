import type { SchemaField } from '@/lib/api';
import { TextField } from './TextField';
import { UrlField } from './UrlField';
import { DateField } from './DateField';
import { BooleanField } from './BooleanField';
import { IntegerField } from './IntegerField';
import { SelectField } from './SelectField';
import { ImageField } from './ImageField';
import { ArrayField } from './ArrayField';
import { ObjectField } from './ObjectField';

interface Props {
  field: SchemaField;
  value: unknown;
  onChange: (v: unknown) => void;
  path: string;
  errors?: Record<string, string>;
}

export function FieldRenderer({ field, value, onChange, path, errors }: Props): JSX.Element {
  switch (field.kind) {
    case 'text':
      return <TextField field={field} value={value as string} onChange={onChange as (v: string) => void} path={path} errors={errors} />;
    case 'url':
      return <UrlField field={field} value={value as string} onChange={onChange as (v: string) => void} path={path} errors={errors} />;
    case 'date':
      return <DateField field={field} value={value as string} onChange={onChange as (v: string) => void} path={path} errors={errors} />;
    case 'boolean':
      return <BooleanField field={field} value={value as boolean} onChange={onChange as (v: boolean) => void} path={path} errors={errors} />;
    case 'integer':
      return <IntegerField field={field} value={value as number} onChange={onChange as (v: number) => void} path={path} errors={errors} />;
    case 'select':
      return <SelectField field={field} value={value as string} onChange={onChange as (v: string) => void} path={path} errors={errors} />;
    case 'image':
      return <ImageField field={field} value={value as string} onChange={onChange as (v: string) => void} path={path} errors={errors} />;
    case 'array':
      return <ArrayField field={field} value={value as unknown[]} onChange={onChange as (v: unknown[]) => void} path={path} errors={errors} />;
    case 'object':
      return <ObjectField field={field} value={value as Record<string, unknown>} onChange={onChange as (v: Record<string, unknown>) => void} path={path} errors={errors} />;
    default:
      return <div className="text-xs text-red-400">Unsupported field kind: {String(field.kind)}</div>;
  }
}
