import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbAll, dbRun, getDb } from '@/lib/cloudflare';
import { mapProduct, serializeProductPayload, type ProductInput, type ProductRow } from '@/lib/db';

/** GET /api/admin/products — list the full catalogue. */
export async function GET(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const rows = await dbAll<ProductRow>(await getDb(), 'SELECT * FROM products ORDER BY created_at DESC');
  return NextResponse.json({ products: rows.map(mapProduct) });
}

/** POST /api/admin/products — create a product. */
export async function POST(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  let payload: ProductInput;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Un corps JSON est requis.' }, { status: 400 });
  }
  const { values, error } = serializeProductPayload(payload);
  if (error) return NextResponse.json({ error }, { status: 400 });
  if (values.title_fr === undefined || values.title_ar === undefined || values.price_dzd === undefined) {
    return NextResponse.json({ error: 'title_fr, title_ar et price_dzd sont requis.' }, { status: 400 });
  }

  const columns = { sizes: '[]', colors: '[]', description_fr: '', description_ar: '', in_stock: 1, ...values };
  const id = crypto.randomUUID();
  const keys = Object.keys(columns);
  const db = await getDb();
  await dbRun(
    db,
    `INSERT INTO products (id, ${keys.join(', ')}) VALUES (?, ${keys.map(() => '?').join(', ')})`,
    id,
    ...keys.map((key) => columns[key as keyof typeof columns]),
  );
  const created = await db.prepare('SELECT * FROM products WHERE id = ?').bind(id).first<ProductRow>();
  return NextResponse.json(mapProduct(created!), { status: 201 });
}
