import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addItemToShopCart,
  calculateCouponDiscount,
  calculateDeliveryFee,
  canCustomerCancelOrder,
  canCustomerRequestReturn,
  computeShopCartTotals,
  filterShopProducts,
  formatOrderPaymentLabel,
  getLowStockProducts,
  getOrderStageInfo,
  getProductGalleryUrls,
  normalizeCouponCode,
  sanitizeShopFlashSale,
  sanitizeShopProduct,
  summarizeCouponRedemptions,
  validateShopCouponInput,
  validateShopPaymentInput,
  validateShopProductInput,
  DEFAULT_SHOP_SECTORS,
} from './shopHelpers.ts';
import { describeAndroidPermission, sanitizeAppPermissions } from './apkHelpers.ts';

test('validateShopProductInput accepts galleryImages, variants, compareAtPriceText, and stockCount', () => {
  const res = validateShopProductInput(
    {
      title: 'ZenthioniX Field Jacket',
      sectorId: 'cloths',
      priceText: '৳1,450',
      compareAtPriceText: '৳1,850',
      specs: 'Water-resistant ripstop shell',
      description: 'Lightweight studio field jacket with reinforced pocket seams.',
      imageUrl: 'https://cdn.example.com/jacket-1.jpg',
      galleryImages: ['https://cdn.example.com/jacket-2.jpg', 'javascript:alert(1)'],
      variants: ['M', 'L', 'XL', 'm'],
      stockCount: 14,
      inStock: true,
      featured: true,
      published: true,
      accentColor: 'cyan',
    },
    DEFAULT_SHOP_SECTORS,
  );
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.compareAtPriceText, '৳1,850');
    assert.deepEqual(res.value.galleryImages, ['https://cdn.example.com/jacket-2.jpg']);
    assert.deepEqual(res.value.variants, ['M', 'L', 'XL']);
    assert.equal(res.value.stockCount, 14);
  }
});

test('getProductGalleryUrls deduplicates main imageUrl and galleryImages', () => {
  const urls = getProductGalleryUrls({
    imageUrl: 'https://cdn.example.com/a.jpg',
    galleryImages: ['https://cdn.example.com/a.jpg', 'https://cdn.example.com/b.jpg'],
  });
  assert.deepEqual(urls, ['https://cdn.example.com/a.jpg', 'https://cdn.example.com/b.jpg']);
});

test('sanitizeShopProduct preserves defaults when optional fields are missing', () => {
  const product = sanitizeShopProduct({
    id: 'usb-adapter',
    title: 'USB-C OTG Adapter',
    sectorId: 'gadgets',
    sectorName: 'Gadgets',
    priceText: '৳450',
    description: 'Compact braided USB-C OTG adapter.',
  });
  assert.equal(product.galleryImages, undefined);
  assert.equal(product.variants, undefined);
  assert.equal(product.stockCount, undefined);
});

test('coupon normalization, validation, and discount calculation work accurately', () => {
  assert.equal(normalizeCouponCode('  launch 10! '), 'LAUNCH10');
  const validated = validateShopCouponInput({
    code: 'launch10',
    discountType: 'percent',
    amount: 15,
    minOrderAmount: 500,
    active: true,
    label: 'Launch 15% Off',
  });
  assert.equal(validated.ok, true);
  if (validated.ok) {
    const coupon = { ...validated.value, usedCount: 0 };
    const low = calculateCouponDiscount(400, coupon);
    assert.equal(low.valid, false);
    const ok = calculateCouponDiscount(1000, coupon);
    assert.equal(ok.valid, true);
    assert.equal(ok.discountAmount, 150);
    assert.equal(ok.finalTotal, 850);
  }
});

