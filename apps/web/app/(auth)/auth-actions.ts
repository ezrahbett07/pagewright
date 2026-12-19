'use server';

import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { api, apiRequest } from '@/lib/api/server';

async function persistSessionCookies(response: Response) {
  const setCookies = response.headers.getSetCookie?.() ?? [];
  if (setCookies.length === 0) return;
  const store = await cookies();
  for (const raw of setCookies) {
    const [pair, ...attributes] = raw.split('; ');
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    const name = pair.slice(0, eq);
    const value = pair.slice(eq + 1);
    const options: Record<string, unknown> = {};
    for (const attribute of attributes) {
      const [key, ...rest] = attribute.split('=');
      const lower = key.toLowerCase();
      const raw2 = rest.join('=');
      if (lower === 'path') options.path = raw2;
      else if (lower === 'max-age') options.maxAge = Number(raw2);
      else if (lower === 'expires') options.expires = new Date(raw2);
      else if (lower === 'httponly') options.httpOnly = true;
      else if (lower === 'samesite') options.sameSite = raw2.toLowerCase() as 'lax' | 'strict' | 'none';
      else if (lower === 'secure') options.secure = true;
    }
    void store.set(name, decodeURIComponent(value), options);
  }
}

async function clearSessionCookie() {
  const store = await cookies();
  void store.set('pagewright_session', '', { path: '/', maxAge: 0 });
}

export async function login(formData: FormData): Promise<void> {
  const email = String(formData.get('email') ?? '');
  const password = String(formData.get('password') ?? '');
  const callbackUrl = String(formData.get('callbackUrl') ?? '');

  const response = await apiRequest('/auth/login', {
    method: 'POST',
    body: { email, password },
  });

  if (!response.ok) {
    redirect(`/login?error=invalid${callbackUrl ? `&callbackUrl=${encodeURIComponent(callbackUrl)}` : ''}`);
  }

  await persistSessionCookies(response);
  redirect(callbackUrl || '/dashboard');
}

export async function register(formData: FormData): Promise<void> {
  const email = String(formData.get('email') ?? '');
  const password = String(formData.get('password') ?? '');
  const name = String(formData.get('name') ?? '') || undefined;

  const registered = await api.register({ email, password, name }).then(
    () => true,
    () => false
  );
  if (!registered) {
    redirect('/register?error=failed');
  }

  const response = await apiRequest('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  if (!response.ok) {
    redirect('/login');
  }

  await persistSessionCookies(response);
  redirect('/dashboard');
}

export async function logout(): Promise<void> {
  await api.logout().catch(() => null);
  await clearSessionCookie();
  redirect('/login');
}