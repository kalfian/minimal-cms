/**
 * Schema engine types — single source of truth shape for content schemas.
 *
 * Phase 3: singleton support (text/url/date/boolean/integer/select/image/array/object).
 * Phase 4 will add `markdoc` + `slug` field kinds + `kind: 'collection'`.
 */

export interface BaseField {
  label: string;
  optional?: boolean;
  hint?: string;
}

export interface TextField extends BaseField {
  kind: 'text';
  multiline?: boolean;
  defaultValue?: string;
  validation?: {
    min?: number;
    max?: number;
    pattern?: string;
  };
}

export interface UrlField extends BaseField {
  kind: 'url';
  defaultValue?: string;
  allowRelative?: boolean;
}

export interface DateField extends BaseField {
  kind: 'date';
  defaultValue?: 'today' | string;
}

export interface BooleanField extends BaseField {
  kind: 'boolean';
  defaultValue?: boolean;
}

export interface IntegerField extends BaseField {
  kind: 'integer';
  defaultValue?: number;
  validation?: {
    min?: number;
    max?: number;
  };
}

export interface SelectField extends BaseField {
  kind: 'select';
  defaultValue?: string;
  options: ReadonlyArray<{ value: string; label: string }>;
}

export interface ImageField extends BaseField {
  kind: 'image';
  defaultValue?: string;
}

export interface ArrayField extends BaseField {
  kind: 'array';
  of: Field;
  min?: number;
  max?: number;
}

export interface ObjectField extends BaseField {
  kind: 'object';
  fields: Record<string, Field>;
}

export type Field =
  | TextField
  | UrlField
  | DateField
  | BooleanField
  | IntegerField
  | SelectField
  | ImageField
  | ArrayField
  | ObjectField;

export interface SingletonSchema {
  kind: 'singleton';
  name: string;
  label: string;
  path: string;
  format: 'json';
  fields: Record<string, Field>;
}

export type Schema = SingletonSchema;

export type FieldKind = Field['kind'];
