import { PrismaClient } from '@prisma/client';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { badRequest, notFound } from '../../core/errors';

const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
};

export const ALLOWED_MIME_TYPES = Object.keys(MIME_EXTENSIONS);

export interface MediaItem {
  id: string;
  url: string;
  alt: string | null;
  originalName: string;
  mimeType: string;
  size: number;
}

interface StoredFile {
  bytes: Buffer;
  mimetype: string;
  originalname: string;
}

export interface MediaServiceOptions {
  storagePath: string;
  maxUploadBytes: number;
  /** Public URL prefix for served files (e.g. '' when served same-origin). */
  publicPrefix?: string;
}

export class MediaService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly options: MediaServiceOptions
  ) {}

  async save(
    siteId: string,
    userId: string,
    file: StoredFile
  ): Promise<MediaItem> {
    const extension = MIME_EXTENSIONS[file.mimetype];
    if (!extension) throw badRequest(`Unsupported file type: ${file.mimetype}`);
    if (file.bytes.byteLength > this.options.maxUploadBytes) {
      throw badRequest('File too large');
    }

    // Ownership check.
    const site = await this.prisma.site.findFirst({
      where: { id: siteId, userId },
      select: { id: true },
    });
    if (!site) throw notFound('Site not found');

    const dir = path.resolve(this.options.storagePath);
    await mkdir(dir, { recursive: true });
    const filename = `${randomUUID()}.${extension}`;
    await writeFile(path.join(dir, filename), file.bytes);

    const media = await this.prisma.media.create({
      data: {
        siteId,
        filename,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.bytes.byteLength,
        url: `${this.options.publicPrefix ?? ''}/media/${filename}`,
      },
      select: {
        id: true,
        url: true,
        alt: true,
        originalName: true,
        mimeType: true,
        size: true,
      },
    });

    return media;
  }

  async list(siteId: string, userId: string): Promise<MediaItem[]> {
    const site = await this.prisma.site.findFirst({
      where: { id: siteId, userId },
      select: { id: true },
    });
    if (!site) throw notFound('Site not found');

    return this.prisma.media.findMany({
      where: { siteId },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        url: true,
        alt: true,
        originalName: true,
        mimeType: true,
        size: true,
      },
    });
  }
}