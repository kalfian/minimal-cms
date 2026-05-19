import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ApiError,
  getSchema,
  getSingleton,
  putSingleton,
  type SingletonSchemaDoc,
  type ValidationError,
} from '@/lib/api';
import { ObjectField } from '@/components/form/ObjectField';
import type { SchemaField } from '@/lib/api';

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return `${err.status}: ${err.message}`;
  if (err instanceof Error) return err.message;
  return String(err);
}

function errorsToMap(errors: ValidationError[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of errors) out[e.path] = e.message;
  return out;
}

export function SingletonEditor(): JSX.Element {
  const { name } = useParams<{ name: string }>();
  const [schema, setSchema] = useState<SingletonSchemaDoc | null>(null);
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [initial, setInitial] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!name) return;
    let cancelled = false;
    setLoading(true);
    setErrors({});
    Promise.all([getSchema(name), getSingleton(name)])
      .then(([sc, d]) => {
        if (cancelled) return;
        setSchema(sc);
        const obj = (d ?? {}) as Record<string, unknown>;
        setData(obj);
        setInitial(JSON.stringify(obj));
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(`Failed to load ${name}: ${errorMessage(err)}`);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [name]);

  if (!name) return <div className="p-6 font-mono text-xs text-cream-500">No singleton selected.</div>;
  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-cream-500">
          <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-accent" />
          Loading {name}
        </div>
      </div>
    );
  }
  if (!schema || !data) return <div className="p-6 font-mono text-xs text-rose-300">Failed to load.</div>;

  const isDirty = JSON.stringify(data) !== initial;

  async function handleSave() {
    if (!name || !data) return;
    setSaving(true);
    setErrors({});
    try {
      await putSingleton(name, data);
      setInitial(JSON.stringify(data));
      toast.success(`Saved ${name}`);
    } catch (err) {
      if (err instanceof ApiError && err.errors) {
        setErrors(errorsToMap(err.errors));
        toast.error(`Validation failed (${err.errors.length} issue${err.errors.length === 1 ? '' : 's'})`);
      } else {
        toast.error(`Save failed: ${errorMessage(err)}`);
      }
    } finally {
      setSaving(false);
    }
  }

  function handleRevert() {
    setData(JSON.parse(initial) as Record<string, unknown>);
    setErrors({});
  }

  const topField: SchemaField = { kind: 'object', label: schema.label, fields: schema.fields };

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between gap-6 border-b border-rule bg-ink-975/40 px-8 py-5 backdrop-blur">
        <div>
          <div className="eyebrow mb-1.5">Singleton</div>
          <h1 className="font-serif text-[26px] font-semibold leading-tight tracking-editorial text-cream-50">
            {schema.label}
          </h1>
          <p className="mt-1 font-mono text-[11px] text-cream-500">{schema.path}</p>
        </div>
        <div className="flex items-center gap-2.5">
          {isDirty && (
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-amber-400">
              <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-amber-400" />
              Unsaved
            </span>
          )}
          <button
            type="button"
            onClick={handleRevert}
            disabled={!isDirty || saving}
            className="btn-ghost"
          >
            Revert
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={!isDirty || saving}
            className="btn-accent"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </header>
      <div className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-8 py-8">
        <ObjectField
          field={topField}
          value={data}
          onChange={(v) => setData(v)}
          path=""
          errors={errors}
          topLevel
        />
      </div>
    </div>
  );
}
