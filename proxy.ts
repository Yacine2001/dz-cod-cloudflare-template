import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifyAdminSessionToken } from '@/lib/admin/session';

/**
 * Optimistic auth guard for the protected surfaces. Every /admin page (except
 * /admin/login) and every /api/admin/* / /api/yalidine/* route must carry a
 * valid signed `admin_session` cookie. The API routes re-verify the signature
 * server-side (defense in depth); this proxy handles the redirect/401 UX.
 */
const PUBLIC_PATHS = ['/admin/login', '/api/admin/login', '/api/admin/logout'];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isPublicPath(pathname)) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const valid = await verifyAdminSessionToken(token);
  if (!valid) {
    if (pathname.startsWith('/admin')) {
      const login = request.nextUrl.clone();
      login.pathname = '/admin/login';
      login.search = '';
      login.searchParams.set('next', pathname);
      return NextResponse.redirect(login);
    }
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*', '/api/yalidine/:path*'],
};
