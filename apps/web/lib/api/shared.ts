// Shared API types and envelopes for the pagewright-api service.

import type { PageDocument } from '@pagewright/blocks';

export interface ApiUser {
  id: string;
  email: string;
  name: string | null;
}

export interface SiteSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  pageCount: number;
  createdAt: string;
}

export interface SiteDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  settings: Record<string, unknown>;
}

export interface PageSummary {
  id: string;
  title: string;
  slug: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  isHome: boolean;
  updatedAt: string;
  publishedAt: string | null;
}

export interface MediaItem {
  id: string;
  url: string;
  alt: string | null;
  originalName: string;
  mimeType: string;
  size: number;
}

export type PageDocumentInput = PageDocument;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  formData?: FormData;
}

function buildInit(options: RequestOptions, credentials: 'include' | 'omit'): RequestInit {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  return {
    method: options.method ?? 'GET',
    headers,
    credentials,
    body:
      options.formData ??
      (options.body !== undefined ? JSON.stringify(options.body) : undefined),
  };
}

export async function unwrap<T>(response: Response): Promise<T> {
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const error = (payload as { error?: { code?: string; message?: string; details?: unknown } })
      ?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'ERROR',
      error?.message ?? `Request failed with status ${response.status}`,
      error?.details
    );
  }
  return payload as T;
}

export { buildInit };
export type { RequestOptions };