import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

const FM_RE = /^---\n([\s\S]*?)\n---\n*([\s\S]*)$/;

export interface ParsedPost {
  frontmatter: Record<string, unknown>;
  content: string;
}

export function parsePost(raw: string): ParsedPost {
  if (!raw.startsWith('---')) {
    return { frontmatter: {}, content: raw };
  }
  const match = raw.match(FM_RE);
  if (!match) {
    return { frontmatter: {}, content: raw };
  }
  const [, yamlBlock = '', body = ''] = match;
  const parsed = parseYaml(yamlBlock) as unknown;
  const fm = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : {};
  return { frontmatter: fm, content: body };
}

export function serializePost(frontmatter: Record<string, unknown>, content: string): string {
  const yaml = stringifyYaml(frontmatter, { lineWidth: 0 }).trimEnd();
  const body = content.endsWith('\n') ? content : content + '\n';
  return `---\n${yaml}\n---\n\n${body}`;
}
