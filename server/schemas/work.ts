import type { SingletonSchema } from '../lib/schema-types.ts';

const schema: SingletonSchema = {
  kind: 'singleton',
  name: 'work',
  label: 'Work page',
  path: '../src/content/pages/work/index.json',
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
    expertise: {
      kind: 'array', label: 'Expertise', of: {
        kind: 'object', label: 'Area', fields: {
          icon: { kind: 'text', label: 'Icon class' },
          title: { kind: 'text', label: 'Title' },
          description: { kind: 'text', label: 'Description', multiline: true },
          tags: { kind: 'array', label: 'Tags', of: { kind: 'text', label: 'Tag' } },
        },
      },
    },
    highlights: {
      kind: 'array', label: 'Highlights', of: {
        kind: 'object', label: 'Highlight', fields: {
          icon: { kind: 'text', label: 'Icon class' },
          badge: { kind: 'text', label: 'Badge' },
          badgeIcon: { kind: 'text', label: 'Badge icon class', optional: true },
          title: { kind: 'text', label: 'Title' },
          company: { kind: 'text', label: 'Company' },
          description: { kind: 'text', label: 'Description', multiline: true },
          tags: { kind: 'array', label: 'Tags', of: { kind: 'text', label: 'Tag' } },
        },
      },
    },
    sideProjects: {
      kind: 'array', label: 'Side projects', of: {
        kind: 'object', label: 'Project', fields: {
          icon: { kind: 'text', label: 'Icon class' },
          title: { kind: 'text', label: 'Title' },
          description: { kind: 'text', label: 'Description', multiline: true },
          liveUrl: { kind: 'url', label: 'Live URL', optional: true },
          sourceUrl: { kind: 'url', label: 'Source URL', optional: true },
          tags: { kind: 'array', label: 'Tags', of: { kind: 'text', label: 'Tag' } },
        },
      },
    },
    sideProjectsFooter: {
      kind: 'object', label: 'Side projects footer', fields: {
        text: { kind: 'text', label: 'Text' },
        linkLabel: { kind: 'text', label: 'Link label' },
        linkUrl: { kind: 'url', label: 'Link URL' },
      },
    },
    githubCta: {
      kind: 'object', label: 'GitHub CTA', fields: {
        text: { kind: 'text', label: 'Text' },
        buttonLabel: { kind: 'text', label: 'Button label' },
        buttonIcon: { kind: 'text', label: 'Button icon class' },
        buttonUrl: { kind: 'url', label: 'Button URL' },
      },
    },
    cta: {
      kind: 'object', label: 'CTA', fields: {
        title: { kind: 'text', label: 'Title' },
        subtitle: { kind: 'text', label: 'Subtitle', multiline: true },
        button: {
          kind: 'object', label: 'Button', fields: {
            label: { kind: 'text', label: 'Label' },
            href: { kind: 'url', label: 'Href', allowRelative: true },
            icon: { kind: 'text', label: 'Icon class', optional: true },
          },
        },
      },
    },
  },
};

export default schema;
