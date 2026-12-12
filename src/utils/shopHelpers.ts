import type {
  AccentColor,
  CouponDiscountType,
  DeliveryZone,
  InquiryStatus,
  ServiceInquiry,
  ShopCartItem,
  ShopConfig,
  ShopCoupon,
  ShopDeliverySettings,
  ShopFlashSale,
  ShopPaymentMethod,
  ShopPaymentSettings,
  ShopProduct,
  ShopSector,
  ShopSortOption,
} from '../types';

export const MAX_SHOP_SECTORS = 16;
export const MAX_SHOP_PRODUCTS = 80;
export const MAX_SHOP_COUPONS = 40;
export const MAX_PRODUCT_GALLERY = 5;
export const MAX_PRODUCT_VARIANTS = 10;

export const SHOP_SECTOR_NAME_MAX = 36;
export const SHOP_LOCK_TITLE_MAX = 100;
export const SHOP_LOCK_SUBTITLE_MAX = 360;
export const SHOP_PRODUCT_TITLE_MAX = 80;
export const SHOP_PRODUCT_PRICE_MAX = 48;
export const SHOP_PRODUCT_SPECS_MAX = 120;
export const SHOP_PRODUCT_DESC_MAX = 600;
export const SHOP_IMAGE_URL_MAX = 300;
export const SHOP_VARIANT_MAX = 32;

export const DEFAULT_SHOP_SECTORS: ShopSector[] = [
  { id: 'cloths', name: 'Cloths', slug: 'cloths', sortOrder: 0 },
  { id: 'gadgets', name: 'Gadgets', slug: 'gadgets', sortOrder: 1 },
  { id: 'accessories', name: 'Accessories', slug: 'accessories', sortOrder: 2 },
];

export const DEFAULT_PAYMENT_SETTINGS: ShopPaymentSettings = {
  bkashNumber: '01744548785',
  nagadNumber: '01744548785',
  rocketNumber: '',
  instructions: 'Send Money (Personal) to the number below and paste your TrxID here for quick verification.',
  codEnabled: true,
};

export const DEFAULT_DELIVERY_SETTINGS: ShopDeliverySettings = {
  dhakaFee: 70,
  outsideDhakaFee: 130,
  freeDeliveryThreshold: 2500,
};

export const DEFAULT_FLASH_SALE: ShopFlashSale = {
  enabled: false,
  title: 'Season Launch Offer — Free Delivery on orders over ৳2,500',
  endsAt: '',
  ctaText: 'Shop Featured',
};

export const DEFAULT_SHOP_CONFIG: ShopConfig = {
  isLocked: true,
  lockTitle: 'ZenthioniX Shop — Coming Soon',
  lockSubtitle:
    'Our curated collection of Cloths, hardware Gadgets, and everyday carry Accessories is preparing for launch. Check back soon or contact us for early orders.',
  sectors: DEFAULT_SHOP_SECTORS.map((s) => ({ ...s })),
  initialized: false,
  paymentSettings: { ...DEFAULT_PAYMENT_SETTINGS },
  deliverySettings: { ...DEFAULT_DELIVERY_SETTINGS },
  flashSale: { ...DEFAULT_FLASH_SALE },
};

export function cloneDefaultShopConfig(): ShopConfig {
  return {
    ...DEFAULT_SHOP_CONFIG,
    sectors: DEFAULT_SHOP_SECTORS.map((s) => ({ ...s })),
    paymentSettings: { ...DEFAULT_PAYMENT_SETTINGS },
    deliverySettings: { ...DEFAULT_DELIVERY_SETTINGS },
    flashSale: { ...DEFAULT_FLASH_SALE },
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

export function sanitizeShopGalleryImages(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[\n,]+/)
      : [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || !isSafeShopImageUrl(trimmed) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
    if (cleaned.length >= MAX_PRODUCT_GALLERY) break;
  }
  return cleaned;
}

export function sanitizeShopVariants(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[\n,]+/)
      : [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, SHOP_VARIANT_MAX);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
    if (cleaned.length >= MAX_PRODUCT_VARIANTS) break;
  }
  return cleaned;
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

