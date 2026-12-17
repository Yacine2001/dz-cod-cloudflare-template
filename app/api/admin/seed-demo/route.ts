import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin/session';
import { dbAll, dbRun, dbRunCount, getDb } from '@/lib/cloudflare';

/**
 * POST/DELETE /api/admin/seed-demo — one-click demo data for Algerian bilingual
 * (FR/AR) COD boutiques. Protected by the `admin_session` cookie.
 *
 * POST inserts 6 demo products (`demo-01`..`demo-06`) and 2 demo storefront
 * banners (`demo-banner-1/2`) with `INSERT OR IGNORE`, matching the schema of
 * `migrations/0001_init.sql` exactly (the compare-at price column is
 * `original_price_dzd`; `sizes`/`colors` are JSON strings). Returns
 * `{ ok: true, products_added, banners_added }`.
 *
 * DELETE removes only the demo records (`WHERE id LIKE 'demo-%'`) so real
 * client data is never touched, returning `{ ok: true }`.
 *
 * The SQL twin of this data lives in `d1/seed.sql` for `wrangler d1 execute`.
 */

type DemoColor = { name_fr: string; name_ar: string; hex: string; images: string[] };
type DemoProduct = {
  id: string;
  title_fr: string;
  title_ar: string;
  description_fr: string;
  description_ar: string;
  price_dzd: number;
  original_price_dzd: number;
  category_slug: string;
  sizes: string[];
  colors: DemoColor[];
};

const DEMO_PRODUCTS: DemoProduct[] = [
  {
    id: 'demo-01',
    title_fr: 'Abaya Soie Élégante',
    title_ar: 'عباية حرير أنيقة',
    description_fr: 'Abaya fluide en soie premium, coupe droite et finitions délicates. Idéale pour les journées de fête comme au quotidien.',
    description_ar: 'عباية انسيابية من الحرير الفاخر، قصّة مستقيمة ولمسات ناعمة. مثالية للأعياد واليوميات.',
    price_dzd: 7900,
    original_price_dzd: 9900,
    category_slug: 'vetements',
    sizes: ['S', 'M', 'L', 'XL'],
    colors: [
      { name_fr: 'Noir', name_ar: 'أسود', hex: '#1F1B1A', images: ['https://placehold.co/800x1000/1F1B1A/FFFFFF?text=Abaya+Noir'] },
      { name_fr: 'Beige', name_ar: 'بيج', hex: '#C8B49A', images: ['https://placehold.co/800x1000/C8B49A/2A2A2A?text=Abaya+Beige'] },
    ],
  },
  {
    id: 'demo-02',
    title_fr: 'Robe de Soirée Amel',
    title_ar: 'فستان سهرة أمل',
    description_fr: 'Robe de soirée élégante avec broderies fines et un tombé parfait. Livraison partout en Algérie, paiement à la réception.',
    description_ar: 'فستان سهرة أنيق بتطريزات دقيقة وقصّة مثالية. توصيل إلى كل الجزائر والدفع عند الاستلام.',
    price_dzd: 12500,
    original_price_dzd: 15000,
    category_slug: 'vetements',
    sizes: ['36', '38', '40', '42', '44'],
    colors: [
      { name_fr: 'Bordeaux', name_ar: 'بوردو', hex: '#7A2E3B', images: ['https://placehold.co/800x1000/7A2E3B/FFFFFF?text=Robe+Bordeaux'] },
      { name_fr: 'Émeraude', name_ar: 'زمردي', hex: '#2E5B4F', images: ['https://placehold.co/800x1000/2E5B4F/FFFFFF?text=Robe+Emeraude'] },
    ],
  },
  {
    id: 'demo-03',
    title_fr: 'Ensemble Sport Chic',
    title_ar: 'طقم رياضي أنيق',
    description_fr: 'Ensemble deux pièces confortable, tissu respirant et coupe moderne. Parfait pour un style décontracté et soigné.',
    description_ar: 'طقم من قطعتين مريح، قماش يتنفس وقصّة عصرية. مثالي لإطلالة كاجوال أنيقة.',
    price_dzd: 6400,
    original_price_dzd: 7800,
    category_slug: 'vetements',
    sizes: ['S', 'M', 'L', 'XL'],
    colors: [
      { name_fr: 'Gris', name_ar: 'رمادي', hex: '#6E6E6E', images: ['https://placehold.co/800x1000/6E6E6E/FFFFFF?text=Ensemble+Gris'] },
      { name_fr: 'Noir', name_ar: 'أسود', hex: '#20211F', images: ['https://placehold.co/800x1000/20211F/FFFFFF?text=Ensemble+Noir'] },
    ],
  },
  {
    id: 'demo-04',
    title_fr: 'Caftan Traditionnel Dalia',
    title_ar: 'قفطان تقليدي داليا',
    description_fr: 'Caftan traditionnel brodé main, brocart de qualité et doublure douce. Un classique intemporel pour vos grandes occasions.',
    description_ar: 'قفطان تقليدي مطرّز يدويًا، ديباج فاخر وبطانة ناعمة. قطعة خالدة لمناسباتكم الكبيرة.',
    price_dzd: 18900,
    original_price_dzd: 22000,
    category_slug: 'vetements',
    sizes: ['36', '38', '40', '42', '44'],
    colors: [
      { name_fr: 'Vert Royal', name_ar: 'أخضر ملكي', hex: '#1E4D3B', images: ['https://placehold.co/800x1000/1E4D3B/FFFFFF?text=Caftan+Vert'] },
      { name_fr: 'Doré', name_ar: 'ذهبي', hex: '#B98A3C', images: ['https://placehold.co/800x1000/B98A3C/2A2A2A?text=Caftan+Dore'] },
    ],
  },
  {
    id: 'demo-05',
    title_fr: 'Sac à Main Cuir Selma',
    title_ar: 'حقيبة جلد سلمى',
    description_fr: 'Sac à main en cuir véritable, finitions dorées et bandoulière réglable. Livraison rapide vers les 58 wilayas.',
    description_ar: 'حقيبة يد من الجلد الطبيعي، لمسات ذهبية وحزام قابل للتعديل. توصيل سريع إلى 58 ولاية.',
    price_dzd: 5400,
    original_price_dzd: 6900,
    category_slug: 'accessoires',
    sizes: [],
    colors: [
      { name_fr: 'Camel', name_ar: 'كامل', hex: '#B98A5C', images: ['https://placehold.co/800x1000/B98A5C/2A2A2A?text=Sac+Camel'] },
      { name_fr: 'Noir', name_ar: 'أسود', hex: '#1F1B1A', images: ['https://placehold.co/800x1000/1F1B1A/FFFFFF?text=Sac+Noir'] },
    ],
  },
  {
    id: 'demo-06',
    title_fr: 'Sneakers Urban Nour',
    title_ar: 'حذاء رياضي عصري نور',
    description_fr: 'Sneakers légères et confortables, semelle amortissante et design urbain. Tailles 36 à 44 disponibles.',
    description_ar: 'حذاء رياضي خفيف ومريح، نعل مبطّن وتصميم عصري. المقاسات من 36 إلى 44 متوفرة.',
    price_dzd: 8900,
    original_price_dzd: 11000,
    category_slug: 'chaussures',
    sizes: ['36', '38', '40', '42', '44'],
    colors: [
      { name_fr: 'Blanc', name_ar: 'أبيض', hex: '#F2F2F2', images: ['https://placehold.co/800x1000/F2F2F2/2A2A2A?text=Sneakers+Blanc'] },
      { name_fr: 'Noir', name_ar: 'أسود', hex: '#1F1B1A', images: ['https://placehold.co/800x1000/1F1B1A/FFFFFF?text=Sneakers+Noir'] },
    ],
  },
];

