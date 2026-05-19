import sharp from 'sharp';

export const SUPPORTED_RASTER_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
] as const satisfies readonly string[];

export type PipelineFormat = 'webp' | 'avif' | 'keep';

export interface PipelineOptions {
  maxWidth?: number;
  format?: PipelineFormat;
  quality?: number;
}

export interface PipelineResult {
  buffer: Buffer;
  mimeType: string;
  format: string;
  width: number;
  height: number;
  size: number;
}

const FORMAT_TO_MIME: Record<string, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
};

export async function optimizeImage(
  input: Buffer,
  opts: PipelineOptions = {},
): Promise<PipelineResult> {
  const maxWidth = opts.maxWidth ?? 1920;
  const requestedFormat = opts.format ?? 'webp';
  const quality = opts.quality;

  // Decode + EXIF auto-rotate. Also reads metadata to determine input format
  // and whether the image has an alpha channel.
  const image = sharp(input).rotate();
  const meta = await image.metadata();

  if (!meta.format || !meta.width) {
    throw new Error('Unable to decode image: unknown format or dimensions');
  }

  const inputFormat = meta.format; // 'jpeg' | 'png' | 'webp' | 'avif' | 'gif' | …
  const hasAlpha = meta.hasAlpha === true;

  // Resize only when needed (no upscale)
  const pipeline =
    meta.width > maxWidth
      ? image.resize({ width: maxWidth, withoutEnlargement: true })
      : image;

  // Determine output format and apply encoding settings
  let encoded: sharp.Sharp;

  if (requestedFormat === 'avif') {
    encoded = pipeline.avif({ quality: quality ?? 60, effort: 4 });
  } else if (requestedFormat === 'keep') {
    switch (inputFormat) {
      case 'jpeg':
        encoded = pipeline.jpeg({ quality: quality ?? 82, mozjpeg: true });
        break;
      case 'png':
        encoded = pipeline.png({ compressionLevel: 9 });
        break;
      case 'webp':
        encoded = pipeline.webp({ quality: quality ?? 82 });
        break;
      case 'gif':
        encoded = pipeline.gif();
        break;
      case 'avif':
        encoded = pipeline.avif({ quality: quality ?? 60 });
        break;
      default:
        // Unknown format: fall back to WebP
        encoded = pipeline.webp({ quality: quality ?? 82, effort: 4 });
    }
  } else {
    // Default: 'webp', but preserve PNG when input has alpha
    if (inputFormat === 'png' && hasAlpha) {
      encoded = pipeline.png({ compressionLevel: 9 });
    } else {
      encoded = pipeline.webp({ quality: quality ?? 82, effort: 4 });
    }
  }

  const { data, info } = await encoded.toBuffer({ resolveWithObject: true });

  // sharp reports AVIF output as 'heif' (AVIF is a HEIF subtype); normalize it.
  const outputFormat = info.format === 'heif' ? 'avif' : info.format;
  const mimeType = FORMAT_TO_MIME[outputFormat] ?? `image/${outputFormat}`;

  return {
    buffer: data,
    mimeType,
    format: outputFormat,
    width: info.width,
    height: info.height,
    size: data.byteLength,
  };
}

// Strip <script>...</script> blocks (including self-closing) and on* event
// handler attributes from an SVG string. Case-insensitive. Basic sanitization
// per SPEC §7.1 — not a full XSS sanitizer.
export function sanitizeSvg(svgText: string): string {
  // Remove <script ...>...</script> including content
  let result = svgText.replace(/<script[\s\S]*?<\/script>/gi, '');
  // Remove self-closing <script ... />
  result = result.replace(/<script[^>]*\/>/gi, '');
  // Remove on* event handler attributes (double or single quoted)
  result = result.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
  return result;
}
