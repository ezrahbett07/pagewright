import { notFound } from 'next/navigation';
import { requireUserId } from '@/lib/auth/session';
import { api } from '@/lib/api/server';
import { createPage, deletePage, setHomePage, togglePublish } from './actions';
import { Button } from '@/components/ui/button';

export default async function PagesPage({
  params,
}: {
  params: Promise<{ siteId: string }>;
}) {
  await requireUserId();
  const { siteId } = await params;

  let site;
  let pages;
  try {
    const [siteResult, pagesResult] = await Promise.all([
      api.getSite(siteId),
      api.listPages(siteId),
    ]);
    site = siteResult.site;
    pages = pagesResult.pages;
  } catch {
    notFound();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Pages — {site.name}</h1>
          <p className="text-sm text-gray-500">
            Public at <code className="rounded bg-gray-100 px-1">/s/{site.slug}/…</code> once
            published.
          </p>
        </div>
        <form action={createPage} className="flex gap-2">
          <input type="hidden" name="siteId" value={site.id} />
          <input
            name="title"
            required
            placeholder="New page title"
            className="h-9 rounded-md border border-gray-300 px-3 text-sm"
          />
          <Button type="submit">Add page</Button>
        </form>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-2">Title</th>
              <th className="px-4 py-2">Slug</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Updated</th>
              <th className="px-4 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {pages.map((page) => (
              <tr key={page.id} className="border-b border-gray-100 last:border-0">
                <td className="px-4 py-2 font-medium">
                  {page.title}
                  {page.isHome ? (
                    <span className="ml-2 rounded bg-blue-100 px-1.5 text-xs text-blue-700">
                      home
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-2 text-gray-500">{page.slug}</td>
                <td className="px-4 py-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs ${
                      page.status === 'PUBLISHED'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {page.status.toLowerCase()}
                  </span>
                </td>
                <td className="px-4 py-2 text-gray-500">
                  {new Date(page.updatedAt).toISOString().slice(0, 10)}
                </td>
                <td className="px-4 py-2">
                  <div className="flex justify-end gap-2">
                    <Button asChild size="sm" variant="outline">
                      <a href={`/dashboard/sites/${site.id}/pages/${page.id}/builder`}>Edit</a>
                    </Button>
                    <form action={togglePublish}>
                      <input type="hidden" name="siteId" value={site.id} />
                      <input type="hidden" name="pageId" value={page.id} />
                      <input type="hidden" name="currentStatus" value={page.status} />
                      <Button size="sm" variant="ghost" type="submit">
                        {page.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                      </Button>
                    </form>
                    {!page.isHome ? (
                      <form action={setHomePage}>
                        <input type="hidden" name="siteId" value={site.id} />
                        <input type="hidden" name="pageId" value={page.id} />
                        <Button size="sm" variant="ghost" type="submit">
                          Set home
                        </Button>
                      </form>
                    ) : null}
                    <form action={deletePage}>
                      <input type="hidden" name="siteId" value={site.id} />
                      <input type="hidden" name="pageId" value={page.id} />
                      <Button size="sm" variant="ghost" type="submit" className="text-red-600">
                        Delete
                      </Button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
            {pages.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  No pages yet — add one above.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <p className="text-sm text-gray-500">
        Manage site details in{' '}
        <a href={`/dashboard/sites/${site.id}/settings`} className="text-blue-600 hover:underline">
          site settings
        </a>
        .
      </p>
    </div>
  );
}