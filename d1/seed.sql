-- =====================================================================
-- Demo data seeder for the DAR COD boutique — Cloudflare D1 (SQLite).
-- Matches the schema of migrations/0001_init.sql exactly:
--   products(id, title_fr, title_ar, description_fr, description_ar,
--            price_dzd, original_price_dzd, category_id, sizes, colors,
--            in_stock, created_at)
--   banners(id, image_url, title_fr, title_ar, link_slug, is_active, created_at)
--
-- * `original_price_dzd` is the compare-at price that drives the -% discount
--   badges on the storefront (there is no compare_at_price_dzd column).
-- * Banners carry FR/AR titles + CTA `link_slug`; the marketing subtitle is
--   rendered inside the 1600x700 placeholder artwork (the banners table has
--   no subtitle column, and the storefront shows its static hero note).
-- * `sizes` and `colors` are JSON strings (parsed with JSON.parse in the API).
-- * Idempotent: every statement is INSERT OR IGNORE; all demo ids start with
--   `demo-` so `DELETE ... WHERE id LIKE 'demo-%'` removes only demo rows.
--
-- Apply locally:   npx wrangler d1 execute dz-cod-store --local  --file=d1/seed.sql
-- Apply remotely:  npx wrangler d1 execute dz-cod-store --remote --file=d1/seed.sql
-- Or one click in /admin: POST /api/admin/seed-demo (DELETE removes demo rows).
-- =====================================================================

