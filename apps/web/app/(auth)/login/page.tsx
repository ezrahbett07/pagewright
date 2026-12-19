import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { login } from '../auth-actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

function LoginForm({
  callbackUrl,
  error,
}: {
  callbackUrl?: string;
  error?: string;
}) {
  return (
    <form action={login} className="space-y-4">
      {error ? (
        <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-700">
          Invalid email or password. Please try again.
        </p>
      ) : null}
      <input type="hidden" name="callbackUrl" value={callbackUrl ?? ''} />
      <div className="space-y-1">
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <Input id="email" name="email" type="email" required autoComplete="email" />
      </div>
      <div className="space-y-1">
        <label htmlFor="password" className="text-sm font-medium">
          Password
        </label>
        <Input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
        />
      </div>
      <Button type="submit" className="w-full">
        Sign in
      </Button>
      <p className="text-center text-sm text-gray-500">
        No account?{' '}
        <Link href="/register" className="text-blue-600 hover:underline">
          Create one
        </Link>
      </p>
    </form>
  );
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const session = await getCurrentUser();
  if (session) redirect('/dashboard');

  const { callbackUrl, error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center p-8">
      <h1 className="mb-1 text-2xl font-semibold">Pagewright</h1>
      <p className="mb-6 text-sm text-gray-500">Sign in to your workspace.</p>
      <Suspense fallback={null}>
        <LoginForm callbackUrl={callbackUrl} error={error} />
      </Suspense>
    </main>
  );
}