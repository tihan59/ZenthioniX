import assert from 'node:assert/strict';
import test from 'node:test';
import type { ServiceInquiry } from '../types';
import {
  filterAllPublicShopReviews,
  filterPublicReviewsForApp,
  filterPublicReviewsForShopProduct,
  isSafeScreenshotUrl,
  reconcileKeptScreenshots,
  summarizeReviewRatings,
  toPublicReview,
  toShopReviewTargetId,
} from './reviewHelpers';

function makeInquiry(overrides: Partial<ServiceInquiry> = {}): ServiceInquiry {
  return {
    id: 'inq_1',
    referenceCode: 'FB-1234',
    kind: 'app_review',
    name: 'Tanjim Hasan',
    contactMethod: 'email',
    contactValue: 'private-user@example.com',
    serviceId: 'app_review:faizoworld',
    serviceTitle: 'App Review — FaizoWorld',
    targetScope: 'FaizoWorld v1.4.2 (com.zenthionix.faizoworld)',
    appId: 'faizoworld',
    appName: 'FaizoWorld',
    appVersion: 'v1.4.2',
    rating: 5,
    urgency: 'standard',
    message: 'Smooth performance and fast download.',
    status: 'replied',
    adminNote: 'Internal secret note',
    isPublic: true,
    createdAt: '2026-12-05T10:00:00.000Z',
    updatedAt: '2026-12-05T10:05:00.000Z',
    ...overrides,
  };
}

test('toPublicReview strips all private PII and internal admin fields', () => {
  const pub = toPublicReview(makeInquiry());
  assert.ok(pub);
  assert.deepEqual(Object.keys(pub).sort(), [
    'appId',
    'appName',
    'appVersion',
    'authorName',
    'comment',
    'createdAt',
    'id',
    'rating',
  ]);
  assert.equal('contactValue' in pub, false);
  assert.equal('adminNote' in pub, false);
  assert.equal('referenceCode' in pub, false);
  assert.equal(pub.authorName, 'Tanjim Hasan');
  assert.equal(pub.rating, 5);
});

test('toPublicReview rejects unapproved reviews and cybersecurity service inquiries', () => {
  assert.equal(toPublicReview(makeInquiry({ isPublic: false })), null);
  assert.equal(toPublicReview(makeInquiry({ isPublic: undefined })), null);
  assert.equal(toPublicReview(makeInquiry({ kind: 'service', isPublic: true })), null);
  assert.equal(toPublicReview(makeInquiry({ kind: undefined, isPublic: true })), null);
});

test('filterPublicReviewsForApp isolates by appId and sorts newest first', () => {
  const items: ServiceInquiry[] = [
    makeInquiry({ id: 'old', createdAt: '2026-12-01T08:00:00.000Z', rating: 4 }),
    makeInquiry({ id: 'newest', createdAt: '2026-12-07T08:00:00.000Z', rating: 5 }),
    makeInquiry({ id: 'other', appId: 'vaultpulse', isPublic: true }),
    makeInquiry({ id: 'private', isPublic: false }),
    makeInquiry({ id: 'cyber', kind: 'service', isPublic: true }),
  ];
  const reviews = filterPublicReviewsForApp(items, 'faizoworld');
  assert.deepEqual(
    reviews.map((r) => r.id),
    ['newest', 'old'],
  );

  const summary = summarizeReviewRatings(reviews);
  assert.deepEqual(summary, {
    totalCount: 2,
    ratedCount: 2,
    averageRating: 4.5,
  });
});

test('summarizeReviewRatings ignores unrated comments cleanly', () => {
  const r1 = toPublicReview(makeInquiry({ id: 'a', rating: undefined }))!;
  const r2 = toPublicReview(makeInquiry({ id: 'b', rating: 4 }))!;
  const r3 = toPublicReview(makeInquiry({ id: 'c', rating: 5 }))!;
  assert.deepEqual(summarizeReviewRatings([r1, r2, r3]), {
    totalCount: 3,
    ratedCount: 2,
    averageRating: 4.5,
  });
  assert.deepEqual(summarizeReviewRatings([r1]), {
    totalCount: 1,
    ratedCount: 0,
    averageRating: null,
  });
});

test('isSafeScreenshotUrl and reconcileKeptScreenshots block traversal and unowned paths', () => {
  assert.equal(isSafeScreenshotUrl('/api/screenshots/faizo-123.png'), true);
  assert.equal(isSafeScreenshotUrl('/api/screenshots/faizo-123.webp'), true);
  assert.equal(isSafeScreenshotUrl('https://cdn.example.com/shots/screen-1.webp'), true);
  assert.equal(isSafeScreenshotUrl('http://insecure.example/shots/screen-1.png'), false);
  assert.equal(isSafeScreenshotUrl('/api/screenshots/../secret.png'), false);
  assert.equal(isSafeScreenshotUrl('/api/screenshots/bad.svg'), false);
  assert.equal(isSafeScreenshotUrl('javascript:alert(1)'), false);

  const existing = [
    '/api/screenshots/app-1.png',
    '/api/screenshots/app-2.jpg',
    '/api/screenshots/app-3.webp',
  ];
  const result = reconcileKeptScreenshots(existing, [
    '/api/screenshots/app-3.webp',
    '/api/screenshots/other-app.png',
    '/api/screenshots/app-3.webp',
    '../etc/passwd',
  ]);
  assert.deepEqual(result.kept, ['/api/screenshots/app-3.webp']);
  assert.deepEqual(result.removed, [
    '/api/screenshots/app-1.png',
    '/api/screenshots/app-2.jpg',
  ]);
});

test('shop_review inquiries filter cleanly per product and strip PII', () => {
  const targetId = toShopReviewTargetId('zenthionix-obsidian-hoodie');
  const items: ServiceInquiry[] = [
    makeInquiry({
      id: 'sr_1',
      kind: 'shop_review',
      appId: targetId,
      appName: 'ZenthioniX Heavyweight Obsidian Hoodie',
      appVersion: 'Cloths',
      name: 'Nabil',
      contactValue: '+8801700000000',
      rating: 5,
      message: 'Heavy cotton fabric, super comfortable.',
      isPublic: true,
    }),
    makeInquiry({
      id: 'sr_pending',
      kind: 'shop_review',
      appId: targetId,
      isPublic: false,
    }),
    makeInquiry({
      id: 'app_1',
      kind: 'app_review',
      appId: 'faizoworld',
      isPublic: true,
    }),
  ];

  const productReviews = filterPublicReviewsForShopProduct(items, 'zenthionix-obsidian-hoodie');
  assert.equal(productReviews.length, 1);
  assert.equal(productReviews[0].authorName, 'Nabil');
  assert.equal('contactValue' in productReviews[0], false);

  const allShopReviews = filterAllPublicShopReviews(items);
  assert.equal(allShopReviews.length, 1);
});

