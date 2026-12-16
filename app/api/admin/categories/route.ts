import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbAll, dbRun, getDb } from '@/lib/cloudflare';
import { mapCategory, type CategoryRow } from '@/lib/db';

type CategoryInput = {
  name_fr?: unknown;
  name_ar?: unknown;
  slug?: unknown;
  display_order?: unknown;
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** GET /api/admin/categories — list catalogue categories. */
export async function GET(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const rows = await dbAll<CategoryRow>(await getDb(), 'SELECT * FROM categories ORDER BY display_order ASC, created_at ASC');
  return NextResponse.json({ categories: rows.map(mapCategory) });
}

/** POST /api/admin/categories — create a category. */
export async function POST(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  let payload: CategoryInput;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Un corps JSON est requis.' }, { status: 400 });
  }
  const nameFr = text(payload.name_fr);
  const nameAr = text(payload.name_ar);
  const slug = text(payload.slug).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!nameFr || !nameAr || !slug) {
    return NextResponse.json({ error: 'name_fr, name_ar et slug sont requis.' }, { status: 400 });
  }
  const displayOrder = Number(payload.display_order);
  const id = crypto.randomUUID();
  const db = await getDb();
  try {
    await dbRun(
      db,
      'INSERT INTO categories (id, name_fr, name_ar, slug, display_order) VALUES (?, ?, ?, ?, ?)',
      id,
      nameFr,
      nameAr,
      slug,
      Number.isFinite(displayOrder) ? Math.round(displayOrder) : 0,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('UNIQUE') || message.includes('unique')) {
      return NextResponse.json({ error: 'Ce slug existe déjà.' }, { status: 409 });
    }
    throw error;
  }
  const created = await db.prepare('SELECT * FROM categories WHERE id = ?').bind(id).first<CategoryRow>();
  return NextResponse.json(mapCategory(created!), { status: 201 });
}
