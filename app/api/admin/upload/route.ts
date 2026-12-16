import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { getEnv } from '@/lib/cloudflare';

const ALLOWED_FOLDERS = new Set(['products', 'banners']);
const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Strips path components and characters that are unsafe in an R2 key. */
function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'image';
  const clean = base.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
  return clean || 'image';
}

/**
 * POST /api/admin/upload — multipart/form-data image upload to R2.
 *
 * Fields: `file` (the image) and `folder` (`products` | `banners`, defaults to
 * `products`). The object is stored as `{folder}/{timestamp}-{filename}` in
 * `env.BUCKET` and served from `R2_PUBLIC_URL`.
 */
export async function POST(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;

  let env;
  try {
    env = await getEnv();
  } catch {
    env = null;
  }
  if (!env?.BUCKET || !env.R2_PUBLIC_URL) {
    return NextResponse.json(
      { error: 'Upload non configuré : définissez les liaisons BUCKET (R2) et R2_PUBLIC_URL.' },
      { status: 503 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Un corps multipart/form-data est requis.' }, { status: 400 });
  }

  const folder = typeof form.get('folder') === 'string' ? (form.get('folder') as string).trim() : 'products';
  if (!ALLOWED_FOLDERS.has(folder)) {
    return NextResponse.json({ error: 'folder doit être products ou banners.' }, { status: 400 });
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Le champ file est requis.' }, { status: 400 });
  }
  if (file.type && !file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'Seules les images sont acceptées.' }, { status: 400 });
  }
  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: 'Image trop volumineuse (10 Mo maximum).' }, { status: 400 });
  }

  const key = `${folder}/${Date.now()}-${sanitizeFileName(file.name)}`;
  try {
    await env.BUCKET.put(key, await file.arrayBuffer(), {
      httpMetadata: { contentType: file.type || 'application/octet-stream' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Échec du téléversement vers R2.";
    return NextResponse.json({ error: message }, { status: 502 });
  }

  const base = env.R2_PUBLIC_URL.replace(/\/+$/, '');
  return NextResponse.json({ url: `${base}/${key}` }, { status: 201 });
}
