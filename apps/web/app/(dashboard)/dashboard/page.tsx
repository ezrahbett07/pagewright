import Link from 'next/link';
import { Plus, Globe } from 'lucide-react';
import { requireUserId } from '@/lib/auth/session';
import { api } from '@/lib/api/server';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export default async function DashboardPage() {
  await requireUserId();
  const { sites } = await api.listSites();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Your sites</h1>
          <p className="text-sm text-gray-500">
            Create a site, then build its pages visually.
          </p>
        </div>
        <Button asChild className="gap-2">
          <Link href="/dashboard/sites/new" className="gap-2">
            <Plus className="h-4 w-4" />
            New site
          </Link>
        </Button>
      </div>

      {sites.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <Globe className="h-8 w-8 text-gray-400" />
            <p className="text-sm text-gray-500">No sites yet.</p>
            <Button asChild>
              <Link href="/dashboard/sites/new">Create your first site</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {sites.map((site) => (
            <Card key={site.id}>
              <CardHeader>
                <CardTitle>
                  <Link href={`/dashboard/sites/${site.id}/pages`} className="hover:underline">
                    {site.name}
                  </Link>
                </CardTitle>
                <CardDescription>
                  /{site.slug} · {site.pageCount} {site.pageCount === 1 ? 'page' : 'pages'}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between text-sm">
                <span className="text-gray-600">{site.description ?? 'No description'}</span>
                <Link
                  href={`/dashboard/sites/${site.id}/settings`}
                  className="text-blue-600 hover:underline"
                >
                  Settings
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}