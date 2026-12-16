import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

// Integrates `next dev` with the local Cloudflare bindings declared in
// `wrangler.jsonc` (D1 `DB`, R2 `BUCKET`) and the secrets in `.dev.vars`.
initOpenNextCloudflareForDev();

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
};
export default nextConfig;