test('cart variants stay distinct and computeShopCartTotals applies coupons and delivery fee', () => {
  let cart = addItemToShopCart(
    [],
    { id: 'hoodie', title: 'Studio Hoodie', sectorName: 'Cloths', priceText: '৳1,000', imageUrl: '' },
    1,
    '',
    'M',
  );
  cart = addItemToShopCart(
    cart,
    { id: 'hoodie', title: 'Studio Hoodie', sectorName: 'Cloths', priceText: '৳1,000', imageUrl: '' },
    2,
    '',
    'L',
  );
  assert.equal(cart.length, 2);
  const totals = computeShopCartTotals(
    cart,
    {
      code: 'SAVE200',
      discountType: 'fixed',
      amount: 200,
      minOrderAmount: 0,
      active: true,
      label: '200 OFF',
      usedCount: 0,
    },
    'outside_dhaka',
    { dhakaFee: 60, outsideDhakaFee: 120, freeDeliveryThreshold: 5000 },
  );
  assert.equal(totals.totalItems, 3);
  assert.equal(totals.subtotalLabel, '৳3,000');
  assert.equal(totals.discountLabel, '-৳200');
  assert.equal(totals.deliveryFee, 120);
  assert.equal(totals.remainingForFree, 2200);
  assert.equal(totals.finalTotalLabel, '৳2,920');
});

test('calculateDeliveryFee waives delivery charge once threshold is met', () => {
  const settings = { dhakaFee: 60, outsideDhakaFee: 130, freeDeliveryThreshold: 1500 };
  const under = calculateDeliveryFee(1200, 'inside_dhaka', settings);
  assert.equal(under.fee, 60);
  assert.equal(under.isFree, false);
  assert.equal(under.remainingForFree, 300);

  const free = calculateDeliveryFee(1500, 'outside_dhaka', settings);
  assert.equal(free.fee, 0);
  assert.equal(free.isFree, true);
  assert.equal(free.remainingForFree, 0);
});

test('validateShopPaymentInput & formatOrderPaymentLabel enforce bKash/Nagad/Rocket TrxID', () => {
  assert.equal(validateShopPaymentInput('cod', '', '', true).ok, true);
  assert.equal(validateShopPaymentInput('cod', '', '', false).ok, false);
  assert.equal(validateShopPaymentInput('bkash', '123', 'TRX123', true).ok, false);
  assert.equal(validateShopPaymentInput('bkash', '01711000000', 'AB', true).ok, false);
  assert.equal(validateShopPaymentInput('nagad', '01711000000', 'TRX9981A', true).ok, true);
  assert.equal(formatOrderPaymentLabel('bkash', false), 'bKash (Pending Verification)');
  assert.equal(formatOrderPaymentLabel('rocket', true), 'Rocket (Verified)');
});

test('sanitizeAppPermissions and describeAndroidPermission normalize and translate permissions', () => {
  const cleaned = sanitizeAppPermissions([
    'android.permission.CAMERA',
    'camera',
    '  INTERNET ',
    'POST_NOTIFICATIONS',
  ]);
  assert.deepEqual(cleaned, ['CAMERA', 'INTERNET', 'POST_NOTIFICATIONS']);
  const bnMeta = describeAndroidPermission('CAMERA', 'bn');
  assert.equal(bnMeta.key, 'CAMERA');
  assert.equal(bnMeta.tier, 'runtime');
  assert.equal(bnMeta.label.length > 0, true);
});

test('getOrderStageInfo maps inquiry status to sequential order stage and cancelled label', () => {
  assert.equal(getOrderStageInfo('new').stepIndex, 0);
  assert.equal(getOrderStageInfo('in_progress').stepIndex, 1);
  assert.equal(getOrderStageInfo('replied').stepIndex, 2);
  assert.equal(getOrderStageInfo('closed').stepIndex, 3);
  assert.equal(getOrderStageInfo('closed', 'Cancelled by customer').label, 'Cancelled by Customer');
});

