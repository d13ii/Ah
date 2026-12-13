export const DEFAULT_STORE_FALLBACK_NAME = 'متجر المبيعات والصيانة';
export const STORE_NAME_CACHE_KEY = 'store_brand_name_v1';
const LEGACY_BRAND_NAME = 'تاج موبايل';

export function resolveStoreName(rawName?: string | null): string {
  const cleaned = (rawName || '').trim();
  if (!cleaned || cleaned === LEGACY_BRAND_NAME) {
    return DEFAULT_STORE_FALLBACK_NAME;
  }
  return cleaned;
}

export function getCachedStoreName(): string {
  try {
    const saved = localStorage.getItem(STORE_NAME_CACHE_KEY);
    return resolveStoreName(saved);
  } catch {
    return DEFAULT_STORE_FALLBACK_NAME;
  }
}

export function setCachedStoreName(rawName?: string | null): string {
  const resolved = resolveStoreName(rawName);
  try {
    if (resolved === DEFAULT_STORE_FALLBACK_NAME) {
      localStorage.removeItem(STORE_NAME_CACHE_KEY);
    } else {
      localStorage.setItem(STORE_NAME_CACHE_KEY, resolved);
    }
    if (typeof document !== 'undefined') {
      document.title = resolved;
      const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
      if (appleTitle) {
        appleTitle.setAttribute('content', resolved);
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('store-brand-updated', { detail: resolved }));
    }
  } catch {
    // Ignore storage error
  }
  return resolved;
}