-- 6 bilingual demo products (abaya, robe, ensemble, caftan, sac, sneakers).
INSERT OR IGNORE INTO products (id, title_fr, title_ar, description_fr, description_ar, price_dzd, original_price_dzd, category_id, sizes, colors, in_stock) VALUES
  (
    'demo-01',
    'Abaya Soie Élégante',
    'عباية حرير أنيقة',
    'Abaya fluide en soie premium, coupe droite et finitions délicates. Idéale pour les journées de fête comme au quotidien.',
    'عباية انسيابية من الحرير الفاخر، قصّة مستقيمة ولمسات ناعمة. مثالية للأعياد واليوميات.',
    7900,
    9900,
    'cat-vetements',
    '["S","M","L","XL"]',
    '[{"name_fr":"Noir","name_ar":"أسود","hex":"#1F1B1A","images":["https://placehold.co/800x1000/1F1B1A/FFFFFF?text=Abaya+Noir"]},{"name_fr":"Beige","name_ar":"بيج","hex":"#C8B49A","images":["https://placehold.co/800x1000/C8B49A/2A2A2A?text=Abaya+Beige"]}]',
    1
  ),
  (
    'demo-02',
    'Robe de Soirée Amel',
    'فستان سهرة أمل',
    'Robe de soirée élégante avec broderies fines et un tombé parfait. Livraison partout en Algérie, paiement à la réception.',
    'فستان سهرة أنيق بتطريزات دقيقة وقصّة مثالية. توصيل إلى كل الجزائر والدفع عند الاستلام.',
    12500,
    15000,
    'cat-vetements',
    '["36","38","40","42","44"]',
    '[{"name_fr":"Bordeaux","name_ar":"بوردو","hex":"#7A2E3B","images":["https://placehold.co/800x1000/7A2E3B/FFFFFF?text=Robe+Bordeaux"]},{"name_fr":"Émeraude","name_ar":"زمردي","hex":"#2E5B4F","images":["https://placehold.co/800x1000/2E5B4F/FFFFFF?text=Robe+Emeraude"]}]',
    1
  ),
  (
    'demo-03',
    'Ensemble Sport Chic',
    'طقم رياضي أنيق',
    'Ensemble deux pièces confortable, tissu respirant et coupe moderne. Parfait pour un style décontracté et soigné.',
    'طقم من قطعتين مريح، قماش يتنفس وقصّة عصرية. مثالي لإطلالة كاجوال أنيقة.',
    6400,
    7800,
    'cat-vetements',
    '["S","M","L","XL"]',
    '[{"name_fr":"Gris","name_ar":"رمادي","hex":"#6E6E6E","images":["https://placehold.co/800x1000/6E6E6E/FFFFFF?text=Ensemble+Gris"]},{"name_fr":"Noir","name_ar":"أسود","hex":"#20211F","images":["https://placehold.co/800x1000/20211F/FFFFFF?text=Ensemble+Noir"]}]',
    1
  ),
  (
    'demo-04',
    'Caftan Traditionnel Dalia',
    'قفطان تقليدي داليا',
    'Caftan traditionnel brodé main, brocart de qualité et doublure douce. Un classique intemporel pour vos grandes occasions.',
    'قفطان تقليدي مطرّز يدويًا، ديباج فاخر وبطانة ناعمة. قطعة خالدة لمناسباتكم الكبيرة.',
    18900,
    22000,
    'cat-vetements',
    '["36","38","40","42","44"]',
    '[{"name_fr":"Vert Royal","name_ar":"أخضر ملكي","hex":"#1E4D3B","images":["https://placehold.co/800x1000/1E4D3B/FFFFFF?text=Caftan+Vert"]},{"name_fr":"Doré","name_ar":"ذهبي","hex":"#B98A3C","images":["https://placehold.co/800x1000/B98A3C/2A2A2A?text=Caftan+Dore"]}]',
    1
  ),
  (
    'demo-05',
    'Sac à Main Cuir Selma',
    'حقيبة جلد سلمى',
    'Sac à main en cuir véritable, finitions dorées et bandoulière réglable. Livraison rapide vers les 58 wilayas.',
    'حقيبة يد من الجلد الطبيعي، لمسات ذهبية وحزام قابل للتعديل. توصيل سريع إلى 58 ولاية.',
    5400,
    6900,
    'cat-accessoires',
    '[]',
    '[{"name_fr":"Camel","name_ar":"كامل","hex":"#B98A5C","images":["https://placehold.co/800x1000/B98A5C/2A2A2A?text=Sac+Camel"]},{"name_fr":"Noir","name_ar":"أسود","hex":"#1F1B1A","images":["https://placehold.co/800x1000/1F1B1A/FFFFFF?text=Sac+Noir"]}]',
    1
  ),
  (
    'demo-06',
    'Sneakers Urban Nour',
    'حذاء رياضي عصري نور',
    'Sneakers légères et confortables, semelle amortissante et design urbain. Tailles 36 à 44 disponibles.',
    'حذاء رياضي خفيف ومريح، نعل مبطّن وتصميم عصري. المقاسات من 36 إلى 44 متوفرة.',
    8900,
    11000,
    'cat-chaussures',
    '["36","38","40","42","44"]',
    '[{"name_fr":"Blanc","name_ar":"أبيض","hex":"#F2F2F2","images":["https://placehold.co/800x1000/F2F2F2/2A2A2A?text=Sneakers+Blanc"]},{"name_fr":"Noir","name_ar":"أسود","hex":"#1F1B1A","images":["https://placehold.co/800x1000/1F1B1A/FFFFFF?text=Sneakers+Noir"]}]',
    1
  );

-- 2 sliding storefront banners (FR/AR titles, CTA link_slug, wide artwork
-- carrying the marketing subtitle — banners table has no subtitle column).
INSERT OR IGNORE INTO banners (id, image_url, title_fr, title_ar, link_slug, is_active) VALUES
  (
    'demo-banner-1',
    'https://placehold.co/1600x700/1E4D3B/FFFFFF?text=Nouvelle+Collection+-+Livraison+partout+en+Algerie',
    'Nouvelle Collection Été',
    'مجموعة الصيف الجديدة',
    'vetements',
    1
  ),
  (
    'demo-banner-2',
    'https://placehold.co/1600x700/B45309/FFFFFF?text=Promo+-30%25+sur+une+selection',
    'Promo Spéciale · Jusqu’à -30%',
    'تخفيضات خاصة · خصم حتى 30٪',
    'accessoires',
    1
  );
