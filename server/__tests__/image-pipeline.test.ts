import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import {
  SUPPORTED_RASTER_MIMES,
  optimizeImage,
  sanitizeSvg,
} from '../lib/image-pipeline.ts';

// ---------------------------------------------------------------------------
// Fixture helpers — generate test images in-memory via sharp
// ---------------------------------------------------------------------------

async function makeJpeg(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 255, g: 0, b: 0 } },
  })
    .jpeg()
    .toBuffer();
}

async function makePngAlpha(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 0, g: 128, b: 255, alpha: 0.5 },
    },
  })
    .png()
    .toBuffer();
}

async function makePngOpaque(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 0, g: 200, b: 100 } },
  })
    .png()
    .toBuffer();
}

async function makeWebp(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 100, g: 100, b: 200 } },
  })
    .webp()
    .toBuffer();
}

// ---------------------------------------------------------------------------
// SUPPORTED_RASTER_MIMES
// ---------------------------------------------------------------------------

describe('SUPPORTED_RASTER_MIMES', () => {
  it('is a readonly array containing the five expected types', () => {
    expect(SUPPORTED_RASTER_MIMES).toContain('image/jpeg');
    expect(SUPPORTED_RASTER_MIMES).toContain('image/png');
    expect(SUPPORTED_RASTER_MIMES).toContain('image/webp');
    expect(SUPPORTED_RASTER_MIMES).toContain('image/avif');
    expect(SUPPORTED_RASTER_MIMES).toContain('image/gif');
    expect(SUPPORTED_RASTER_MIMES).toHaveLength(5);
  });
});

// ---------------------------------------------------------------------------
// optimizeImage — resize & format conversion
// ---------------------------------------------------------------------------

describe('optimizeImage', () => {
  it('converts large JPEG to WebP and caps width at 1920', async () => {
    const input = await makeJpeg(3000, 2000);
    const result = await optimizeImage(input);

    expect(result.format).toBe('webp');
    expect(result.mimeType).toBe('image/webp');
    expect(result.width).toBe(1920);
    // aspect ratio: 3000/2000 = 1.5; 1920 / 1.5 = 1280
    expect(result.height).toBe(1280);
    expect(result.size).toBe(result.buffer.byteLength);
  });

  it('does not upscale: small JPEG stays at original width', async () => {
    const input = await makeJpeg(800, 600);
    const result = await optimizeImage(input);

    expect(result.format).toBe('webp');
    expect(result.width).toBe(800);
    expect(result.height).toBe(600);
  });

  it('preserves PNG for alpha-channel PNG (default format=webp)', async () => {
    const input = await makePngAlpha(1200, 900);
    const result = await optimizeImage(input);

    expect(result.format).toBe('png');
    expect(result.mimeType).toBe('image/png');
    // no resize needed — 1200 <= 1920
    expect(result.width).toBe(1200);
    expect(result.height).toBe(900);
  });

  it('converts opaque PNG to WebP (default format=webp)', async () => {
    const input = await makePngOpaque(1200, 900);
    const result = await optimizeImage(input);

    expect(result.format).toBe('webp');
    expect(result.mimeType).toBe('image/webp');
  });

  it('resizes alpha PNG when width exceeds maxWidth', async () => {
    const input = await makePngAlpha(2400, 1600);
    const result = await optimizeImage(input, { maxWidth: 1920 });

    expect(result.format).toBe('png');
    expect(result.width).toBe(1920);
    expect(result.height).toBe(1280); // 2400/1600 = 1.5; 1920/1.5 = 1280
  });

  it('outputs AVIF when format=avif is requested', { timeout: 30_000 }, async () => {
    const input = await makeJpeg(800, 600);
    const result = await optimizeImage(input, { format: 'avif' });

    expect(result.format).toBe('avif');
    expect(result.mimeType).toBe('image/avif');
    expect(result.width).toBe(800);
    expect(result.height).toBe(600);
  });

  it('keeps JPEG format when format=keep', async () => {
    const input = await makeJpeg(800, 600);
    const result = await optimizeImage(input, { format: 'keep' });

    expect(result.format).toBe('jpeg');
    expect(result.mimeType).toBe('image/jpeg');
    expect(result.width).toBe(800);
    expect(result.height).toBe(600);
  });

  it('keeps WebP format when format=keep on WebP input', async () => {
    const input = await makeWebp(800, 600);
    const result = await optimizeImage(input, { format: 'keep' });

    expect(result.format).toBe('webp');
    expect(result.mimeType).toBe('image/webp');
  });

  it('keeps opaque PNG as PNG when format=keep', async () => {
    const input = await makePngOpaque(400, 300);
    const result = await optimizeImage(input, { format: 'keep' });

    expect(result.format).toBe('png');
    expect(result.mimeType).toBe('image/png');
  });

  it('respects custom maxWidth', async () => {
    const input = await makeJpeg(2000, 1000);
    const result = await optimizeImage(input, { maxWidth: 800 });

    expect(result.width).toBe(800);
    expect(result.height).toBe(400);
  });

  it('size matches buffer.byteLength', async () => {
    const input = await makeJpeg(400, 300);
    const result = await optimizeImage(input);

    expect(result.size).toBe(result.buffer.byteLength);
  });

  it('throws on invalid/non-image buffer', async () => {
    const garbage = Buffer.from('not an image at all');
    await expect(optimizeImage(garbage)).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// sanitizeSvg
// ---------------------------------------------------------------------------

describe('sanitizeSvg', () => {
  it('removes <script>...</script> block from SVG', () => {
    const input = '<svg><rect/><script>alert(1)</script></svg>';
    const output = sanitizeSvg(input);
    expect(output).not.toContain('<script');
    expect(output).not.toContain('alert(1)');
    expect(output).toContain('<rect/>');
  });

  it('removes self-closing <script/>', () => {
    const input = '<svg><script src="evil.js"/><circle/></svg>';
    const output = sanitizeSvg(input);
    expect(output).not.toContain('<script');
    expect(output).toContain('<circle/>');
  });

  it('removes onclick attribute (double-quoted)', () => {
    const input = '<svg><rect onclick="bad()" width="10"/></svg>';
    const output = sanitizeSvg(input);
    expect(output).not.toContain('onclick');
    expect(output).toContain('<rect');
    expect(output).toContain('width="10"');
  });

  it('removes onload attribute (single-quoted)', () => {
    const input = "<svg onload='evil()'><rect/></svg>";
    const output = sanitizeSvg(input);
    expect(output).not.toContain('onload');
    expect(output).toContain('<rect/>');
  });

  it('removes on* attributes case-insensitively (ONCLICK)', () => {
    const input = '<svg><rect ONCLICK="bad()" fill="red"/></svg>';
    const output = sanitizeSvg(input);
    expect(output).not.toContain('ONCLICK');
    expect(output).not.toContain('onclick');
    expect(output).toContain('fill="red"');
  });

  it('leaves benign SVG content untouched', () => {
    const input =
      '<svg viewBox="0 0 100 100"><g stroke="red"><rect width="50" height="50"/></g></svg>';
    const output = sanitizeSvg(input);
    expect(output).toBe(input);
  });

  it('removes multiple script blocks', () => {
    const input =
      '<svg><script>a()</script><g/><script type="text/javascript">b()</script></svg>';
    const output = sanitizeSvg(input);
    expect(output).not.toContain('<script');
    expect(output).toContain('<g/>');
  });
});
