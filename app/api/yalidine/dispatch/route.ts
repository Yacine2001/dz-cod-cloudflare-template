import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbAll, dbRun, getDb } from '@/lib/cloudflare';
import { mapOrder, type OrderItem, type OrderRow, type OrderView } from '@/lib/db';
import { getYalidineCredentials, stringField, unwrapRows, yalidineFetch } from '@/lib/yalidine';

/** Chunked Yalidine dispatch: parcels are posted to `/v1/parcels/` in batches. */
const PARCEL_CHUNK_SIZE = 100;

type DispatchBody = { order_ids?: unknown };

function splitName(customerName: string): { firstname: string; familyname: string } {
  const parts = customerName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstname: 'Client', familyname: 'DAR' };
  if (parts.length === 1) return { firstname: parts[0], familyname: parts[0] };
  return { firstname: parts[0], familyname: parts.slice(1).join(' ') };
}

function toParcel(order: OrderView): Record<string, unknown> {
  const { firstname, familyname } = splitName(order.customer_name);
  const items = Array.isArray(order.items) ? (order.items as OrderItem[]) : [];
  return {
    order_id: order.order_number,
    firstname,
    familyname,
    contact_phone: order.phone,
    to_wilaya_id: order.wilaya_code,
    to_wilaya_name: order.wilaya_name,
    to_commune_name: order.commune ?? '',
    is_stopdesk: order.delivery_type === 'stopdesk',
    stopdesk_id: order.stopdesk_id ?? '',
    stopdesk_name: order.stopdesk_name ?? '',
    product_list: items.map((item) => `${item.quantity} x ${item.title_fr}`).join(' , '),
    price: order.total_dzd,
    do_insurance: false,
    declared_value: 0,
    is_fragile: false,
    has_return: false,
    return_description: '',
    note: order.notes ?? '',
  };
}

/**
 * POST /api/yalidine/dispatch — push orders to Yalidine `/v1/parcels/`.
 *
 * Body: `{ order_ids: string[] }` (defaults to every order still in
 * `pending_dispatch`). Parcels are posted in chunks of `PARCEL_CHUNK_SIZE`;
 * returned tracking codes and bordereau URLs are written back to `orders`
 * (`courier_provider = 'yalidine'`, `courier_status`).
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

  let body: DispatchBody = {};
  try {
    body = await request.json();
  } catch {
    /* empty body → dispatch every pending order */
  }
  const requestedIds = Array.isArray(body.order_ids)
    ? body.order_ids.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : [];

  try {
    const db = await getDb();
    const rows = requestedIds.length
      ? await dbAll<OrderRow>(
          db,
          `SELECT * FROM orders WHERE id IN (${requestedIds.map(() => '?').join(', ')})`,
          ...requestedIds,
        )
      : await dbAll<OrderRow>(db, "SELECT * FROM orders WHERE courier_status = 'pending_dispatch'");

    const orders = rows.map(mapOrder).filter((order) => order.status !== 'cancelled');
    if (orders.length === 0) {
      return NextResponse.json({ ok: true, dispatched: [], failed: [], parcels: 0, chunks: 0 });
    }

    const dispatched: string[] = [];
    const failed: { order_number: string; error: string }[] = [];
    let chunks = 0;

    // Chunked dispatch to /v1/parcels/.
    for (let offset = 0; offset < orders.length; offset += PARCEL_CHUNK_SIZE) {
      const slice = orders.slice(offset, offset + PARCEL_CHUNK_SIZE);
      const parcels = slice.map(toParcel);
      chunks++;
      let rowsOut: Record<string, unknown>[];
      try {
        const bodyOut = await yalidineFetch<unknown>(credentials, '/parcels/', {
          method: 'POST',
          body: JSON.stringify(parcels),
        });
        rowsOut = unwrapRows(bodyOut);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Yalidine dispatch failed.';
        for (const order of slice) failed.push({ order_number: order.order_number, error: message });
        continue;
      }

      const byOrderId = new Map(rowsOut.map((row) => [stringField(row, 'order_id', 'order_number'), row]));
      for (const order of slice) {
        const row = byOrderId.get(order.order_number);
        const trackingCode = row ? stringField(row, 'tracking_code', 'tracking', 'code') : '';
        if (trackingCode) {
          const bordereauUrl = row ? stringField(row, 'bordereau_url', 'bordereau', 'label_url', 'pdf_url') : '';
          await dbRun(
            db,
            `UPDATE orders
             SET courier_provider = 'yalidine', tracking_code = ?, bordereau_url = ?, courier_status = 'dispatched'
             WHERE id = ?`,
            trackingCode,
            bordereauUrl || null,
            order.id,
          );
          dispatched.push(order.order_number);
        } else {
          await dbRun(db, "UPDATE orders SET courier_provider = 'yalidine', courier_status = 'dispatch_failed' WHERE id = ?", order.id);
          failed.push({
            order_number: order.order_number,
            error: row ? 'Yalidine n’a pas renvoyé de tracking_code.' : 'Colis non présent dans la réponse Yalidine.',
          });
        }
      }
    }

    return NextResponse.json({ ok: failed.length === 0, dispatched, failed, parcels: orders.length, chunks });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Yalidine dispatch failed.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
