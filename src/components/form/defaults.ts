import type { SchemaField } from '@/lib/api';

/**
 * Produce a sensible default value when adding a new array item or filling
 * a blank object field, so the form-state shape always matches the schema.
 */
export function defaultFor(field: SchemaField): unknown {
  if ('defaultValue' in field && field.defaultValue !== undefined) return field.defaultValue;
  switch (field.kind) {
    case 'text': return '';
    case 'url': return '';
    case 'date': return '';
    case 'boolean': return false;
    case 'integer': return 0;
    case 'select': return field.options?.[0]?.value ?? '';
    case 'image': return '';
    case 'array': return [];
    case 'object': {
      const out: Record<string, unknown> = {};
      if (field.fields) {
        for (const [key, child] of Object.entries(field.fields)) {
          out[key] = defaultFor(child);
        }
      }
      return out;
    }
    case 'markdoc': return '';
    case 'slug': return '';
    default: return null;
  }
}
