import { useState } from 'react';
import type { SchemaField } from '@/lib/api';
import { FieldShell } from './FieldShell';
import { MediaPickerModal } from './MediaPickerModal';

interface Props {
  field: SchemaField;
  value: string | undefined;
  onChange: (v: string) => void;
  path: string;
  errors?: Record<string, string>;
}

export function ImageField({ field, value, onChange, path, errors }: Props): JSX.Element {
  const [pickerOpen, setPickerOpen] = useState(false);
  return (
    <FieldShell field={field} path={path} errors={errors}>
      <div className="flex flex-col gap-2.5">
        <div className="flex gap-2">
          <input
            type="text"
            className="input-base flex-1 font-mono text-[12.5px]"
            placeholder="https://cdn.kalfian.com/blog/… or /assets/…"
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="btn-ghost shrink-0"
          >
            <span aria-hidden>◇</span> Browse
          </button>
        </div>
        {value && (
          <div className="overflow-hidden rounded-md border border-rule bg-ink-925">
            <img src={value} alt="" className="max-h-48 w-auto" />
          </div>
        )}
      </div>
      {pickerOpen && (
        <MediaPickerModal
          onClose={() => setPickerOpen(false)}
          onPick={(item) => {
            onChange(item.url);
            setPickerOpen(false);
          }}
        />
      )}
    </FieldShell>
  );
}