const DEMO_BANNERS = [
  {
    id: 'demo-banner-1',
    image_url: 'https://placehold.co/1600x700/1E4D3B/FFFFFF?text=Nouvelle+Collection+-+Livraison+partout+en+Algerie',
    title_fr: 'Nouvelle Collection Été',
    title_ar: 'مجموعة الصيف الجديدة',
    link_slug: 'vetements',
  },
  {
    id: 'demo-banner-2',
    image_url: 'https://placehold.co/1600x700/B45309/FFFFFF?text=Promo+-30%25+sur+une+selection',
    title_fr: 'Promo Spéciale · Jusqu’à -30%',
    title_ar: 'تخفيضات خاصة · خصم حتى 30٪',
    link_slug: 'accessoires',
  },
];

/** POST /api/admin/seed-demo — insert the 6 demo products + 2 demo banners. */
export async function POST(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  try {
    const db = await getDb();
    // Resolve demo category slugs to existing ids (FK-safe when categories
    // were renamed or removed): falls back to NULL instead of failing.
    const categoryRows = await dbAll<{ id: string; slug: string }>(db, 'SELECT id, slug FROM categories');
    const categoryIds = new Map(categoryRows.map((row) => [row.slug, row.id]));

    let productsAdded = 0;
    for (const product of DEMO_PRODUCTS) {
      productsAdded += await dbRunCount(
        db,
        `INSERT OR IGNORE INTO products (id, title_fr, title_ar, description_fr, description_ar, price_dzd, original_price_dzd, category_id, sizes, colors, in_stock)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        product.id,
        product.title_fr,
        product.title_ar,
        product.description_fr,
        product.description_ar,
        product.price_dzd,
        product.original_price_dzd,
        categoryIds.get(product.category_slug) ?? null,
        JSON.stringify(product.sizes),
        JSON.stringify(product.colors),
      );
    }

    let bannersAdded = 0;
    for (const banner of DEMO_BANNERS) {
      bannersAdded += await dbRunCount(
        db,
        `INSERT OR IGNORE INTO banners (id, image_url, title_fr, title_ar, link_slug, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`,
        banner.id,
        banner.image_url,
        banner.title_fr,
        banner.title_ar,
        banner.link_slug,
      );
    }

    return NextResponse.json({ ok: true, products_added: productsAdded, banners_added: bannersAdded });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Demo seeding failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** DELETE /api/admin/seed-demo — remove only `demo-%` rows (products + banners). */
export async function DELETE(request: Request) {
  const authError = await requireAdmin(request);
  if (authError) return authError;
  try {
    const db = await getDb();
    await dbRun(db, "DELETE FROM products WHERE id LIKE 'demo-%'");
    await dbRun(db, "DELETE FROM banners WHERE id LIKE 'demo-%'");
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Demo cleanup failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
