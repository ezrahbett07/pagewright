/**
 * Tool definitions + executors for the assistant.
 *
 * Every executor is scoped to the requesting user — the assistant can only
 * ever see and mutate that user's own sites and pages.
 */
import type { PrismaClient } from '@prisma/client';
import { badRequest, notFound } from '../../core/errors';

export interface ToolContext {
  prisma: PrismaClient;
  userId: string;
}

export const TOOL_DEFINITIONS = [
  {
    name: 'list_sites',
    description: "List the current user's sites (id, name, slug, page count).",
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'list_pages',
    description: "List pages of one of the user's sites.",
    input_schema: {
      type: 'object',
      properties: { siteId: { type: 'string' } },
      required: ['siteId'],
    },
  },
  {
    name: 'get_page',
    description: "Get a page's full builder document (sections, columns, blocks).",
    input_schema: {
      type: 'object',
      properties: { pageId: { type: 'string' } },
      required: ['pageId'],
    },
  },
  {
    name: 'create_page',
    description: "Create a new page in one of the user's sites.",
    input_schema: {
      type: 'object',
      properties: {
        siteId: { type: 'string' },
        title: { type: 'string' },
      },
      required: ['siteId', 'title'],
    },
  },
  {
    name: 'set_page_status',
    description: "Publish or unpublish a page.",
    input_schema: {
      type: 'object',
      properties: {
        siteId: { type: 'string' },
        pageId: { type: 'string' },
        status: { type: 'string', enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'] },
      },
      required: ['siteId', 'pageId', 'status'],
    },
  },
  {
    name: 'rename_page',
    description: "Change a page's title (and optionally its slug).",
    input_schema: {
      type: 'object',
      properties: {
        pageId: { type: 'string' },
        title: { type: 'string' },
      },
      required: ['pageId', 'title'],
    },
  },
  {
    name: 'delete_page',
    description: "Permanently delete a page and all its sections and blocks.",
    input_schema: {
      type: 'object',
      properties: { pageId: { type: 'string' } },
      required: ['pageId'],
    },
  },
  {
    name: 'add_section',
    description:
      'Add a new section to a page. The section starts with one full-width column ready for blocks.',
    input_schema: {
      type: 'object',
      properties: {
        pageId: { type: 'string' },
        sectionType: {
          type: 'string',
          description:
            'Layout preset, e.g. "empty", "hero", "features", "footer". Defaults to "empty".',
        },
      },
      required: ['pageId'],
    },
  },
  {
    name: 'add_block',
    description:
      'Add a content block to a page. Creates a section and column first if the page is empty.',
    input_schema: {
      type: 'object',
      properties: {
        pageId: { type: 'string' },
        blockType: {
          type: 'string',
          description:
            'One of: headingBlock, textBlock, buttonBlock, imageBlock, listBlock, spacerBlock, dividerBlock, htmlBlock',
        },
        props: {
          type: 'object',
          description:
            'Block content, e.g. {"text": "Hello", "level": 1} for a heading or {"content": "<p>Hi</p>"} for text.',
        },
      },
      required: ['pageId', 'blockType'],
    },
  },
  {
    name: 'delete_block',
    description: 'Delete a single block from a page.',
    input_schema: {
      type: 'object',
      properties: { blockId: { type: 'string' } },
      required: ['blockId'],
    },
  },
] as const;

// Valid block types + their default props, so the assistant (and tests) can
// create blocks without the client registry. Mirrors lib/builder/registry.ts.
export const BLOCK_DEFAULTS: Record<string, Record<string, unknown>> = {
  headingBlock: { text: 'Heading', level: 2 },
  textBlock: { content: '<p>Start writing…</p>' },
  buttonBlock: { text: 'Click me', url: '#', variant: 'primary', size: 'md' },
  imageBlock: { src: '', alt: '', width: '100%', rounded: true },
  listBlock: { ordered: false, items: ['First item', 'Second item'] },
  spacerBlock: { height: 48 },
  dividerBlock: { thickness: 1, color: '#E5E7EB', width: '100%' },
  htmlBlock: { html: '<div>Custom HTML</div>' },
};

async function ownedSite(ctx: ToolContext, siteId: string) {
  const site = await ctx.prisma.site.findFirst({
    where: { id: siteId, userId: ctx.userId },
    select: { id: true, name: true, slug: true },
  });
  if (!site) throw notFound('Site not found');
  return site;
}

async function ownedPage(ctx: ToolContext, pageId: string) {
  const page = await ctx.prisma.page.findFirst({
    where: { id: pageId, site: { userId: ctx.userId } },
    select: { id: true, title: true, slug: true, status: true, siteId: true },
  });
  if (!page) throw notFound('Page not found');
  return page;
}

export async function executeTool(
  ctx: ToolContext,
  name: string,
  input: unknown
): Promise<unknown> {
  const args = (input ?? {}) as Record<string, unknown>;

  switch (name) {
    case 'list_sites': {
      const sites = await ctx.prisma.site.findMany({
        where: { userId: ctx.userId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          slug: true,
          _count: { select: { pages: true } },
        },
      });
      return sites.map((s) => ({
        id: s.id,
        name: s.name,
        slug: s.slug,
        pageCount: s._count.pages,
      }));
    }

    case 'list_pages': {
      const siteId = String(args.siteId ?? '');
      await ownedSite(ctx, siteId);
      const pages = await ctx.prisma.page.findMany({
        where: { siteId },
        orderBy: [{ isHome: 'desc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          title: true,
          slug: true,
          status: true,
          isHome: true,
          updatedAt: true,
        },
      });
      return pages;
    }

    case 'get_page': {
      const page = await ownedPage(ctx, String(args.pageId ?? ''));
      const sections = await ctx.prisma.section.findMany({
        where: { pageId: page.id },
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          sectionType: true,
          columns: {
            select: {
              id: true,
              span: true,
              blocks: { select: { id: true, blockType: true } },
            },
          },
        },
      });
      return {
        id: page.id,
        title: page.title,
        slug: page.slug,
        status: page.status,
        sections: sections.map((s) => ({
          type: s.sectionType,
          columns: s.columns.map((c) => ({
            span: c.span,
            blocks: c.blocks.map((b) => b.blockType),
          })),
        })),
      };
    }

    case 'create_page': {
      const siteId = String(args.siteId ?? '');
      const title = String(args.title ?? '').trim();
      if (!title) throw badRequest('title is required');
      await ownedSite(ctx, siteId);

      const base = title
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-');
      let slug = base || 'page';
      let n = 2;
      while (
        await ctx.prisma.page.findFirst({
          where: { siteId, slug },
          select: { id: true },
        })
      ) {
        slug = `${base}-${n++}`;
      }

      const page = await ctx.prisma.page.create({
        data: { siteId, title, slug },
        select: { id: true, title: true, slug: true },
      });
      return page;
    }

    case 'set_page_status': {
      const page = await ownedPage(ctx, String(args.pageId ?? ''));
      const status = String(args.status ?? '');
      if (!['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(status)) {
        throw badRequest('invalid status');
      }
      const updated = await ctx.prisma.page.update({
        where: { id: page.id },
        data: {
          status: status as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
          publishedAt:
            status === 'PUBLISHED' ? (page.status === 'PUBLISHED' ? undefined : new Date()) : undefined,
        },
        select: { id: true, title: true, status: true },
      });
      return updated;
    }

    case 'rename_page': {
      const page = await ownedPage(ctx, String(args.pageId ?? ''));
      const title = String(args.title ?? '').trim();
      if (!title) throw badRequest('title is required');
      const updated = await ctx.prisma.page.update({
        where: { id: page.id },
        data: { title },
        select: { id: true, title: true, slug: true },
      });
      return updated;
    }

    case 'delete_page': {
      const page = await ownedPage(ctx, String(args.pageId ?? ''));
      await ctx.prisma.page.delete({ where: { id: page.id } });
      return { success: true, deleted: page.id };
    }

    case 'add_section': {
      const page = await ownedPage(ctx, String(args.pageId ?? ''));
      const sectionType = String(args.sectionType ?? 'empty').trim() || 'empty';

      // append after the current last section
      const last = await ctx.prisma.section.findFirst({
        where: { pageId: page.id },
        orderBy: { sortOrder: 'desc' },
        select: { sortOrder: true },
      });

      const section = await ctx.prisma.section.create({
        data: {
          pageId: page.id,
          sectionType,
          sortOrder: (last?.sortOrder ?? -1) + 1,
          settings: {},
          columns: {
            create: {
              gridRow: 1,
              gridCol: 1,
              span: 12,
              sortOrder: 0,
              settings: {},
            },
          },
        },
        select: { id: true, sectionType: true, sortOrder: true },
      });
      return section;
    }

    case 'add_block': {
      const page = await ownedPage(ctx, String(args.pageId ?? ''));
      const blockType = String(args.blockType ?? '');
      const defaults = BLOCK_DEFAULTS[blockType];
      if (!defaults) {
        throw badRequest(
          `unknown blockType: ${blockType}. Valid: ${Object.keys(BLOCK_DEFAULTS).join(', ')}`
        );
      }

      // find (or create) the last column of the last section
      let section = await ctx.prisma.section.findFirst({
        where: { pageId: page.id },
        orderBy: { sortOrder: 'desc' },
        select: { id: true },
      });
      if (!section) {
        section = await ctx.prisma.section.create({
          data: {
            pageId: page.id,
            sectionType: 'empty',
            sortOrder: 0,
            settings: {},
            columns: {
              create: { gridRow: 1, gridCol: 1, span: 12, sortOrder: 0, settings: {} },
            },
          },
          select: { id: true },
        });
      }

      let column = await ctx.prisma.column.findFirst({
        where: { sectionId: section.id },
        orderBy: { sortOrder: 'desc' },
        select: { id: true },
      });
      if (!column) {
        column = await ctx.prisma.column.create({
          data: { sectionId: section.id, gridRow: 1, gridCol: 1, span: 12, sortOrder: 0, settings: {} },
          select: { id: true },
        });
      }

      const lastBlock = await ctx.prisma.block.findFirst({
        where: { columnId: column.id },
        orderBy: { sortOrder: 'desc' },
        select: { sortOrder: true },
      });

      const props = (args.props ?? {}) as Record<string, unknown>;
      const block = await ctx.prisma.block.create({
        data: {
          columnId: column.id,
          blockType,
          sortOrder: (lastBlock?.sortOrder ?? -1) + 1,
          props: { ...defaults, ...props } as object,
          styles: {},
        },
        select: { id: true, blockType: true, sortOrder: true },
      });
      return block;
    }

    case 'delete_block': {
      const blockId = String(args.blockId ?? '');
      const block = await ctx.prisma.block.findFirst({
        where: { id: blockId, column: { section: { page: { site: { userId: ctx.userId } } } } },
        select: { id: true },
      });
      if (!block) throw notFound('Block not found');
      await ctx.prisma.block.delete({ where: { id: block.id } });
      return { success: true, deleted: block.id };
    }

    default:
      throw badRequest(`unknown tool: ${name}`);
  }
}