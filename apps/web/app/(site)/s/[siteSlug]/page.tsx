import { redirect, notFound } from 'next/navigation';
import { api } from '@/lib/api/server';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ siteSlug: string }> };

export default async function SiteHomePage({ params }: Params) {
  const { siteSlug } = await params;

  // NOTE: redirect() throws a NEXT_REDIRECT sentinel, so it must NOT sit inside
  // a try/catch — the catch would swallow it and fall through to notFound().
  let slug: string;
  try {
    ({ slug } = await api.loadHomePageSlug(siteSlug));
  } catch {
    notFound();
  }

  redirect(`/s/${siteSlug}/${slug}`);
}