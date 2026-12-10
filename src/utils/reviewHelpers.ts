import type { PublicAppReview, ServiceInquiry } from '../types';

export const MAX_SCREENSHOTS = 6;
export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024; // 5 MB each

const SAFE_SCREENSHOT_PATH_RE = /^\/api\/screenshots\/[a-zA-Z0-9._-]+\.(png|jpe?g|webp)$/;

export function isSafeScreenshotUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 300 || trimmed.includes('..') || /\s/.test(trimmed)) {
    return false;
  }
  if (SAFE_SCREENSHOT_PATH_RE.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export const SHOP_REVIEW_PREFIX = 'shop:';

export function toShopReviewTargetId(productId: string): string {
  const clean = productId.trim();
  return clean.startsWith(SHOP_REVIEW_PREFIX) ? clean : `${SHOP_REVIEW_PREFIX}${clean}`;
}

export function isShopReviewTargetId(targetId: string): boolean {
  return targetId.startsWith(SHOP_REVIEW_PREFIX);
}

/**
 * Projects an approved app or shop review inquiry to a strictly minimal public record.
 * Never exposes private fields such as contactValue (email/phone), adminNote, status,
 * targetScope, or cybersecurity service inquiries.
 */
export function toPublicReview(item: ServiceInquiry): PublicAppReview | null {
  if (
    (item.kind !== 'app_review' && item.kind !== 'shop_review') ||
    item.isPublic !== true ||
    !item.appId
  ) {
    return null;
  }
  const authorName = (item.name || '').trim() || 'Anonymous User';
  const comment = (item.message || '').trim();
  if (!comment) return null;

  return {
    id: item.id,
    appId: item.appId,
    appName: item.appName || '',
    appVersion: item.appVersion || '',
    authorName,
    ...(typeof item.rating === 'number' && item.rating >= 1 && item.rating <= 5
      ? { rating: Math.round(item.rating) }
      : {}),
    comment,
    createdAt: item.createdAt,
  };
}

export function filterPublicReviewsForApp(
  inquiries: readonly ServiceInquiry[],
  appId: string,
): PublicAppReview[] {
  const targetId = appId.trim();
  if (!targetId) return [];
  const results: PublicAppReview[] = [];
  for (const item of inquiries) {
    if (item.appId !== targetId) continue;
    const pub = toPublicReview(item);
    if (pub) results.push(pub);
  }
  return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function filterPublicReviewsForShopProduct(
  inquiries: readonly ServiceInquiry[],
  productId: string,
): PublicAppReview[] {
  const targetId = toShopReviewTargetId(productId);
  const results: PublicAppReview[] = [];
  for (const item of inquiries) {
    if (item.kind !== 'shop_review' || item.appId !== targetId) continue;
    const pub = toPublicReview(item);
    if (pub) results.push(pub);
  }
  return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function filterAllPublicShopReviews(
  inquiries: readonly ServiceInquiry[],
): PublicAppReview[] {
  const results: PublicAppReview[] = [];
  for (const item of inquiries) {
    if (item.kind !== 'shop_review') continue;
    const pub = toPublicReview(item);
    if (pub) results.push(pub);
  }
  return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function summarizeReviewRatings(reviews: readonly PublicAppReview[]): {
  totalCount: number;
  ratedCount: number;
  averageRating: number | null;
} {
  let ratedCount = 0;
  let sum = 0;
  for (const r of reviews) {
    if (typeof r.rating === 'number' && Number.isFinite(r.rating) && r.rating >= 1 && r.rating <= 5) {
      ratedCount += 1;
      sum += r.rating;
    }
  }
  return {
    totalCount: reviews.length,
    ratedCount,
    averageRating: ratedCount > 0 ? Math.round((sum / ratedCount) * 10) / 10 : null,
  };
}

/**
 * Intersects requested `keep` URLs strictly with the app's existing screenshot URLs,
 * preserving caller order, de-duplicating, and returning which URLs were removed.
 */
export function reconcileKeptScreenshots(
  existing: readonly string[],
  requestedKeep: unknown,
): { kept: string[]; removed: string[] } {
  const safeExisting = existing.filter(isSafeScreenshotUrl);
  if (!Array.isArray(requestedKeep)) {
    return { kept: [...safeExisting], removed: [] };
  }

  const ownedSet = new Set(safeExisting);
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const entry of requestedKeep) {
    if (typeof entry === 'string' && ownedSet.has(entry) && !seen.has(entry)) {
      kept.push(entry);
      seen.add(entry);
      if (kept.length >= MAX_SCREENSHOTS) break;
    }
  }

  const removed = safeExisting.filter((url) => !seen.has(url));
  return { kept, removed };
}
