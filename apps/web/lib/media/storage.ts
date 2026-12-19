// Local media storage (MVP). Files land in apps/web/public/media so they can
// be served as static assets. Swap this module for S3/R2 later — the Media
// row shape stays the same.

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
};

export const ALLOWED_MIME_TYPES = Object.keys(MIME_EXTENSIONS);

export interface StoredFile {
  filename: string;
  url: string;
  size: number;
}

export function maxUploadBytes(): number {
  const mb = Number(process.env.MAX_UPLOAD_MB ?? 10);
  return Math.max(1, mb) * 1024 * 1024;
}

export async function saveUpload(
  file: { bytes: Buffer; mimetype: string; originalname: string }
): Promise<StoredFile> {
  const extension = MIME_EXTENSIONS[file.mimetype];
  if (!extension) {
    throw new Error(`Unsupported file type: ${file.mimetype}`);
  }
  if (file.bytes.byteLength > maxUploadBytes()) {
    throw new Error('File too large');
  }

  const dir = path.join(process.cwd(), 'public', 'media');
  await mkdir(dir, { recursive: true });

  const filename = `${randomUUID()}.${extension}`;
  await writeFile(path.join(dir, filename), file.bytes);

  return {
    filename,
    url: `/media/${filename}`,
    size: file.bytes.byteLength,
  };
}