import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addItemToShopCart,
  calculateCouponDiscount,
  computeShopCartTotals,
  getOrderStageInfo,
  getProductGalleryUrls,
  normalizeCouponCode,
  sanitizeShopProduct,
  validateShopCouponInput,
  validateShopProductInput,
  DEFAULT_SHOP_SECTORS,
} from './shopHelpers.ts';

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

test('cart variants stay distinct and computeShopCartTotals applies coupons', () => {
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
  const totals = computeShopCartTotals(cart, {
    code: 'SAVE200',
    discountType: 'fixed',
    amount: 200,
    minOrderAmount: 0,
    active: true,
    label: '200 OFF',
    usedCount: 0,
  });
  assert.equal(totals.totalItems, 3);
  assert.equal(totals.subtotalLabel, '৳3,000');
  assert.equal(totals.discountLabel, '-৳200');
  assert.equal(totals.finalTotalLabel, '৳2,800');
});

test('getOrderStageInfo maps inquiry status to sequential order stage', () => {
  assert.equal(getOrderStageInfo('new').stepIndex, 0);
  assert.equal(getOrderStageInfo('in_progress').stepIndex, 1);
  assert.equal(getOrderStageInfo('replied').stepIndex, 2);
  assert.equal(getOrderStageInfo('closed').stepIndex, 3);
});
