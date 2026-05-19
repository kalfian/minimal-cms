export function slugify(input: string): string {
  const result = input
    .normalize('NFKD')
    .replace(/̀-ͯ/gu, '')
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');

  return result.length > 0 ? result : 'file';
}

export function splitName(filename: string): { stem: string; ext: string } {
  if (filename === '') return { stem: '', ext: '' };

  const lastDot = filename.lastIndexOf('.');

  if (lastDot <= 0) return { stem: filename, ext: '' };

  return {
    stem: filename.slice(0, lastDot),
    ext: filename.slice(lastDot + 1).toLowerCase(),
  };
}

export function slugifyFilename(filename: string): { slug: string; ext: string } {
  const { stem, ext } = splitName(filename);
  return { slug: slugify(stem), ext };
}
