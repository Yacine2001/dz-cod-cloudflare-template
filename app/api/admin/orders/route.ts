import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbAll, getDb } from '@/lib/cloudflare';
import { mapOrder, type OrderRow } from '@/lib/db';

/** GET /api/admin/orders — list every order, newest first. */
export async function GET(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  const rows = await dbAll<OrderRow>(await getDb(), 'SELECT * FROM orders ORDER BY created_at DESC');
  return NextResponse.json({ orders: rows.map(mapOrder) });
}
