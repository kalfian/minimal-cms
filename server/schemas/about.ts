import type { SingletonSchema } from '../lib/schema-types.ts';

const schema: SingletonSchema = {
  kind: 'singleton',
  name: 'about',
  label: 'About page',
  path: '../src/content/pages/about/index.json',
  format: 'json',
  fields: {
    seo: {
      kind: 'object', label: 'SEO', fields: {
        title: { kind: 'text', label: 'Title' },
        description: { kind: 'text', label: 'Description', multiline: true },
      },
    },
    pageHero: {
      kind: 'object', label: 'Page hero', fields: {
        title: { kind: 'text', label: 'Title' },
        subtitle: { kind: 'text', label: 'Subtitle', multiline: true },
      },
    },
    personalInfo: {
      kind: 'object', label: 'Personal info', fields: {
        avatar: { kind: 'image', label: 'Avatar' },
        items: {
          kind: 'array', label: 'Items', of: {
            kind: 'object', label: 'Info item', fields: {
              icon: { kind: 'text', label: 'Icon class' },
              label: { kind: 'text', label: 'Label' },
              value: { kind: 'text', label: 'Value' },
              isBadge: { kind: 'boolean', label: 'Render as badge' },
            },
          },
        },
      },
    },
    stats: {
      kind: 'array', label: 'Stats', of: {
        kind: 'object', label: 'Stat', fields: {
          number: { kind: 'text', label: 'Number' },
          label: { kind: 'text', label: 'Label' },
        },
      },
    },
    techStack: {
      kind: 'array', label: 'Tech stack', of: {
        kind: 'object', label: 'Tech', fields: {
          name: { kind: 'text', label: 'Name' },
          sub: { kind: 'text', label: 'Sub-label' },
          icon: { kind: 'text', label: 'Icon class' },
        },
      },
    },
    experience: {
      kind: 'array', label: 'Experience', of: {
        kind: 'object', label: 'Job', fields: {
          role: { kind: 'text', label: 'Role' },
          company: { kind: 'text', label: 'Company' },
          dateStart: { kind: 'text', label: 'Start date', hint: 'YYYY-MM or YYYY' },
          dateRange: { kind: 'text', label: 'Display range' },
          description: { kind: 'text', label: 'Description', multiline: true },
          tags: { kind: 'array', label: 'Tags', of: { kind: 'text', label: 'Tag' } },
        },
      },
    },
    education: {
      kind: 'array', label: 'Education', of: {
        kind: 'object', label: 'Entry', fields: {
          role: { kind: 'text', label: 'Title' },
          institution: { kind: 'text', label: 'Institution' },
          dateStart: { kind: 'text', label: 'Start date' },
          dateRange: { kind: 'text', label: 'Display range' },
          description: { kind: 'text', label: 'Description', multiline: true },
        },
      },
    },
    cta: {
      kind: 'object', label: 'CTA', fields: {
        title: { kind: 'text', label: 'Title' },
        subtitle: { kind: 'text', label: 'Subtitle' },
        buttons: {
          kind: 'array', label: 'Buttons', of: {
            kind: 'object', label: 'Button', fields: {
              label: { kind: 'text', label: 'Label' },
              href: { kind: 'url', label: 'Href', allowRelative: true },
              variant: { kind: 'select', label: 'Variant', options: [
                { value: 'primary', label: 'Primary' },
                { value: 'secondary', label: 'Secondary' },
              ] },
              icon: { kind: 'text', label: 'Icon class', optional: true },
            },
          },
        },
      },
    },
  },
};

export default schema;
