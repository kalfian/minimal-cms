import type { Field, Schema } from './schema-types.ts';

export interface ValidationError {
  /** Dot-path into the value, e.g. `author.email` or `nav.primary[2].route`. */
  path: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationError[];
}

const URL_ABS_RE = /^https?:\/\/[^\s]+$/i;
const URL_REL_RE = /^[/#?].*/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isNully(v: unknown): boolean {
  return v === undefined || v === null;
}

function pushErr(out: ValidationError[], path: string, message: string): void {
  out.push({ path, message });
}

function joinPath(parent: string, segment: string | number): string {
  if (typeof segment === 'number') return `${parent}[${segment}]`;
  if (parent === '') return segment;
  return `${parent}.${segment}`;
}

function validateField(field: Field, value: unknown, path: string, out: ValidationError[]): void {
  if (isNully(value)) {
    if (!field.optional) pushErr(out, path, `${field.label} is required`);
    return;
  }

  switch (field.kind) {
    case 'text': {
      if (typeof value !== 'string') {
        pushErr(out, path, `${field.label} must be a string`);
        return;
      }
      const v = field.validation;
      if (v?.min !== undefined && value.length < v.min) {
        pushErr(out, path, `${field.label} must be at least ${v.min} characters`);
      }
      if (v?.max !== undefined && value.length > v.max) {
        pushErr(out, path, `${field.label} must be at most ${v.max} characters`);
      }
      if (v?.pattern) {
        const re = new RegExp(v.pattern);
        if (!re.test(value)) pushErr(out, path, `${field.label} does not match required pattern`);
      }
      return;
    }
    case 'url': {
      if (typeof value !== 'string') {
        pushErr(out, path, `${field.label} must be a string`);
        return;
      }
      if (value === '') {
        if (!field.optional) pushErr(out, path, `${field.label} is required`);
        return;
      }
      const ok = URL_ABS_RE.test(value) || (field.allowRelative === true && URL_REL_RE.test(value));
      if (!ok) pushErr(out, path, `${field.label} must be a valid URL`);
      return;
    }
    case 'date': {
      if (typeof value !== 'string' || !DATE_RE.test(value)) {
        pushErr(out, path, `${field.label} must be a YYYY-MM-DD date`);
      }
      return;
    }
    case 'boolean': {
      if (typeof value !== 'boolean') pushErr(out, path, `${field.label} must be true or false`);
      return;
    }
    case 'integer': {
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        pushErr(out, path, `${field.label} must be an integer`);
        return;
      }
      const v = field.validation;
      if (v?.min !== undefined && value < v.min) pushErr(out, path, `${field.label} must be >= ${v.min}`);
      if (v?.max !== undefined && value > v.max) pushErr(out, path, `${field.label} must be <= ${v.max}`);
      return;
    }
    case 'select': {
      if (typeof value !== 'string') {
        pushErr(out, path, `${field.label} must be a string`);
        return;
      }
      if (!field.options.some((o) => o.value === value)) {
        pushErr(out, path, `${field.label} must be one of the allowed options`);
      }
      return;
    }
    case 'image': {
      if (typeof value !== 'string') {
        pushErr(out, path, `${field.label} must be a string URL or path`);
      }
      return;
    }
    case 'array': {
      if (!Array.isArray(value)) {
        pushErr(out, path, `${field.label} must be an array`);
        return;
      }
      if (field.min !== undefined && value.length < field.min) {
        pushErr(out, path, `${field.label} must have at least ${field.min} items`);
      }
      if (field.max !== undefined && value.length > field.max) {
        pushErr(out, path, `${field.label} must have at most ${field.max} items`);
      }
      value.forEach((item, idx) => {
        validateField(field.of, item, joinPath(path, idx), out);
      });
      return;
    }
    case 'object': {
      if (typeof value !== 'object' || Array.isArray(value)) {
        pushErr(out, path, `${field.label} must be an object`);
        return;
      }
      const obj = value as Record<string, unknown>;
      for (const [key, child] of Object.entries(field.fields)) {
        validateField(child, obj[key], joinPath(path, key), out);
      }
      return;
    }
  }
}

export function validate(schema: Schema, value: unknown): ValidationResult {
  const errors: ValidationError[] = [];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    errors.push({ path: '', message: 'Root must be an object' });
    return { ok: false, errors };
  }
  const obj = value as Record<string, unknown>;
  for (const [key, field] of Object.entries(schema.fields)) {
    validateField(field, obj[key], key, errors);
  }
  return { ok: errors.length === 0, errors };
}
