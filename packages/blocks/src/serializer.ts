// Page document serialization: the JSON shape the builder store edits and the
// API persists. Pure functions only — no React, no Prisma. Shared by the
// server (validation on save) and the client (store + renderer).

import type {
  BlockRecord,
  ColumnRecord,
  PageRecord,
  PageSeo,
  SectionRecord,
} from './types';

export interface PageDocument {
  id: string;
  siteId: string;
  title: string;
  slug: string;
  status: PageRecord['status'];
  isHome: boolean;
  seo: PageSeo;
  pageSettings: Record<string, unknown>;
  sections: SectionRecord[];
}

const GRID_COLUMNS = 12;

export function newId(): string {
  // Available in browsers, Node 19+, and Next.js server runtime.
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

export function createBlock(
  blockType: string,
  props: Record<string, unknown>,
  styles?: Record<string, unknown>
): BlockRecord {
  return {
    id: newId(),
    blockType,
    sortOrder: 0,
    props,
    styles: styles ?? {},
  };
}

// Creates a column in a section's 12-column grid. Columns flow onto new rows
// when the current row is full (MVP grid model: rows of 12).
export function createColumn(
  existing: ColumnRecord[],
  span = 12
): { column: ColumnRecord; row: number; col: number } {
  const clampedSpan = Math.max(1, Math.min(GRID_COLUMNS, Math.round(span)));
  const rows = new Map<number, number>();
  for (const column of existing) {
    rows.set(column.gridRow, (rows.get(column.gridRow) ?? 0) + column.span);
  }
  let row = 1;
  while ((rows.get(row) ?? 0) + clampedSpan > GRID_COLUMNS) {
    row += 1;
    if (row > 64) break; // safety valve
  }
  const col = (rows.get(row) ?? 0) + 1;
  return {
    column: {
      id: newId(),
      gridRow: row,
      gridCol: Math.min(col, GRID_COLUMNS),
      span: clampedSpan,
      sortOrder: existing.length,
      settings: {},
      blocks: [],
    },
    row,
    col,
  };
}

export function createSection(sectionType = 'empty'): SectionRecord {
  const { column } = createColumn([], 12);
  return {
    id: newId(),
    sectionType,
    sortOrder: 0,
    settings: {},
    columns: [column],
  };
}

export function createEmptyDocument(
  siteId: string,
  options?: { title?: string; slug?: string }
): PageDocument {
  return {
    id: newId(),
    siteId,
    title: options?.title ?? 'New Page',
    slug: options?.slug ?? 'new-page',
    status: 'DRAFT',
    isHome: false,
    seo: {},
    pageSettings: {},
    sections: [],
  };
}

// ── Validation ──

export interface DocumentValidation {
  ok: boolean;
  errors: string[];
}

export function validateDocument(doc: unknown): DocumentValidation {
  const errors: string[] = [];
  const d = doc as Partial<PageDocument> | null;

  if (!d || typeof d !== 'object') {
    return { ok: false, errors: ['Document must be an object'] };
  }
  if (!d.siteId || typeof d.siteId !== 'string') errors.push('siteId is required');
  if (!d.title || typeof d.title !== 'string') errors.push('title is required');
  if (!d.slug || typeof d.slug !== 'string') errors.push('slug is required');
  if (!Array.isArray(d.sections)) errors.push('sections must be an array');

  if (Array.isArray(d.sections)) {
    d.sections.forEach((section, sIndex) => {
      if (!section || typeof section.id !== 'string') {
        errors.push(`sections[${sIndex}]: id is required`);
        return;
      }
      if (typeof section.sectionType !== 'string') {
        errors.push(`sections[${sIndex}]: sectionType is required`);
      }
      if (!Array.isArray(section.columns)) {
        errors.push(`sections[${sIndex}]: columns must be an array`);
        return;
      }
      section.columns.forEach((column, cIndex) => {
        if (typeof column.id !== 'string') {
          errors.push(`sections[${sIndex}].columns[${cIndex}]: id is required`);
          return;
        }
        if (!Number.isInteger(column.span) || column.span < 1 || column.span > 12) {
          errors.push(`sections[${sIndex}].columns[${cIndex}]: span must be 1-12`);
        }
        if (!Array.isArray(column.blocks)) {
          errors.push(`sections[${sIndex}].columns[${cIndex}]: blocks must be an array`);
          return;
        }
        column.blocks.forEach((block, bIndex) => {
          if (typeof block.id !== 'string' || typeof block.blockType !== 'string') {
            errors.push(
              `sections[${sIndex}].columns[${cIndex}].blocks[${bIndex}]: id and blockType are required`
            );
          }
          if (!block.props || typeof block.props !== 'object') {
            errors.push(
              `sections[${sIndex}].columns[${cIndex}].blocks[${bIndex}]: props must be an object`
            );
          }
        });
      });
    });
  }

  return { ok: errors.length === 0, errors };
}

// Re-indexes sortOrder values so ordering is stable and gap-free.
export function normalizeSortOrders(sections: SectionRecord[]): SectionRecord[] {
  return sections.map((section, sIndex) => ({
    ...section,
    sortOrder: sIndex,
    columns: section.columns.map((column, cIndex) => ({
      ...column,
      sortOrder: cIndex,
      blocks: column.blocks.map((block, bIndex) => ({ ...block, sortOrder: bIndex })),
    })),
  }));
}

// Splits a flat API record (page + sections + columns + blocks) into a
// PageDocument the store can consume.
export function toPageDocument(input: {
  id: string;
  siteId: string;
  title: string;
  slug: string;
  status: PageRecord['status'];
  isHome: boolean;
  seo: unknown;
  pageSettings: unknown;
  sections: Array<{
    id: string;
    sectionType: string;
    sortOrder: number;
    settings: unknown;
    responsive?: unknown;
    columns: Array<{
      id: string;
      gridRow: number;
      gridCol: number;
      span: number;
      sortOrder: number;
      settings?: unknown;
      blocks: Array<{
        id: string;
        blockType: string;
        sortOrder: number;
        props: unknown;
        styles?: unknown;
        responsive?: unknown;
        animation?: unknown;
      }>;
    }>;
  }>;
}): PageDocument {
  return {
    id: input.id,
    siteId: input.siteId,
    title: input.title,
    slug: input.slug,
    status: input.status,
    isHome: input.isHome,
    seo: (input.seo ?? {}) as PageSeo,
    pageSettings: (input.pageSettings ?? {}) as Record<string, unknown>,
    sections: normalizeSortOrders(
      input.sections.map((section) => ({
        id: section.id,
        sectionType: section.sectionType,
        sortOrder: section.sortOrder,
        settings: (section.settings ?? {}) as Record<string, unknown>,
        responsive: section.responsive as SectionRecord['responsive'],
        columns: section.columns.map((column) => ({
          id: column.id,
          gridRow: column.gridRow,
          gridCol: column.gridCol,
          span: column.span,
          sortOrder: column.sortOrder,
          settings: column.settings as ColumnRecord['settings'],
          blocks: column.blocks.map((block) => ({
            id: block.id,
            blockType: block.blockType,
            sortOrder: block.sortOrder,
            props: block.props as Record<string, unknown>,
            styles: block.styles as BlockRecord['styles'],
            responsive: block.responsive as BlockRecord['responsive'],
            animation: block.animation as BlockRecord['animation'],
          })),
        })),
      }))
    ),
  };
}