// Shared builder types for Pagewright.
// These mirror the Prisma schema but use plain string unions / JSON types so
// they can be used in both server (Prisma JSON) and client (Zustand store)
// contexts without dragging the generated client into the browser bundle.

export type DeviceViewport = 'desktop' | 'tablet' | 'phone';

export type PageStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface PageSeo {
  title?: string;
  description?: string;
  ogImage?: string;
}

export interface BlockAnimationConfig {
  enter?: {
    preset: string;
    duration?: number;
    delay?: number;
  };
}

export interface ResponsiveOverrides {
  props?: Record<string, unknown>;
  styles?: Record<string, unknown>;
}

export interface BlockRecord {
  id: string;
  blockType: string;
  sortOrder: number;
  props: Record<string, unknown>;
  styles?: Record<string, unknown>;
  responsive?: {
    tablet?: ResponsiveOverrides;
    phone?: ResponsiveOverrides;
  } | null;
  animation?: BlockAnimationConfig | null;
}

export interface ColumnRecord {
  id: string;
  gridRow: number;
  gridCol: number;
  span: number;
  sortOrder: number;
  settings?: Record<string, unknown> | null;
  blocks: BlockRecord[];
}

export interface SectionRecord {
  id: string;
  sectionType: string;
  sortOrder: number;
  settings: Record<string, unknown>;
  responsive?: Record<string, unknown> | null;
  columns: ColumnRecord[];
}

export interface PageRecord {
  id: string;
  title: string;
  slug: string;
  status: PageStatus;
  isHome: boolean;
  sortOrder: number;
  seo: PageSeo;
  pageSettings: Record<string, unknown>;
  sections: SectionRecord[];
  publishedAt: string | null;
}

export interface SiteRecord {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  settings: Record<string, unknown>;
}

export interface MediaRecord {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  width?: number | null;
  height?: number | null;
  alt?: string | null;
  url: string;
}

// ── Block registry contracts (implemented in the web app) ──

export interface BlockTypeInfo {
  type: string;
  label: string;
  description: string;
  category: 'content' | 'layout';
}

export interface BlockRegistration {
  type: string;
  label: string;
  description: string;
  category: BlockTypeInfo['category'];
}

// Merge desktop-first values with per-viewport overrides.
export function resolveForViewport<
  T extends Record<string, unknown> = Record<string, unknown>
>(base: T | undefined, override: T | undefined): T {
  return { ...(base ?? {}), ...(override ?? {}) } as T;
}

// Slugify helper shared by API validation and the builder.
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}