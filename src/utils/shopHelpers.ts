import type { AccentColor, ShopCartItem, ShopConfig, ShopProduct, ShopSector } from '../types';

export const MAX_SHOP_SECTORS = 16;
export const MAX_SHOP_PRODUCTS = 80;

export const SHOP_SECTOR_NAME_MAX = 36;
export const SHOP_LOCK_TITLE_MAX = 100;
export const SHOP_LOCK_SUBTITLE_MAX = 360;
export const SHOP_PRODUCT_TITLE_MAX = 80;
export const SHOP_PRODUCT_PRICE_MAX = 48;
export const SHOP_PRODUCT_SPECS_MAX = 120;
export const SHOP_PRODUCT_DESC_MAX = 600;
export const SHOP_IMAGE_URL_MAX = 300;

export const DEFAULT_SHOP_SECTORS: ShopSector[] = [
  { id: 'cloths', name: 'Cloths', slug: 'cloths', sortOrder: 0 },
  { id: 'gadgets', name: 'Gadgets', slug: 'gadgets', sortOrder: 1 },
  { id: 'accessories', name: 'Accessories', slug: 'accessories', sortOrder: 2 },
];

export const DEFAULT_SHOP_CONFIG: ShopConfig = {
  isLocked: true,
  lockTitle: 'ZenthioniX Shop — Coming Soon',
  lockSubtitle:
    'Our curated collection of Cloths, hardware Gadgets, and everyday carry Accessories is preparing for launch. Check back soon or contact us for early orders.',
  sectors: DEFAULT_SHOP_SECTORS.map((s) => ({ ...s })),
  initialized: false,
};

export function cloneDefaultShopConfig(): ShopConfig {
  return {
    ...DEFAULT_SHOP_CONFIG,
    sectors: DEFAULT_SHOP_SECTORS.map((s) => ({ ...s })),
  };
}

export function slugifyShopId(raw: string, fallback = 'item'): string {
  const slug = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || fallback;
}

export function buildUniqueShopSectorId(name: string, existingIds: readonly string[]): string {
  const base = slugifyShopId(name, 'sector');
  if (!existingIds.includes(base)) return base;
  let counter = 2;
  while (existingIds.includes(`${base}-${counter}`) && counter < 200) {
    counter += 1;
  }
  return `${base}-${counter}`;
}

export function buildUniqueShopProductId(title: string, existingIds: readonly string[]): string {
  const base = slugifyShopId(title, 'product');
  if (!existingIds.includes(base)) return base;
  let counter = 2;
  while (existingIds.includes(`${base}-${counter}`) && counter < 500) {
    counter += 1;
  }
  return `${base}-${counter}`;
}

export function isSafeShopImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > SHOP_IMAGE_URL_MAX) return false;
  if (/^\/(src\/assets\/images|api\/icons|assets)\/[a-zA-Z0-9._/-]+$/.test(trimmed)) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeShopSectors(raw: unknown): ShopSector[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_SHOP_SECTORS.map((s) => ({ ...s }));
  }

  const seen = new Set<string>();
  const cleaned: ShopSector[] = [];

  for (let i = 0; i < raw.length && cleaned.length < MAX_SHOP_SECTORS; i += 1) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, SHOP_SECTOR_NAME_MAX) : '';
    if (name.length < 2) continue;
    const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
    const candidateId = slugifyShopId(rawId || name, `sector-${i + 1}`);
    let uniqueId = candidateId;
    let suffix = 2;
    while (seen.has(uniqueId)) {
      uniqueId = `${candidateId}-${suffix}`;
      suffix += 1;
    }
    seen.add(uniqueId);
    const sortOrder =
      typeof obj.sortOrder === 'number' && Number.isFinite(obj.sortOrder)
        ? Math.max(0, Math.min(1000, Math.round(obj.sortOrder)))
        : cleaned.length;
    cleaned.push({
      id: uniqueId,
      name,
      slug: uniqueId,
      sortOrder,
    });
  }

  cleaned.sort((a, b) => a.sortOrder - b.sortOrder);
  return cleaned.map((sector, index) => ({ ...sector, sortOrder: index }));
}

