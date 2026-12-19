import { notFound } from 'next/navigation';
import { requireUserId } from '@/lib/auth/session';
import { api } from '@/lib/api/server';
import { deleteSite, updateSite } from '../../../sites/sites-actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default async function SiteSettingsPage({
  params,
}: {
  params: Promise<{ siteId: string }>;
}) {
  await requireUserId();
  const { siteId } = await params;

  let site;
  try {
    ({ site } = await api.getSite(siteId));
  } catch {
    notFound();
  }

  return (
    <div className="mx-auto max-w-lg space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">{site.name}</h1>
        <p className="text-sm text-gray-500">/{site.slug}</p>
      </div>

      <form action={updateSite} className="space-y-4">
        <input type="hidden" name="siteId" value={site.id} />
        <div className="space-y-1">
          <label htmlFor="name" className="text-sm font-medium">
            Site name
          </label>
          <Input id="name" name="name" required maxLength={80} defaultValue={site.name} />
        </div>
        <div className="space-y-1">
          <label htmlFor="description" className="text-sm font-medium">
            Description
          </label>
          <Input
            id="description"
            name="description"
            maxLength={280}
            defaultValue={site.description ?? ''}
          />
        </div>
        <Button type="submit">Save changes</Button>
      </form>

      <div className="rounded-lg border border-red-200 p-4">
        <h2 className="text-sm font-semibold text-red-700">Danger zone</h2>
        <p className="mb-3 text-sm text-gray-500">
          Deleting a site removes all of its pages, sections, and blocks permanently.
        </p>
        <form action={deleteSite}>
          <input type="hidden" name="siteId" value={site.id} />
          <Button variant="destructive" type="submit">
            Delete site
          </Button>
        </form>
      </div>
    </div>
  );
}