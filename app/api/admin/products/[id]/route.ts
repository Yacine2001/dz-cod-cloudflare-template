import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbFirst, dbRun, getDb } from '@/lib/cloudflare';
import { mapProduct, serializeProductPayload, type ProductInput, type ProductRow } from '@/lib/db';

type RouteContext = { params: Promise<{ id: string }> };

/** PUT /api/admin/products/[id] — update a product. */
export async function PUT(request: Request, context: RouteContext) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const { id } = await context.params;
  let payload: ProductInput;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Un corps JSON est requis.' }, { status: 400 });
  }
  const { values, error } = serializeProductPayload(payload);
  if (error) return NextResponse.json({ error }, { status: 400 });

  const db = await getDb();
  const existing = await dbFirst<ProductRow>(db, 'SELECT * FROM products WHERE id = ?', id);
  if (!existing) return NextResponse.json({ error: 'Produit introuvable.' }, { status: 404 });

  const keys = Object.keys(values);
  if (keys.length > 0) {
    await dbRun(
      db,
      `UPDATE products SET ${keys.map((key) => `${key} = ?`).join(', ')} WHERE id = ?`,
      ...keys.map((key) => values[key]),
      id,
    );
  }
  const updated = await dbFirst<ProductRow>(db, 'SELECT * FROM products WHERE id = ?', id);
  return NextResponse.json(mapProduct(updated!));
}

/** DELETE /api/admin/products/[id] — remove a product. */
export async function DELETE(request: Request, context: RouteContext) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const { id } = await context.params;
  const db = await getDb();
  const existing = await dbFirst<ProductRow>(db, 'SELECT id FROM products WHERE id = ?', id);
  if (!existing) return NextResponse.json({ error: 'Produit introuvable.' }, { status: 404 });
  await dbRun(db, 'DELETE FROM products WHERE id = ?', id);
  return NextResponse.json({ ok: true });
}