export function sanitizeShopPaymentSettings(
  raw: unknown,
  fallback: ShopPaymentSettings = DEFAULT_PAYMENT_SETTINGS,
): ShopPaymentSettings {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    bkashNumber:
      typeof obj.bkashNumber === 'string'
        ? obj.bkashNumber.trim().slice(0, 32)
        : fallback.bkashNumber,
    nagadNumber:
      typeof obj.nagadNumber === 'string'
        ? obj.nagadNumber.trim().slice(0, 32)
        : fallback.nagadNumber,
    rocketNumber:
      typeof obj.rocketNumber === 'string'
        ? obj.rocketNumber.trim().slice(0, 32)
        : fallback.rocketNumber,
    instructions:
      typeof obj.instructions === 'string'
        ? obj.instructions.trim().slice(0, 280)
        : fallback.instructions,
    codEnabled: typeof obj.codEnabled === 'boolean' ? obj.codEnabled : fallback.codEnabled,
  };
}

export function sanitizeShopDeliverySettings(
  raw: unknown,
  fallback: ShopDeliverySettings = DEFAULT_DELIVERY_SETTINGS,
): ShopDeliverySettings {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  const clampFee = (v: unknown, def: number): number => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return def;
    return Math.min(100000, Math.round(n));
  };
  const clampThreshold = (v: unknown, def: number): number => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return def;
    return Math.min(10000000, Math.round(n));
  };
  return {
    dhakaFee: clampFee(obj.dhakaFee, fallback.dhakaFee),
    outsideDhakaFee: clampFee(obj.outsideDhakaFee, fallback.outsideDhakaFee),
    freeDeliveryThreshold: clampThreshold(
      obj.freeDeliveryThreshold,
      fallback.freeDeliveryThreshold,
    ),
  };
}

export function sanitizeShopFlashSale(
  raw: unknown,
  fallback: ShopFlashSale = DEFAULT_FLASH_SALE,
): ShopFlashSale {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : fallback.enabled,
    title:
      typeof obj.title === 'string' && obj.title.trim().length > 0
        ? obj.title.trim().slice(0, 90)
        : fallback.title,
    endsAt: typeof obj.endsAt === 'string' ? obj.endsAt.trim().slice(0, 40) : fallback.endsAt,
    ctaText:
      typeof obj.ctaText === 'string' ? obj.ctaText.trim().slice(0, 32) : fallback.ctaText,
  };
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
    paymentSettings: sanitizeShopPaymentSettings(
      obj.paymentSettings,
      fallback.paymentSettings ?? DEFAULT_PAYMENT_SETTINGS,
    ),
    deliverySettings: sanitizeShopDeliverySettings(
      obj.deliverySettings,
      fallback.deliverySettings ?? DEFAULT_DELIVERY_SETTINGS,
    ),
    flashSale: sanitizeShopFlashSale(obj.flashSale, fallback.flashSale ?? DEFAULT_FLASH_SALE),
  };
}

export interface ShopProductInput {
  title: string;
  sectorId: string;
  sectorName?: string;
  priceText: string;
  compareAtPriceText?: string;
  specs: string;
  description: string;
  imageUrl: string;
  galleryImages?: string[];
  variants?: string[];
  stockCount?: number;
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
  const compareAtPriceText =
    typeof obj.compareAtPriceText === 'string'
      ? obj.compareAtPriceText.trim().slice(0, SHOP_PRODUCT_PRICE_MAX)
      : '';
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

  const galleryImages = sanitizeShopGalleryImages(obj.galleryImages);
  const variants = sanitizeShopVariants(obj.variants);
  let stockCount: number | undefined;
  if (obj.stockCount !== undefined && obj.stockCount !== '' && obj.stockCount !== null) {
    const parsedStock = Number(obj.stockCount);
    if (!Number.isFinite(parsedStock) || parsedStock < 0 || parsedStock > 10000) {
      return { ok: false, error: 'Stock count must be between 0 and 10,000.' };
    }
    stockCount = Math.round(parsedStock);
  }

