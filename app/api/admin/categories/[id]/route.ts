import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbFirst, dbRun, getDb } from '@/lib/cloudflare';
import { mapCategory, type CategoryRow } from '@/lib/db';

type RouteContext = { params: Promise<{ id: string }> };

type CategoryInput = {
  name_fr?: unknown;
  name_ar?: unknown;
  slug?: unknown;
  display_order?: unknown;
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** PUT /api/admin/categories/[id] — update a category. */
export async function PUT(request: Request, context: RouteContext) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const { id } = await context.params;
  let payload: CategoryInput;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Un corps JSON est requis.' }, { status: 400 });
  }

  const db = await getDb();
  const existing = await dbFirst<CategoryRow>(db, 'SELECT * FROM categories WHERE id = ?', id);
  if (!existing) return NextResponse.json({ error: 'Catégorie introuvable.' }, { status: 404 });

  const values: Record<string, unknown> = {};
  if (payload.name_fr !== undefined) {
    const name = text(payload.name_fr);
    if (!name) return NextResponse.json({ error: 'name_fr est requis.' }, { status: 400 });
    values.name_fr = name;
  }
  if (payload.name_ar !== undefined) {
    const name = text(payload.name_ar);
    if (!name) return NextResponse.json({ error: 'name_ar est requis.' }, { status: 400 });
    values.name_ar = name;
  }
  if (payload.slug !== undefined) {
    const slug = text(payload.slug).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!slug) return NextResponse.json({ error: 'slug est requis.' }, { status: 400 });
    values.slug = slug;
  }
  if (payload.display_order !== undefined) {
    const order = Number(payload.display_order);
    values.display_order = Number.isFinite(order) ? Math.round(order) : 0;
  }

  const keys = Object.keys(values);
  if (keys.length > 0) {
    await dbRun(db, `UPDATE categories SET ${keys.map((key) => `${key} = ?`).join(', ')} WHERE id = ?`, ...keys.map((key) => values[key]), id);
  }
  const updated = await dbFirst<CategoryRow>(db, 'SELECT * FROM categories WHERE id = ?', id);
  return NextResponse.json(mapCategory(updated!));
}

/** DELETE /api/admin/categories/[id] — remove a category. */
export async function DELETE(request: Request, context: RouteContext) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const { id } = await context.params;
  const db = await getDb();
  const existing = await dbFirst<CategoryRow>(db, 'SELECT id FROM categories WHERE id = ?', id);
  if (!existing) return NextResponse.json({ error: 'Catégorie introuvable.' }, { status: 404 });
  await dbRun(db, 'DELETE FROM categories WHERE id = ?', id);
  return NextResponse.json({ ok: true });
}
