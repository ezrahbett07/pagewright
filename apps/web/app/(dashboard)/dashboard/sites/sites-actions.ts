'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api } from '@/lib/api/server';

export async function createSite(formData: FormData): Promise<void> {
  const name = String(formData.get('name') ?? '').trim();
  const slug = String(formData.get('slug') ?? '').trim() || undefined;
  const description = String(formData.get('description') ?? '').trim() || undefined;

  await api.createSite({ name, slug, description });
  revalidatePath('/dashboard');
  redirect('/dashboard');
}

export async function updateSite(formData: FormData): Promise<void> {
  const siteId = String(formData.get('siteId') ?? '');
  const name = String(formData.get('name') ?? '').trim();
  const description = String(formData.get('description') ?? '').trim();

  await api.updateSite(siteId, { name, description: description || undefined });
  revalidatePath(`/dashboard/sites/${siteId}/settings`);
}

export async function deleteSite(formData: FormData): Promise<void> {
  const siteId = String(formData.get('siteId') ?? '');
  await api.deleteSite(siteId);
  revalidatePath('/dashboard');
  redirect('/dashboard');
}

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