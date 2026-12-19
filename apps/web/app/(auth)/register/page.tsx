import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/session';
import { register } from '../auth-actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center p-8">
      <RegisterForm searchParams={searchParams} />
    </main>
  );
}

async function RegisterForm({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await getCurrentUser();
  if (session) redirect('/dashboard');

  const { error } = await searchParams;

  return (
    <form action={register} className="space-y-4">
      <h1 className="text-2xl font-semibold">Pagewright</h1>
      <p className="text-sm text-gray-500">Create your workspace.</p>
      {error ? (
        <p role="alert" className="rounded-md bg-red-50 p-2 text-sm text-red-700">
          That email could not be registered. It may already be in use.
        </p>
      ) : null}
      <div className="space-y-1">
        <label htmlFor="name" className="text-sm font-medium">
          Name <span className="text-gray-400">(optional)</span>
        </label>
        <Input id="name" name="name" autoComplete="name" />
      </div>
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
          minLength={8}
          autoComplete="new-password"
        />
      </div>
      <Button type="submit" className="w-full">
        Create account
      </Button>
    </form>
  );
}