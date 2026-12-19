import { PrismaClient } from '@prisma/client';
import { slugify } from '@pagewright/blocks';
import { badRequest, notFound } from '../../core/errors';

export interface SiteSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  pageCount: number;
  createdAt: Date;
}

const SITE_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  createdAt: true,
  _count: { select: { pages: true } },
} as const;

export interface CreateSiteInput {
  name: string;
  slug?: string;
  description?: string;
}

export class SitesService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(userId: string): Promise<SiteSummary[]> {
    const sites = await this.prisma.site.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: SITE_SELECT,
    });
    return sites.map((site) => ({
      id: site.id,
      name: site.name,
      slug: site.slug,
      description: site.description,
      pageCount: site._count.pages,
      createdAt: site.createdAt,
    }));
  }

  async get(siteId: string, userId: string) {
    const site = await this.prisma.site.findFirst({
      where: { id: siteId, userId },
      select: { id: true, name: true, slug: true, description: true, settings: true },
    });
    if (!site) throw notFound('Site not found');
    return site;
  }

  async create(userId: string, input: CreateSiteInput) {
    if (!input.name?.trim()) throw badRequest('Site name is required');
    const slug = await this.uniqueSlug(input.slug || input.name);

    return this.prisma.site.create({
      data: {
        name: input.name.trim(),
        slug,
        description: input.description?.trim() || null,
        userId,
      },
      select: { id: true, name: true, slug: true, description: true },
    });
  }

  async update(siteId: string, userId: string, input: { name?: string; description?: string; settings?: Record<string, unknown> }) {
    const site = await this.get(siteId, userId);
    return this.prisma.site.update({
      where: { id: site.id },
      data: {
        name: input.name?.trim(),
        description:
          input.description === undefined ? undefined : input.description.trim() || null,
        settings:
          input.settings === undefined ? undefined : (input.settings as object),
      },
      select: { id: true, name: true, slug: true, description: true, settings: true },
    });
  }

  async remove(siteId: string, userId: string): Promise<void> {
    const site = await this.get(siteId, userId);
    await this.prisma.site.delete({ where: { id: site.id } });
  }

  private async uniqueSlug(base: string): Promise<string> {
    const root = slugify(base) || 'site';
    let candidate = root;
    let n = 2;
    while (await this.prisma.site.findUnique({ where: { slug: candidate }, select: { id: true } })) {
      candidate = `${root}-${n++}`;
    }
    return candidate;
  }
}