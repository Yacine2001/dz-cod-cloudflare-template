import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbAll, dbRun, getDb } from '@/lib/cloudflare';
import { mapBanner, serializeBannerPayload, type BannerInput, type BannerRow } from '@/lib/db';

/** GET /api/admin/banners — list every hero banner. */
export async function GET(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const rows = await dbAll<BannerRow>(await getDb(), 'SELECT * FROM banners ORDER BY created_at ASC');
  return NextResponse.json({ banners: rows.map(mapBanner) });
}

/** POST /api/admin/banners — create a banner. */
export async function POST(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  let payload: BannerInput;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Un corps JSON est requis.' }, { status: 400 });
  }
  const { values, error } = serializeBannerPayload(payload);
  if (error) return NextResponse.json({ error }, { status: 400 });
  if (values.image_url === undefined || values.title_fr === undefined || values.title_ar === undefined || values.link_slug === undefined) {
    return NextResponse.json({ error: 'image_url, title_fr, title_ar et link_slug sont requis.' }, { status: 400 });
  }

  const columns = { is_active: 1, ...values };
  const id = crypto.randomUUID();
  const keys = Object.keys(columns);
  const db = await getDb();
  await dbRun(
    db,
    `INSERT INTO banners (id, ${keys.join(', ')}) VALUES (?, ${keys.map(() => '?').join(', ')})`,
    id,
    ...keys.map((key) => columns[key as keyof typeof columns]),
  );
  const created = await db.prepare('SELECT * FROM banners WHERE id = ?').bind(id).first<BannerRow>();
  return NextResponse.json(mapBanner(created!), { status: 201 });
}
