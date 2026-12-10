import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SHOP_CONFIG,
  DEFAULT_SHOP_SECTORS,
  addItemToShopCart,
  buildUniqueShopSectorId,
  buildWhatsAppShopCartUrl,
  buildWhatsAppShopOrderUrl,
  computeShopCartTotals,
  filterShopProducts,
  formatCartOrderSummary,
  isSafeShopImageUrl,
  parsePriceNumericValue,
  removeShopCartItem,
  sanitizeShopConfig,
  sanitizeShopSectors,
  updateShopCartQuantity,
  validateShopProductInput,
} from './shopHelpers.ts';
import { STARTER_SHOP_PRODUCTS } from '../data/shopCatalog.ts';

test('default shop config starts locked with Cloths, Gadgets, and Accessories sectors', () => {
  assert.equal(DEFAULT_SHOP_CONFIG.isLocked, true);
  assert.deepEqual(
    DEFAULT_SHOP_SECTORS.map((s) => s.name),
    ['Cloths', 'Gadgets', 'Accessories'],
  );
});

test('sanitizeShopSectors keeps valid sectors, deduplicates ids, and sorts order', () => {
  const sectors = sanitizeShopSectors([
    { id: 'accessories', name: 'Accessories', sortOrder: 2 },
    { id: 'cloths', name: 'Cloths', sortOrder: 0 },
    { name: 'Custom Merch', sortOrder: 1 },
    { name: 'A' }, // too short (< 2 chars), ignored
  ]);

  assert.equal(sectors.length, 3);
  assert.deepEqual(
    sectors.map((s) => s.id),
    ['cloths', 'custom-merch', 'accessories'],
  );
});

test('buildUniqueShopSectorId increments cleanly when slug collides', () => {
  const nextId = buildUniqueShopSectorId('Cloths', ['cloths', 'cloths-2', 'gadgets']);
  assert.equal(nextId, 'cloths-3');
});

test('sanitizeShopConfig preserves unlocked state and custom lock copy', () => {
  const cfg = sanitizeShopConfig({
    isLocked: false,
    lockTitle: 'Drop 02 Opening Soon',
    lockSubtitle: 'New hardware batch arriving Friday.',
    sectors: [{ id: 'cloths', name: 'Streetwear Cloths', sortOrder: 0 }],
    initialized: true,
  });

  assert.equal(cfg.isLocked, false);
  assert.equal(cfg.lockTitle, 'Drop 02 Opening Soon');
  assert.equal(cfg.initialized, true);
  assert.equal(cfg.sectors[0].name, 'Streetwear Cloths');
});

test('validateShopProductInput accepts custom price text and rejects unsafe image URLs', () => {
  const valid = validateShopProductInput(
    {
      title: 'Stealth Jacket',
      sectorId: 'cloths',
      priceText: '৳2,400 / Limited',
      specs: 'M, L, XL',
      description: 'Matte windproof technical studio jacket.',
      imageUrl: '/assets/images/shop_cloths_hoodie_1796922325292.jpg',
      inStock: true,
      featured: false,
      published: true,
      accentColor: 'cyan',
    },
    DEFAULT_SHOP_SECTORS,
  );
  assert.equal(valid.ok, true);

  const badImg = validateShopProductInput(
    {
      title: 'Stealth Jacket',
      sectorId: 'cloths',
      priceText: '৳2,400',
      specs: 'M',
      description: 'Matte windproof technical studio jacket.',
      imageUrl: 'javascript:alert(1)',
      inStock: true,
      featured: false,
      published: true,
      accentColor: 'cyan',
    },
    DEFAULT_SHOP_SECTORS,
  );
  assert.equal(badImg.ok, false);
  assert.equal(isSafeShopImageUrl('http://insecure.example/img.jpg'), false);
  assert.equal(isSafeShopImageUrl('https://cdn.example.com/img.jpg'), true);
});

test('filterShopProducts scopes by sector, search query, and published visibility', () => {
  const all = [
    ...STARTER_SHOP_PRODUCTS,
    {
      ...STARTER_SHOP_PRODUCTS[0],
      id: 'draft-tee',
      title: 'Draft Tee',
      published: false,
    },
  ];

  const publicOnly = filterShopProducts(all, 'all', '', { publishedOnly: true });
  assert.equal(publicOnly.length, 3);

  const gadgetsOnly = filterShopProducts(all, 'gadgets', '', { publishedOnly: true });
  assert.equal(gadgetsOnly.length, 1);
  assert.equal(gadgetsOnly[0].id, 'zenthionix-titan-security-key');

  const queryMatch = filterShopProducts(all, 'all', 'rfid', { publishedOnly: true });
  assert.equal(queryMatch.length, 1);
  assert.equal(queryMatch[0].sectorId, 'accessories');
});

test('buildWhatsAppShopOrderUrl produces clean wa.me link with product summary', () => {
  const href = buildWhatsAppShopOrderUrl(
    '+880 1744-548785',
    { title: 'Obsidian Hoodie', sectorName: 'Cloths', priceText: '৳1,650' },
    'Size L please',
  );
  assert.ok(href);
  assert.ok(href.startsWith('https://wa.me/8801744548785?text='));
  assert.ok(decodeURIComponent(href).includes('Obsidian Hoodie'));
  assert.ok(decodeURIComponent(href).includes('Size L please'));
});

test('shop cart add, update quantity, remove, and price total calculations work accurately', () => {
  const hoodie = STARTER_SHOP_PRODUCTS[0]; // ৳1,650
  const pouch = STARTER_SHOP_PRODUCTS[2]; // ৳1,150
  let cart = addItemToShopCart([], hoodie, 2, 'Size L');
  assert.equal(cart.length, 1);
  assert.equal(cart[0].quantity, 2);
  assert.equal(cart[0].note, 'Size L');

  cart = addItemToShopCart(cart, pouch, 1);
  assert.equal(cart.length, 2);

  const totals = computeShopCartTotals(cart);
  assert.equal(totals.totalItems, 3);
  assert.equal(totals.subtotalLabel, '৳4,450');

  cart = updateShopCartQuantity(cart, hoodie.id, 1);
  assert.equal(computeShopCartTotals(cart).subtotalLabel, '৳2,800');

  cart = removeShopCartItem(cart, pouch.id);
  assert.equal(cart.length, 1);

  const parsedDual = parsePriceNumericValue('৳3,450 / $29');
  assert.deepEqual(parsedDual, { currency: '৳', amount: 3450 });

  const orderMsg = formatCartOrderSummary(cart, {
    name: 'Tariq Islam',
    phone: '+8801711000000',
    location: 'Mirpur 10, Dhaka',
    note: 'Evening delivery',
  });
  assert.ok(orderMsg.includes('Mirpur 10, Dhaka'));
  assert.ok(orderMsg.includes('Obsidian Hoodie'));

  const waCartUrl = buildWhatsAppShopCartUrl('+8801744548785', cart, {
    name: 'Tariq',
    location: 'Dhaka',
  });
  assert.ok(waCartUrl && decodeURIComponent(waCartUrl).includes('Dhaka'));
});

