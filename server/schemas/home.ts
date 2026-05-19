import type { SingletonSchema } from '../lib/schema-types.ts';

const ctaButton = {
  kind: 'object' as const, label: 'Button', fields: {
    label: { kind: 'text' as const, label: 'Label' },
    href: { kind: 'url' as const, label: 'Href', allowRelative: true },
    variant: { kind: 'select' as const, label: 'Variant', options: [
      { value: 'primary', label: 'Primary' },
      { value: 'secondary', label: 'Secondary' },
    ] },
    icon: { kind: 'text' as const, label: 'Icon class', optional: true },
  },
};

const schema: SingletonSchema = {
  kind: 'singleton',
  name: 'home',
  label: 'Home page',
  path: '../src/content/pages/home/index.json',
  format: 'json',
  fields: {
    seo: {
      kind: 'object', label: 'SEO', fields: {
        title: { kind: 'text', label: 'Title' },
        description: { kind: 'text', label: 'Description', multiline: true },
      },
    },
    hero: {
      kind: 'object', label: 'Hero', fields: {
        greeting: { kind: 'text', label: 'Greeting' },
        titlePrefix: { kind: 'text', label: 'Title prefix' },
        titleHighlight: { kind: 'text', label: 'Title highlight' },
        description: { kind: 'text', label: 'Description (HTML allowed)', multiline: true },
        techBadges: { kind: 'array', label: 'Tech badges', of: { kind: 'text', label: 'Badge' } },
        ctaButtons: { kind: 'array', label: 'CTA buttons', of: ctaButton },
        avatar: { kind: 'image', label: 'Avatar' },
        avatarAlt: { kind: 'text', label: 'Avatar alt' },
      },
    },
    particleCount: { kind: 'integer', label: 'Particle count', validation: { min: 0, max: 200 } },
  },
};

export default schema;
