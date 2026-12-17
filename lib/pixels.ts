/**
 * SSR-safe Meta (Facebook) Pixel + TikTok Pixel tracking helpers, valued in
 * DZD. A singleton config is initialized by `components/MarketingPixels.tsx`
 * from the storefront settings API (`meta_pixel_id`, `tiktok_pixel_id`,
 * `pixel_enabled`); every helper no-ops during SSR, when tracking is disabled,
 * or on `/admin` pages.
 */

export type PixelSettings = {
  meta_pixel_id?: string | null;
  tiktok_pixel_id?: string | null;
  pixel_enabled?: boolean | number | null;
};

type FbqFn = ((...args: any[]) => void) & {
  queue?: any[];
  loaded?: boolean;
  version?: string;
  push?: any;
  callMethod?: any;
};

type TtqFn = any;

declare global {
  interface Window {
    fbq?: FbqFn;
    _fbq?: FbqFn;
    ttq?: TtqFn;
    TiktokAnalyticsObject?: string;
  }
}

const META_SCRIPT_ID = 'meta-pixel-sdk';
const TIKTOK_SCRIPT_ID = 'tiktok-pixel-sdk';
const CURRENCY = 'DZD';

const state = {
  metaPixelId: '',
  tiktokPixelId: '',
  enabled: false,
  metaLoaded: false,
  tiktokLoaded: false,
};

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

function onBlockedPath(): boolean {
  return isBrowser() && window.location.pathname.startsWith('/admin');
}

/** True when pixels are configured, enabled and allowed on this path. */
export function canTrack(): boolean {
  return isBrowser() && state.enabled && !onBlockedPath();
}

/**
 * Applies the settings fetched from `GET /api/storefront` and loads the vendor
 * scripts for the configured pixel IDs. Safe to call repeatedly.
 */
export function initPixels(settings: PixelSettings | null | undefined): void {
  if (!isBrowser() || !settings) return;
  state.metaPixelId = typeof settings.meta_pixel_id === 'string' ? settings.meta_pixel_id.trim() : '';
  state.tiktokPixelId = typeof settings.tiktok_pixel_id === 'string' ? settings.tiktok_pixel_id.trim() : '';
  state.enabled = Boolean(settings.pixel_enabled) && Boolean(state.metaPixelId || state.tiktokPixelId);
  if (!state.enabled || onBlockedPath()) return;
  if (state.metaPixelId) loadMetaPixel(state.metaPixelId);
  if (state.tiktokPixelId) loadTikTokPixel(state.tiktokPixelId);
}

function loadMetaPixel(pixelId: string): void {
  if (state.metaLoaded) return;
  state.metaLoaded = true;
  // Standard Meta Pixel snippet (queues calls until fbevents.js loads).
  (function fbqSnippet(f: Window, b: Document, e: string, v: string) {
    if (f.fbq) return;
    const n: FbqFn = function fbqStub(this: unknown, ...args: unknown[]) {
      if (n.callMethod) {
        (n as unknown as { callMethod(...a: unknown[]): void }).callMethod(...args);
      } else {
        (n.queue ??= []).push(args);
      }
    };
    if (!f._fbq) f._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
    f.fbq = n;
    const t = b.createElement(e) as HTMLScriptElement;
    t.id = META_SCRIPT_ID;
    t.async = true;
    t.src = v;
    const s = b.getElementsByTagName(e)[0];
    s?.parentNode?.insertBefore(t, s);
  })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  window.fbq?.('init', pixelId);
}

function loadTikTokPixel(pixelId: string): void {
  if (state.tiktokLoaded) return;
  state.tiktokLoaded = true;
  // Standard TikTok Pixel snippet (queues calls until events.js loads).
  (function tiktokSnippet(w: any, d: Document, t: string) {
    w.TiktokAnalyticsObject = t;
    const ttq = (w[t] = w[t] || []);
    const methods = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie'];
    ttq.setAndDefer = (target: any, method: string) => {
      target[method] = (...args: unknown[]) => {
        target.push([method, ...args]);
      };
    };
    for (const method of methods) ttq.setAndDefer(ttq, method);
    ttq.load = (e: string, n?: Record<string, unknown>) => {
      const i = 'https://analytics.tiktok.com/i18n/pixel/events.js';
      ttq._i = ttq._i || {};
      ttq._i[e] = [];
      ttq._i[e]._u = i;
      ttq._t = ttq._t || {};
      ttq._t[e] = +new Date();
      ttq._o = ttq._o || {};
      ttq._o[e] = n || {};
      const o = d.createElement('script') as HTMLScriptElement;
      o.id = TIKTOK_SCRIPT_ID;
      o.type = 'text/javascript';
      o.async = true;
      o.src = `${i}?sdkid=${e}&lib=${t}`;
      const a = d.getElementsByTagName('script')[0];
      a?.parentNode?.insertBefore(o, a);
    };
    w.ttq = ttq;
  })(window, document, 'ttq');
  window.ttq?.load(pixelId);
}

/** Fires on every tracked route change. */
export function trackPageView(): void {
  if (!canTrack()) return;
  window.fbq?.('track', 'PageView');
  window.ttq?.page();
}

/** Product detail viewed. */
export function trackViewContent(product: { id: string; title?: string; price?: number }): void {
  if (!canTrack()) return;
  const value = Number(product.price) || 0;
  window.fbq?.('track', 'ViewContent', {
    content_ids: [product.id],
    content_name: product.title ?? '',
    content_type: 'product',
    value,
    currency: CURRENCY,
  });
  window.ttq?.track('ViewContent', {
    content_id: product.id,
    content_name: product.title ?? '',
    value,
    currency: CURRENCY,
  });
}

/** Product added to the cart. */
export function trackAddToCart(product: { id: string; title?: string; price?: number }, quantity = 1): void {
  if (!canTrack()) return;
  const value = (Number(product.price) || 0) * quantity;
  window.fbq?.('track', 'AddToCart', {
    content_ids: [product.id],
    content_name: product.title ?? '',
    content_type: 'product',
    value,
    currency: CURRENCY,
    num_items: quantity,
  });
  window.ttq?.track('AddToCart', {
    content_id: product.id,
    content_name: product.title ?? '',
    value,
    currency: CURRENCY,
    quantity,
  });
}

/** Checkout opened (COD form surfaced). Values in DZD. */
export function trackInitiateCheckout(value: number, numItems = 1): void {
  if (!canTrack()) return;
  const amount = Number(value) || 0;
  window.fbq?.('track', 'InitiateCheckout', {
    value: amount,
    currency: CURRENCY,
    num_items: numItems,
  });
  window.ttq?.track('InitiateCheckout', {
    value: amount,
    currency: CURRENCY,
    quantity: numItems,
  });
}

/**
 * Order confirmed. Meta `Purchase` carries `{ eventID: order_number }` and
 * TikTok `CompletePayment` carries `{ event_id: order_number }` for dedup;
 * a `sessionStorage` guard prevents duplicate events per order number.
 */
export function trackPurchase(orderNumber: string, value: number, numItems = 1): void {
  if (!canTrack() || !orderNumber) return;
  try {
    const key = `pixels:purchase:${orderNumber}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch {
    /* storage unavailable — fire anyway */
  }
  const amount = Number(value) || 0;
  window.fbq?.('track', 'Purchase', {
    value: amount,
    currency: CURRENCY,
    num_items: numItems,
  }, { eventID: orderNumber });
  window.ttq?.track('CompletePayment', {
    value: amount,
    currency: CURRENCY,
    quantity: numItems,
  }, { event_id: orderNumber });
}
