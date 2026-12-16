import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbFirst, dbRun, getDb } from '@/lib/cloudflare';
import { mapBanner, serializeBannerPayload, type BannerInput, type BannerRow } from '@/lib/db';

type RouteContext = { params: Promise<{ id: string }> };

/** PUT /api/admin/banners/[id] — update a banner (incl. is_active toggle). */
export async function PUT(request: Request, context: RouteContext) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const { id } = await context.params;
  let payload: BannerInput;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Un corps JSON est requis.' }, { status: 400 });
  }
  const { values, error } = serializeBannerPayload(payload);
  if (error) return NextResponse.json({ error }, { status: 400 });

  const db = await getDb();
  const existing = await dbFirst<BannerRow>(db, 'SELECT * FROM banners WHERE id = ?', id);
  if (!existing) return NextResponse.json({ error: 'Bannière introuvable.' }, { status: 404 });

  const keys = Object.keys(values);
  if (keys.length > 0) {
    await dbRun(db, `UPDATE banners SET ${keys.map((key) => `${key} = ?`).join(', ')} WHERE id = ?`, ...keys.map((key) => values[key]), id);
  }
  const updated = await dbFirst<BannerRow>(db, 'SELECT * FROM banners WHERE id = ?', id);
  return NextResponse.json(mapBanner(updated!));
}

/** DELETE /api/admin/banners/[id] — remove a banner. */
export async function DELETE(request: Request, context: RouteContext) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const { id } = await context.params;
  const db = await getDb();
  const existing = await dbFirst<BannerRow>(db, 'SELECT id FROM banners WHERE id = ?', id);
  if (!existing) return NextResponse.json({ error: 'Bannière introuvable.' }, { status: 404 });
  await dbRun(db, 'DELETE FROM banners WHERE id = ?', id);
  return NextResponse.json({ ok: true });
}