test('filterShopProducts supports inStockOnly filter and price/rating sorting', () => {
  const items = [
    sanitizeShopProduct({
      id: 'p1',
      title: 'Alpha Cable',
      sectorId: 'gadgets',
      sectorName: 'Gadgets',
      priceText: '৳500',
      inStock: true,
      stockCount: 5,
      published: true,
      featured: false,
      description: 'Braided USB-C cable.',
    }),
    sanitizeShopProduct({
      id: 'p2',
      title: 'Beta Key',
      sectorId: 'gadgets',
      sectorName: 'Gadgets',
      priceText: '৳2,500',
      inStock: false,
      stockCount: 0,
      published: true,
      featured: true,
      description: 'Hardware FIDO2 key.',
    }),
    sanitizeShopProduct({
      id: 'p3',
      title: 'Gamma Hoodie',
      sectorId: 'cloths',
      sectorName: 'Cloths',
      priceText: '৳1,200',
      inStock: true,
      stockCount: 2,
      published: true,
      featured: false,
      description: 'Heavyweight studio hoodie.',
    }),
  ];

  const inStockOnly = filterShopProducts(items, 'all', '', {
    publishedOnly: true,
    inStockOnly: true,
    sortBy: 'price_desc',
  });
  assert.deepEqual(
    inStockOnly.map((p) => p.id),
    ['p3', 'p1'],
  );

  const byRating = filterShopProducts(items, 'all', '', {
    publishedOnly: true,
    sortBy: 'rating_desc',
    ratingByProductId: new Map([
      ['p1', 4.9],
      ['p3', 4.1],
    ]),
  });
  assert.equal(byRating[0].id, 'p1');
});

test('getLowStockProducts flags out-of-stock and <= threshold items', () => {
  const items = [
    sanitizeShopProduct({ id: 'ok', title: 'Healthy', priceText: '৳100', description: 'Desc one', inStock: true, stockCount: 10 }),
    sanitizeShopProduct({ id: 'low', title: 'Low Item', priceText: '৳200', description: 'Desc two', inStock: true, stockCount: 2 }),
    sanitizeShopProduct({ id: 'oos', title: 'Out Item', priceText: '৳300', description: 'Desc three', inStock: false, stockCount: 0 }),
  ];
  const low = getLowStockProducts(items, 3);
  assert.deepEqual(
    low.map((i) => i.id),
    ['oos', 'low'],
  );
});

test('canCustomerCancelOrder, canCustomerRequestReturn, and summarizeCouponRedemptions behave accurately', () => {
  assert.equal(canCustomerCancelOrder('new'), true);
  assert.equal(canCustomerCancelOrder('in_progress'), false);
  assert.equal(canCustomerRequestReturn('new'), false);
  assert.equal(canCustomerRequestReturn('replied'), true);
  assert.equal(canCustomerRequestReturn('closed'), true);
  assert.equal(canCustomerRequestReturn('closed', 'Cancelled by customer'), false);

  const summary = summarizeCouponRedemptions(
    [
      { code: 'SAVE10', discountType: 'percent', amount: 10, minOrderAmount: 0, active: true, label: '', usedCount: 1 },
      { code: 'VIP20', discountType: 'fixed', amount: 20, minOrderAmount: 0, active: true, label: '', usedCount: 3 },
    ],
    [
      { kind: 'shop_order', couponCode: 'SAVE10' },
      { kind: 'shop_order', couponCode: 'save10' },
    ],
  );
  assert.equal(summary.byCode.SAVE10, 2);
  assert.equal(summary.byCode.VIP20, 3);
  assert.equal(summary.totalRedemptions, 5);
});

test('sanitizeShopFlashSale enforces 90-char title and 32-char ctaText limits', () => {
  const clean = sanitizeShopFlashSale({
    enabled: true,
    title: 'A'.repeat(120),
    endsAt: '2026-12-31',
    ctaText: 'B'.repeat(50),
  });
  assert.equal(clean.enabled, true);
  assert.equal(clean.title.length, 90);
  assert.equal(clean.ctaText.length, 32);
});
