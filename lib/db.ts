import { parseJson } from './cloudflare';

/**
 * Row ↔ view mapping for the D1 tables. SQLite stores arrays/objects as JSON
 * TEXT columns (`sizes`, `colors`, `items`, `communes`, `stopdesks`), so rows
 * are serialized with JSON.stringify on write and parsed with JSON.parse on
 * read. "View" objects are what the REST APIs return to the browser.
 */

export type ProductColor = { name_fr: string; name_ar: string; hex: string; images: string[] };

export type ProductRow = {
  id: string;
  title_fr: string;
  title_ar: string;
  description_fr: string;
  description_ar: string;
  price_dzd: number;
  original_price_dzd: number | null;
  category_id: string | null;
  sizes: string;
  colors: string;
  in_stock: number;
  created_at: string;
};

export type ProductView = {
  id: string;
  title_fr: string;
  title_ar: string;
  description_fr: string;
  description_ar: string;
  price_dzd: number;
  original_price_dzd: number | null;
  category_id: string | null;
  sizes: string[];
  colors: ProductColor[];
  in_stock: boolean;
  created_at: string;
};

export function mapProduct(row: ProductRow): ProductView {
  return {
    id: row.id,
    title_fr: row.title_fr,
    title_ar: row.title_ar,
    description_fr: row.description_fr ?? '',
    description_ar: row.description_ar ?? '',
    price_dzd: Number(row.price_dzd) || 0,
    original_price_dzd: row.original_price_dzd == null ? null : Number(row.original_price_dzd),
    category_id: row.category_id ?? null,
    sizes: parseJson<string[]>(row.sizes, []).filter((size): size is string => typeof size === 'string'),
    colors: parseJson<ProductColor[]>(row.colors, []).map((color) => ({
      name_fr: String(color?.name_fr ?? ''),
      name_ar: String(color?.name_ar ?? ''),
      hex: String(color?.hex ?? '#C8B49A'),
      images: Array.isArray(color?.images) ? color.images.filter((image): image is string => typeof image === 'string') : [],
    })),
    in_stock: Boolean(row.in_stock),
    created_at: row.created_at,
  };
}

