import type { SingletonSchema } from '../lib/schema-types.ts';

const schema: SingletonSchema = {
  kind: 'singleton',
  name: 'site',
  label: 'Site',
  path: '../src/content/site/index.json',
  format: 'json',
  fields: {
    name: { kind: 'text', label: 'Name' },
    title: { kind: 'text', label: 'Title (HTML <title>)' },
    url: { kind: 'url', label: 'Canonical URL' },
    description: { kind: 'text', label: 'Description', multiline: true },
    author: {
      kind: 'object', label: 'Author', fields: {
        name: { kind: 'text', label: 'Full name' },
        nickname: { kind: 'text', label: 'Nickname' },
        email: { kind: 'text', label: 'Email', validation: { pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$' } },
        bio: { kind: 'text', label: 'Bio', multiline: true },
        twitter: { kind: 'text', label: 'Twitter handle', hint: 'Include leading @' },
        jobTitle: { kind: 'text', label: 'Job title' },
        company: { kind: 'text', label: 'Company' },
        companyUrl: { kind: 'url', label: 'Company URL' },
      },
    },
    location: {
      kind: 'object', label: 'Location', fields: {
        city: { kind: 'text', label: 'City' },
        region: { kind: 'text', label: 'Region' },
        country: { kind: 'text', label: 'Country (ISO code)' },
        display: { kind: 'text', label: 'Display' },
      },
    },
    defaultOgImage: { kind: 'image', label: 'Default OG image' },
    socials: {
      kind: 'object', label: 'Socials', fields: {
        github: { kind: 'url', label: 'GitHub', optional: true },
        linkedin: { kind: 'url', label: 'LinkedIn', optional: true },
        instagram: { kind: 'url', label: 'Instagram', optional: true },
        facebook: { kind: 'url', label: 'Facebook', optional: true },
        medium: { kind: 'url', label: 'Medium', optional: true },
      },
    },
    repo: {
      kind: 'object', label: 'Repository', fields: {
        owner: { kind: 'text', label: 'Owner' },
        name: { kind: 'text', label: 'Repo name' },
      },
    },
    nav: {
      kind: 'object', label: 'Navigation', fields: {
        primary: {
          kind: 'array', label: 'Primary nav', of: {
            kind: 'object', label: 'Nav item', fields: {
              route: { kind: 'text', label: 'Route key' },
              label: { kind: 'text', label: 'Label' },
              icon: { kind: 'text', label: 'Icon class' },
            },
          },
        },
        secondary: {
          kind: 'array', label: 'Secondary nav', of: {
            kind: 'object', label: 'Nav item', fields: {
              route: { kind: 'text', label: 'Route key' },
              label: { kind: 'text', label: 'Label' },
              icon: { kind: 'text', label: 'Icon class' },
            },
          },
        },
      },
    },
  },
};

export default schema;