export function sanitizeShopConfig(
  raw: unknown,
  fallback: ShopConfig = cloneDefaultShopConfig(),
): ShopConfig {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const hasExplicitSectors = Array.isArray(obj.sectors);
  const sectors = hasExplicitSectors
    ? sanitizeShopSectors(obj.sectors)
    : fallback.sectors.map((s) => ({ ...s }));

  const lockTitle =
    typeof obj.lockTitle === 'string' && obj.lockTitle.trim().length > 0
      ? obj.lockTitle.trim().slice(0, SHOP_LOCK_TITLE_MAX)
      : fallback.lockTitle;

  const lockSubtitle =
    typeof obj.lockSubtitle === 'string' && obj.lockSubtitle.trim().length > 0
      ? obj.lockSubtitle.trim().slice(0, SHOP_LOCK_SUBTITLE_MAX)
      : fallback.lockSubtitle;

  return {
    isLocked: typeof obj.isLocked === 'boolean' ? obj.isLocked : fallback.isLocked,
    lockTitle,
    lockSubtitle,
    sectors,
    initialized: typeof obj.initialized === 'boolean' ? obj.initialized : fallback.initialized,
  };
}

export interface ShopProductInput {
  title: string;
  sectorId: string;
  sectorName?: string;
  priceText: string;
  specs: string;
  description: string;
  imageUrl: string;
  inStock: boolean;
  featured: boolean;
  published: boolean;
  accentColor: AccentColor;
}

export function validateShopProductInput(
  raw: unknown,
  sectors: readonly ShopSector[],
): { ok: true; value: ShopProductInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid product payload.' };
  }
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const rawSectorId = typeof obj.sectorId === 'string' ? obj.sectorId.trim() : '';
  const priceText = typeof obj.priceText === 'string' ? obj.priceText.trim() : '';
  const specs = typeof obj.specs === 'string' ? obj.specs.trim() : '';
  const description = typeof obj.description === 'string' ? obj.description.trim() : '';
  const imageUrl = typeof obj.imageUrl === 'string' ? obj.imageUrl.trim() : '';
  const accentColor: AccentColor =
    obj.accentColor === 'violet' || obj.accentColor === 'orange' ? obj.accentColor : 'cyan';

  if (title.length < 2 || title.length > SHOP_PRODUCT_TITLE_MAX) {
    return { ok: false, error: `Product title must be 2–${SHOP_PRODUCT_TITLE_MAX} characters.` };
  }
  const matchedSector = sectors.find((s) => s.id === rawSectorId);
  const fallbackSectorName =
    typeof obj.sectorName === 'string' ? obj.sectorName.trim().slice(0, SHOP_SECTOR_NAME_MAX) : '';
  if (!matchedSector && !rawSectorId) {
    return { ok: false, error: 'Please select a valid Shop sector.' };
  }
  if (priceText.length < 1 || priceText.length > SHOP_PRODUCT_PRICE_MAX) {
    return {
      ok: false,
      error: `Custom price text is required (1–${SHOP_PRODUCT_PRICE_MAX} characters, e.g. ৳950 or $18).`,
    };
  }
  if (specs.length > SHOP_PRODUCT_SPECS_MAX) {
    return { ok: false, error: `Specs line must be at most ${SHOP_PRODUCT_SPECS_MAX} characters.` };
  }
  if (description.length < 6 || description.length > SHOP_PRODUCT_DESC_MAX) {
    return {
      ok: false,
      error: `Description must be 6–${SHOP_PRODUCT_DESC_MAX} characters.`,
    };
  }
  if (!isSafeShopImageUrl(imageUrl)) {
    return {
      ok: false,
      error: 'Product image URL must be empty, an HTTPS URL, or a local asset path.',
    };
  }

  return {
    ok: true,
    value: {
      title,
      sectorId: matchedSector ? matchedSector.id : slugifyShopId(rawSectorId, 'general'),
      sectorName: matchedSector ? matchedSector.name : fallbackSectorName || rawSectorId,
      priceText,
      specs,
      description,
      imageUrl,
      inStock: obj.inStock !== false,
      featured: Boolean(obj.featured),
      published: obj.published !== false,
      accentColor,
    },
  };
}

