'use server';

import { revalidatePath } from 'next/cache';
import { api } from '@/lib/api/server';

export async function createPage(formData: FormData): Promise<void> {
  const siteId = String(formData.get('siteId') ?? '');
  const title = String(formData.get('title') ?? '').trim();
  await api.createPage(siteId, { title });
  revalidatePath(`/dashboard/sites/${siteId}/pages`);
}

export async function deletePage(formData: FormData): Promise<void> {
  const siteId = String(formData.get('siteId') ?? '');
  const pageId = String(formData.get('pageId') ?? '');
  await api.deletePage(siteId, pageId);
  revalidatePath(`/dashboard/sites/${siteId}/pages`);
}

export async function setHomePage(formData: FormData): Promise<void> {
  const siteId = String(formData.get('siteId') ?? '');
  const pageId = String(formData.get('pageId') ?? '');
  await api.setHomePage(siteId, pageId);
  revalidatePath(`/dashboard/sites/${siteId}/pages`);
}

export async function togglePublish(formData: FormData): Promise<void> {
  const siteId = String(formData.get('siteId') ?? '');
  const pageId = String(formData.get('pageId') ?? '');
  const current = String(formData.get('currentStatus') ?? 'DRAFT');
  await api.setPageStatus(siteId, pageId, current === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED');
  revalidatePath(`/dashboard/sites/${siteId}/pages`);
}