  return {
    ok: true,
    value: {
      title,
      sectorId: matchedSector ? matchedSector.id : slugifyShopId(rawSectorId, 'general'),
      sectorName: matchedSector ? matchedSector.name : fallbackSectorName || rawSectorId,
      priceText,
      ...(compareAtPriceText ? { compareAtPriceText } : {}),
      specs,
      description,
      imageUrl,
      ...(galleryImages.length > 0 ? { galleryImages } : {}),
      ...(variants.length > 0 ? { variants } : {}),
      ...(stockCount !== undefined ? { stockCount } : {}),
      inStock: obj.inStock !== false && (stockCount === undefined || stockCount > 0),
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
  const compareAtPriceText =
    typeof raw.compareAtPriceText === 'string'
      ? raw.compareAtPriceText.trim().slice(0, SHOP_PRODUCT_PRICE_MAX)
      : '';
  const galleryImages = sanitizeShopGalleryImages(raw.galleryImages);
  const variants = sanitizeShopVariants(raw.variants);
  const stockCount =
    typeof raw.stockCount === 'number' && Number.isFinite(raw.stockCount)
      ? Math.max(0, Math.min(10000, Math.round(raw.stockCount)))
      : undefined;

  return {
    id: slugifyShopId(raw.id, 'product'),
    title: String(raw.title || 'Untitled Product').trim().slice(0, SHOP_PRODUCT_TITLE_MAX),
    sectorId,
    sectorName: String(raw.sectorName || sectorId).trim().slice(0, SHOP_SECTOR_NAME_MAX),
    priceText: String(raw.priceText || 'Contact for price').trim().slice(0, SHOP_PRODUCT_PRICE_MAX),
    ...(compareAtPriceText ? { compareAtPriceText } : {}),
    specs: String(raw.specs || '').trim().slice(0, SHOP_PRODUCT_SPECS_MAX),
    description: String(raw.description || '').trim().slice(0, SHOP_PRODUCT_DESC_MAX),
    imageUrl,
    ...(galleryImages.length > 0 ? { galleryImages } : {}),
    ...(variants.length > 0 ? { variants } : {}),
    ...(stockCount !== undefined ? { stockCount } : {}),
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

export function getProductGalleryUrls(product: Pick<ShopProduct, 'imageUrl' | 'galleryImages'>): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];
  if (product.imageUrl && isSafeShopImageUrl(product.imageUrl)) {
    seen.add(product.imageUrl);
    urls.push(product.imageUrl);
  }
  for (const extra of product.galleryImages ?? []) {
    if (extra && isSafeShopImageUrl(extra) && !seen.has(extra)) {
      seen.add(extra);
      urls.push(extra);
    }
  }
  return urls;
}

export function filterShopProducts(
  products: readonly ShopProduct[],
  sectorId: string,
  searchQuery: string,
  options?: {
    publishedOnly?: boolean;
    inStockOnly?: boolean;
    sortBy?: ShopSortOption;
    ratingByProductId?: ReadonlyMap<string, number>;
  },
): ShopProduct[] {
  const publishedOnly = options?.publishedOnly ?? true;
  const inStockOnly = options?.inStockOnly ?? false;
  const sortBy: ShopSortOption = options?.sortBy ?? 'featured';
  const ratingMap = options?.ratingByProductId;
  const q = searchQuery.trim().toLowerCase();

  return products
    .filter((item) => (publishedOnly ? item.published : true))
    .filter((item) => (inStockOnly ? item.inStock : true))
    .filter((item) => (sectorId === 'all' ? true : item.sectorId === sectorId))
    .filter((item) => {
      if (!q) return true;
      const haystack = `${item.title} ${item.sectorName} ${item.priceText} ${item.specs} ${item.description} ${(item.variants ?? []).join(' ')}`.toLowerCase();
      return haystack.includes(q);
    })
    .sort((a, b) => {
      if (sortBy === 'price_asc' || sortBy === 'price_desc') {
        const pa = parsePriceNumericValue(a.priceText)?.amount ?? null;
        const pb = parsePriceNumericValue(b.priceText)?.amount ?? null;
        if (pa !== null && pb !== null && pa !== pb) {
          return sortBy === 'price_asc' ? pa - pb : pb - pa;
        }
        if (pa !== null && pb === null) return -1;
        if (pa === null && pb !== null) return 1;
      } else if (sortBy === 'rating_desc' && ratingMap) {
        const ra = ratingMap.get(a.id) ?? -1;
        const rb = ratingMap.get(b.id) ?? -1;
        if (ra !== rb) return rb - ra;
      }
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

export function getShopCartItemKey(item: Pick<ShopCartItem, 'productId' | 'selectedVariant'>): string {
  return `${item.productId}::${(item.selectedVariant || '').trim().toLowerCase()}`;
}

export function addItemToShopCart(
  cart: readonly ShopCartItem[],
  product: Pick<ShopProduct, 'id' | 'title' | 'sectorName' | 'priceText' | 'imageUrl'>,
  quantity = 1,
  note = '',
  selectedVariant = '',
): ShopCartItem[] {
  const safeQty = Math.max(1, Math.min(MAX_SHOP_ITEM_QTY, Math.round(quantity || 1)));
  const cleanNote = note.trim().slice(0, 80);
  const cleanVariant = selectedVariant.trim().slice(0, SHOP_VARIANT_MAX);
  const existingIdx = cart.findIndex(
    (item) =>
      item.productId === product.id &&
      (item.selectedVariant || '').trim().toLowerCase() === cleanVariant.toLowerCase(),
  );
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
            ...(cleanVariant ? { selectedVariant: cleanVariant } : {}),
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
      ...(cleanVariant ? { selectedVariant: cleanVariant } : {}),
    },
  ];
}

export function updateShopCartQuantity(
  cart: readonly ShopCartItem[],
  productId: string,
  nextQuantity: number,
  selectedVariant?: string,
): ShopCartItem[] {
  const rounded = Math.round(nextQuantity);
  const matchItem = (item: ShopCartItem) =>
    selectedVariant !== undefined
      ? item.productId === productId &&
        (item.selectedVariant || '').trim().toLowerCase() === selectedVariant.trim().toLowerCase()
      : item.productId === productId;

  if (!Number.isFinite(rounded) || rounded <= 0) {
    return cart.filter((item) => !matchItem(item));
  }
  const safeQty = Math.min(MAX_SHOP_ITEM_QTY, rounded);
  return cart.map((item) => (matchItem(item) ? { ...item, quantity: safeQty } : item));
}

export function updateShopCartItemNote(
  cart: readonly ShopCartItem[],
  productId: string,
  note: string,
  selectedVariant?: string,
): ShopCartItem[] {
  const cleanNote = note.slice(0, 80);
  return cart.map((item) => {
    const matches =
      selectedVariant !== undefined
        ? item.productId === productId &&
          (item.selectedVariant || '').trim().toLowerCase() === selectedVariant.trim().toLowerCase()
        : item.productId === productId;
    return matches ? { ...item, note: cleanNote } : item;
  });
}

export function removeShopCartItem(
  cart: readonly ShopCartItem[],
  productId: string,
  selectedVariant?: string,
): ShopCartItem[] {
  return cart.filter((item) =>
    selectedVariant !== undefined
      ? !(
          item.productId === productId &&
          (item.selectedVariant || '').trim().toLowerCase() === selectedVariant.trim().toLowerCase()
        )
      : item.productId !== productId,
  );
}

export function parsePriceNumericValue(priceText: string): {
  currency: string;
  amount: number;
} | null {
  const trimmed = priceText.trim();
  if (!trimmed) return null;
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

export function formatCurrencyAmount(currency: string, amount: number): string {
  const safe = Math.max(0, Math.round(amount * 100) / 100);
  const formattedNum = Number.isInteger(safe)
    ? safe.toLocaleString('en-US')
    : safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const prefix = currency && currency.length > 1 ? `${currency} ` : currency || '';
  return `${prefix}${formattedNum}`;
}

export function normalizeCouponCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function validateShopCouponInput(
  raw: unknown,
): { ok: true; value: Omit<ShopCoupon, 'usedCount' | 'createdAt' | 'updatedAt'> } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid coupon payload.' };
  }
  const obj = raw as Record<string, unknown>;
  const code = typeof obj.code === 'string' ? normalizeCouponCode(obj.code) : '';
  if (!/^[A-Z0-9_-]{2,24}$/.test(code)) {
    return {
      ok: false,
      error: 'Coupon code must be 2–24 characters using A–Z, 0–9, hyphens, or underscores.',
    };
  }
  const discountType: CouponDiscountType = obj.discountType === 'fixed' ? 'fixed' : 'percent';
  const amount = Number(obj.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Discount amount must be greater than 0.' };
  }
  if (discountType === 'percent' && amount > 90) {
    return { ok: false, error: 'Percentage discount cannot exceed 90%.' };
  }
  if (discountType === 'fixed' && amount > 500000) {
    return { ok: false, error: 'Fixed discount amount is too large.' };
  }
  const minOrderAmountRaw = obj.minOrderAmount === undefined || obj.minOrderAmount === '' ? 0 : Number(obj.minOrderAmount);
  if (!Number.isFinite(minOrderAmountRaw) || minOrderAmountRaw < 0 || minOrderAmountRaw > 1000000) {
    return { ok: false, error: 'Minimum order amount must be 0 or higher.' };
  }
  const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 60) : '';
  return {
    ok: true,
    value: {
      code,
      discountType,
      amount: Math.round(amount * 100) / 100,
      minOrderAmount: Math.round(minOrderAmountRaw * 100) / 100,
      active: obj.active !== false,
      label: label || (discountType === 'percent' ? `${amount}% OFF` : `${amount} OFF`),
    },
  };
}

export function sanitizeShopCoupon(raw: Partial<ShopCoupon> & { code: string }): ShopCoupon {
  const code = normalizeCouponCode(raw.code || 'PROMO');
  const discountType: CouponDiscountType = raw.discountType === 'fixed' ? 'fixed' : 'percent';
  const amount =
    typeof raw.amount === 'number' && Number.isFinite(raw.amount) && raw.amount > 0
      ? Math.min(discountType === 'percent' ? 90 : 500000, Math.round(raw.amount * 100) / 100)
      : 10;
  const minOrderAmount =
    typeof raw.minOrderAmount === 'number' && Number.isFinite(raw.minOrderAmount) && raw.minOrderAmount >= 0
      ? Math.round(raw.minOrderAmount * 100) / 100
      : 0;
  const usedCount =
    typeof raw.usedCount === 'number' && Number.isFinite(raw.usedCount) && raw.usedCount >= 0
      ? Math.round(raw.usedCount)
      : 0;

  return {
    code: code || 'PROMO',
    discountType,
    amount,
    minOrderAmount,
    active: raw.active !== false,
    label:
      typeof raw.label === 'string' && raw.label.trim()
        ? raw.label.trim().slice(0, 60)
        : discountType === 'percent'
          ? `${amount}% OFF`
          : `${amount} OFF`,
    usedCount,
    ...(raw.createdAt ? { createdAt: raw.createdAt } : {}),
    ...(raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function calculateCouponDiscount(
  subtotal: number,
  coupon: ShopCoupon | null | undefined,
): {
  valid: boolean;
  reason?: string;
  discountAmount: number;
  finalTotal: number;
} {
  if (!coupon) {
    return { valid: false, discountAmount: 0, finalTotal: Math.max(0, subtotal) };
  }
  if (!coupon.active) {
    return {
      valid: false,
      reason: 'This promo code is currently inactive.',
      discountAmount: 0,
      finalTotal: Math.max(0, subtotal),
    };
  }
  if (!Number.isFinite(subtotal) || subtotal <= 0) {
    return {
      valid: false,
      reason: 'Promo code could not be applied to non-numeric pricing.',
      discountAmount: 0,
      finalTotal: 0,
    };
  }
  if (coupon.minOrderAmount > 0 && subtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      reason: `Minimum order of ${coupon.minOrderAmount.toLocaleString('en-US')} required for ${coupon.code}.`,
      discountAmount: 0,
      finalTotal: subtotal,
    };
  }
  const rawDiscount =
    coupon.discountType === 'percent' ? (subtotal * coupon.amount) / 100 : coupon.amount;
  const discountAmount = Math.min(subtotal, Math.max(0, Math.round(rawDiscount * 100) / 100));
  const finalTotal = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
  return { valid: true, discountAmount, finalTotal };
}

export function calculateDeliveryFee(
  orderSubtotalAfterDiscount: number | null,
  deliveryZone: DeliveryZone,
  deliverySettings: ShopDeliverySettings = DEFAULT_DELIVERY_SETTINGS,
): {
  fee: number;
  isFree: boolean;
  remainingForFree: number;
} {
  const settings = sanitizeShopDeliverySettings(deliverySettings);
  const baseFee = deliveryZone === 'inside_dhaka' ? settings.dhakaFee : settings.outsideDhakaFee;
  if (
    orderSubtotalAfterDiscount !== null &&
    Number.isFinite(orderSubtotalAfterDiscount) &&
    settings.freeDeliveryThreshold > 0
  ) {
    if (orderSubtotalAfterDiscount >= settings.freeDeliveryThreshold) {
      return { fee: 0, isFree: true, remainingForFree: 0 };
    }
    return {
      fee: baseFee,
      isFree: baseFee === 0,
      remainingForFree: Math.max(
        0,
        Math.round((settings.freeDeliveryThreshold - orderSubtotalAfterDiscount) * 100) / 100,
      ),
    };
  }
  return { fee: baseFee, isFree: baseFee === 0, remainingForFree: 0 };
}

export function validateShopPaymentInput(
  method: ShopPaymentMethod,
  senderNumber: string,
  trxId: string,
  codEnabled = true,
): { ok: true } | { ok: false; error: string } {
  if (method === 'cod') {
    if (!codEnabled) {
      return { ok: false, error: 'Cash on Delivery is currently disabled. Choose bKash, Nagad, or Rocket.' };
    }
    return { ok: true };
  }
  const cleanDigits = senderNumber.replace(/\D/g, '');
  if (cleanDigits.length < 7 || cleanDigits.length > 15) {
    return {
      ok: false,
      error: `Enter the ${method.toUpperCase()} sender mobile number (7–15 digits).`,
    };
  }
  const cleanTrx = trxId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (cleanTrx.length < 4 || cleanTrx.length > 48) {
    return {
      ok: false,
      error: `Enter your ${method.toUpperCase()} Transaction ID (TrxID, 4–48 characters).`,
    };
  }
  return { ok: true };
}

export function formatOrderPaymentLabel(
  method?: ShopPaymentMethod,
  verified?: boolean,
): string {
  if (!method || method === 'cod') return 'Cash on Delivery';
  const brand =
    method === 'bkash' ? 'bKash' : method === 'nagad' ? 'Nagad' : 'Rocket';
  return verified ? `${brand} (Verified)` : `${brand} (Pending Verification)`;
}

export function computeShopCartTotals(
  cart: readonly ShopCartItem[],
  coupon?: ShopCoupon | null,
  deliveryZone?: DeliveryZone,
  deliverySettings?: ShopDeliverySettings,
): {
  totalItems: number;
  subtotalNumeric: number | null;
  subtotalCurrency: string;
  subtotalLabel: string | null;
  discountAmount: number;
  discountLabel: string | null;
  deliveryFee: number;
  deliveryLabel: string | null;
  isFreeDelivery: boolean;
  remainingForFree: number;
  grandTotalNumeric: number | null;
  finalTotalLabel: string | null;
  couponError?: string;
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

  const effectiveZone: DeliveryZone = deliveryZone || 'inside_dhaka';
  const effectiveDeliverySettings = sanitizeShopDeliverySettings(deliverySettings);

  if (!canComputeSubtotal || numericSum <= 0) {
    const fallbackDel = deliveryZone
      ? calculateDeliveryFee(null, effectiveZone, effectiveDeliverySettings)
      : { fee: 0, isFree: true, remainingForFree: 0 };
    return {
      totalItems,
      subtotalNumeric: null,
      subtotalCurrency: sharedCurrency || '',
      subtotalLabel: null,
      discountAmount: 0,
      discountLabel: null,
      deliveryFee: fallbackDel.fee,
      deliveryLabel:
        deliveryZone && fallbackDel.fee > 0
          ? formatCurrencyAmount(sharedCurrency || '৳', fallbackDel.fee)
          : null,
      isFreeDelivery: fallbackDel.isFree,
      remainingForFree: fallbackDel.remainingForFree,
      grandTotalNumeric: null,
      finalTotalLabel: null,
    };
  }

  const currency = sharedCurrency || '';
  const subtotalLabel = formatCurrencyAmount(currency, numericSum);

  let afterDiscount = numericSum;
  let discountAmount = 0;
  let discountLabel: string | null = null;
  let couponError: string | undefined;

  if (coupon) {
    const calc = calculateCouponDiscount(numericSum, coupon);
    if (!calc.valid) {
      couponError = calc.reason;
    } else {
      afterDiscount = calc.finalTotal;
      discountAmount = calc.discountAmount;
      discountLabel =
        calc.discountAmount > 0 ? `-${formatCurrencyAmount(currency, calc.discountAmount)}` : null;
    }
  }

  const del = deliveryZone
    ? calculateDeliveryFee(afterDiscount, effectiveZone, effectiveDeliverySettings)
    : { fee: 0, isFree: true, remainingForFree: 0 };

  const deliveryLabel = deliveryZone
    ? del.fee === 0
      ? 'Free'
      : formatCurrencyAmount(currency || '৳', del.fee)
    : null;

  const grandTotal = Math.max(0, Math.round((afterDiscount + del.fee) * 100) / 100);

  return {
    totalItems,
    subtotalNumeric: numericSum,
    subtotalCurrency: currency,
    subtotalLabel,
    discountAmount,
    discountLabel,
    deliveryFee: del.fee,
    deliveryLabel,
    isFreeDelivery: del.isFree,
    remainingForFree: del.remainingForFree,
    grandTotalNumeric: grandTotal,
    finalTotalLabel: formatCurrencyAmount(currency, grandTotal),
    ...(couponError ? { couponError } : {}),
  };
}

export function formatCartOrderSummary(
  cart: readonly ShopCartItem[],
  customer: {
    name: string;
    phone: string;
    location: string;
    note?: string;
    deliveryZone?: DeliveryZone;
    paymentMethod?: ShopPaymentMethod;
    paymentSenderNumber?: string;
    paymentTrxId?: string;
  },
  coupon?: ShopCoupon | null,
  deliverySettings?: ShopDeliverySettings,
): string {
  const totals = computeShopCartTotals(cart, coupon, customer.deliveryZone, deliverySettings);
  const itemLines = cart.map((item, idx) => {
    const variantPart = item.selectedVariant?.trim() ? ` [${item.selectedVariant.trim()}]` : '';
    const notePart = item.note.trim() ? ` (${item.note.trim()})` : '';
    return `${idx + 1}. ${item.title}${variantPart} (${item.sectorName}) × ${item.quantity} — ${item.priceText}${notePart}`;
  });
  const zoneLabel =
    customer.deliveryZone === 'outside_dhaka'
      ? 'Outside Dhaka'
      : customer.deliveryZone === 'inside_dhaka'
        ? 'Inside Dhaka'
        : '';
  const payMethodLabel =
    customer.paymentMethod && customer.paymentMethod !== 'cod'
      ? `${customer.paymentMethod.toUpperCase()} (Sender: ${customer.paymentSenderNumber || 'N/A'}, TrxID: ${customer.paymentTrxId || 'N/A'})`
      : customer.paymentMethod === 'cod'
        ? 'Cash on Delivery'
        : '';

  const lines = [
    `Customer: ${customer.name.trim()}`,
    `Phone / WhatsApp: ${customer.phone.trim()}`,
    `Delivery Location: ${customer.location.trim()}${zoneLabel ? ` [${zoneLabel}]` : ''}`,
    ...(payMethodLabel ? [`Payment: ${payMethodLabel}`] : []),
    '',
    'Ordered Items:',
    ...itemLines,
  ];
  if (totals.subtotalLabel) {
    lines.push('', `Subtotal (${totals.totalItems} items): ${totals.subtotalLabel}`);
  }
  if (coupon && totals.discountLabel) {
    lines.push(`Promo Code (${coupon.code}): ${totals.discountLabel}`);
  }
  if (customer.deliveryZone && totals.deliveryLabel) {
    lines.push(`Delivery Charge (${zoneLabel}): ${totals.deliveryLabel}`);
  }
  if (totals.finalTotalLabel) {
    lines.push(`Grand Total: ${totals.finalTotalLabel}`);
  }
  if (customer.note && customer.note.trim()) {
    lines.push(`Additional Note: ${customer.note.trim()}`);
  }
  return lines.join('\n').slice(0, 1950);
}

export function buildWhatsAppShopCartUrl(
  whatsappNumber: string,
  cart: readonly ShopCartItem[],
  customer?: {
    name?: string;
    phone?: string;
    location?: string;
    note?: string;
    deliveryZone?: DeliveryZone;
    paymentMethod?: ShopPaymentMethod;
    paymentSenderNumber?: string;
    paymentTrxId?: string;
  },
  coupon?: ShopCoupon | null,
  deliverySettings?: ShopDeliverySettings,
): string | null {
  if (cart.length === 0) return null;
  const digits = whatsappNumber.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  const totals = computeShopCartTotals(cart, coupon, customer?.deliveryZone, deliverySettings);
  const lines = ['Hi ZenthioniX Shop, I want to order these cart items:'];
  cart.forEach((item, idx) => {
    const variantPart = item.selectedVariant?.trim() ? ` [${item.selectedVariant.trim()}]` : '';
    const notePart = item.note.trim() ? ` (${item.note.trim()})` : '';
    lines.push(`${idx + 1}. ${item.title}${variantPart} × ${item.quantity} — ${item.priceText}${notePart}`);
  });
  if (totals.subtotalLabel) {
    lines.push(`Subtotal: ${totals.subtotalLabel}`);
  }
  if (coupon && totals.discountLabel) {
    lines.push(`Promo (${coupon.code}): ${totals.discountLabel}`);
  }
  if (customer?.deliveryZone && totals.deliveryLabel) {
    lines.push(
      `Delivery (${customer.deliveryZone === 'outside_dhaka' ? 'Outside Dhaka' : 'Inside Dhaka'}): ${totals.deliveryLabel}`,
    );
  }
  if (totals.finalTotalLabel) {
    lines.push(`Grand Total: ${totals.finalTotalLabel}`);
  }
  if (customer?.paymentMethod) {
    lines.push(
      customer.paymentMethod === 'cod'
        ? 'Payment: Cash on Delivery'
        : `Payment: ${customer.paymentMethod.toUpperCase()} (TrxID: ${customer.paymentTrxId || ''})`,
    );
  }
  if (customer?.name?.trim()) lines.push(`Name: ${customer.name.trim()}`);
  if (customer?.phone?.trim()) lines.push(`Phone: ${customer.phone.trim()}`);
  if (customer?.location?.trim()) lines.push(`Location: ${customer.location.trim()}`);
  if (customer?.note?.trim()) lines.push(`Note: ${customer.note.trim()}`);
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function getOrderStageInfo(
  status: InquiryStatus,
  trackingNote?: string,
): {
  stepIndex: number;
  label: string;
  description: string;
} {
  if (status === 'closed' && trackingNote && /^cancelled/i.test(trackingNote.trim())) {
    return {
      stepIndex: 0,
      label: 'Cancelled by Customer',
      description: 'This pending order was cancelled before dispatch.',
    };
  }
  switch (status) {
    case 'in_progress':
      return {
        stepIndex: 1,
        label: 'Confirmed & Preparing',
        description: 'Your order is confirmed by ZenthioniX and being prepared for dispatch.',
      };
    case 'replied':
      return {
        stepIndex: 2,
        label: 'Dispatched / Out for Delivery',
        description: 'Your package or confirmation update has been sent out.',
      };
    case 'closed':
      return {
        stepIndex: 3,
        label: 'Delivered / Completed',
        description: 'This order is marked completed. Reach out on WhatsApp if you need anything else.',
      };
    case 'new':
    default:
      return {
        stepIndex: 0,
        label: 'Order Received',
        description: 'We received your request and will verify details shortly.',
      };
  }
}

export function isOrderCancelledNote(trackingNote?: string): boolean {
  return Boolean(trackingNote && /^cancelled/i.test(trackingNote.trim()));
}

export function canCustomerCancelOrder(status: InquiryStatus, trackingNote?: string): boolean {
  return status === 'new' && !isOrderCancelledNote(trackingNote);
}

export function canCustomerRequestReturn(status: InquiryStatus, trackingNote?: string): boolean {
  if (isOrderCancelledNote(trackingNote)) return false;
  return status === 'replied' || status === 'closed';
}

export function getLowStockProducts(
  products: readonly ShopProduct[],
  threshold = 3,
): ShopProduct[] {
  const safeThreshold = Math.max(0, Math.round(threshold));
  return products
    .filter((p) => !p.inStock || (typeof p.stockCount === 'number' && p.stockCount <= safeThreshold))
    .sort((a, b) => {
      if (a.inStock !== b.inStock) return a.inStock ? 1 : -1;
      const sa = typeof a.stockCount === 'number' ? a.stockCount : Number.MAX_SAFE_INTEGER;
      const sb = typeof b.stockCount === 'number' ? b.stockCount : Number.MAX_SAFE_INTEGER;
      if (sa !== sb) return sa - sb;
      return a.title.localeCompare(b.title);
    });
}

export function summarizeCouponRedemptions(
  coupons: readonly ShopCoupon[],
  inquiries: readonly Pick<ServiceInquiry, 'kind' | 'couponCode'>[] = [],
): {
  totalRedemptions: number;
  byCode: Record<string, number>;
} {
  const orderCounts: Record<string, number> = {};
  for (const item of inquiries) {
    if (item.kind !== 'shop_order' || !item.couponCode) continue;
    const normalized = normalizeCouponCode(item.couponCode);
    if (!normalized) continue;
    orderCounts[normalized] = (orderCounts[normalized] ?? 0) + 1;
  }

  const byCode: Record<string, number> = {};
  let totalRedemptions = 0;
  for (const coupon of coupons) {
    const code = normalizeCouponCode(coupon.code);
    if (!code) continue;
    const count = Math.max(coupon.usedCount || 0, orderCounts[code] ?? 0);
    byCode[code] = count;
    totalRedemptions += count;
  }
  return { totalRedemptions, byCode };
}
