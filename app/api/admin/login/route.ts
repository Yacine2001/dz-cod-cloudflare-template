import { NextResponse } from 'next/server';
import { getEnv } from '@/lib/cloudflare';
import {
  createAdminSessionToken,
  sessionCookieOptions,
  SESSION_COOKIE,
  timingSafeEqual,
} from '@/lib/admin/session';

/**
 * POST /api/admin/login — body `{ password }`.
 * Verifies the password against `env.ADMIN_PASSWORD` with a constant-time
 * comparison and issues the signed `admin_session` HttpOnly cookie.
 */
export async function POST(request: Request) {
  let ADMIN_PASSWORD: string | undefined;
  let AUTH_SECRET: string | undefined;
  try {
    ({ ADMIN_PASSWORD, AUTH_SECRET } = await getEnv());
  } catch {
    // Context unavailable (misconfigured runtime) — treated as not configured.
  }
  if (!ADMIN_PASSWORD || !AUTH_SECRET) {
    return NextResponse.json(
      { error: 'Authentification non configurée : définissez ADMIN_PASSWORD et AUTH_SECRET.' },
      { status: 503 },
    );
  }

  let body: { password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Un corps JSON { password } est requis.' }, { status: 400 });
  }
  const password = typeof body.password === 'string' ? body.password : '';
  if (!password) {
    return NextResponse.json({ error: 'Le mot de passe est requis.' }, { status: 400 });
  }
  if (!timingSafeEqual(password, ADMIN_PASSWORD)) {
    return NextResponse.json({ error: 'Mot de passe incorrect.' }, { status: 401 });
  }

  let token: string;
  try {
    token = await createAdminSessionToken();
  } catch {
    return NextResponse.json(
      { error: 'Authentification non configurée : définissez AUTH_SECRET.' },
      { status: 503 },
    );
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions);
  return response;
}
