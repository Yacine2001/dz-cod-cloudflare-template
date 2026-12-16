import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbAll, dbFirst, dbRun, getDb, parseJson, type D1Database } from '@/lib/cloudflare';
import { mapRate, type RateRow } from '@/lib/db';
import {
  getYalidineCredentials,
  numberField,
  stringField,
  unwrapRows,
  yalidineFetch,
} from '@/lib/yalidine';

/** Chunked Yalidine fee/center sync: wilaya ranges are fetched `start`..`end`. */
const FIRST_WILAYA = 1;
const LAST_WILAYA = 58;
const WILAYA_CHUNK = 10;

type RateUpsert = {
  wilayaCode: number;
  nameFr: string;
  nameAr: string;
  home: number;
  desk: number;
  communes: string;
  stopdesks: string;
};

async function upsertRate(db: D1Database, rate: RateUpsert) {
  await db
    .prepare(
      `INSERT INTO shipping_rates (wilaya_code, wilaya_name_fr, wilaya_name_ar, home_price_dzd, desk_price_dzd, communes, stopdesks, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
       ON CONFLICT (wilaya_code) DO UPDATE SET
         wilaya_name_fr = excluded.wilaya_name_fr,
         wilaya_name_ar = excluded.wilaya_name_ar,
         home_price_dzd = excluded.home_price_dzd,
         desk_price_dzd = excluded.desk_price_dzd,
         communes = excluded.communes,
         stopdesks = excluded.stopdesks,
         updated_at = excluded.updated_at`,
    )
    .bind(rate.wilayaCode, rate.nameFr, rate.nameAr, rate.home, rate.desk, rate.communes, rate.stopdesks)
    .run();
}

/**
 * POST /api/yalidine/sync — refresh `shipping_rates` from the Yalidine API.
 *
 * Keeps the chunked Yalidine logic: `/v1/fees/` and `/v1/centers/` are called
 * with `start`..`end` wilaya ranges of `WILAYA_CHUNK` wilayas per request.
 * Fees land in `home_price_dzd`/`desk_price_dzd`, communes and stop desks are
 * stored as JSON arrays (`JSON.stringify`), and `courier_settings` records the
 * sync time. Existing manual `is_active` flags are preserved.
 */
export async function POST(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;

  const credentials = await getYalidineCredentials();
  if (!credentials) {
    return NextResponse.json(
      { error: 'Yalidine non configuré : définissez YALIDINE_API_ID et YALIDINE_API_TOKEN.' },
      { status: 503 },
    );
  }

  try {
    const db = await getDb();
    const existingRows = await dbAll<RateRow>(db, 'SELECT * FROM shipping_rates');
    const existingByCode = new Map(existingRows.map((row) => [Number(row.wilaya_code), row]));

    // Collect fees + communes per wilaya from chunked /v1/fees/ calls.
    const ratesByCode = new Map<number, RateUpsert>();
    let feeChunks = 0;
    for (let start = FIRST_WILAYA; start <= LAST_WILAYA; start += WILAYA_CHUNK) {
      const end = Math.min(start + WILAYA_CHUNK - 1, LAST_WILAYA);
      const body = await yalidineFetch<unknown>(credentials, `/fees/?start=${start}&end=${end}`);
      feeChunks++;
      for (const row of unwrapRows(body)) {
        const wilayaCode = numberField(row, 'wilaya_id', 'wilaya_code', 'id');
        if (wilayaCode == null || wilayaCode < FIRST_WILAYA || wilayaCode > LAST_WILAYA) continue;
        const existing = existingByCode.get(wilayaCode);
        const communes = Array.isArray(row.communes) ? row.communes : parseJson<unknown[]>(existing?.communes, []);
        const feeStopdesks = Array.isArray(row.stopdesks) ? row.stopdesks : parseJson<unknown[]>(existing?.stopdesks, []);
        ratesByCode.set(wilayaCode, {
          wilayaCode,
          nameFr: stringField(row, 'wilaya_name', 'name_fr') || existing?.wilaya_name_fr || `Wilaya ${wilayaCode}`,
          nameAr: stringField(row, 'wilaya_name_ar', 'name_ar') || existing?.wilaya_name_ar || '',
          home: Math.round(numberField(row, 'home_fee', 'home_price_dzd', 'home_fee_dzd') ?? existing?.home_price_dzd ?? 0),
          desk: Math.round(numberField(row, 'desk_fee', 'stopdesk_fee', 'desk_price_dzd', 'desk_fee_dzd') ?? existing?.desk_price_dzd ?? 0),
          communes: JSON.stringify(communes),
          stopdesks: JSON.stringify(feeStopdesks),
        });
      }
    }

    // Collect stop desk centers per wilaya from chunked /v1/centers/ calls and
    // merge them into the matching rate's `stopdesks` JSON column.
    let centerChunks = 0;
    for (let start = FIRST_WILAYA; start <= LAST_WILAYA; start += WILAYA_CHUNK) {
      const end = Math.min(start + WILAYA_CHUNK - 1, LAST_WILAYA);
      const body = await yalidineFetch<unknown>(credentials, `/centers/?start=${start}&end=${end}`);
      centerChunks++;
      for (const row of unwrapRows(body)) {
        const wilayaCode = numberField(row, 'wilaya_id', 'wilaya_code');
        if (wilayaCode == null || wilayaCode < FIRST_WILAYA || wilayaCode > LAST_WILAYA) continue;
        const center = {
          id: numberField(row, 'center_id', 'id') ?? stringField(row, 'center_id', 'id'),
          name: stringField(row, 'name', 'center_name'),
          name_ar: stringField(row, 'name_ar'),
          address: stringField(row, 'address'),
          commune: stringField(row, 'commune', 'commune_name'),
          phone: stringField(row, 'phone', 'contact_phone'),
        };
        const existing = existingByCode.get(wilayaCode);
        const rate = ratesByCode.get(wilayaCode) ?? {
          wilayaCode,
          nameFr: existing?.wilaya_name_fr ?? `Wilaya ${wilayaCode}`,
          nameAr: existing?.wilaya_name_ar ?? '',
          home: Number(existing?.home_price_dzd ?? 0),
          desk: Number(existing?.desk_price_dzd ?? 0),
          communes: existing?.communes ?? '[]',
          stopdesks: existing?.stopdesks ?? '[]',
        };
        const current = JSON.parse(rate.stopdesks) as unknown[];
        current.push(center);
        rate.stopdesks = JSON.stringify(current);
        ratesByCode.set(wilayaCode, rate);
      }
    }

    for (const rate of Array.from(ratesByCode.values())) {
      await upsertRate(db, rate);
    }

    const lastSyncedAt = new Date().toISOString();
    await dbRun(
      db,
      "UPDATE courier_settings SET active_courier = 'yalidine', last_synced_at = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1",
      lastSyncedAt,
    );

    const rows = await dbAll<RateRow>(db, 'SELECT * FROM shipping_rates ORDER BY wilaya_code ASC');
    return NextResponse.json({
      ok: true,
      synced_wilayas: ratesByCode.size,
      fee_chunks: feeChunks,
      center_chunks: centerChunks,
      last_synced_at: lastSyncedAt,
      rates: rows.map(mapRate),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Yalidine sync failed.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
