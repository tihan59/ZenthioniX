import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Package,
  Pencil,
  Percent,
  Plus,
  Save,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Truck,
  Unlock,
  Wallet,
  X,
} from 'lucide-react';
import {
  createAdminShopCoupon,
  createAdminShopProduct,
  deleteAdminShopCoupon,
  deleteAdminShopProduct,
  fetchAdminShopCoupons,
  fetchPublicShopReviews,
  updateAdminShopConfig,
  updateAdminShopCoupon,
  updateAdminShopProduct,
} from '../lib/api';
import {
  deleteCouponFromFirestore,
  getFirebaseIdToken,
  fetchAdminCouponsFromFirestore,
  fetchApprovedShopReviewsFromFirestore,
  removeShopProductFromFirestore,
  saveCouponToFirestore,
  saveShopConfigToFirestore,
  syncShopProductToFirestore,
} from '../lib/firebase';
import type {
  AccentColor,
  PublicAppReview,
  ServiceInquiry,
  ShopConfig,
  ShopCoupon,
  ShopProduct,
  ShopSector,
} from '../types';
import {
  MAX_PRODUCT_GALLERY,
  MAX_PRODUCT_VARIANTS,
  MAX_SHOP_COUPONS,
  MAX_SHOP_PRODUCTS,
  MAX_SHOP_SECTORS,
  SHOP_LOCK_SUBTITLE_MAX,
  SHOP_LOCK_TITLE_MAX,
  SHOP_PRODUCT_DESC_MAX,
  SHOP_PRODUCT_PRICE_MAX,
  SHOP_PRODUCT_SPECS_MAX,
  SHOP_PRODUCT_TITLE_MAX,
  SHOP_SECTOR_NAME_MAX,
  buildUniqueShopProductId,
  buildUniqueShopSectorId,
  formatCurrencyAmount,
  getLowStockProducts,
  normalizeCouponCode,
  parsePriceNumericValue,
  sanitizeShopGalleryImages,
  sanitizeShopProduct,
  sanitizeShopVariants,
  summarizeCouponRedemptions,
  validateShopCouponInput,
  validateShopProductInput,
} from '../utils/shopHelpers';
import { summarizeReviewRatings } from '../utils/reviewHelpers';

interface AdminShopTabProps {
  authToken: string;
  cloudConnected?: boolean;
  shopConfig: ShopConfig;
  shopProducts: ShopProduct[];
  inquiries?: ServiceInquiry[];
  onShopConfigChanged: (next: ShopConfig) => void;
  onShopProductsChanged: (next: ShopProduct[]) => void;
  onOpenShopPage: () => void;
  onLogActivity?: (action: string, targetType: string, targetId: string, summary: string) => void;
  onNotify: (msg: string) => void;
}

const IMAGE_PRESETS: Array<{ label: string; url: string }> = [
  {
    label: 'Cloths Hoodie',
    url: '/assets/images/shop_cloths_hoodie_1796922325292.jpg',
  },
  {
    label: 'Gadget Security Key',
    url: '/assets/images/shop_gadget_hub_1796922325026.jpg',
  },
  {
    label: 'Accessory Tech Pouch',
    url: '/assets/images/shop_accessory_organizer_1796922325411.jpg',
  },
];

const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; dotClass: string }> = [
  { id: 'cyan', label: 'Cyan', dotClass: 'bg-cyan-500' },
  { id: 'violet', label: 'Violet', dotClass: 'bg-violet-500' },
  { id: 'orange', label: 'Orange', dotClass: 'bg-orange-500' },
];

interface ShopOrderChartPoint {
  stage: string;
  orders: number;
}

