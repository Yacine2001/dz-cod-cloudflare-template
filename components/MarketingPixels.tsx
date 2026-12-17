'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { initPixels, trackPageView } from '@/lib/pixels';

/**
 * Loads the Meta + TikTok pixel configuration from the storefront settings
 * API (`GET /api/storefront` → `settings.meta_pixel_id` / `tiktok_pixel_id` /
 * `pixel_enabled`) and tracks page views on every route change. Never fires
 * on `/admin` paths or when pixel tracking is disabled.
 */
export default function MarketingPixels() {
  const pathname = usePathname();
  const loadedRef = useRef(false);

  useEffect(() => {
    if (pathname?.startsWith('/admin')) return;
    if (loadedRef.current) {
      trackPageView();
      return;
    }
    loadedRef.current = true;
    let cancelled = false;
    fetch('/api/storefront', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled) return;
        initPixels(data?.settings ?? null);
        trackPageView();
      })
      .catch(() => {
        /* pixels are optional — never break the storefront */
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return null;
}