export function sanitizeShopProduct(raw: Partial<ShopProduct> & { id: string }): ShopProduct {
  const accent: AccentColor =
    raw.accentColor === 'violet' || raw.accentColor === 'orange' ? raw.accentColor : 'cyan';
  const sectorId = slugifyShopId(String(raw.sectorId || 'cloths'), 'cloths');
  const imageUrl =
    typeof raw.imageUrl === 'string' && isSafeShopImageUrl(raw.imageUrl) ? raw.imageUrl.trim() : '';

  return {
    id: slugifyShopId(raw.id, 'product'),
    title: String(raw.title || 'Untitled Product').trim().slice(0, SHOP_PRODUCT_TITLE_MAX),
    sectorId,
    sectorName: String(raw.sectorName || sectorId).trim().slice(0, SHOP_SECTOR_NAME_MAX),
    priceText: String(raw.priceText || 'Contact for price').trim().slice(0, SHOP_PRODUCT_PRICE_MAX),
    specs: String(raw.specs || '').trim().slice(0, SHOP_PRODUCT_SPECS_MAX),
    description: String(raw.description || '').trim().slice(0, SHOP_PRODUCT_DESC_MAX),
    imageUrl,
    inStock: raw.inStock !== false,
    featured: Boolean(raw.featured),
    published: raw.published !== false,
    accentColor: accent,
    sortOrder:
      typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder)
        ? Math.max(0, Math.min(1000, Math.round(raw.sortOrder)))
        : 0,
    ...(raw.createdAt ? { createdAt: raw.createdAt } : {}),
    ...(raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function filterShopProducts(
  products: readonly ShopProduct[],
  sectorId: string,
  searchQuery: string,
  options?: { publishedOnly?: boolean },
): ShopProduct[] {
  const publishedOnly = options?.publishedOnly ?? true;
  const q = searchQuery.trim().toLowerCase();

  return products
    .filter((item) => (publishedOnly ? item.published : true))
    .filter((item) => (sectorId === 'all' ? true : item.sectorId === sectorId))
    .filter((item) => {
      if (!q) return true;
      const haystack = `${item.title} ${item.sectorName} ${item.priceText} ${item.specs} ${item.description}`.toLowerCase();
      return haystack.includes(q);
    })
    .sort((a, b) => {
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    });
}

export function buildWhatsAppShopOrderUrl(
  whatsappNumber: string,
  product: Pick<ShopProduct, 'title' | 'sectorName' | 'priceText'>,
  customNote?: string,
): string | null {
  const digits = whatsappNumber.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  const lines = [
    `Hi ZenthioniX Shop, I want to order:`,
    `Product: ${product.title}`,
    `Sector: ${product.sectorName}`,
    `Price: ${product.priceText}`,
  ];
  if (customNote && customNote.trim()) {
    lines.push(`Note: ${customNote.trim()}`);
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export const SHOP_CART_STORAGE_KEY = 'zenthionix_shop_cart_v1';
export const MAX_SHOP_CART_ITEMS = 20;
export const MAX_SHOP_ITEM_QTY = 20;

export function addItemToShopCart(
  cart: readonly ShopCartItem[],
  product: Pick<ShopProduct, 'id' | 'title' | 'sectorName' | 'priceText' | 'imageUrl'>,
  quantity = 1,
  note = '',
): ShopCartItem[] {
  const safeQty = Math.max(1, Math.min(MAX_SHOP_ITEM_QTY, Math.round(quantity || 1)));
  const cleanNote = note.trim().slice(0, 80);
  const existingIdx = cart.findIndex((item) => item.productId === product.id);
  if (existingIdx >= 0) {
    return cart.map((item, idx) =>
      idx === existingIdx
        ? {
            ...item,
            title: product.title,
            sectorName: product.sectorName,
            priceText: product.priceText,
            imageUrl: product.imageUrl,
            quantity: Math.min(MAX_SHOP_ITEM_QTY, item.quantity + safeQty),
            note: cleanNote || item.note,
          }
        : item,
    );
  }
  if (cart.length >= MAX_SHOP_CART_ITEMS) return [...cart];
  return [
    ...cart,
    {
      productId: product.id,
      title: product.title,
      sectorName: product.sectorName,
      priceText: product.priceText,
      imageUrl: product.imageUrl,
      quantity: safeQty,
      note: cleanNote,
    },
  ];
}

export function updateShopCartQuantity(
  cart: readonly ShopCartItem[],
  productId: string,
  nextQuantity: number,
): ShopCartItem[] {
  const rounded = Math.round(nextQuantity);
  if (!Number.isFinite(rounded) || rounded <= 0) {
    return cart.filter((item) => item.productId !== productId);
  }
  const safeQty = Math.min(MAX_SHOP_ITEM_QTY, rounded);
  return cart.map((item) =>
    item.productId === productId ? { ...item, quantity: safeQty } : item,
  );
}

export function updateShopCartItemNote(
  cart: readonly ShopCartItem[],
  productId: string,
  note: string,
): ShopCartItem[] {
  const cleanNote = note.slice(0, 80);
  return cart.map((item) =>
    item.productId === productId ? { ...item, note: cleanNote } : item,
  );
}

export function removeShopCartItem(
  cart: readonly ShopCartItem[],
  productId: string,
): ShopCartItem[] {
  return cart.filter((item) => item.productId !== productId);
}

export function parsePriceNumericValue(priceText: string): {
  currency: string;
  amount: number;
} | null {
  const trimmed = priceText.trim();
  if (!trimmed) return null;
  // Take primary price segment before "/" if bilingual/dual pricing like "৳3,450 / $29"
  const primary = trimmed.split('/')[0]?.trim() || trimmed;
  const currencyMatch = primary.match(/(৳|\$|€|£|BDT|USD)/i);
  const numMatch = primary.match(/(\d[\d,]*(?:\.\d+)?)/);
  if (!numMatch) return null;
  const amount = Number(numMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return {
    currency: currencyMatch ? currencyMatch[1] : '',
    amount,
  };
}

export function computeShopCartTotals(cart: readonly ShopCartItem[]): {
  totalItems: number;
  subtotalLabel: string | null;
} {
  let totalItems = 0;
  let numericSum = 0;
  let sharedCurrency: string | null = null;
  let canComputeSubtotal = cart.length > 0;

  for (const item of cart) {
    const qty = Math.max(1, Math.min(MAX_SHOP_ITEM_QTY, Math.round(item.quantity)));
    totalItems += qty;
    const parsed = parsePriceNumericValue(item.priceText);
    if (!parsed) {
      canComputeSubtotal = false;
      continue;
    }
    if (sharedCurrency === null) {
      sharedCurrency = parsed.currency;
    } else if (sharedCurrency !== parsed.currency) {
      canComputeSubtotal = false;
    }
    numericSum += parsed.amount * qty;
  }

  if (!canComputeSubtotal || numericSum <= 0) {
    return { totalItems, subtotalLabel: null };
  }

  const formattedNum = Number.isInteger(numericSum)
    ? numericSum.toLocaleString('en-US')
    : numericSum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const prefix = sharedCurrency && sharedCurrency.length > 1 ? `${sharedCurrency} ` : sharedCurrency || '';
  return {
    totalItems,
    subtotalLabel: `${prefix}${formattedNum}`,
  };
}

export function formatCartOrderSummary(
  cart: readonly ShopCartItem[],
  customer: { name: string; phone: string; location: string; note?: string },
): string {
  const totals = computeShopCartTotals(cart);
  const itemLines = cart.map((item, idx) => {
    const notePart = item.note.trim() ? ` [${item.note.trim()}]` : '';
    return `${idx + 1}. ${item.title} (${item.sectorName}) × ${item.quantity} — ${item.priceText}${notePart}`;
  });
  const lines = [
    `Customer: ${customer.name.trim()}`,
    `Phone / WhatsApp: ${customer.phone.trim()}`,
    `Delivery Location: ${customer.location.trim()}`,
    '',
    'Ordered Items:',
    ...itemLines,
  ];
  if (totals.subtotalLabel) {
    lines.push('', `Estimated Total (${totals.totalItems} items): ${totals.subtotalLabel}`);
  }
  if (customer.note && customer.note.trim()) {
    lines.push(`Additional Note: ${customer.note.trim()}`);
  }
  return lines.join('\n').slice(0, 1950);
}

export function buildWhatsAppShopCartUrl(
  whatsappNumber: string,
  cart: readonly ShopCartItem[],
  customer?: { name?: string; phone?: string; location?: string; note?: string },
): string | null {
  if (cart.length === 0) return null;
  const digits = whatsappNumber.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  const totals = computeShopCartTotals(cart);
  const lines = ['Hi ZenthioniX Shop, I want to order these cart items:'];
  cart.forEach((item, idx) => {
    const notePart = item.note.trim() ? ` (${item.note.trim()})` : '';
    lines.push(`${idx + 1}. ${item.title} × ${item.quantity} — ${item.priceText}${notePart}`);
  });
  if (totals.subtotalLabel) {
    lines.push(`Estimated Total: ${totals.subtotalLabel}`);
  }
  if (customer?.name?.trim()) lines.push(`Name: ${customer.name.trim()}`);
  if (customer?.phone?.trim()) lines.push(`Phone: ${customer.phone.trim()}`);
  if (customer?.location?.trim()) lines.push(`Location: ${customer.location.trim()}`);
  if (customer?.note?.trim()) lines.push(`Note: ${customer.note.trim()}`);
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

