import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbAll, dbFirst, dbRun, getDb, type D1Database } from '@/lib/cloudflare';
import { getYalidineCredentials, YALIDINE_BASE_URL, type YalidineCredentials } from '@/lib/yalidine';

/**
 * POST /api/yalidine/sync — full Yalidine synchronization against
 * `https://api.yalidine.app/v1`, protected by the `admin_session` cookie.
 *
 * `?step=fees&start=1&end=20` (also 21–40, 41–58): loops `toWilayaId` from
 * `start` to `end`, one `GET /v1/fees/?from_wilaya_id=..&to_wilaya_id=..` call
 * per wilaya, respecting the `second-quota-left` / `minute-quota-left` rate
 * limit headers and upserting `home_price_dzd`, `desk_price_dzd`,
 * `is_active = 1` and the JSON `communes` column into `shipping_rates`.
 *
 * `?step=centers`: paginates `GET /v1/centers/` (via `has_more`/`next_page`),
 * groups Stop Desk centers per wilaya into the JSON `stopdesks` column, and
 * updates `courier_settings.last_synced_at` (`id = 1`).
 */

type FeeRecord = Record<string, any>;

const CREDENTIALS_ERROR = 'Yalidine non configuré : définissez YALIDINE_API_ID et YALIDINE_API_TOKEN.';
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function toNumber(value: unknown): number | null {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function firstPositive(...values: unknown[]): number | null {
  for (const value of values) {
    const parsed = toNumber(value);
    if (parsed != null && parsed > 0) return parsed;
  }
  return null;
}

/** Most frequent positive value (modal fee across communes). */
function modePositive(values: unknown[]): number | null {
  const counts = new Map<number, number>();
  for (const value of values) {
    const parsed = toNumber(value);
    if (parsed != null && parsed > 0) counts.set(parsed, (counts.get(parsed) ?? 0) + 1);
  }
  let best: number | null = null;
  let bestCount = 0;
  counts.forEach((count, value) => {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  });
  return best;
}

/** `per_commune` may be an array or an object keyed by commune id. */
function normalizePerCommune(raw: unknown): FeeRecord[] {
  if (Array.isArray(raw)) return raw.filter((row): row is FeeRecord => Boolean(row) && typeof row === 'object');
  if (raw && typeof raw === 'object') {
    return Object.keys(raw as Record<string, unknown>).map((key) => ({
      __key: key,
      ...((raw as Record<string, unknown>)[key] as object),
    }));
  }
  return [];
}

/** Unwraps the fees response envelope (bare object, array or `{ data }`). */
function pickFeeRecord(body: unknown): FeeRecord {
  if (Array.isArray(body)) return (body.find((row) => Boolean(row) && typeof row === 'object') as FeeRecord) ?? {};
  if (body && typeof body === 'object') {
    const data = (body as FeeRecord).data;
    if (Array.isArray(data)) return (data.find((row) => Boolean(row) && typeof row === 'object') as FeeRecord) ?? {};
    if (data && typeof data === 'object') return data as FeeRecord;
    return body as FeeRecord;
  }
  return {};
}

async function yalidineGet(credentials: YalidineCredentials, path: string): Promise<{ response: Response; body: unknown }> {
  const response = await fetch(`${YALIDINE_BASE_URL}${path}`, {
    headers: {
      'X-API-ID': credentials.apiId,
      'X-API-TOKEN': credentials.apiToken,
      Accept: 'application/json',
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
  return { response, body };
}

/** HTTP 429 or a drained minute quota → the caller must pause and resume. */
function isRateLimited(response: Response): boolean {
  return response.status === 429 || response.headers.get('minute-quota-left') === '0';
}

function rateLimitWaitMs(response: Response): number {
  const secondQuota = response.headers.get('second-quota-left');
  return secondQuota !== null && Number(secondQuota) <= 1 ? 1100 : 250;
}

async function syncFeesStep(
  db: D1Database,
  credentials: YalidineCredentials,
  senderWilayaId: number,
  start: number,
  end: number,
): Promise<NextResponse> {
  const existingRows = await dbAll<{ wilaya_code: number; home_price_dzd: number; desk_price_dzd: number }>(
    db,
    'SELECT wilaya_code, home_price_dzd, desk_price_dzd FROM shipping_rates',
  );
  const existingByCode = new Map(existingRows.map((row) => [Number(row.wilaya_code), row]));
  let updatedCount = 0;

  for (let toWilayaId = start; toWilayaId <= end; toWilayaId++) {
    const { response, body } = await yalidineGet(
      credentials,
      `/fees/?from_wilaya_id=${senderWilayaId}&to_wilaya_id=${toWilayaId}`,
    );

    if (response.status === 429) {
      return NextResponse.json({ ok: false, rate_limited: true, failed_wilaya: toWilayaId, updated_count: updatedCount });
    }
    if (!response.ok) {
      const detail = typeof body === 'string' ? body : JSON.stringify(body);
      return NextResponse.json(
        { ok: false, error: `Yalidine /v1/fees/ (${toWilayaId}) a répondu ${response.status}: ${String(detail ?? '').slice(0, 300)}`, failed_wilaya: toWilayaId, updated_count: updatedCount },
        { status: 502 },
      );
    }

    // Normalize per_commune (array or object) into the commune list.
    const record = pickFeeRecord(body);
    const communeRows = normalizePerCommune(record.per_commune);
    const communes = communeRows.map((row) => ({
      id: row.commune_id ?? row.id ?? row.__key ?? null,
      name: String(row.commune_name ?? row.name ?? ''),
      home_fee: firstPositive(row.home_fee, row.express_home) ?? 0,
      desk_fee: firstPositive(row.desk_fee, row.express_desk) ?? 0,
    }));

    // Primary positive wilaya rates: express_* / *_fee, else mode across communes.
    const homeRate = firstPositive(record.express_home, record.home_fee) ?? modePositive(communes.map((c) => c.home_fee));
    const deskRate = firstPositive(record.express_desk, record.desk_fee) ?? modePositive(communes.map((c) => c.desk_fee));

    // Never overwrite existing prices with hardcoded fallbacks: only write
    // rates the API actually reported, and skip wilayas without any positive rate.
    if (homeRate == null && deskRate == null) {
      if (response.headers.get('minute-quota-left') === '0') {
        return NextResponse.json({ ok: false, rate_limited: true, failed_wilaya: toWilayaId, updated_count: updatedCount });
      }
      await sleep(rateLimitWaitMs(response));
      continue;
    }
    const existing = existingByCode.get(toWilayaId);
    await dbRun(
      db,
      `UPDATE shipping_rates
       SET home_price_dzd = ?, desk_price_dzd = ?, is_active = 1, communes = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
       WHERE wilaya_code = ?`,
      homeRate ?? existing?.home_price_dzd ?? 0,
      deskRate ?? existing?.desk_price_dzd ?? 0,
      JSON.stringify(communes),
      toWilayaId,
    );
    updatedCount++;

    if (isRateLimited(response)) {
      return NextResponse.json({ ok: false, rate_limited: true, failed_wilaya: toWilayaId, updated_count: updatedCount });
    }
    await sleep(rateLimitWaitMs(response));
  }

  return NextResponse.json({ ok: true, step: 'fees', start, end, updated_count: updatedCount });
}

async function syncCentersStep(db: D1Database, credentials: YalidineCredentials): Promise<NextResponse> {
  const centerRows: Record<string, any>[] = [];
  let path = '/centers/';
  for (let page = 1; page <= 20; page++) {
    const { response, body } = await yalidineGet(credentials, path);
    if (response.status === 429) {
      return NextResponse.json({ ok: false, rate_limited: true, failed_wilaya: null, updated_count: centerRows.length });
    }
    if (!response.ok) {
      const detail = typeof body === 'string' ? body : JSON.stringify(body);
      return NextResponse.json(
        { ok: false, error: `Yalidine /v1/centers/ a répondu ${response.status}: ${String(detail ?? '').slice(0, 300)}`, failed_wilaya: null, updated_count: centerRows.length },
        { status: 502 },
      );
    }
    const rows = Array.isArray(body)
      ? body
      : Array.isArray((body as FeeRecord)?.data)
        ? ((body as FeeRecord).data as unknown[])
        : [];
    for (const row of rows) {
      if (row && typeof row === 'object') centerRows.push(row as Record<string, any>);
    }

    // Paginate via has_more / next_page when present.
    const envelope = (body && typeof body === 'object' && !Array.isArray(body)) ? (body as FeeRecord) : {};
    const hasMore = envelope.has_more === true || envelope.hasMore === true;
    const nextPage = envelope.next_page ?? envelope.nextPage ?? null;
    if (hasMore === false) break;
    if (!hasMore && nextPage == null) break;
    path = `/centers/?page=${Number(nextPage) || page + 1}`;
    if (isRateLimited(response)) {
      return NextResponse.json({ ok: false, rate_limited: true, failed_wilaya: null, updated_count: centerRows.length });
    }
    await sleep(rateLimitWaitMs(response));
  }

  // Group Stop Desk centers per wilaya and save them as JSON stopdesks.
  const byWilaya = new Map<number, { id: unknown; name: string; address: string; commune_id: unknown; commune_name: string }[]>();
  for (const row of centerRows) {
    const wilayaId = toNumber(row.wilaya_id ?? row.wilaya_code);
    if (wilayaId == null) continue;
    const list = byWilaya.get(wilayaId) ?? [];
    list.push({
      id: row.center_id ?? row.id ?? null,
      name: String(row.name ?? row.center_name ?? ''),
      address: String(row.address ?? ''),
      commune_id: row.commune_id ?? null,
      commune_name: String(row.commune_name ?? row.commune ?? ''),
    });
    byWilaya.set(wilayaId, list);
  }

  let updatedCount = 0;
  const entries = Array.from(byWilaya.entries());
  for (const [wilayaId, stopdesks] of entries) {
    await dbRun(
      db,
      `UPDATE shipping_rates SET stopdesks = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE wilaya_code = ?`,
      JSON.stringify(stopdesks),
      wilayaId,
    );
    updatedCount++;
  }

  const lastSyncedAt = new Date().toISOString();
  await dbRun(
    db,
    `UPDATE courier_settings SET last_synced_at = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1`,
    lastSyncedAt,
  );

  return NextResponse.json({ ok: true, step: 'centers', centers_count: centerRows.length, updated_count: updatedCount, last_synced_at: lastSyncedAt });
}

export async function POST(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;

  const credentials = await getYalidineCredentials();
  if (!credentials) return NextResponse.json({ error: CREDENTIALS_ERROR }, { status: 503 });

  const { searchParams } = new URL(request.url);
  const step = searchParams.get('step');
  if (step !== 'fees' && step !== 'centers') {
    return NextResponse.json({ error: 'step doit être fees ou centers.' }, { status: 400 });
  }

  try {
    const db = await getDb();
    const settings = await dbFirst<{ sender_wilaya_id: number }>(db, 'SELECT sender_wilaya_id FROM courier_settings WHERE id = 1');
    const senderWilayaId = Number(settings?.sender_wilaya_id);
    if (!Number.isInteger(senderWilayaId) || senderWilayaId < 1 || senderWilayaId > 58) {
      return NextResponse.json({ error: 'sender_wilaya_id non configuré dans courier_settings.' }, { status: 400 });
    }

    if (step === 'centers') {
      return await syncCentersStep(db, credentials);
    }

    const start = Number(searchParams.get('start') ?? 1);
    const end = Number(searchParams.get('end') ?? 58);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > 58 || start > end) {
      return NextResponse.json({ error: 'start/end invalides (1–58, start <= end).' }, { status: 400 });
    }
    return await syncFeesStep(db, credentials, senderWilayaId, start, end);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Yalidine sync failed.';
    return NextResponse.json({ ok: false, error: message, updated_count: 0 }, { status: 502 });
  }
}
