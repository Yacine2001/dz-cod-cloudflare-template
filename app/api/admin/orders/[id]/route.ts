import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbFirst, dbRun, getDb } from '@/lib/cloudflare';
import { mapOrder, ORDER_STATUSES, type OrderRow, type OrderStatus } from '@/lib/db';

type RouteContext = { params: Promise<{ id: string }> };

type OrderPatch = {
  status?: unknown;
  tracking_code?: unknown;
  courier_provider?: unknown;
  bordereau_url?: unknown;
  courier_status?: unknown;
  notes?: unknown;
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** PATCH /api/admin/orders/[id] — update order status / courier tracking. */
export async function PATCH(request: Request, context: RouteContext) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const { id } = await context.params;
  let payload: OrderPatch;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Un corps JSON est requis.' }, { status: 400 });
  }

  const values: Record<string, unknown> = {};
  if (payload.status !== undefined) {
    const status = text(payload.status) as OrderStatus;
    if (!ORDER_STATUSES.includes(status)) {
      return NextResponse.json({ error: 'Statut invalide.' }, { status: 400 });
    }
    values.status = status;
  }
  if (payload.tracking_code !== undefined) values.tracking_code = text(payload.tracking_code) || null;
  if (payload.courier_provider !== undefined) values.courier_provider = text(payload.courier_provider) || null;
  if (payload.bordereau_url !== undefined) values.bordereau_url = text(payload.bordereau_url) || null;
  if (payload.courier_status !== undefined) values.courier_status = text(payload.courier_status) || 'pending_dispatch';
  if (payload.notes !== undefined) values.notes = text(payload.notes) || null;

  const db = await getDb();
  const existing = await dbFirst<OrderRow>(db, 'SELECT * FROM orders WHERE id = ?', id);
  if (!existing) return NextResponse.json({ error: 'Commande introuvable.' }, { status: 404 });

  const keys = Object.keys(values);
  if (keys.length > 0) {
    await dbRun(db, `UPDATE orders SET ${keys.map((key) => `${key} = ?`).join(', ')} WHERE id = ?`, ...keys.map((key) => values[key]), id);
  }
  const updated = await dbFirst<OrderRow>(db, 'SELECT * FROM orders WHERE id = ?', id);
  return NextResponse.json(mapOrder(updated!));
}

/** DELETE /api/admin/orders/[id] — remove an order. */
export async function DELETE(request: Request, context: RouteContext) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const { id } = await context.params;
  const db = await getDb();
  const existing = await dbFirst<OrderRow>(db, 'SELECT id FROM orders WHERE id = ?', id);
  if (!existing) return NextResponse.json({ error: 'Commande introuvable.' }, { status: 404 });
  await dbRun(db, 'DELETE FROM orders WHERE id = ?', id);
  return NextResponse.json({ ok: true });
}
