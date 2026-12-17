import { getEnv } from './cloudflare';

/**
 * Shared helpers for the Yalidine courier API (`https://api.yalidine.app/v1`).
 * Authentication uses the `YALIDINE_API_ID` / `YALIDINE_API_TOKEN` runtime
 * secrets through the `X-API-ID` / `X-API-TOKEN` headers. All array payloads
 * coming from or going to D1 round-trip through JSON.stringify/JSON.parse.
 */

export const YALIDINE_BASE_URL = 'https://api.yalidine.app/v1';

export type YalidineCredentials = { apiId: string; apiToken: string };

export async function getYalidineCredentials(): Promise<YalidineCredentials | null> {
  let env;
  try {
    env = await getEnv();
  } catch {
    return null;
  }
  if (!env.YALIDINE_API_ID || !env.YALIDINE_API_TOKEN) return null;
  return { apiId: env.YALIDINE_API_ID, apiToken: env.YALIDINE_API_TOKEN };
}

/** Calls a Yalidine endpoint and parses its JSON body. */
export async function yalidineFetch<T>(credentials: YalidineCredentials, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${YALIDINE_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-API-ID': credentials.apiId,
      'X-API-TOKEN': credentials.apiToken,
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
  });
  const raw = await response.text();
  let body: unknown = raw;
  try {
    body = raw ? JSON.parse(raw) : null;
  } catch {
    /* plain-text upstream body */
  }
  if (!response.ok) {
    const detail = typeof body === 'string' ? body : JSON.stringify(body);
    throw new Error(`Yalidine ${path} a répondu ${response.status}: ${detail?.slice(0, 300) ?? ''}`);
  }
  return body as T;
}

/** Yalidine responses may be a bare array or a `{ data: [...] }` envelope. */
export function unwrapRows(body: unknown): Record<string, unknown>[] {
  if (Array.isArray(body)) return body.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object');
  if (body && typeof body === 'object' && Array.isArray((body as { data?: unknown }).data)) {
    return ((body as { data: unknown[] }).data).filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object');
  }
  return [];
}

export function numberField(row: Record<string, unknown>, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = row[key];
    if (value == null || value === '') continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function stringField(row: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}
