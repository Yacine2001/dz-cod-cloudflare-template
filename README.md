# DAR — Bilingual Algerian COD Storefront

Mobile-first French / Arabic Next.js App Router storefront and protected Supabase admin dashboard. The storefront uses live Supabase data; there is no local catalog fallback.

## Local setup

```bash
cp .env.example .env.local
# Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
npm install
npm run dev
```

Use Node.js 20.9+ (Next.js 16 requirement). Open http://localhost:3000.

## Supabase setup

This application targets the Supabase project with the storefront schema (`categories`, `banners`, `products`, `shipping_rates`, and `orders`). The public order submit action calls `create_public_order`, a `SECURITY DEFINER` function that inserts a pending order and returns the generated serial `order_number`. Database prices, stock, and active shipping rates are revalidated server-side before insert. The SQL is included in `supabase/migrations/20261215000100_add_public_cod_order_rpc.sql` and `supabase/migrations/20261215000200_secure_public_order_pricing.sql`; both RPC changes were applied to the connected project.

Add an administrator in Supabase Authentication (email/password). Public signup is not used by the dashboard. `/admin` and its dashboard layout verify the Supabase user session; `/admin/login` handles password sign-in. The admin client relies on the existing authenticated RLS CRUD policies for products, banners, shipping rates, and orders.

For device uploads, create a public Supabase Storage bucket named `store-images` and configure Storage INSERT policies to permit only authorized administrators (not anonymous or ordinary users) to upload under `products/` and `banners/`. Public reads are needed for storefront images. Apply policies appropriate to your project’s admin authorization model; the client uses the signed-in user’s session and cannot bypass Storage RLS. Removing a preview only removes its URL from the form; it does not delete the stored file. Uploads are compressed in the browser before sending.

The admin shipping table presents all 58 wilayas. For wilayas without a database rate yet, the editor starts at 0 DZD; save each desired fee and active setting before enabling checkout for that wilaya. The storefront only offers active rows returned from `shipping_rates`.

## Courier adapter

Set `COURIER_API_TOKEN` and `COURIER_API_URL` as server-side environment variables. Authenticated `POST /api/courier/dispatch` accepts `{ "provider": "yalidine" | "maystro", "order": { ...provider payload... } }` and forwards the JSON to the configured endpoint with bearer and API-key headers. Map the final payload and authentication headers to your courier account's current API specification before production use. The token is never exposed to browser code.

## Features

- Live banners, categories, in-stock products, and active shipping rates from Supabase.
- French / Arabic storefront, RTL in Arabic, and strictly LTR tabular DZD amounts.
- COD orders from the product detail and cart checkout, phone validation, dynamic shipping fee, WhatsApp handoff, and order-number confirmation modal.
- Protected admin login and dashboard: date-range KPIs, order search/status/delete/CSV, product CRUD with color variants/images/sizes/stock, banner CRUD, and all-58-wilaya inline delivery-rate editing.
- Courier dispatch API route, configured exclusively with server environment variables.

## Notes

Images can be external URLs or public Storage URLs stored in product color variants and banner records. The original schema does not include a customer reviews table, so the storefront shows an honest empty-state review block until one is added. Ratings, favorites, and cart contents are not persisted across sessions. Confirm courier endpoint and pricing before live fulfillment.
