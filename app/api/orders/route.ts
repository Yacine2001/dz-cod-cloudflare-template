import { NextResponse } from 'next/server';
import { dbFirst, dbRun, getDb, parseJson } from '@/lib/cloudflare';
import type { OrderItem, ProductRow, RateRow, SettingsRow } from '@/lib/db';

type OrderInput = {
  customer_name?: unknown;
  phone?: unknown;
  wilaya_code?: unknown;
  delivery_type?: unknown;
  commune?: unknown;
  address?: unknown;
  stopdesk_id?: unknown;
  stopdesk_name?: unknown;
  items?: unknown;
  notes?: unknown;
};

type ItemInput = {
  product_id?: unknown;
  quantity?: unknown;
  size?: unknown;
  color_fr?: unknown;
  color_ar?: unknown;
};

const ALGERIAN_PHONE = /^0[567][0-9]{8}$/;

function generateOrderNumber(): string {
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const suffix = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
  return `ORD-${yy}${mm}${dd}-${suffix}`;
}

function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * POST /api/orders — public COD checkout (replaces the former Supabase
 * `create_public_order` RPC). Prices and shipping fees are always recomputed
 * from the database; client-supplied amounts are never trusted.
 */
export async function POST(request: Request) {
  let payload: OrderInput;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Un corps JSON est requis.' }, { status: 400 });
  }

  const customerName = asTrimmedString(payload.customer_name);
  const phone = asTrimmedString(payload.phone).replace(/\D/g, '');
  const wilayaCode = Number(payload.wilaya_code);
  const rawDelivery = asTrimmedString(payload.delivery_type).toLowerCase();
  const deliveryType = rawDelivery === 'stopdesk' || rawDelivery === 'desk' ? 'stopdesk' : rawDelivery === 'home' ? 'home' : '';
  const commune = asTrimmedString(payload.commune);
  const address = asTrimmedString(payload.address);
  const stopdeskId = asTrimmedString(payload.stopdesk_id);
  const stopdeskName = asTrimmedString(payload.stopdesk_name);
  const notes = asTrimmedString(payload.notes);

  if (!customerName) return NextResponse.json({ error: 'Le nom du client est requis.' }, { status: 400 });
  if (!ALGERIAN_PHONE.test(phone)) {
    return NextResponse.json({ error: 'Valid Algerian phone number (05/06/07 + 8 digits) is required' }, { status: 400 });
  }
  if (!deliveryType) return NextResponse.json({ error: 'delivery_type doit être home ou stopdesk.' }, { status: 400 });
  if (deliveryType === 'home' && !address) {
    return NextResponse.json({ error: "L'adresse est requise pour la livraison à domicile." }, { status: 400 });
  }
  if (deliveryType === 'stopdesk' && !stopdeskId) {
    return NextResponse.json({ error: 'La sélection du stop desk est requise.' }, { status: 400 });
  }
  if (!Number.isInteger(wilayaCode) || wilayaCode <= 0) {
    return NextResponse.json({ error: 'Wilaya invalide.' }, { status: 400 });
  }

  const rawItems = parseJson<unknown[]>(payload.items, []);
  const itemInputs: ItemInput[] = Array.isArray(rawItems) ? rawItems.filter((item): item is ItemInput => Boolean(item) && typeof item === 'object') : [];
  if (itemInputs.length === 0) {
    return NextResponse.json({ error: 'La commande doit contenir au moins un article.' }, { status: 400 });
  }

  try {
    const db = await getDb();

    const rate = await dbFirst<RateRow>(
      db,
      'SELECT * FROM shipping_rates WHERE wilaya_code = ? AND is_active = 1',
      wilayaCode,
    );
    if (!rate) {
      return NextResponse.json({ error: 'Selected wilaya is unavailable for delivery' }, { status: 400 });
    }

    // Rebuild every line from the database: stock check + trusted prices.
    const trustedItems: OrderItem[] = [];
    let subtotal = 0;
    for (const item of itemInputs) {
      const productId = asTrimmedString(item.product_id);
      const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
      const product = productId
        ? await dbFirst<ProductRow>(db, 'SELECT * FROM products WHERE id = ? AND in_stock = 1', productId)
        : null;
      if (!product) {
        return NextResponse.json({ error: 'One or more products are invalid or unavailable' }, { status: 400 });
      }
      const unitPrice = Number(product.price_dzd) || 0;
      subtotal += unitPrice * quantity;
      trustedItems.push({
        product_id: product.id,
        title_fr: product.title_fr,
        title_ar: product.title_ar,
        quantity,
        unit_price_dzd: unitPrice,
        size: asTrimmedString(item.size),
        color_fr: asTrimmedString(item.color_fr),
        color_ar: asTrimmedString(item.color_ar),
      });
    }

    const settings = await dbFirst<SettingsRow>(db, 'SELECT * FROM courier_settings WHERE id = 1');
    const threshold = settings?.free_shipping_threshold_dzd == null ? null : Number(settings.free_shipping_threshold_dzd);
    let shippingFee = 0;
    if (threshold != null && subtotal >= threshold) {
      shippingFee = 0;
    } else if (deliveryType === 'stopdesk') {
      shippingFee = Number(rate.desk_price_dzd) || 0;
    } else {
      shippingFee = Number(rate.home_price_dzd) || 0;
    }
    const total = subtotal + shippingFee;

    const orderId = crypto.randomUUID();
    // Retry on the (unlikely) event of an order-number collision.
    for (let attempt = 0; attempt < 3; attempt++) {
      const orderNumber = generateOrderNumber();
      try {
        await dbRun(
          db,
          `INSERT INTO orders (
            id, order_number, customer_name, phone, wilaya_code, wilaya_name,
            delivery_type, commune, address, stopdesk_id, stopdesk_name,
            items, subtotal_dzd, shipping_dzd, shipping_fee_dzd, total_dzd,
            notes, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
          orderId,
          orderNumber,
          customerName,
          phone,
          wilayaCode,
          rate.wilaya_name_fr,
          deliveryType,
          commune || null,
          deliveryType === 'home' ? address : null,
          deliveryType === 'stopdesk' ? stopdeskId : null,
          deliveryType === 'stopdesk' ? stopdeskName : null,
          JSON.stringify(trustedItems),
          subtotal,
          shippingFee,
          shippingFee,
          total,
          notes || null,
        );
        return NextResponse.json(
          {
            order_id: orderId,
            order_number: orderNumber,
            subtotal_dzd: subtotal,
            shipping_fee_dzd: shippingFee,
            total_dzd: total,
          },
          { status: 201 },
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        if (!message.includes('UNIQUE') && !message.includes('unique')) throw error;
      }
    }
    return NextResponse.json({ error: "Impossible de générer un numéro de commande unique. Réessayez." }, { status: 500 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Order creation failed.';
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
