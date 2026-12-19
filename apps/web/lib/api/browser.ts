// Browser-side API client (client components). Uses same-site cookies with
// credentials: 'include' — the session cookie is host-only so it travels to
// the API on any localhost port.

import {
  unwrap,
  buildInit,
  type RequestOptions,
  type MediaItem,
  type PageDocumentInput,
} from './shared';

export type { MediaItem };

const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4100';
const PUBLIC_API_BASE = `${PUBLIC_API_URL}/api/v1`;

async function browserFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetch(`${PUBLIC_API_BASE}${path}`, {
    ...buildInit(options, 'include'),
    cache: 'no-store',
  });
  return unwrap<T>(response);
}

export const apiBrowser = {
  saveDocument: (pageId: string, document: PageDocumentInput) =>
    browserFetch<{ savedAt: string }>(`/documents/${pageId}`, {
      method: 'PUT',
      body: { document },
    }),

  listMedia: (siteId: string) => browserFetch<{ media: MediaItem[] }>(`/sites/${siteId}/media`),

  uploadMedia: (siteId: string, file: File) => {
    const form = new FormData();
    form.set('file', file);
    return browserFetch<{ media: MediaItem }>(`/sites/${siteId}/media`, {
      method: 'POST',
      formData: form,
    });
  },
};

/** Media URLs are absolute (served by the API). */
export function mediaUrl(url: string): string {
  if (!url) return url;
  if (/^https?:\/\//.test(url)) return url;
  return `${PUBLIC_API_URL}${url}`;
}

export { PUBLIC_API_URL, PUBLIC_API_BASE };