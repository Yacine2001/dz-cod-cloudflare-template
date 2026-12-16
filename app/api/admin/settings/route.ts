import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbFirst, dbRun, getDb } from '@/lib/cloudflare';
import { mapSettings, type SettingsRow } from '@/lib/db';

type SettingsInput = {
  active_courier?: unknown;
  sender_wilaya_id?: unknown;
  free_shipping_threshold_dzd?: unknown;
  meta_pixel_id?: unknown;
  tiktok_pixel_id?: unknown;
  pixel_enabled?: unknown;
};

const COURIERS = ['manual', 'yalidine', 'maystro', 'dhd'];
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** GET /api/admin/settings — the `courier_settings` singleton (`id = 1`). */
export async function GET(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const row = await dbFirst<SettingsRow>(await getDb(), 'SELECT * FROM courier_settings WHERE id = 1');
  return NextResponse.json({ settings: row ? mapSettings(row) : null });
}

/** PUT /api/admin/settings — update courier & marketing settings. */
export async function PUT(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  let payload: SettingsInput;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Un corps JSON est requis.' }, { status: 400 });
  }

  const values: Record<string, unknown> = {};
  if (payload.active_courier !== undefined) {
    const courier = text(payload.active_courier);
    if (!COURIERS.includes(courier)) return NextResponse.json({ error: 'active_courier invalide.' }, { status: 400 });
    values.active_courier = courier;
  }
  if (payload.sender_wilaya_id !== undefined) {
    const wilaya = Number(payload.sender_wilaya_id);
    if (!Number.isInteger(wilaya) || wilaya < 1 || wilaya > 58) return NextResponse.json({ error: 'sender_wilaya_id invalide.' }, { status: 400 });
    values.sender_wilaya_id = wilaya;
  }
  if (payload.free_shipping_threshold_dzd !== undefined) {
    const threshold = payload.free_shipping_threshold_dzd == null || payload.free_shipping_threshold_dzd === '' ? null : Number(payload.free_shipping_threshold_dzd);
    if (threshold != null && (!Number.isFinite(threshold) || threshold < 0)) return NextResponse.json({ error: 'Seuil de livraison offerte invalide.' }, { status: 400 });
    values.free_shipping_threshold_dzd = threshold == null ? null : Math.round(threshold);
  }
  if (payload.meta_pixel_id !== undefined) values.meta_pixel_id = text(payload.meta_pixel_id) || null;
  if (payload.tiktok_pixel_id !== undefined) values.tiktok_pixel_id = text(payload.tiktok_pixel_id) || null;
  if (payload.pixel_enabled !== undefined) values.pixel_enabled = payload.pixel_enabled ? 1 : 0;

  const db = await getDb();
  const keys = Object.keys(values);
  if (keys.length > 0) {
    await dbRun(
      db,
      `UPDATE courier_settings SET ${keys.map((key) => `${key} = ?`).join(', ')}, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = 1`,
      ...keys.map((key) => values[key]),
    );
  }
  const row = await dbFirst<SettingsRow>(db, 'SELECT * FROM courier_settings WHERE id = 1');
  return NextResponse.json({ settings: row ? mapSettings(row) : null });
}
