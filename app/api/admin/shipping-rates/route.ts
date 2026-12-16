import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbAll, dbFirst, getDb, parseJson } from '@/lib/cloudflare';
import { mapRate, type RateRow } from '@/lib/db';

type RateInput = {
  wilaya_code?: unknown;
  wilaya_name_fr?: unknown;
  wilaya_name_ar?: unknown;
  home_price_dzd?: unknown;
  desk_price_dzd?: unknown;
  is_active?: unknown;
  communes?: unknown;
  stopdesks?: unknown;
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

function parseArrayColumn(value: unknown): string {
  if (value === undefined) return '[]';
  const list = Array.isArray(value) ? value : parseJson<unknown[]>(value, []);
  return JSON.stringify(Array.isArray(list) ? list : []);
}

/** GET /api/admin/shipping-rates — every wilaya rate (JSON columns parsed). */
export async function GET(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const rows = await dbAll<RateRow>(await getDb(), 'SELECT * FROM shipping_rates ORDER BY wilaya_code ASC');
  return NextResponse.json({ rates: rows.map(mapRate) });
}

/**
 * PUT /api/admin/shipping-rates — upsert one wilaya rate. The JSON
 * `communes` and `stopdesks` columns are written with JSON.stringify and
 * preserved untouched when omitted (the admin rate editor only edits fees).
 */
export async function PUT(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  let payload: RateInput;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Un corps JSON est requis.' }, { status: 400 });
  }

  const wilayaCode = Number(payload.wilaya_code);
  if (!Number.isInteger(wilayaCode) || wilayaCode < 1 || wilayaCode > 58) {
    return NextResponse.json({ error: 'wilaya_code invalide (1–58).' }, { status: 400 });
  }
  const home = Number(payload.home_price_dzd);
  const desk = Number(payload.desk_price_dzd);
  if (!Number.isFinite(home) || home < 0 || !Number.isFinite(desk) || desk < 0) {
    return NextResponse.json({ error: 'Tarifs invalides.' }, { status: 400 });
  }

  const db = await getDb();
  const existing = await dbFirst<RateRow>(db, 'SELECT * FROM shipping_rates WHERE wilaya_code = ?', wilayaCode);
  const nameFr = text(payload.wilaya_name_fr) || existing?.wilaya_name_fr || `Wilaya ${wilayaCode}`;
  const nameAr = text(payload.wilaya_name_ar) || existing?.wilaya_name_ar || '';
  const isActive = payload.is_active === undefined ? (existing ? existing.is_active : 1) : payload.is_active ? 1 : 0;
  const communes = parseArrayColumn(payload.communes ?? existing?.communes);
  const stopdesks = parseArrayColumn(payload.stopdesks ?? existing?.stopdesks);

  await dbRunUpsert(db, wilayaCode, nameFr, nameAr, Math.round(home), Math.round(desk), isActive, communes, stopdesks);
  const row = await dbFirst<RateRow>(db, 'SELECT * FROM shipping_rates WHERE wilaya_code = ?', wilayaCode);
  return NextResponse.json({ rate: mapRate(row!) });
}

async function dbRunUpsert(
  db: Awaited<ReturnType<typeof getDb>>,
  wilayaCode: number,
  nameFr: string,
  nameAr: string,
  home: number,
  desk: number,
  isActive: number,
  communes: string,
  stopdesks: string,
) {
  await db
    .prepare(
      `INSERT INTO shipping_rates (wilaya_code, wilaya_name_fr, wilaya_name_ar, home_price_dzd, desk_price_dzd, is_active, communes, stopdesks, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
       ON CONFLICT (wilaya_code) DO UPDATE SET
         wilaya_name_fr = excluded.wilaya_name_fr,
         wilaya_name_ar = excluded.wilaya_name_ar,
         home_price_dzd = excluded.home_price_dzd,
         desk_price_dzd = excluded.desk_price_dzd,
         is_active = excluded.is_active,
         communes = excluded.communes,
         stopdesks = excluded.stopdesks,
         updated_at = excluded.updated_at`,
    )
    .bind(wilayaCode, nameFr, nameAr, home, desk, isActive, communes, stopdesks)
    .run();
}
