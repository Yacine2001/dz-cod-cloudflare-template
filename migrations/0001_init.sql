-- =====================================================================
-- D1 (SQLite) schema for the DAR COD store — replaces the former
-- Supabase/Postgres schema. Apply with:
--   npx wrangler d1 execute dz-cod-store --remote --file=migrations/0001_init.sql
-- Array/object columns (sizes, colors, items, communes, stopdesks) are
-- stored as JSON TEXT and round-trip through JSON.stringify/JSON.parse
-- in the API layer.
-- =====================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name_fr TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS banners (
  id TEXT PRIMARY KEY,
  image_url TEXT NOT NULL,
  title_fr TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  link_slug TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  title_fr TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  description_fr TEXT NOT NULL DEFAULT '',
  description_ar TEXT NOT NULL DEFAULT '',
  price_dzd INTEGER NOT NULL,
  original_price_dzd INTEGER,
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  sizes TEXT NOT NULL DEFAULT '[]',
  colors TEXT NOT NULL DEFAULT '[]',
  in_stock INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS shipping_rates (
  wilaya_code INTEGER PRIMARY KEY,
  wilaya_name_fr TEXT NOT NULL,
  wilaya_name_ar TEXT NOT NULL DEFAULT '',
  home_price_dzd INTEGER NOT NULL DEFAULT 0,
  desk_price_dzd INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 0,
  communes TEXT NOT NULL DEFAULT '[]',
  stopdesks TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  wilaya_code INTEGER NOT NULL,
  wilaya_name TEXT NOT NULL DEFAULT '',
  delivery_type TEXT NOT NULL DEFAULT 'home' CHECK (delivery_type IN ('home', 'stopdesk')),
  commune TEXT,
  address TEXT,
  stopdesk_id TEXT,
  stopdesk_name TEXT,
  items TEXT NOT NULL DEFAULT '[]',
  subtotal_dzd INTEGER NOT NULL,
  shipping_dzd INTEGER NOT NULL,
  shipping_fee_dzd INTEGER NOT NULL,
  total_dzd INTEGER NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled')),
  courier_provider TEXT,
  tracking_code TEXT,
  bordereau_url TEXT,
  courier_status TEXT NOT NULL DEFAULT 'pending_dispatch',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS courier_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  active_courier TEXT NOT NULL DEFAULT 'manual' CHECK (active_courier IN ('manual', 'yalidine', 'maystro', 'dhd')),
  sender_wilaya_id INTEGER NOT NULL DEFAULT 16,
  free_shipping_threshold_dzd INTEGER,
  last_synced_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  meta_pixel_id TEXT,
  tiktok_pixel_id TEXT,
  pixel_enabled INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_products_created_at ON products (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_in_stock ON products (in_stock);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_courier_status ON orders (courier_status);
CREATE INDEX IF NOT EXISTS idx_shipping_rates_active ON shipping_rates (is_active);

INSERT INTO courier_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Starter catalogue categories (safe to edit in the admin dashboard).
INSERT INTO categories (id, name_fr, name_ar, slug, display_order) VALUES
  ('cat-vetements', 'Vêtements', 'الملابس', 'vetements', 1),
  ('cat-chaussures', 'Chaussures', 'الأحذية', 'chaussures', 2),
  ('cat-accessoires', 'Accessoires', 'الإكسسوارات', 'accessoires', 3)
ON CONFLICT (slug) DO NOTHING;

-- All 58 wilayas pre-seeded (inactive until fees are set or synced).
INSERT INTO shipping_rates (wilaya_code, wilaya_name_fr, wilaya_name_ar) VALUES
  (1, 'Adrar', 'أدرار'),
  (2, 'Chlef', 'الشلف'),
  (3, 'Laghouat', 'الأغواط'),
  (4, 'Oum El Bouaghi', 'أم البواقي'),
  (5, 'Batna', 'باتنة'),
  (6, 'Béjaïa', 'بجاية'),
  (7, 'Biskra', 'بسكرة'),
  (8, 'Béchar', 'بشار'),
  (9, 'Blida', 'البليدة'),
  (10, 'Bouira', 'البويرة'),
  (11, 'Tamanrasset', 'تمنراست'),
  (12, 'Tébessa', 'تبسة'),
  (13, 'Tlemcen', 'تلمسان'),
  (14, 'Tiaret', 'تيارت'),
  (15, 'Tizi Ouzou', 'تيزي وزو'),
  (16, 'Alger', 'الجزائر'),
  (17, 'Djelfa', 'الجلفة'),
  (18, 'Jijel', 'جيجل'),
  (19, 'Sétif', 'سطيف'),
  (20, 'Saïda', 'سعيدة'),
  (21, 'Skikda', 'سكيكدة'),
  (22, 'Sidi Bel Abbès', 'سيدي بلعباس'),
  (23, 'Annaba', 'عنابة'),
  (24, 'Guelma', 'قالمة'),
  (25, 'Constantine', 'قسنطينة'),
  (26, 'Médéa', 'المدية'),
  (27, 'Mostaganem', 'مستغانم'),
  (28, 'M’Sila', 'المسيلة'),
  (29, 'Mascara', 'معسكر'),
  (30, 'Ouargla', 'ورقلة'),
  (31, 'Oran', 'وهران'),
  (32, 'El Bayadh', 'البيض'),
  (33, 'Illizi', 'إليزي'),
  (34, 'Bordj Bou Arréridj', 'برج بوعريريج'),
  (35, 'Boumerdès', 'بومرداس'),
  (36, 'El Tarf', 'الطارف'),
  (37, 'Tindouf', 'تندوف'),
  (38, 'Tissemsilt', 'تيسمسيلت'),
  (39, 'El Oued', 'الوادي'),
  (40, 'Khenchela', 'خنشلة'),
  (41, 'Souk Ahras', 'سوق أهراس'),
  (42, 'Tipaza', 'تيبازة'),
  (43, 'Mila', 'ميلة'),
  (44, 'Aïn Defla', 'عين الدفلى'),
  (45, 'Naâma', 'النعامة'),
  (46, 'Aïn Témouchent', 'عين تموشنت'),
  (47, 'Ghardaïa', 'غرداية'),
  (48, 'Relizane', 'غليزان'),
  (49, 'Timimoun', 'تيميمون'),
  (50, 'Bordj Badji Mokhtar', 'برج باجي مختار'),
  (51, 'Ouled Djellal', 'أولاد جلال'),
  (52, 'Béni Abbès', 'بني عباس'),
  (53, 'In Salah', 'عين صالح'),
  (54, 'In Guezzam', 'عين قزام'),
  (55, 'Touggourt', 'تقرت'),
  (56, 'Djanet', 'جانت'),
  (57, 'El M’Ghair', 'المغير'),
  (58, 'El Meniaa', 'المنيعة')
ON CONFLICT (wilaya_code) DO NOTHING;
