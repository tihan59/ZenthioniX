import type { WishlistStorage } from '../types';

export const WISHLIST_STORAGE_KEY = 'zenthionix_wishlist_v1';
const MAX_SAVED_IDS = 100;

export function readWishlist(): WishlistStorage {
  try {
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!raw) return { appIds: [], productIds: [] };
    const parsed = JSON.parse(raw) as Partial<WishlistStorage>;
    const appIds = Array.isArray(parsed.appIds)
      ? parsed.appIds.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, MAX_SAVED_IDS)
      : [];
    const productIds = Array.isArray(parsed.productIds)
      ? parsed.productIds.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, MAX_SAVED_IDS)
      : [];
    return { appIds, productIds };
  } catch {
    return { appIds: [], productIds: [] };
  }
}

export function writeWishlist(next: WishlistStorage): WishlistStorage {
  const clean: WishlistStorage = {
    appIds: Array.from(new Set(next.appIds)).slice(0, MAX_SAVED_IDS),
    productIds: Array.from(new Set(next.productIds)).slice(0, MAX_SAVED_IDS),
  };
  try {
    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage quota error
  }
  return clean;
}

export function toggleWishlistApp(current: WishlistStorage, appId: string): WishlistStorage {
  const exists = current.appIds.includes(appId);
  const nextAppIds = exists
    ? current.appIds.filter((id) => id !== appId)
    : [appId, ...current.appIds];
  return writeWishlist({ ...current, appIds: nextAppIds });
}

export function toggleWishlistProduct(current: WishlistStorage, productId: string): WishlistStorage {
  const exists = current.productIds.includes(productId);
  const nextProductIds = exists
    ? current.productIds.filter((id) => id !== productId)
    : [productId, ...current.productIds];
  return writeWishlist({ ...current, productIds: nextProductIds });
}
