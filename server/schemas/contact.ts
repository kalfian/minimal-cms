import type { SingletonSchema } from '../lib/schema-types.ts';

const schema: SingletonSchema = {
  kind: 'singleton',
  name: 'contact',
  label: 'Contact page',
  path: '../src/content/pages/contact/index.json',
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
    availabilityText: { kind: 'text', label: 'Availability text' },
    primaryEmail: {
      kind: 'object', label: 'Primary email', fields: {
        address: { kind: 'text', label: 'Address' },
        copyLabel: { kind: 'text', label: 'Copy button label' },
        mailLabel: { kind: 'text', label: 'Mail button label' },
        tagline: { kind: 'text', label: 'Tagline', multiline: true },
      },
    },
    responseTime: { kind: 'text', label: 'Response time' },
    location: { kind: 'text', label: 'Location' },
    timezone: { kind: 'text', label: 'Timezone' },
    timezoneAbbr: { kind: 'text', label: 'Timezone abbreviation' },
    openTo: {
      kind: 'object', label: 'Open to', fields: {
        title: { kind: 'text', label: 'Title' },
        subtitle: { kind: 'text', label: 'Subtitle', multiline: true },
        items: {
          kind: 'array', label: 'Items', of: {
            kind: 'object', label: 'Filter item', fields: {
              label: { kind: 'text', label: 'Label' },
              available: { kind: 'boolean', label: 'Available' },
            },
          },
        },
      },
    },
    channels: {
      kind: 'object', label: 'Channels', fields: {
        title: { kind: 'text', label: 'Title' },
        items: {
          kind: 'array', label: 'Items', of: {
            kind: 'object', label: 'Channel', fields: {
              label: { kind: 'text', label: 'Label' },
              handle: { kind: 'text', label: 'Handle' },
              icon: { kind: 'text', label: 'Icon class' },
              href: { kind: 'url', label: 'Href' },
            },
          },
        },
      },
    },
    faq: {
      kind: 'object', label: 'FAQ', fields: {
        title: { kind: 'text', label: 'Title' },
        subtitle: { kind: 'text', label: 'Subtitle', multiline: true },
        items: {
          kind: 'array', label: 'Items', of: {
            kind: 'object', label: 'Q&A', fields: {
              question: { kind: 'text', label: 'Question' },
              answer: { kind: 'text', label: 'Answer', multiline: true },
            },
          },
        },
      },
    },
  },
};

export default schema;
