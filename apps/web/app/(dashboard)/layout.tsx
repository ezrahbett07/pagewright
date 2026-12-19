import Link from 'next/link';
import { LayoutDashboard, Plus, LogOut, Sparkles } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth/session';
import { logout } from '@/app/(auth)/auth-actions';
import { Button } from '@/components/ui/button';

// Everything under the dashboard shell is per-user and reads the API at
// request time, so it must never be statically prerendered at build time.
export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside className="flex w-60 flex-col border-r border-gray-200 bg-white p-4">
        <div className="mb-6 px-2 text-lg font-bold">
          <Link href="/dashboard">Pagewright</Link>
        </div>
        <nav className="flex flex-1 flex-col gap-1 text-sm">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-gray-100"
          >
            <LayoutDashboard className="h-4 w-4" />
            Sites
          </Link>
          <Link
            href="/dashboard/sites/new"
            className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-gray-100"
          >
            <Plus className="h-4 w-4" />
            New site
          </Link>
          <Link
            href="/dashboard/assistant"
            className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-gray-100"
          >
            <Sparkles className="h-4 w-4" />
            Assistant
          </Link>
        </nav>
        <div className="border-t border-gray-200 pt-4 text-xs text-gray-500">
          <div className="mb-2 truncate">{user?.email}</div>
          <form
            action={async () => {
              'use server';
              await logout();
            }}
          >
            <Button variant="ghost" size="sm" type="submit" className="gap-2 text-gray-600">
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </form>
        </div>
      </aside>
      <main className="flex-1 overflow-auto">
        <div className="mx-auto max-w-5xl p-8">{children}</div>
      </main>
    </div>
  );
}