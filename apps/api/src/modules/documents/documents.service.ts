import { PrismaClient } from '@prisma/client';
import {
  normalizeSortOrders,
  toPageDocument,
  validateDocument,
  type PageDocument,
} from '@pagewright/blocks';
import { badRequest, notFound } from '../../core/errors';

const PAGE_TREE_SELECT = {
  id: true,
  siteId: true,
  title: true,
  slug: true,
  status: true,
  isHome: true,
  seo: true,
  pageSettings: true,
  sections: {
    orderBy: { sortOrder: 'asc' },
    select: {
      id: true,
      sectionType: true,
      sortOrder: true,
      settings: true,
      responsive: true,
      columns: {
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          gridRow: true,
          gridCol: true,
          span: true,
          sortOrder: true,
          settings: true,
          blocks: {
            orderBy: { sortOrder: 'asc' },
            select: {
              id: true,
              blockType: true,
              sortOrder: true,
              props: true,
              styles: true,
              responsive: true,
              animation: true,
            },
          },
        },
      },
    },
  },
} as const;

export interface DocumentsServiceOptions {
  /** Called after a successful save so realtime can broadcast. */
  onSaved?: (pageId: string, savedAt: Date, userId: string) => void;
}

export class DocumentsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly options: DocumentsServiceOptions = {}
  ) {}

  async load(pageId: string, userId: string | null): Promise<PageDocument> {
    const page = await this.prisma.page.findFirst({
      where: { id: pageId, ...(userId ? { site: { userId } } : { status: 'PUBLISHED' }) },
      select: PAGE_TREE_SELECT,
    });
    if (!page) throw notFound('Page not found');
    return toPageDocument(page as unknown as Parameters<typeof toPageDocument>[0]);
  }

  async save(pageId: string, userId: string, document: PageDocument): Promise<Date> {
    const validation = validateDocument(document);
    if (!validation.ok) {
      throw badRequest(`Invalid document: ${validation.errors.slice(0, 5).join(', ')}`);
    }

    const page = await this.prisma.page.findFirst({
      where: { id: pageId, site: { userId } },
      select: { id: true },
    });
    if (!page) throw notFound('Page not found');

    const sections = normalizeSortOrders(document.sections);
    const savedAt = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.page.update({
        where: { id: page.id },
        data: {
          title: document.title,
          slug: document.slug,
          isHome: document.isHome,
          seo: document.seo as object,
          pageSettings: document.pageSettings as object,
        },
      });

      // Cascade removes columns and blocks attached to deleted sections.
      await tx.section.deleteMany({ where: { pageId: page.id } });

      for (const section of sections) {
        await tx.section.create({
          data: {
            id: section.id,
            pageId: page.id,
            sectionType: section.sectionType,
            sortOrder: section.sortOrder,
            settings: section.settings as object,
            responsive: (section.responsive ?? undefined) as object | undefined,
            columns: {
              create: section.columns.map((column) => ({
                id: column.id,
                gridRow: column.gridRow,
                gridCol: column.gridCol,
                span: column.span,
                sortOrder: column.sortOrder,
                settings: (column.settings ?? undefined) as object | undefined,
                blocks: {
                  create: column.blocks.map((block) => ({
                    id: block.id,
                    blockType: block.blockType,
                    sortOrder: block.sortOrder,
                    props: block.props as object,
                    styles: (block.styles ?? undefined) as object | undefined,
                    responsive: (block.responsive ?? undefined) as object | undefined,
                    animation: (block.animation ?? undefined) as object | undefined,
                  })),
                },
              })),
            },
          },
        });
      }
    });

    this.options.onSaved?.(page.id, savedAt, userId);
    return savedAt;
  }

  /** Public rendering: a published page's document (no ownership check). */
  async loadPublished(siteSlug: string, pageSlug: string): Promise<PageDocument | null> {
    const page = await this.prisma.page.findFirst({
      where: { slug: pageSlug, status: 'PUBLISHED', site: { slug: siteSlug } },
      select: PAGE_TREE_SELECT,
    });
    if (!page) return null;
    return toPageDocument(page as unknown as Parameters<typeof toPageDocument>[0]);
  }
}