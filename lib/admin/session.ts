import { NextResponse } from 'next/server';
import { getEnv } from '@/lib/cloudflare';

/**
 * Signed HttpOnly cookie authentication for `/admin`.
 *
 * The `admin_session` cookie value is `${expiresAtMs}.${signature}` where the
 * signature is an HMAC-SHA256 (Web Crypto) of `admin_session.${expiresAtMs}`
 * keyed with the `AUTH_SECRET` runtime secret. Tokens expire after 7 days.
 */

export const SESSION_COOKIE = 'admin_session';
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_SECONDS * 1000;
const encoder = new TextEncoder();

/** Constant-time string comparison (no early return on first differing byte). */
export function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const length = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < length; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function hmacHex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return toHex(new Uint8Array(signature));
}

/** Issues a signed session token that expires in 7 days. */
export async function createAdminSessionToken(): Promise<string> {
  const { AUTH_SECRET } = await getEnv();
  if (!AUTH_SECRET) throw new Error('AUTH_SECRET is not configured.');
  const expiresAt = Date.now() + SESSION_MAX_AGE_MS;
  const signature = await hmacHex(AUTH_SECRET, `admin_session.${expiresAt}`);
  return `${expiresAt}.${signature}`;
}

/** Verifies the signature and expiry of an `admin_session` token. */
export async function verifyAdminSessionToken(token: string | undefined | null): Promise<boolean> {
  if (!token) return false;
  const separator = token.indexOf('.');
  if (separator <= 0) return false;
  const expiresAtRaw = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const expiresAt = Number(expiresAtRaw);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
  let AUTH_SECRET: string | undefined;
  try {
    ({ AUTH_SECRET } = await getEnv());
  } catch {
    return false;
  }
  if (!AUTH_SECRET || !signature) return false;
  const expected = await hmacHex(AUTH_SECRET, `admin_session.${expiresAtRaw}`);
  return timingSafeEqual(signature, expected);
}

/** Reads an `admin_session` token from any request's Cookie header. */
export function readSessionCookie(request: Request): string | undefined {
  const header = request.headers.get('cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === SESSION_COOKIE) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return undefined;
}

/**
 * Returns a 401 response when the request does not carry a valid admin
 * session, or `null` when it does. Every mutating `/api/admin/*` and
 * `/api/yalidine/*` route runs this check in addition to the proxy guard.
 */
export async function requireAdmin(request: Request): Promise<NextResponse | null> {
  const valid = await verifyAdminSessionToken(readSessionCookie(request));
  if (valid) return null;
  return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
}

/** Cookie attributes shared by the login and logout responses. */
export const sessionCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_MAX_AGE_SECONDS,
};
