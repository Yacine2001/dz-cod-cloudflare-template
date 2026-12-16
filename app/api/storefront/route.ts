import { NextResponse } from 'next/server';
import { dbAll, dbFirst, getDb } from '@/lib/cloudflare';
import {
  mapBanner,
  mapCategory,
  mapProduct,
  mapRate,
  mapSettings,
  type BannerRow,
  type CategoryRow,
  type ProductRow,
  type RateRow,
  type SettingsRow,
} from '@/lib/db';

/**
 * GET /api/storefront — public catalogue payload.
 * Returns active products (`in_stock = 1`), active shipping rates (with their
 * JSON `communes`/`stopdesks` columns parsed), and the `courier_settings`
 * singleton (`id = 1`), plus categories and active banners for the UI.
 */
export async function GET() {
  try {
    const db = await getDb();
    const [products, categories, banners, rates, settings] = await Promise.all([
      dbAll<ProductRow>(db, 'SELECT * FROM products WHERE in_stock = 1 ORDER BY created_at DESC'),
      dbAll<CategoryRow>(db, 'SELECT * FROM categories ORDER BY display_order ASC, created_at ASC'),
      dbAll<BannerRow>(db, 'SELECT * FROM banners WHERE is_active = 1 ORDER BY created_at ASC'),
      dbAll<RateRow>(db, 'SELECT * FROM shipping_rates WHERE is_active = 1 ORDER BY wilaya_code ASC'),
      dbFirst<SettingsRow>(db, 'SELECT * FROM courier_settings WHERE id = 1'),
    ]);
    return NextResponse.json({
      products: products.map(mapProduct),
      categories: categories.map(mapCategory),
      banners: banners.map(mapBanner),
      shipping_rates: rates.map(mapRate),
      settings: settings ? mapSettings(settings) : null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Storefront unavailable.';
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
