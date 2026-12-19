import { api, type ApiUser } from '@/lib/api/server';

/** Returns the signed-in user, or null. Uses the forwarded session cookie. */
export async function getCurrentUser(): Promise<ApiUser | null> {
  try {
    const { user } = await api.me();
    return user ?? null;
  } catch {
    return null;
  }
}

export async function requireUserId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) throw new Error('UNAUTHORIZED');
  return user.id;
}