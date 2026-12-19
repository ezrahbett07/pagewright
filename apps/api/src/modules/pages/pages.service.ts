import { PrismaClient } from '@prisma/client';
import { slugify } from '@pagewright/blocks';
import { badRequest, notFound } from '../../core/errors';

export interface PageSummary {
  id: string;
  title: string;
  slug: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  isHome: boolean;
  updatedAt: Date;
  publishedAt: Date | null;
}

const PAGE_SELECT = {
  id: true,
  title: true,
  slug: true,
  status: true,
  isHome: true,
  updatedAt: true,
  publishedAt: true,
} as const;

export class PagesService {
  constructor(private readonly prisma: PrismaClient) {}

  private async ownedSite(siteId: string, userId: string) {
    const site = await this.prisma.site.findFirst({
      where: { id: siteId, userId },
      select: { id: true, slug: true },
    });
    if (!site) throw notFound('Site not found');
    return site;
  }

  private async ownedPage(pageId: string, userId: string) {
    const page = await this.prisma.page.findFirst({
      where: { id: pageId, site: { userId } },
      select: { id: true, siteId: true, status: true, publishedAt: true },
    });
    if (!page) throw notFound('Page not found');
    return page;
  }

  async list(siteId: string, userId: string): Promise<PageSummary[]> {
    await this.ownedSite(siteId, userId);
    const pages = await this.prisma.page.findMany({
      where: { siteId },
      orderBy: [{ isHome: 'desc' }, { createdAt: 'asc' }],
      select: PAGE_SELECT,
    });
    return pages.map((page) => ({ ...page, status: page.status as PageSummary['status'] }));
  }

  async create(siteId: string, userId: string, title: string): Promise<PageSummary> {
    if (!title?.trim()) throw badRequest('Page title is required');
    await this.ownedSite(siteId, userId);

    const base = slugify(title) || 'page';
    let slug = base;
    let n = 2;
    while (
      await this.prisma.page.findFirst({ where: { siteId, slug }, select: { id: true } })
    ) {
      slug = `${base}-${n++}`;
    }

    const page = await this.prisma.page.create({
      data: { siteId, title: title.trim(), slug },
      select: PAGE_SELECT,
    });
    return { ...page, status: page.status as PageSummary['status'] };
  }

  async rename(siteId: string, pageId: string, userId: string, title: string): Promise<void> {
    if (!title?.trim()) throw badRequest('Page title is required');
    await this.ownedPage(pageId, userId);
    await this.prisma.page.update({ where: { id: pageId }, data: { title: title.trim() } });
  }

  async remove(siteId: string, pageId: string, userId: string): Promise<void> {
    await this.ownedPage(pageId, userId);
    await this.prisma.page.delete({ where: { id: pageId } });
  }

  async setHome(siteId: string, pageId: string, userId: string): Promise<void> {
    const site = await this.ownedSite(siteId, userId);
    await this.ownedPage(pageId, userId);
    await this.prisma.$transaction([
      this.prisma.page.updateMany({ where: { siteId: site.id }, data: { isHome: false } }),
      this.prisma.page.update({ where: { id: pageId }, data: { isHome: true } }),
    ]);
  }

  async setStatus(
    pageId: string,
    userId: string,
    status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  ): Promise<PageSummary> {
    const page = await this.ownedPage(pageId, userId);
    const updated = await this.prisma.page.update({
      where: { id: page.id },
      data: {
        status,
        publishedAt:
          status === 'PUBLISHED' ? (page.publishedAt ?? new Date()) : page.publishedAt,
      },
      select: PAGE_SELECT,
    });
    return { ...updated, status: updated.status as PageSummary['status'] };
  }
}