function ShopOrderTooltipContent({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ShopOrderChartPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-400/25 dark:bg-[#090d1c] dark:text-slate-100">
      <p className="font-medium text-slate-600 dark:text-slate-400">{pt.stage}</p>
      <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
        {pt.orders} {pt.orders === 1 ? 'order' : 'orders'}
      </p>
    </div>
  );
}

function extractOrderEstimatedAmount(order: ServiceInquiry): { currency: string; amount: number } | null {
  const msg = order.message || '';
  const linePatterns = [
    /Final Total:\s*([^\n]+)/i,
    /Subtotal[^:\n]*:\s*([^\n]+)/i,
    /Price:\s*([^\n]+)/i,
  ];
  for (const re of linePatterns) {
    const m = msg.match(re);
    if (m && m[1]) {
      const parsed = parsePriceNumericValue(m[1]);
      if (parsed) return parsed;
    }
  }
  const titleMatch = parsePriceNumericValue(order.serviceTitle || '');
  if (titleMatch) return titleMatch;
  return null;
}

export function AdminShopTab({
  authToken,
  cloudConnected = false,
  shopConfig,
  shopProducts,
  inquiries = [],
  onShopConfigChanged,
  onShopProductsChanged,
  onOpenShopPage,
  onLogActivity,
  onNotify,
}: AdminShopTabProps) {
  // Lock screen text draft state
  const [lockTitle, setLockTitle] = useState(shopConfig.lockTitle);
  const [lockSubtitle, setLockSubtitle] = useState(shopConfig.lockSubtitle);
  const [savingConfig, setSavingConfig] = useState(false);

  // Payment, delivery & offer strip draft state
  const [bkashNumber, setBkashNumber] = useState(shopConfig.paymentSettings?.bkashNumber ?? '');
  const [nagadNumber, setNagadNumber] = useState(shopConfig.paymentSettings?.nagadNumber ?? '');
  const [rocketNumber, setRocketNumber] = useState(shopConfig.paymentSettings?.rocketNumber ?? '');
  const [paymentInstructions, setPaymentInstructions] = useState(
    shopConfig.paymentSettings?.instructions ?? '',
  );
  const [codEnabled, setCodEnabled] = useState(shopConfig.paymentSettings?.codEnabled !== false);
  const [dhakaFee, setDhakaFee] = useState(String(shopConfig.deliverySettings?.dhakaFee ?? 60));
  const [outsideDhakaFee, setOutsideDhakaFee] = useState(
    String(shopConfig.deliverySettings?.outsideDhakaFee ?? 120),
  );
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState(
    String(shopConfig.deliverySettings?.freeDeliveryThreshold ?? 0),
  );
  const [offerEnabled, setOfferEnabled] = useState(Boolean(shopConfig.flashSale?.enabled));
  const [offerTitle, setOfferTitle] = useState(shopConfig.flashSale?.title ?? '');
  const [offerCtaText, setOfferCtaText] = useState(shopConfig.flashSale?.ctaText ?? '');

  useEffect(() => {
    setLockTitle(shopConfig.lockTitle);
    setLockSubtitle(shopConfig.lockSubtitle);
    setBkashNumber(shopConfig.paymentSettings?.bkashNumber ?? '');
    setNagadNumber(shopConfig.paymentSettings?.nagadNumber ?? '');
    setRocketNumber(shopConfig.paymentSettings?.rocketNumber ?? '');
    setPaymentInstructions(shopConfig.paymentSettings?.instructions ?? '');
    setCodEnabled(shopConfig.paymentSettings?.codEnabled !== false);
    setDhakaFee(String(shopConfig.deliverySettings?.dhakaFee ?? 60));
    setOutsideDhakaFee(String(shopConfig.deliverySettings?.outsideDhakaFee ?? 120));
    setFreeDeliveryThreshold(String(shopConfig.deliverySettings?.freeDeliveryThreshold ?? 0));
    setOfferEnabled(Boolean(shopConfig.flashSale?.enabled));
    setOfferTitle(shopConfig.flashSale?.title ?? '');
    setOfferCtaText(shopConfig.flashSale?.ctaText ?? '');
  }, [shopConfig]);

  // Theme listener for Recharts colors
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setIsDark(document.documentElement.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  // Coupons & Reviews analytics state
  const [coupons, setCoupons] = useState<ShopCoupon[]>([]);
  const [couponsLoading, setCouponsLoading] = useState(false);
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponAmount, setCouponAmount] = useState('10');
  const [couponMinOrder, setCouponMinOrder] = useState('0');
  const [couponLabel, setCouponLabel] = useState('');
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [approvedReviews, setApprovedReviews] = useState<PublicAppReview[]>([]);

  useEffect(() => {
    let cancelled = false;
    setCouponsLoading(true);
    void (async () => {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      const [srvCoupons, fsCoupons, srvReviews, fsReviews] = await Promise.allSettled([
        fetchAdminShopCoupons(activeToken),
        cloudConnected ? fetchAdminCouponsFromFirestore() : Promise.resolve([] as ShopCoupon[]),
        fetchPublicShopReviews(),
        fetchApprovedShopReviewsFromFirestore(),
      ]);
      if (cancelled) return;

      const byCode = new Map<string, ShopCoupon>();
      if (srvCoupons.status === 'fulfilled') {
        for (const c of srvCoupons.value) byCode.set(c.code, c);
      }
      if (fsCoupons.status === 'fulfilled') {
        for (const c of fsCoupons.value) {
          const prev = byCode.get(c.code);
          byCode.set(c.code, {
            ...c,
            usedCount: Math.max(c.usedCount || 0, prev?.usedCount || 0),
          });
        }
      }
      setCoupons(Array.from(byCode.values()));

      const revById = new Map<string, PublicAppReview>();
      if (srvReviews.status === 'fulfilled') {
        for (const r of srvReviews.value) revById.set(r.id, r);
      }
      if (fsReviews.status === 'fulfilled') {
        for (const r of fsReviews.value) revById.set(r.id, r);
      }
      setApprovedReviews(Array.from(revById.values()));
      setCouponsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [authToken, cloudConnected]);

  // Sector manager state
  const [newSectorName, setNewSectorName] = useState('');
  const [editingSectorId, setEditingSectorId] = useState<string | null>(null);
  const [editingSectorName, setEditingSectorName] = useState('');

  // Product list filter + CRUD state
  const [sectorFilter, setSectorFilter] = useState<string>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [sectorId, setSectorId] = useState<string>(shopConfig.sectors[0]?.id ?? 'cloths');
  const [priceText, setPriceText] = useState('');
  const [compareAtPriceText, setCompareAtPriceText] = useState('');
  const [stockCountText, setStockCountText] = useState('');
  const [variantsText, setVariantsText] = useState('');
  const [specs, setSpecs] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [galleryImagesText, setGalleryImagesText] = useState('');
  const [inStock, setInStock] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [published, setPublished] = useState(true);
  const [accentColor, setAccentColor] = useState<AccentColor>('cyan');
  const [formError, setFormError] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [togglingProductId, setTogglingProductId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ShopProduct | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);

  const shopOrderMetrics = useMemo(() => {
    const orders = inquiries.filter((i) => i.kind === 'shop_order');
    const countsByStatus = {
      new: 0,
      in_progress: 0,
      replied: 0,
      closed: 0,
    };
    const currencyTotals = new Map<string, number>();

    for (const order of orders) {
      countsByStatus[order.status] = (countsByStatus[order.status] || 0) + 1;
      const parsed = extractOrderEstimatedAmount(order);
      if (parsed && parsed.amount > 0) {
        const cur = parsed.currency || '৳';
        currencyTotals.set(cur, (currencyTotals.get(cur) || 0) + parsed.amount);
      }
    }

    const revenueParts = Array.from(currencyTotals.entries()).map(([cur, amt]) =>
      formatCurrencyAmount(cur, amt),
    );
    const revenueDisplay = revenueParts.length > 0 ? revenueParts.join(' + ') : '৳0';

    const chartData: ShopOrderChartPoint[] = [
      { stage: 'Received', orders: countsByStatus.new },
      { stage: 'Preparing', orders: countsByStatus.in_progress },
      { stage: 'Dispatched', orders: countsByStatus.replied },
      { stage: 'Completed', orders: countsByStatus.closed },
    ];

    const reviewSummary = summarizeReviewRatings(approvedReviews);

    return {
      totalOrders: orders.length,
      pendingOrders: countsByStatus.new + countsByStatus.in_progress,
      revenueDisplay,
      chartData,
      reviewSummary,
    };
  }, [inquiries, approvedReviews]);

  const persistShopConfig = async (
    nextConfig: ShopConfig,
    successToast: string,
  ): Promise<void> => {
    setSavingConfig(true);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let saved: ShopConfig = { ...nextConfig, initialized: true };
      try {
        saved = await updateAdminShopConfig(saved, activeToken);
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
      }

      if (cloudConnected) {
        await saveShopConfigToFirestore(saved, shopProducts);
      }

      // Sync sector labels across local products if sector names changed
      const sectorNameById = new Map(saved.sectors.map((s) => [s.id, s.name]));
      const syncedProducts = shopProducts.map((p) => {
        const latestName = sectorNameById.get(p.sectorId);
        return latestName && latestName !== p.sectorName ? { ...p, sectorName: latestName } : p;
      });
      onShopProductsChanged(syncedProducts);
      onShopConfigChanged(saved);
      setLockTitle(saved.lockTitle);
      setLockSubtitle(saved.lockSubtitle);
      onNotify(successToast);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save Shop settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleShopLock = () => {
    const nextLocked = !shopConfig.isLocked;
    void persistShopConfig(
      {
        ...shopConfig,
        isLocked: nextLocked,
        lockTitle: lockTitle.trim() || shopConfig.lockTitle,
        lockSubtitle: lockSubtitle.trim() || shopConfig.lockSubtitle,
      },
      nextLocked
        ? 'Shop is now locked (Coming Soon screen visible to visitors).'
        : 'Shop unlocked! Public catalog is now live.',
    ).then(() => {
      onLogActivity?.(
        'update',
        'shop_config',
        'lock',
        nextLocked ? 'Locked public Shop storefront' : 'Unlocked public Shop storefront',
      );
    });
  };

  const handleSaveLockCopy = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = lockTitle.trim().slice(0, SHOP_LOCK_TITLE_MAX);
    const cleanSubtitle = lockSubtitle.trim().slice(0, SHOP_LOCK_SUBTITLE_MAX);
    if (cleanTitle.length < 2 || cleanSubtitle.length < 2) {
      onNotify('Please enter both a Coming Soon headline and message.');
      return;
    }
    void persistShopConfig(
      {
        ...shopConfig,
        lockTitle: cleanTitle,
        lockSubtitle: cleanSubtitle,
      },
      'Coming Soon lock screen message saved.',
    ).then(() => {
      onLogActivity?.('update', 'shop_config', 'lock_copy', 'Updated Coming Soon lock screen copy');
    });
  };

  const handleSaveCheckoutSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const parseNonNeg = (raw: string, fallback: number) => {
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? Math.min(100000, Math.round(n)) : fallback;
    };
    const nextConfig: ShopConfig = {
      ...shopConfig,
      paymentSettings: {
        bkashNumber: bkashNumber.trim().slice(0, 32),
        nagadNumber: nagadNumber.trim().slice(0, 32),
        rocketNumber: rocketNumber.trim().slice(0, 32),
        instructions: paymentInstructions.trim().slice(0, 240),
        codEnabled,
      },
      deliverySettings: {
        dhakaFee: parseNonNeg(dhakaFee, 60),
        outsideDhakaFee: parseNonNeg(outsideDhakaFee, 120),
        freeDeliveryThreshold: parseNonNeg(freeDeliveryThreshold, 0),
      },
      flashSale: {
        enabled: offerEnabled,
        title: offerTitle.trim().slice(0, 100),
        endsAt: shopConfig.flashSale?.endsAt ?? '',
        ctaText: offerCtaText.trim().slice(0, 40),
      },
    };
    void persistShopConfig(
      nextConfig,
      'Saved payment numbers, delivery fees, and offer banner.',
    ).then(() => {
      onLogActivity?.(
        'update',
        'shop_config',
        'checkout',
        'Updated Shop payment accounts, delivery charges, and offer strip',
      );
    });
  };

  const handleAddSector = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newSectorName.trim().slice(0, SHOP_SECTOR_NAME_MAX);
    if (cleanName.length < 2) {
      onNotify('Sector name must be at least 2 characters.');
      return;
    }
    if (shopConfig.sectors.length >= MAX_SHOP_SECTORS) {
      onNotify(`Maximum ${MAX_SHOP_SECTORS} sectors allowed.`);
      return;
    }
    const id = buildUniqueShopSectorId(
      cleanName,
      shopConfig.sectors.map((s) => s.id),
    );
    const nextSectors: ShopSector[] = [
      ...shopConfig.sectors,
      { id, name: cleanName, slug: id, sortOrder: shopConfig.sectors.length },
    ];
    setNewSectorName('');
    void persistShopConfig(
      { ...shopConfig, sectors: nextSectors },
      `Added sector "${cleanName}".`,
    );
  };

  const handleRenameSector = (targetId: string) => {
    const cleanName = editingSectorName.trim().slice(0, SHOP_SECTOR_NAME_MAX);
    if (cleanName.length < 2) {
      onNotify('Sector name must be at least 2 characters.');
      return;
    }
    const nextSectors = shopConfig.sectors.map((s) =>
      s.id === targetId ? { ...s, name: cleanName } : s,
    );
    setEditingSectorId(null);
    setEditingSectorName('');
    void persistShopConfig(
      { ...shopConfig, sectors: nextSectors },
      `Renamed sector to "${cleanName}".`,
    );
  };

  const handleMoveSector = (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= shopConfig.sectors.length) return;
    const copy = [...shopConfig.sectors];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    const reordered = copy.map((s, idx) => ({ ...s, sortOrder: idx }));
    void persistShopConfig({ ...shopConfig, sectors: reordered }, 'Updated sector order.');
  };

  const handleRemoveSector = (sector: ShopSector) => {
    const attachedCount = shopProducts.filter((p) => p.sectorId === sector.id).length;
    if (attachedCount > 0) {
      onNotify(
        `Move or remove the ${attachedCount} item(s) in "${sector.name}" before removing this sector.`,
      );
      return;
    }
    if (shopConfig.sectors.length <= 1) {
      onNotify('At least 1 Shop sector must remain.');
      return;
    }
    const remaining = shopConfig.sectors
      .filter((s) => s.id !== sector.id)
      .map((s, idx) => ({ ...s, sortOrder: idx }));
    if (sectorFilter === sector.id) setSectorFilter('all');
    void persistShopConfig(
      { ...shopConfig, sectors: remaining },
      `Removed sector "${sector.name}".`,
    );
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError(null);
    if (coupons.length >= MAX_SHOP_COUPONS) {
      setCouponError(`Maximum ${MAX_SHOP_COUPONS} promo codes allowed.`);
      return;
    }
    const validated = validateShopCouponInput({
      code: normalizeCouponCode(couponCodeInput),
      discountType: couponType,
      amount: Number(couponAmount),
      minOrderAmount: Number(couponMinOrder || 0),
      label: couponLabel,
      active: true,
    });
    if (!validated.ok) {
      setCouponError(validated.error);
      return;
    }
    setSavingCoupon(true);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let createdCoupon: ShopCoupon = { ...validated.value, usedCount: 0 };
      let nextCoupons: ShopCoupon[] = [...coupons.filter((c) => c.code !== createdCoupon.code), createdCoupon];
      try {
        const res = await createAdminShopCoupon(validated.value, activeToken);
        createdCoupon = res.coupon;
        nextCoupons = res.coupons;
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
      }
      if (cloudConnected) {
        await saveCouponToFirestore(validated.value, false, 0);
      }
      setCoupons(nextCoupons);
      setCouponCodeInput('');
      setCouponLabel('');
      onLogActivity?.('create', 'shop_coupon', createdCoupon.code, `Created promo code ${createdCoupon.code}`);
      onNotify(`Created promo code ${createdCoupon.code}.`);
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Unable to create promo code.');
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleToggleCouponActive = async (coupon: ShopCoupon) => {
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      const nextActive = !coupon.active;
      let nextList = coupons.map((c) => (c.code === coupon.code ? { ...c, active: nextActive } : c));
      try {
        const res = await updateAdminShopCoupon(coupon.code, { active: nextActive }, activeToken);
        nextList = res.coupons;
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
      }
      if (cloudConnected) {
        await saveCouponToFirestore({ ...coupon, active: nextActive }, true, coupon.usedCount);
      }
      setCoupons(nextList);
      onLogActivity?.(
        'update',
        'shop_coupon',
        coupon.code,
        nextActive ? `Activated promo code ${coupon.code}` : `Paused promo code ${coupon.code}`,
      );
      onNotify(nextActive ? `Activated promo ${coupon.code}.` : `Paused promo ${coupon.code}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update promo code.');
    }
  };

  const handleDeleteCoupon = async (coupon: ShopCoupon) => {
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let nextList = coupons.filter((c) => c.code !== coupon.code);
      try {
        nextList = await deleteAdminShopCoupon(coupon.code, activeToken);
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
      }
      if (cloudConnected) {
        await deleteCouponFromFirestore(coupon.code);
      }
      setCoupons(nextList);
      onLogActivity?.('delete', 'shop_coupon', coupon.code, `Deleted promo code ${coupon.code}`);
      onNotify(`Deleted promo code ${coupon.code}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete promo code.');
    }
  };

  const openCreateProduct = () => {
    setEditingProductId(null);
    setTitle('');
    setSectorId(
      sectorFilter !== 'all' && shopConfig.sectors.some((s) => s.id === sectorFilter)
        ? sectorFilter
        : (shopConfig.sectors[0]?.id ?? 'cloths'),
    );
    setPriceText('');
    setCompareAtPriceText('');
    setStockCountText('');
    setVariantsText('');
    setSpecs('');
    setDescription('');
    setImageUrl('');
    setGalleryImagesText('');
    setInStock(true);
    setFeatured(false);
    setPublished(true);
    setAccentColor('cyan');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditProduct = (product: ShopProduct) => {
    setEditingProductId(product.id);
    setTitle(product.title);
    setSectorId(product.sectorId);
    setPriceText(product.priceText);
    setCompareAtPriceText(product.compareAtPriceText || '');
    setStockCountText(product.stockCount !== undefined ? String(product.stockCount) : '');
    setVariantsText((product.variants ?? []).join(', '));
    setSpecs(product.specs);
    setDescription(product.description);
    setImageUrl(product.imageUrl);
    setGalleryImagesText((product.galleryImages ?? []).join('\n'));
    setInStock(product.inStock);
    setFeatured(product.featured);
    setPublished(product.published);
    setAccentColor(product.accentColor);
    setFormError(null);
    setFormOpen(true);
  };

  const openDuplicateProduct = (product: ShopProduct) => {
    setEditingProductId(null);
    const copyTitle = `${product.title} (Copy)`.slice(0, SHOP_PRODUCT_TITLE_MAX);
    setTitle(copyTitle);
    setSectorId(product.sectorId);
    setPriceText(product.priceText);
    setCompareAtPriceText(product.compareAtPriceText || '');
    setStockCountText(product.stockCount !== undefined ? String(product.stockCount) : '');
    setVariantsText((product.variants ?? []).join(', '));
    setSpecs(product.specs);
    setDescription(product.description);
    setImageUrl(product.imageUrl);
    setGalleryImagesText((product.galleryImages ?? []).join('\n'));
    setInStock(product.inStock);
    setFeatured(product.featured);
    setPublished(false);
    setAccentColor(product.accentColor);
    setFormError(null);
    setFormOpen(true);
    onNotify(`Duplicated "${product.title}" into a new draft — review and save.`);
  };

  const closeProductForm = () => {
    if (savingProduct) return;
    setFormOpen(false);
    setEditingProductId(null);
    setFormError(null);
  };

  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedStock =
      stockCountText.trim() === '' ? undefined : Number(stockCountText.trim());
    const validated = validateShopProductInput(
      {
        title,
        sectorId,
        priceText,
        compareAtPriceText,
        stockCount: parsedStock,
        variants: sanitizeShopVariants(variantsText),
        galleryImages: sanitizeShopGalleryImages(galleryImagesText),
        specs,
        description,
        imageUrl,
        inStock,
        featured,
        published,
        accentColor,
      },
      shopConfig.sectors,
    );
    if (!validated.ok) {
      setFormError(validated.error);
      return;
    }

    setSavingProduct(true);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let savedProduct: ShopProduct;
      let nextProducts: ShopProduct[];
      let sortOrder = shopProducts.length;

      if (editingProductId) {
        const currentIdx = shopProducts.findIndex((p) => p.id === editingProductId);
        sortOrder =
          currentIdx >= 0 ? (shopProducts[currentIdx].sortOrder ?? currentIdx) : shopProducts.length;
        try {
          const res = await updateAdminShopProduct(editingProductId, validated.value, activeToken);
          savedProduct = res.product;
          nextProducts = res.products;
        } catch (srvErr) {
          if (!cloudConnected) throw srvErr;
          savedProduct = sanitizeShopProduct({
            id: editingProductId,
            ...validated.value,
            sortOrder,
          });
          nextProducts = shopProducts.map((p) => (p.id === editingProductId ? savedProduct : p));
        }

        if (cloudConnected) {
          await syncShopProductToFirestore(savedProduct, sortOrder, true, shopConfig, shopProducts);
        }
        onShopProductsChanged(nextProducts);
        onLogActivity?.('update', 'shop_product', savedProduct.id, `Updated shop product "${savedProduct.title}"`);
        onNotify(`Updated "${savedProduct.title}".`);
      } else {
        if (shopProducts.length >= MAX_SHOP_PRODUCTS) {
          throw new Error(`Maximum ${MAX_SHOP_PRODUCTS} shop products allowed.`);
        }
        try {
          const res = await createAdminShopProduct(validated.value, activeToken);
          savedProduct = res.product;
          nextProducts = res.products;
        } catch (srvErr) {
          if (!cloudConnected) throw srvErr;
          const id = buildUniqueShopProductId(
            validated.value.title,
            shopProducts.map((p) => p.id),
          );
          savedProduct = sanitizeShopProduct({
            id,
            ...validated.value,
            sortOrder: shopProducts.length,
          });
          nextProducts = [...shopProducts, savedProduct];
        }

        if (cloudConnected) {
          await syncShopProductToFirestore(
            savedProduct,
            savedProduct.sortOrder ?? shopProducts.length,
            false,
            shopConfig,
            shopProducts,
          );
        }
        onShopProductsChanged(nextProducts);
        onLogActivity?.('create', 'shop_product', savedProduct.id, `Added shop product "${savedProduct.title}"`);
        onNotify(`Added "${savedProduct.title}" to Shop.`);
      }

      setFormOpen(false);
      setEditingProductId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleTogglePublish = async (product: ShopProduct) => {
    setTogglingProductId(product.id);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      const nextPayload = {
        title: product.title,
        sectorId: product.sectorId,
        sectorName: product.sectorName,
        priceText: product.priceText,
        ...(product.compareAtPriceText ? { compareAtPriceText: product.compareAtPriceText } : {}),
        ...(product.stockCount !== undefined ? { stockCount: product.stockCount } : {}),
        ...(product.variants?.length ? { variants: product.variants } : {}),
        ...(product.galleryImages?.length ? { galleryImages: product.galleryImages } : {}),
        specs: product.specs,
        description: product.description,
        imageUrl: product.imageUrl,
        inStock: product.inStock,
        featured: product.featured,
        published: !product.published,
        accentColor: product.accentColor,
      };
      let updated: ShopProduct;
      let nextProducts: ShopProduct[];
      try {
        const res = await updateAdminShopProduct(product.id, nextPayload, activeToken);
        updated = res.product;
        nextProducts = res.products;
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
        updated = { ...product, published: !product.published };
        nextProducts = shopProducts.map((p) => (p.id === product.id ? updated : p));
      }

      if (cloudConnected) {
        await syncShopProductToFirestore(
          updated,
          product.sortOrder ?? 0,
          true,
          shopConfig,
          shopProducts,
        );
      }
      onShopProductsChanged(nextProducts);
      onLogActivity?.(
        'update',
        'shop_product',
        updated.id,
        updated.published ? `Published "${updated.title}"` : `Moved "${updated.title}" to Draft`,
      );
      onNotify(
        updated.published ? `Published "${updated.title}".` : `Moved "${updated.title}" to Draft.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to toggle product visibility.');
    } finally {
      setTogglingProductId(null);
    }
  };

  const handleDeleteProduct = async () => {
    if (!confirmDelete) return;
    setDeletingProduct(true);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let nextProducts: ShopProduct[];
      try {
        nextProducts = await deleteAdminShopProduct(confirmDelete.id, activeToken);
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
        nextProducts = shopProducts.filter((p) => p.id !== confirmDelete.id);
      }

      if (cloudConnected) {
        await removeShopProductFromFirestore(confirmDelete.id, shopConfig, nextProducts);
      }

      onShopProductsChanged(nextProducts);
      onLogActivity?.('delete', 'shop_product', confirmDelete.id, `Deleted shop product "${confirmDelete.title}"`);
      onNotify(`Deleted "${confirmDelete.title}" from Shop.`);
      setConfirmDelete(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete product.');
    } finally {
      setDeletingProduct(false);
    }
  };

  const visibleProducts =
    sectorFilter === 'all'
      ? shopProducts
      : shopProducts.filter((p) => p.sectorId === sectorFilter);

  const barColor = isDark ? '#22d3ee' : '#0891b2';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';
  const tickColor = isDark ? '#94a3b8' : '#64748b';

  return (
    <div className="space-y-8">
      {/* 0. Shop Revenue & Order Analytics */}
      <section
        aria-label="Shop revenue and order analytics"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span>Shop Order &amp; Revenue Overview</span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              Sales &amp; Fulfillment Pipeline
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {shopOrderMetrics.pendingOrders} pending fulfillment
          </span>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-slate-100 py-3.5 sm:grid-cols-4 dark:border-slate-400/10">
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Total Shop Orders</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {shopOrderMetrics.totalOrders}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Estimated Order Value</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
              {shopOrderMetrics.revenueDisplay}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Approved Review Avg</dt>
            <dd className="mt-0.5 inline-flex items-center gap-1 font-mono text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-300">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
              {shopOrderMetrics.reviewSummary.averageRating !== null
                ? `${shopOrderMetrics.reviewSummary.averageRating.toFixed(1)} (${shopOrderMetrics.reviewSummary.totalCount})`
                : `— (${shopOrderMetrics.reviewSummary.totalCount})`}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Active Promo Codes</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
              {coupons.filter((c) => c.active).length} / {coupons.length}
            </dd>
          </div>
        </dl>

        <div className="mt-4 h-[190px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={shopOrderMetrics.chartData}
              margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="stage"
                tick={{ fill: tickColor, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: gridColor }}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: tickColor, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={38}
              />
              <Tooltip
                cursor={{ fill: isDark ? 'rgba(34, 211, 238, 0.08)' : 'rgba(8, 145, 178, 0.07)' }}
                content={<ShopOrderTooltipContent />}
              />
              <Bar dataKey="orders" name="Orders" fill={barColor} radius={[4, 4, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 1. Shop Full-Screen Lock / Unlock Control */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-400/12">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold">
              {shopConfig.isLocked ? (
                <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Locked · Public visitors see full-screen Coming Soon</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Unlocked · Public Shop storefront is live</span>
                </span>
              )}
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              Shop Access &amp; Coming Soon Lock
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenShopPage}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-200 dark:hover:bg-[#171e38]"
            >
              <span>View /shop Page</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="admin-shop-lock-toggle"
              disabled={savingConfig}
              onClick={handleToggleShopLock}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                shopConfig.isLocked
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-400 dark:text-[#070913] dark:hover:bg-emerald-300'
                  : 'bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-400 dark:text-[#070913] dark:hover:bg-amber-300'
              }`}
            >
              {savingConfig ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : shopConfig.isLocked ? (
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{shopConfig.isLocked ? 'Unlock Shop (Go Live)' : 'Lock Shop (Coming Soon)'}</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveLockCopy} className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label
              htmlFor="shop-lock-title"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Coming Soon Headline
            </label>
            <input
              id="shop-lock-title"
              type="text"
              maxLength={SHOP_LOCK_TITLE_MAX}
              value={lockTitle}
              onChange={(e) => setLockTitle(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
            />
          </div>
          <div className="lg:col-span-5">
            <label
              htmlFor="shop-lock-subtitle"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Coming Soon Message
            </label>
            <input
              id="shop-lock-subtitle"
              type="text"
              maxLength={SHOP_LOCK_SUBTITLE_MAX}
              value={lockSubtitle}
              onChange={(e) => setLockSubtitle(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
            />
          </div>
          <div className="flex items-end lg:col-span-2">
            <button
              type="submit"
              disabled={savingConfig}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-600/35 bg-cyan-50 px-3 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 cursor-pointer disabled:opacity-60 dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200 dark:hover:bg-cyan-400/20"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save Copy</span>
            </button>
          </div>
        </form>
      </section>

      {/* 1b. Payment Accounts, Delivery Zone Fees & Offer Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none">
        <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-400/12">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
              <Wallet className="h-4 w-4" aria-hidden="true" />
              <span>Checkout, Delivery &amp; Promo Banner</span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              bKash / Nagad / Rocket, Delivery Zones &amp; Offer Strip
            </h2>
          </div>
        </div>

        <form onSubmit={handleSaveCheckoutSettings} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="shop-bkash-num" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                bKash Number (Personal/Merchant)
              </label>
              <input
                id="shop-bkash-num"
                type="text"
                maxLength={32}
                value={bkashNumber}
                onChange={(e) => setBkashNumber(e.target.value)}
                placeholder="017XXXXXXXX"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="shop-nagad-num" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Nagad Number
              </label>
              <input
                id="shop-nagad-num"
                type="text"
                maxLength={32}
                value={nagadNumber}
                onChange={(e) => setNagadNumber(e.target.value)}
                placeholder="017XXXXXXXX"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="shop-rocket-num" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Rocket Number
              </label>
              <input
                id="shop-rocket-num"
                type="text"
                maxLength={32}
                value={rocketNumber}
                onChange={(e) => setRocketNumber(e.target.value)}
                placeholder="017XXXXXXXX-X"
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={codEnabled}
                  onChange={(e) => setCodEnabled(e.target.checked)}
                />
                <span>Allow Cash on Delivery (COD)</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label htmlFor="shop-pay-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Payment Instructions (shown in checkout)
              </label>
              <input
                id="shop-pay-notes"
                type="text"
                maxLength={240}
                value={paymentInstructions}
                onChange={(e) => setPaymentInstructions(e.target.value)}
                placeholder="Send Money and enter your Sender Mobile & TrxID below."
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="shop-dhaka-fee" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                <Truck className="mr-1 inline h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                Inside Dhaka Fee (৳)
              </label>
              <input
                id="shop-dhaka-fee"
                type="number"
                min={0}
                max={100000}
                value={dhakaFee}
                onChange={(e) => setDhakaFee(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="shop-outside-fee" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Outside Dhaka Fee (৳)
              </label>
              <input
                id="shop-outside-fee"
                type="number"
                min={0}
                max={100000}
                value={outsideDhakaFee}
                onChange={(e) => setOutsideDhakaFee(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-400/14 dark:bg-[#090d1c]">
            <div>
              <label htmlFor="shop-free-threshold" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Free Delivery Threshold (৳, 0 = off)
              </label>
              <input
                id="shop-free-threshold"
                type="number"
                min={0}
                max={1000000}
                value={freeDeliveryThreshold}
                onChange={(e) => setFreeDeliveryThreshold(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={offerEnabled}
                  onChange={(e) => setOfferEnabled(e.target.checked)}
                />
                <Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                <span>Show Shop Offer Strip</span>
              </label>
            </div>

            <div>
              <label htmlFor="shop-offer-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Offer Strip Text
              </label>
              <input
                id="shop-offer-title"
                type="text"
                maxLength={100}
                value={offerTitle}
                onChange={(e) => setOfferTitle(e.target.value)}
                placeholder="Free delivery on orders over ৳1,500"
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="shop-offer-cta" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Offer Highlight (optional)
              </label>
              <input
                id="shop-offer-cta"
                type="text"
                maxLength={40}
                value={offerCtaText}
                onChange={(e) => setOfferCtaText(e.target.value)}
                placeholder="Use LAUNCH10"
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingConfig}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-700 cursor-pointer disabled:opacity-60 dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
            >
              {savingConfig ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>Save Checkout &amp; Delivery Settings</span>
            </button>
          </div>
        </form>
      </section>

      {/* 2. Editable Shop Sectors (Cloths, Gadgets, Accessories + Custom) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              Shop Sectors ({shopConfig.sectors.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Add, rename, reorder, or remove categories such as Cloths, Gadgets, and Accessories.
            </p>
          </div>

          <form onSubmit={handleAddSector} className="flex items-center gap-2">
            <input
              type="text"
              value={newSectorName}
              onChange={(e) => setNewSectorName(e.target.value)}
              maxLength={SHOP_SECTOR_NAME_MAX}
              placeholder="New sector (e.g., Watches)"
              aria-label="New shop sector name"
              className="min-h-[38px] w-48 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={savingConfig || shopConfig.sectors.length >= MAX_SHOP_SECTORS}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700 whitespace-nowrap cursor-pointer disabled:opacity-60 dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Sector</span>
            </button>
          </form>
        </div>

        <div className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-400/12 dark:border-slate-400/14">
          {shopConfig.sectors.map((sector, idx) => {
            const count = shopProducts.filter((p) => p.sectorId === sector.id).length;
            const isEditing = editingSectorId === sector.id;
            return (
              <div
                key={sector.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-slate-400 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingSectorName}
                        onChange={(e) => setEditingSectorName(e.target.value)}
                        maxLength={SHOP_SECTOR_NAME_MAX}
                        className="min-h-[32px] rounded-md border border-cyan-500 bg-white px-2.5 py-1 text-xs text-slate-900 dark:bg-[#11162a] dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => handleRenameSector(sector.id)}
                        className="rounded-md bg-cyan-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer dark:bg-cyan-400 dark:text-[#070913]"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingSectorId(null)}
                        className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 cursor-pointer dark:border-slate-400/20 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {sector.name}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {count} {count === 1 ? 'item' : 'items'}
                      </span>
                    </>
                  )}
                </div>

                {!isEditing && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0 || savingConfig}
                      onClick={() => handleMoveSector(idx, -1)}
                      aria-label={`Move ${sector.name} up`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer dark:border-slate-400/18 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === shopConfig.sectors.length - 1 || savingConfig}
                      onClick={() => handleMoveSector(idx, 1)}
                      aria-label={`Move ${sector.name} down`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer dark:border-slate-400/18 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSectorId(sector.id);
                        setEditingSectorName(sector.name);
                      }}
                      aria-label={`Rename ${sector.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer dark:border-slate-400/18 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={() => handleRemoveSector(sector)}
                      aria-label={`Delete ${sector.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-orange-600 hover:bg-orange-50 cursor-pointer disabled:opacity-40 dark:border-slate-400/18 dark:text-orange-300 dark:hover:bg-orange-500/12"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Shop Products Catalog Management */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              Shop Products ({shopProducts.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Add, edit, toggle stock, or remove Cloths, Gadgets, and Accessories products.
            </p>
          </div>

          <button
            type="button"
            data-testid="admin-add-shop-product-btn"
            onClick={openCreateProduct}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-700 whitespace-nowrap cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Shop Product</span>
          </button>
        </div>

        {/* Filter bar by sector */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSectorFilter('all')}
            className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium cursor-pointer ${
              sectorFilter === 'all'
                ? 'bg-slate-900 text-white dark:bg-cyan-400 dark:text-[#070913]'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-300'
            }`}
          >
            All ({shopProducts.length})
          </button>
          {shopConfig.sectors.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSectorFilter(s.id)}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium cursor-pointer ${
                sectorFilter === s.id
                  ? 'bg-slate-900 text-white dark:bg-cyan-400 dark:text-[#070913]'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-300'
              }`}
            >
              {s.name} ({shopProducts.filter((p) => p.sectorId === s.id).length})
            </button>
          ))}
        </div>

        {/* Low Stock Alerts Callout */}
        {(() => {
          const lowStockItems = getLowStockProducts(shopProducts, 3);
          if (lowStockItems.length === 0) return null;
          return (
            <div
              data-testid="admin-low-stock-alerts"
              className="mt-4 rounded-xl border border-amber-300/80 bg-amber-50/80 p-4 text-xs dark:border-amber-400/30 dark:bg-amber-500/10"
            >
              <div className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                <span>Low Stock Alerts ({lowStockItems.length})</span>
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {lowStockItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white/90 px-3 py-2 dark:border-amber-400/20 dark:bg-[#0d1225]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </p>
                      <p className="font-mono text-[11px] text-orange-700 dark:text-orange-300">
                        {!item.inStock || item.stockCount === 0
                          ? 'Out of stock'
                          : `Only ${item.stockCount} left`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditProduct(item)}
                      className="shrink-0 rounded-md border border-amber-400/60 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer dark:border-amber-400/35 dark:bg-amber-500/16 dark:text-amber-200"
                    >
                      Restock / Edit
                    </button>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* Add / Edit Product Form */}
        {formOpen && (
          <form
            onSubmit={handleSubmitProduct}
            className="mt-5 rounded-xl border border-cyan-500/35 bg-slate-50/70 p-5 dark:border-cyan-400/25 dark:bg-[#090d1b]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-400/12">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
                {editingProductId ? 'Edit Shop Product' : 'Add New Shop Product'}
              </h3>
              <button
                type="button"
                onClick={closeProductForm}
                aria-label="Close product form"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Product Title
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={SHOP_PRODUCT_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., ZenthioniX Heavyweight Hoodie"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Sector
                </label>
                <select
                  value={sectorId}
                  onChange={(e) => setSectorId(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                >
                  {shopConfig.sectors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Custom Price Text
                </label>
                <input
                  type="text"
                  required
                  maxLength={SHOP_PRODUCT_PRICE_MAX}
                  value={priceText}
                  onChange={(e) => setPriceText(e.target.value)}
                  placeholder="e.g., ৳1,650 or $29"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Compare-at Original Price (optional)
                </label>
                <input
                  type="text"
                  maxLength={SHOP_PRODUCT_PRICE_MAX}
                  value={compareAtPriceText}
                  onChange={(e) => setCompareAtPriceText(e.target.value)}
                  placeholder="e.g., ৳2,100 (shown struck-through)"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Stock Count (optional)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={stockCountText}
                  onChange={(e) => setStockCountText(e.target.value)}
                  placeholder="e.g., 15 (blank = unlimited)"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Sizes / Variants (comma-separated, max {MAX_PRODUCT_VARIANTS})
                </label>
                <input
                  type="text"
                  value={variantsText}
                  onChange={(e) => setVariantsText(e.target.value)}
                  placeholder="e.g., M, L, XL or USB-C, USB-A"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Specs / Size / Warranty Note (optional)
                </label>
                <input
                  type="text"
                  maxLength={SHOP_PRODUCT_SPECS_MAX}
                  value={specs}
                  onChange={(e) => setSpecs(e.target.value)}
                  placeholder="e.g., Sizes M, L, XL · 100% Cotton"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Main Product Image URL (HTTPS or Studio Preset)
                </label>
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://... or select a studio image below"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setImageUrl(preset.url)}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 hover:border-cyan-500/45 hover:text-cyan-700 cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-300"
                    >
                      Use {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Extra Gallery Photo URLs (optional, 1 per line, max {MAX_PRODUCT_GALLERY})
                </label>
                <textarea
                  rows={2}
                  value={galleryImagesText}
                  onChange={(e) => setGalleryImagesText(e.target.value)}
                  placeholder="https://example.com/photo-2.jpg"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Description
              </label>
              <textarea
                rows={3}
                required
                minLength={6}
                maxLength={SHOP_PRODUCT_DESC_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe material quality, hardware features, or packaging…"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-5 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-600 dark:text-slate-400">Accent:</span>
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAccentColor(opt.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 cursor-pointer ${
                      accentColor === opt.id
                        ? 'border-cyan-500 bg-white text-slate-900 dark:bg-[#1a2240] dark:text-white'
                        : 'border-slate-200 text-slate-600 dark:border-slate-400/18 dark:text-slate-400'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${opt.dotClass}`} />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(e) => setInStock(e.target.checked)}
                />
                <span>In Stock</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                />
                <span>Featured</span>
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={published}
                  onChange={(e) => setPublished(e.target.checked)}
                />
                <span>Published</span>
              </label>
            </div>

            {formError && (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/12 dark:text-orange-200"
              >
                {formError}
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={closeProductForm}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700 cursor-pointer disabled:opacity-60 dark:bg-cyan-400 dark:text-[#070913]"
              >
                {savingProduct ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{editingProductId ? 'Update Product' : 'Save Product'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Product Rows */}
        {visibleProducts.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-slate-200 py-12 text-center text-xs text-slate-500 dark:border-slate-400/18 dark:text-slate-400">
            <ShoppingBag className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="mt-2">No products in this sector yet. Click Add Shop Product above.</p>
          </div>
        ) : (
          <div className="mt-5 divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-400/12 dark:border-slate-400/14">
            {visibleProducts.map((product) => (
              <div
                key={product.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-400/16 dark:bg-[#11162a]">
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt={product.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Package className="h-5 w-5 text-slate-400" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-cyan-700 dark:text-cyan-300">
                        {product.sectorName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          !product.inStock || (typeof product.stockCount === 'number' && product.stockCount <= 3)
                            ? 'font-semibold text-orange-700 dark:text-orange-300'
                            : ''
                        }
                      >
                        {product.inStock
                          ? product.stockCount !== undefined
                            ? product.stockCount <= 3
                              ? `Low Stock (${product.stockCount})`
                              : `In Stock (${product.stockCount})`
                            : 'In Stock'
                          : 'Out of Stock'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{product.published ? 'Published' : 'Draft'}</span>
                      {(product.variants?.length ?? 0) > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{product.variants!.length} options</span>
                        </>
                      )}
                      {(product.galleryImages?.length ?? 0) > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{product.galleryImages!.length + 1} photos</span>
                        </>
                      )}
                    </div>
                    <p className="mt-0.5 truncate font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {product.title}
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                      {product.priceText}
                      {product.compareAtPriceText && (
                        <span className="ml-2 text-slate-400 line-through">
                          {product.compareAtPriceText}
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={togglingProductId === product.id}
                    onClick={() => void handleTogglePublish(product)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-200"
                  >
                    {product.published ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Unpublish</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Publish</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openDuplicateProduct(product)}
                    title="Duplicate product into new draft"
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-200"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Duplicate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditProduct(product)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(product)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-orange-300/70 bg-orange-50 px-3 py-1.5 text-xs font-medium text-orange-700 hover:bg-orange-100 cursor-pointer dark:border-orange-400/30 dark:bg-orange-500/10 dark:text-orange-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Promo & Coupon Code Manager */}
      {(() => {
        const couponAnalytics = summarizeCouponRedemptions(coupons, inquiries);
        return (
          <section
            aria-label="Shop promo codes"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                  <Tag className="h-4 w-4" aria-hidden="true" />
                  <span>Promotions &amp; Discounts</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                    Promo / Coupon Codes ({coupons.length})
                  </h2>
                  <span
                    data-testid="admin-coupon-total-redemptions"
                    className="font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-300"
                  >
                    Total Redemptions: {couponAnalytics.totalRedemptions}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Customers can apply active promo codes inside the Shop Cart Drawer and Product Checkout form.
                </p>
              </div>
              {couponsLoading && (
                <Loader2 className="h-4 w-4 animate-spin text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
              )}
            </div>

            <form onSubmit={handleCreateCoupon} className="mt-5 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-400/14 dark:bg-[#090d1c]">
              <div>
                <label htmlFor="coupon-code-input" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Code
                </label>
                <input
                  id="coupon-code-input"
                  type="text"
                  maxLength={24}
                  required
                  value={couponCodeInput}
                  onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                  placeholder="LAUNCH10"
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs uppercase text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="coupon-type-select" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Type
                </label>
                <select
                  id="coupon-type-select"
                  value={couponType}
                  onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed')}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                >
                  <option value="percent">Percent (%)</option>
                  <option value="fixed">Fixed Amount</option>
                </select>
              </div>

              <div>
                <label htmlFor="coupon-amount-input" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  {couponType === 'percent' ? 'Discount %' : 'Amount Off'}
                </label>
                <input
                  id="coupon-amount-input"
                  type="number"
                  required
                  min={1}
                  max={couponType === 'percent' ? 90 : 500000}
                  value={couponAmount}
                  onChange={(e) => setCouponAmount(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="coupon-min-input" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Min Order
                </label>
                <input
                  id="coupon-min-input"
                  type="number"
                  min={0}
                  max={1000000}
                  value={couponMinOrder}
                  onChange={(e) => setCouponMinOrder(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="coupon-label-input" className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Display Note (optional)
                </label>
                <input
                  id="coupon-label-input"
                  type="text"
                  maxLength={60}
                  value={couponLabel}
                  onChange={(e) => setCouponLabel(e.target.value)}
                  placeholder="e.g., Launch Special"
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={savingCoupon}
                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white hover:bg-cyan-700 cursor-pointer disabled:opacity-60 dark:bg-cyan-400 dark:text-[#070913]"
                >
                  {savingCoupon ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Percent className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Add Coupon</span>
                </button>
              </div>
            </form>

            {couponError && (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/12 dark:text-orange-200"
              >
                {couponError}
              </p>
            )}

            {coupons.length > 0 ? (
              <div className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-400/12 dark:border-slate-400/14">
                {coupons.map((coupon) => {
                  const redemptions = couponAnalytics.byCode[coupon.code] ?? coupon.usedCount ?? 0;
                  return (
                    <div
                      key={coupon.code}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                          {coupon.code}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="font-medium text-cyan-700 dark:text-cyan-300">
                          {coupon.discountType === 'percent'
                            ? `${coupon.amount}% OFF`
                            : `${coupon.amount} OFF`}
                        </span>
                        {coupon.minOrderAmount > 0 && (
                          <>
                            <span aria-hidden="true" className="text-slate-400">·</span>
                            <span className="font-mono text-slate-500 dark:text-slate-400">
                              Min {coupon.minOrderAmount}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className={coupon.active ? 'text-emerald-700 font-medium dark:text-emerald-300' : 'text-slate-500'}>
                          {coupon.active ? 'Active' : 'Paused'}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          {redemptions} {redemptions === 1 ? 'used' : 'used'}
                        </span>
                      </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleCouponActive(coupon)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-200"
                  >
                    {coupon.active ? 'Pause' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCoupon(coupon)}
                    aria-label={`Delete promo code ${coupon.code}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-orange-600 hover:bg-orange-50 cursor-pointer dark:border-slate-400/18 dark:text-orange-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
                  );
                })}
              </div>
            ) : !couponsLoading ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                No promo codes configured yet. Create a code like LAUNCH10 above to offer launch discounts.
              </p>
            ) : null}
          </section>
        );
      })()}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-400/20 dark:bg-[#0d1225]">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
              Delete Shop Product?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Are you sure you want to remove <strong>{confirmDelete.title}</strong> from{' '}
              {confirmDelete.sectorName}? This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingProduct}
                onClick={() => setConfirmDelete(null)}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingProduct}
                onClick={() => void handleDeleteProduct()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 cursor-pointer disabled:opacity-60"
              >
                {deletingProduct && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Delete Product</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
