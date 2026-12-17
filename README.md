# DAR — Bilingual Algerian COD Storefront

Mobile-first French / Arabic Next.js App Router storefront and protected admin dashboard, 100% on Cloudflare: **D1** (SQLite) for data (`env.DB`), **R2** for images (`env.BUCKET`), and a signed **HttpOnly cookie** for `/admin` authentication. Deployed with [`@opennextjs/cloudflare`](https://opennext.js.org/cloudflare). The storefront reads live data from D1 through `GET /api/storefront`; there is no local catalog fallback.

## Stack

- Next.js 16 (App Router) + React 19, built and served as a Cloudflare Worker via `@opennextjs/cloudflare`.
- Cloudflare D1 (`env.DB`) — `categories`, `banners`, `products`, `shipping_rates`, `orders`, `courier_settings` (schema in `migrations/0001_init.sql`). Array/object columns (`sizes`, `colors`, `items`, `communes`, `stopdesks`) are JSON `TEXT` columns round-tripped with `JSON.stringify`/`JSON.parse`.
- Cloudflare R2 (`env.BUCKET`) — product and banner images, uploaded from `/admin` and served from `R2_PUBLIC_URL`.
- Signed HMAC-SHA256 `admin_session` cookie (Web Crypto, `HttpOnly; Secure; SameSite=Lax`, 7-day expiry) protecting `/admin`, `/api/admin/*`, and `/api/yalidine/*`.

## Local setup

```bash
npm install
cp .dev.vars.example .dev.vars   # fill in ADMIN_PASSWORD, AUTH_SECRET, R2_PUBLIC_URL, YALIDINE_*
npx wrangler d1 execute dz-cod-store --local --file=migrations/0001_init.sql
npm run dev
```

Use Node.js 20.9+ (Next.js 16 requirement). Open http://localhost:3000. `next dev` is integrated with the local bindings declared in `wrangler.jsonc` through `initOpenNextCloudflareForDev()`, so `env.DB` (local SQLite under `.wrangler/state`) and the `.dev.vars` secrets work exactly like production.

## Cloudflare setup

1. **D1**: `npx wrangler d1 create dz-cod-store` and put the returned `database_id` into `wrangler.jsonc`. Apply the schema: `npx wrangler d1 execute dz-cod-store --remote --file=migrations/0001_init.sql`.
2. **R2**: `npx wrangler r2 bucket create dz-cod-store-images` (bucket name must match `wrangler.jsonc`), and make it publicly readable (custom domain or r2.dev URL). Set `R2_PUBLIC_URL` to that base URL.
3. **Secrets** (Workers secrets, never in the client bundle):

   ```bash
   npx wrangler secret put ADMIN_PASSWORD   # /admin password
   npx wrangler secret put AUTH_SECRET      # long random string, HMAC key of admin_session
   npx wrangler secret put R2_PUBLIC_URL
   npx wrangler secret put YALIDINE_API_ID
   npx wrangler secret put YALIDINE_API_TOKEN
   ```

4. **Deploy**: `npm run deploy` (builds the OpenNext worker and deploys with wrangler). `npm run preview` runs it locally with `wrangler dev`. `npm run build` performs a plain `next build` (type-check included).

## Authentication

`POST /api/admin/login` accepts `{ "password" }`, compares it against `ADMIN_PASSWORD` with a constant-time check, and issues the signed `admin_session` cookie (`expiresAt.HMAC-SHA256` over `AUTH_SECRET`, 7-day expiry). `POST /api/admin/logout` clears it. `proxy.ts` plus every API handler verify the signature with `crypto.subtle`; `/admin/login` is the only unauthenticated admin page. Configure at least `ADMIN_PASSWORD` and `AUTH_SECRET`, otherwise `/admin` reports that authentication is not configured.

## REST API

| Route | Methods | Description |
| --- | --- | --- |
| `/api/storefront` | GET | Public payload: active products (`in_stock = 1`), active `shipping_rates` (with JSON `communes`/`stopdesks` parsed), `courier_settings` (`id = 1`), categories, active banners. |
| `/api/orders` | POST | Public COD checkout. Validates the Algerian phone (`05`/`06`/`07` + 8 digits), re-prices every line from `products`, computes `shipping_fee_dzd` from `shipping_rates` (honoring `free_shipping_threshold_dzd`), inserts into `orders` with an `ORD-YYMMDD-XXXX` code and returns `{ order_id, order_number, subtotal_dzd, shipping_fee_dzd, total_dzd }`. |
| `/api/admin/products` | GET/POST | Catalogue CRUD. |
| `/api/admin/products/[id]` | PUT/DELETE | Catalogue CRUD. |
| `/api/admin/orders` | GET | Order list. |
| `/api/admin/orders/[id]` | PATCH/DELETE | Status, courier tracking, delete. |
| `/api/admin/settings` | GET/PUT | `courier_settings` singleton (courier, free-shipping threshold, pixels). |
| `/api/admin/shipping-rates` | GET/PUT | All 58 wilaya rates; `communes`/`stopdesks` JSON columns preserved. |
| `/api/admin/banners`, `/api/admin/categories` | GET/POST + `[id]` PUT/DELETE | Hero banners and categories. |
| `/api/admin/upload` | POST | `multipart/form-data` image → R2 at `{folder}/{timestamp}-{filename}`, returns `{ url: `${R2_PUBLIC_URL}/${key}` }`. |
| `/api/yalidine/sync` | POST | Yalidine sync: `?step=fees&start=1&end=20` (also 21–40, 41–58) and `?step=centers` (see below). |
| `/api/yalidine/dispatch` | POST | Chunked Yalidine dispatch (see below). |

All `/api/admin/*` and `/api/yalidine/*` routes (except login/logout) require the `admin_session` cookie.

## Courier adapter (Yalidine)

Set `YALIDINE_API_ID` and `YALIDINE_API_TOKEN` (headers `X-API-ID` / `X-API-TOKEN` against `https://api.yalidine.app/v1`).

- `POST /api/yalidine/sync?step=fees&start=1&end=20` (also `21–40`, `41–58`) loops `to_wilaya_id` from `start` to `end`, calling `GET /v1/fees/?from_wilaya_id=${sender_wilaya_id}&to_wilaya_id=${toWilayaId}` one wilaya at a time (`sender_wilaya_id` comes from `courier_settings`). Each response's `second-quota-left` / `minute-quota-left` headers are honored: on HTTP `429` or `minute-quota-left = 0` the route returns `{ ok: false, rate_limited: true, failed_wilaya, updated_count }` and the admin UI waits 60s before resuming from `failed_wilaya`; otherwise it waits 250ms (1100ms when `second-quota-left <= 1`). `per_commune` (array or object) is normalized into the JSON `communes` column (`{ id, name, home_fee, desk_fee }`), and the primary positive Home rate (`express_home`/`home_fee`, else the mode across communes) and Stop Desk rate (`express_desk`/`desk_fee`, else mode) are written to `home_price_dzd`/`desk_price_dzd` with `is_active = 1` — missing rates are never replaced with hardcoded fallbacks.
- `POST /api/yalidine/sync?step=centers` paginates `GET /v1/centers/` via `has_more`/`next_page`, groups Stop Desk centers per wilaya into the JSON `stopdesks` column (`{ id, name, address, commune_id, commune_name }`), and updates `courier_settings.last_synced_at` (`id = 1`).
- The `/admin` **Livraison & Yalidine** card drives both steps ("Synchroniser avec Yalidine") with live progress and an automatic 60s rate-limit countdown & resume, plus the **Wilaya de départ** selector.
- `POST /api/yalidine/dispatch` with `{ "order_ids": [...] }` (defaults to every `pending_dispatch` order) builds Yalidine parcels from `orders` and posts them to `/v1/parcels/` in chunks of 100, writing `tracking_code`, `bordereau_url`, `courier_provider = 'yalidine'`, and `courier_status` back to `orders`. Map the parcel fields to your courier account's current API specification before production use. API credentials never reach browser code.

## Marketing Pixels (Meta + TikTok)

The `/admin` **Marketing Pixels** card stores `meta_pixel_id`, `tiktok_pixel_id`, and `pixel_enabled` in `courier_settings` (`id = 1`). `lib/pixels.ts` + `components/MarketingPixels.tsx` load those settings from `GET /api/storefront`, inject the Meta Pixel and TikTok Pixel scripts, and track five SSR-safe events in **DZD** (`currency: 'DZD'`):

| Event | Meta | TikTok | Fired on |
| --- | --- | --- | --- |
| Page view | `PageView` | `page()` | every route change |
| Product view | `ViewContent` | `ViewContent` | opening a product |
| Add to cart | `AddToCart` | `AddToCart` | adding a product to the cart |
| Checkout open | `InitiateCheckout` | `InitiateCheckout` | "Commander maintenant" or opening the cart drawer with items |
| Order confirmed | `Purchase` (`eventID: order_number`) | `CompletePayment` (`event_id: order_number`) | successful COD checkout, deduplicated per order number via `sessionStorage` |

No event is ever sent on `/admin` pages or while `pixel_enabled` is false.

## Features

- Live banners, categories, in-stock products, and active shipping rates from D1.
- French / Arabic storefront, RTL in Arabic, and strictly LTR tabular DZD amounts.
- COD orders from the product detail and cart checkout, phone validation, dynamic shipping fee (free above the configured threshold), WhatsApp handoff, and order-number confirmation modal.
- Protected admin login and dashboard: date-range KPIs, order search/status/delete/CSV, product CRUD with color variants/images/sizes/stock (R2 uploads), banner CRUD, and all-58-wilaya inline delivery-rate editing.
- Yalidine sync & dispatch API routes backed by D1, and configurable Meta + TikTok Pixel tracking in DZD (`courier_settings` pixels).

## Demo data

To preview a storefront without entering products by hand, open `/admin` → **Catalogue produits** → **Charger démo boutique**. It seeds 6 bilingual demo products (`demo-01`…`demo-06` — abaya, robe, ensemble, caftan, sac, sneakers with FR/AR copy, DZD prices + compare-at discounts, letter & numeric sizes, colored variants with images) and 2 sliding banners (`demo-banner-1/2`) via `INSERT OR IGNORE`, so it is safe to run repeatedly. **Supprimer démo** removes exactly those `demo-%` records (products and banners) — real client data is never touched. The same data ships as `d1/seed.sql` for `npx wrangler d1 execute dz-cod-store --local --file=d1/seed.sql` (or `--remote`); the one-click API is `POST`/`DELETE /api/admin/seed-demo` behind the admin session.

## Notes

Images can be external URLs or public R2 URLs stored in product color variants and banner records. Removing a preview only removes its URL from the form; it does not delete the stored object. Uploads are compressed in the browser before sending. The schema has no customer reviews table, so the storefront shows an honest empty-state review block until one is added. Ratings, favorites, and cart contents are not persisted across sessions. Confirm courier endpoints and pricing before live fulfillment.
