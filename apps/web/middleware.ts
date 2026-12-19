import { NextResponse, type NextRequest } from 'next/server';

// Middleware gate: every /dashboard request is validated against the API's
// /auth/me using the forwarded session cookie.
const API_ME = `${process.env.API_URL ?? 'http://localhost:4100'}/api/v1/auth/me`;

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const cookie = request.cookies.toString();

  const response = await fetch(API_ME, {
    headers: cookie ? { Cookie: cookie } : undefined,
    cache: 'no-store',
  }).catch(() => null);

  const isLoggedIn = response?.ok ?? false;

  if (isLoggedIn && pathname === '/login') {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  if (!isLoggedIn && pathname.startsWith('/dashboard')) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/login'],
};