// Server-side API client (server components / server actions).
// Forwards the browser's session cookie and exposes the raw Response from
// login so callers can persist Set-Cookie on the user's browser.

import { cookies } from 'next/headers';
import {
  unwrap,
  buildInit,
  type RequestOptions,
  type ApiUser,
  type MediaItem,
  type SiteSummary,
  type SiteDetail,
  type PageSummary,
  type PageDocumentInput,
} from './shared';

export interface ConversationSummary {
  id: string;
  title: string;
  siteId: string | null;
  updatedAt: string;
  _count: { messages: number };
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolCalls: unknown;
  createdAt: string;
}

export interface ConversationDetail {
  id: string;
  title: string;
  siteId: string | null;
  createdAt: string;
  messages: ConversationMessage[];
}

const API_URL = process.env.API_URL ?? 'http://localhost:4100';
const API_BASE = `${API_URL}/api/v1`;

/** Raw fetch that forwards cookies — used for auth flows. */
export async function apiRequest(path: string, options: RequestOptions = {}): Promise<Response> {
  const store = await cookies();
  const cookie = store.toString();
  return fetch(`${API_BASE}${path}`, {
    ...buildInit(options, 'omit'),
    headers: {
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    cache: 'no-store',
  });
}

/** JSON-unwrapping server fetch. */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return unwrap<T>(await apiRequest(path, options));
}

export const api = {
  // Auth
  register: (input: { email: string; name?: string; password: string }) =>
    apiFetch<{ user: ApiUser }>('/auth/register', { method: 'POST', body: input }),
  me: () => apiFetch<{ user: ApiUser | null }>('/auth/me'),
  logout: () => apiFetch<{ success: boolean }>('/auth/logout', { method: 'POST' }),

  // Sites
  listSites: () => apiFetch<{ sites: SiteSummary[] }>('/sites'),
  createSite: (input: { name: string; slug?: string; description?: string }) =>
    apiFetch<{ site: { id: string; name: string; slug: string; description: string | null } }>(
      '/sites',
      { method: 'POST', body: input }
    ),
  getSite: (siteId: string) => apiFetch<{ site: SiteDetail }>(`/sites/${siteId}`),
  updateSite: (siteId: string, input: Partial<SiteDetail>) =>
    apiFetch<{ site: SiteDetail }>(`/sites/${siteId}`, { method: 'PATCH', body: input }),
  deleteSite: (siteId: string) =>
    apiFetch<{ success: boolean }>(`/sites/${siteId}`, { method: 'DELETE' }),

  // Pages
  listPages: (siteId: string) => apiFetch<{ pages: PageSummary[] }>(`/sites/${siteId}/pages`),
  createPage: (siteId: string, input: { title: string }) =>
    apiFetch<{ page: PageSummary }>(`/sites/${siteId}/pages`, { method: 'POST', body: input }),
  deletePage: (siteId: string, pageId: string) =>
    apiFetch<{ success: boolean }>(`/sites/${siteId}/pages/${pageId}`, { method: 'DELETE' }),
  setHomePage: (siteId: string, pageId: string) =>
    apiFetch<{ success: boolean }>(`/sites/${siteId}/pages/${pageId}/home`, { method: 'POST' }),
  setPageStatus: (siteId: string, pageId: string, status: PageSummary['status']) =>
    apiFetch<{ page: PageSummary }>(`/sites/${siteId}/pages/${pageId}/status`, {
      method: 'POST',
      body: { status },
    }),

  // Documents (server-side load for the builder page)
  loadDocument: (pageId: string) =>
    apiFetch<{ document: PageDocumentInput }>(`/documents/${pageId}`),

  // Assistant (conversation CRUD; the message stream runs client-side)
  listConversations: () =>
    apiFetch<{ conversations: ConversationSummary[] }>('/chat/conversations'),
  createConversation: (siteId?: string) =>
    apiFetch<{ conversation: { id: string; title: string; siteId: string | null } }>(
      '/chat/conversations',
      { method: 'POST', body: siteId ? { siteId } : {} }
    ),
  getConversation: (conversationId: string) =>
    apiFetch<{ conversation: ConversationDetail }>(
      `/chat/conversations/${conversationId}`
    ),
  deleteConversation: (conversationId: string) =>
    apiFetch<{ success: boolean }>(
      `/chat/conversations/${conversationId}`,
      { method: 'DELETE' }
    ),
  loadPublicDocument: (siteSlug: string, pageSlug: string) =>
    apiFetch<{ document: PageDocumentInput }>(
      `/public/documents/${siteSlug}/${pageSlug}`
    ),
  loadHomePageSlug: (siteSlug: string) =>
    apiFetch<{ slug: string }>(`/public/sites/${siteSlug}/home`),
};

export { unwrap, API_BASE };
export type { ApiUser, SiteSummary, SiteDetail, PageSummary, MediaItem };