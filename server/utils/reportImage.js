import sharp from 'sharp';

const maxBytes = 2 * 1024 * 1024;
const maxEncodedLength = Math.ceil(maxBytes / 3) * 4;
const dataUrl = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

export async function normalizeReportImage(value) {
  if (typeof value !== 'string' || value.length > maxEncodedLength + 32) return null;
  const match = dataUrl.exec(value);
  if (!match) return null;
  const [, mediaType, encoded] = match;
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > maxBytes || bytes.toString('base64') !== encoded) return null;

  try {
    const image = sharp(bytes, { limitInputPixels: 16_000_000, failOn: 'warning' });
    const metadata = await image.metadata();
    if (metadata.format !== mediaType || (metadata.pages ?? 1) !== 1) return null;

    const output = await image.rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    if (output.length > maxBytes) return null;
    return 'data:image/webp;base64,' + output.toString('base64');
  } catch {
    return null;
  }
}