export type ProductInput = {
  title_fr?: unknown;
  title_ar?: unknown;
  description_fr?: unknown;
  description_ar?: unknown;
  price_dzd?: unknown;
  original_price_dzd?: unknown;
  category_id?: unknown;
  sizes?: unknown;
  colors?: unknown;
  in_stock?: unknown;
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * Validates and serializes the admin product form payload (shared by POST and
 * PUT): array fields are stored as JSON strings with JSON.stringify.
 */
export function serializeProductPayload(payload: ProductInput): { values: Record<string, unknown>; error: string | null } {
  const values: Record<string, unknown> = {};
  if (payload.title_fr !== undefined) {
    const title = text(payload.title_fr);
    if (!title) return { values, error: 'Le titre français est requis.' };
    values.title_fr = title;
  }
  if (payload.title_ar !== undefined) {
    const title = text(payload.title_ar);
    if (!title) return { values, error: 'العنوان بالعربية مطلوب.' };
    values.title_ar = title;
  }
  if (payload.description_fr !== undefined) values.description_fr = text(payload.description_fr);
  if (payload.description_ar !== undefined) values.description_ar = text(payload.description_ar);
  if (payload.price_dzd !== undefined) {
    const price = Number(payload.price_dzd);
    if (!Number.isFinite(price) || price < 0) return { values, error: 'Prix DZD invalide.' };
    values.price_dzd = Math.round(price);
  }
  if (payload.original_price_dzd !== undefined) {
    const price = payload.original_price_dzd == null || payload.original_price_dzd === '' ? null : Number(payload.original_price_dzd);
    if (price != null && (!Number.isFinite(price) || price < 0)) return { values, error: 'Ancien prix invalide.' };
    values.original_price_dzd = price == null ? null : Math.round(price);
  }
  if (payload.category_id !== undefined) values.category_id = text(payload.category_id) || null;
  if (payload.sizes !== undefined) {
    const sizes = Array.isArray(payload.sizes) ? payload.sizes : parseJson<unknown[]>(payload.sizes, []);
    values.sizes = JSON.stringify((Array.isArray(sizes) ? sizes : []).map((size) => text(size)).filter(Boolean));
  }
  if (payload.colors !== undefined) {
    const colors = Array.isArray(payload.colors) ? payload.colors : parseJson<unknown[]>(payload.colors, []);
    const clean: ProductColor[] = (Array.isArray(colors) ? colors : [])
      .filter((color): color is Record<string, unknown> => Boolean(color) && typeof color === 'object')
      .map((color) => ({
        name_fr: text(color.name_fr),
        name_ar: text(color.name_ar),
        hex: text(color.hex) || '#C8B49A',
        images: (Array.isArray(color.images) ? color.images : parseJson<unknown[]>(color.images, []))
          .map((image) => text(image))
          .filter(Boolean),
      }))
      .filter((color) => color.name_fr || color.name_ar || color.images.length > 0);
    values.colors = JSON.stringify(clean);
  }
  if (payload.in_stock !== undefined) values.in_stock = payload.in_stock ? 1 : 0;
  return { values, error: null };
}

export type OrderItem = {
  product_id: string;
  title_fr: string;
  title_ar: string;
  quantity: number;
  unit_price_dzd: number;
  size: string;
  color_fr: string;
  color_ar: string;
};

export type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';

export const ORDER_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

export type OrderRow = {
  id: string;
  order_number: string;
  customer_name: string;
  phone: string;
  wilaya_code: number;
  wilaya_name: string;
  delivery_type: 'home' | 'stopdesk';
  commune: string | null;
  address: string | null;
  stopdesk_id: string | null;
  stopdesk_name: string | null;
  items: string;
  subtotal_dzd: number;
  shipping_dzd: number;
  shipping_fee_dzd: number;
  total_dzd: number;
  notes: string | null;
  status: OrderStatus;
  courier_provider: string | null;
  tracking_code: string | null;
  bordereau_url: string | null;
  courier_status: string;
  created_at: string;
};

export type OrderView = Omit<OrderRow, 'items'> & { items: OrderItem[] };

export function mapOrder(row: OrderRow): OrderView {
  return { ...row, items: parseJson<OrderItem[]>(row.items, []) };
}

export type RateRow = {
  wilaya_code: number;
  wilaya_name_fr: string;
  wilaya_name_ar: string;
  home_price_dzd: number;
  desk_price_dzd: number;
  is_active: number;
  communes: string;
  stopdesks: string;
  updated_at: string;
};

export type RateView = {
  wilaya_code: number;
  wilaya_name_fr: string;
  wilaya_name_ar: string;
  home_price_dzd: number;
  desk_price_dzd: number;
  is_active: boolean;
  communes: unknown[];
  stopdesks: unknown[];
  updated_at: string;
};

export function mapRate(row: RateRow): RateView {
  return {
    wilaya_code: Number(row.wilaya_code),
    wilaya_name_fr: row.wilaya_name_fr,
    wilaya_name_ar: row.wilaya_name_ar ?? '',
    home_price_dzd: Number(row.home_price_dzd) || 0,
    desk_price_dzd: Number(row.desk_price_dzd) || 0,
    is_active: Boolean(row.is_active),
    communes: parseJson<unknown[]>(row.communes, []),
    stopdesks: parseJson<unknown[]>(row.stopdesks, []),
    updated_at: row.updated_at,
  };
}

export type SettingsRow = {
  id: number;
  active_courier: string;
  sender_wilaya_id: number;
  free_shipping_threshold_dzd: number | null;
  last_synced_at: string | null;
  updated_at: string;
  meta_pixel_id: string | null;
  tiktok_pixel_id: string | null;
  pixel_enabled: number;
};

export type SettingsView = {
  id: number;
  active_courier: string;
  sender_wilaya_id: number;
  free_shipping_threshold_dzd: number | null;
  last_synced_at: string | null;
  updated_at: string;
  meta_pixel_id: string | null;
  tiktok_pixel_id: string | null;
  pixel_enabled: boolean;
};

export function mapSettings(row: SettingsRow): SettingsView {
  return {
    id: Number(row.id),
    active_courier: row.active_courier,
    sender_wilaya_id: Number(row.sender_wilaya_id),
    free_shipping_threshold_dzd: row.free_shipping_threshold_dzd == null ? null : Number(row.free_shipping_threshold_dzd),
    last_synced_at: row.last_synced_at ?? null,
    updated_at: row.updated_at,
    meta_pixel_id: row.meta_pixel_id ?? null,
    tiktok_pixel_id: row.tiktok_pixel_id ?? null,
    pixel_enabled: Boolean(row.pixel_enabled),
  };
}

export type BannerInput = {
  image_url?: unknown;
  title_fr?: unknown;
  title_ar?: unknown;
  link_slug?: unknown;
  is_active?: unknown;
};

const bannerText = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export function serializeBannerPayload(payload: BannerInput): { values: Record<string, unknown>; error: string | null } {
  const values: Record<string, unknown> = {};
  if (payload.image_url !== undefined) {
    const url = bannerText(payload.image_url);
    if (!url) return { values, error: "L'URL de l'image est requise." };
    values.image_url = url;
  }
  if (payload.title_fr !== undefined) {
    const title = bannerText(payload.title_fr);
    if (!title) return { values, error: 'Le titre français est requis.' };
    values.title_fr = title;
  }
  if (payload.title_ar !== undefined) {
    const title = bannerText(payload.title_ar);
    if (!title) return { values, error: 'العنوان بالعربية مطلوب.' };
    values.title_ar = title;
  }
  if (payload.link_slug !== undefined) {
    const slug = bannerText(payload.link_slug);
    if (!slug) return { values, error: 'Le slug de lien est requis.' };
    values.link_slug = slug;
  }
  if (payload.is_active !== undefined) values.is_active = payload.is_active ? 1 : 0;
  return { values, error: null };
}

export type BannerRow = {
  id: string;
  image_url: string;
  title_fr: string;
  title_ar: string;
  link_slug: string;
  is_active: number;
  created_at: string;
};

export type BannerView = {
  id: string;
  image_url: string;
  title_fr: string;
  title_ar: string;
  link_slug: string;
  is_active: boolean;
  created_at: string;
};

export function mapBanner(row: BannerRow): BannerView {
  return { ...row, is_active: Boolean(row.is_active) };
}

export type CategoryRow = {
  id: string;
  name_fr: string;
  name_ar: string;
  slug: string;
  display_order: number;
  created_at: string;
};

export type CategoryView = {
  id: string;
  name_fr: string;
  name_ar: string;
  slug: string;
  display_order: number;
  created_at: string;
};

export function mapCategory(row: CategoryRow): CategoryView {
  return { ...row, display_order: Number(row.display_order) || 0 };
}
