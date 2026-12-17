import { getCloudflareContext } from '@opennextjs/cloudflare';

/**
 * Minimal structural typings for the Cloudflare bindings this app uses.
 * They intentionally describe only the API surface we call, so the project
 * type-checks without pulling the full `@cloudflare/workers-types` globals
 * (which conflict with the DOM lib used by the client components).
 */
export interface D1Query {
  bind(...values: unknown[]): D1Query;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

export interface D1Database {
  prepare(sql: string): D1Query;
  batch<T = Record<string, unknown>>(statements: D1Query[]): Promise<{ results: T[] }[]>;
}

export interface R2PutOptions {
  httpMetadata?: { contentType?: string };
}

export interface R2Bucket {
  put(key: string, value: ArrayBuffer | ArrayBufferView | Blob | string | ReadableStream, options?: R2PutOptions): Promise<unknown>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  delete(key: string): Promise<void>;
}

/**
 * Runtime bindings and secrets. `DB` and `BUCKET` are declared in
 * `wrangler.jsonc`; the rest are set as Workers secrets in production and in
 * `.dev.vars` during local development.
 */
export interface AppEnv {
  DB: D1Database;
  BUCKET: R2Bucket;
  ADMIN_PASSWORD: string;
  AUTH_SECRET: string;
  R2_PUBLIC_URL: string;
  YALIDINE_API_ID: string;
  YALIDINE_API_TOKEN: string;
}

/**
 * Returns the Cloudflare environment (bindings + secrets) of the current
 * request. Must be called inside the request scope (route handler, server
 * component, proxy, server action) — never at module top level.
 */
export async function getEnv(): Promise<AppEnv> {
  const context = await getCloudflareContext({ async: true });
  return context.env as unknown as AppEnv;
}

/** Returns the D1 database bound as `env.DB`. */
export async function getDb(): Promise<D1Database> {
  return (await getEnv()).DB;
}

/** Runs a parameterized SELECT and returns every row. */
export async function dbAll<T = Record<string, unknown>>(db: D1Database, sql: string, ...params: unknown[]): Promise<T[]> {
  const { results } = await db.prepare(sql).bind(...params).all<T>();
  return results ?? [];
}

/** Runs a parameterized SELECT and returns the first row (or null). */
export async function dbFirst<T = Record<string, unknown>>(db: D1Database, sql: string, ...params: unknown[]): Promise<T | null> {
  return (await db.prepare(sql).bind(...params).first<T>()) ?? null;
}

/** Runs a parameterized INSERT/UPDATE/DELETE statement. */
export async function dbRun(db: D1Database, sql: string, ...params: unknown[]): Promise<void> {
  await db.prepare(sql).bind(...params).run();
}

/** Runs a statement and returns the number of rows actually changed. */
export async function dbRunCount(db: D1Database, sql: string, ...params: unknown[]): Promise<number> {
  const result = await db.prepare(sql).bind(...params).run();
  return result.meta?.changes ?? 0;
}

/**
 * Parses a JSON column, returning `fallback` when the value is NULL or not
 * valid JSON of the expected kind. D1 (SQLite) stores arrays and objects as
 * TEXT, so every array column round-trips through JSON.stringify/JSON.parse.
 */
export function parseJson<T>(value: unknown, fallback: T): T {
  if (value == null || value === '') return fallback;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
