import type { SingletonSchema } from '../lib/schema-types.ts';
import site from './site.ts';
import home from './home.ts';
import about from './about.ts';
import work from './work.ts';
import contact from './contact.ts';

export const SINGLETON_SCHEMAS: Record<string, SingletonSchema> = {
  site,
  home,
  about,
  work,
  contact,
};

export type SingletonName = keyof typeof SINGLETON_SCHEMAS;
