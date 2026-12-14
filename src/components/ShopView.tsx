import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Eye,
  FileText,
  Heart,
  Lock,
  Loader2,
  MessageSquare,
  Minus,
  Package,
  Plus,
  Search,
  Send,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Truck,
  Unlock,
  X,
} from 'lucide-react';
import { SHOP_HERO_BANNER_URL } from '../data/shopCatalog';
import {
  fetchPublicShopReviews,
  submitShopOrderInquiry,
  submitShopProductReview,
  validateShopCoupon,
} from '../lib/api';
import {
  fetchApprovedShopReviewsFromFirestore,
  submitInquiryToFirestore,
  validateCouponInFirestore,
} from '../lib/firebase';
import type {
  AccentColor,
  CustomerUser,
  DeliveryZone,
  InquiryContactMethod,
  OrderInvoiceData,
  OrderInvoiceLineItem,
  PublicAppReview,
  ShopCartItem,
  ShopConfig,
  ShopCoupon,
  ShopPaymentMethod,
  ShopProduct,
  ShopSortOption,
  SiteContactSettings,
  SiteLanguage,
} from '../types';
import { getUiText } from '../utils/i18n';
import {
  extractShopProductId,
  filterAndSortReviews,
  filterReviewsForPublishedShopProducts,
  getRatingBreakdown,
  summarizeReviewRatings,
  toShopReviewTargetId,
  type RatingStarTier,
} from '../utils/reviewHelpers';
import {
  DEFAULT_DELIVERY_SETTINGS,
  DEFAULT_PAYMENT_SETTINGS,
  SHOP_CART_STORAGE_KEY,
  addItemToShopCart,
  buildWhatsAppShopCartUrl,
  buildWhatsAppShopOrderUrl,
  calculateCouponDiscount,
  calculateDeliveryFee,
  computeShopCartTotals,
  filterShopProducts,
  formatCurrencyAmount,
  getProductGalleryUrls,
  getShopCartItemKey,
  normalizeCouponCode,
  parsePriceNumericValue,
  removeShopCartItem,
  updateShopCartItemNote,
  updateShopCartQuantity,
  validateShopPaymentInput,
} from '../utils/shopHelpers';
import { OrderInvoiceModal } from './OrderInvoiceModal';

interface ShopViewProps {
  config: ShopConfig;
  products: ShopProduct[];
  loading: boolean;
  isAdmin: boolean;
  brandName: string;
  contactSettings: SiteContactSettings;
  savedProductIds?: readonly string[];
  language?: SiteLanguage;
  customerUser?: CustomerUser | null;
  initialProductId?: string | null;
  onInitialProductConsumed?: () => void;
  onToggleSaveProduct?: (product: ShopProduct) => void;
  onOpenOrderTracking?: () => void;
  onBackToStore: () => void;
  onOpenAdminShop: () => void;
  onNotify: (msg: string) => void;
}

const ACCENT_LINK_CLASS: Record<AccentColor, string> = {
  cyan: 'text-cyan-700 dark:text-cyan-300',
  violet: 'text-violet-700 dark:text-violet-300',
  orange: 'text-orange-700 dark:text-orange-300',
};

const ACCENT_CARD_CLASS: Record<AccentColor, string> = {
  cyan: 'zx-shop-card zx-shop-card-cyan hover:border-cyan-500/50 dark:hover:border-cyan-400/45',
  violet: 'zx-shop-card zx-shop-card-violet hover:border-violet-500/50 dark:hover:border-violet-400/45',
  orange: 'zx-shop-card zx-shop-card-orange hover:border-orange-500/50 dark:hover:border-orange-400/45',
};

const ACCENT_GLOW_WASH: Record<AccentColor, string> = {
  cyan: 'bg-[radial-gradient(560px_circle_at_50%_0%,rgba(6,182,212,0.10),transparent_62%)] dark:bg-[radial-gradient(560px_circle_at_50%_0%,rgba(34,211,238,0.14),transparent_62%)]',
  violet: 'bg-[radial-gradient(560px_circle_at_50%_0%,rgba(139,92,246,0.10),transparent_62%)] dark:bg-[radial-gradient(560px_circle_at_50%_0%,rgba(139,92,246,0.15),transparent_62%)]',
  orange: 'bg-[radial-gradient(560px_circle_at_50%_0%,rgba(249,115,22,0.09),transparent_62%)] dark:bg-[radial-gradient(560px_circle_at_50%_0%,rgba(249,115,22,0.14),transparent_62%)]',
};

const ACCENT_TOP_HAIRLINE: Record<AccentColor, string> = {
  cyan: 'bg-gradient-to-r from-transparent via-cyan-500/75 to-transparent dark:via-cyan-400/85',
  violet: 'bg-gradient-to-r from-transparent via-violet-500/75 to-transparent dark:via-violet-400/85',
  orange: 'bg-gradient-to-r from-transparent via-orange-500/75 to-transparent dark:via-orange-400/85',
};

const STAR_RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

function getSafeWebUrl(raw: string): string | null {
  if (!raw.trim()) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

function readStoredShopCart(): ShopCartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SHOP_CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        productId: String(item.productId || ''),
        title: String(item.title || ''),
        sectorName: String(item.sectorName || ''),
        priceText: String(item.priceText || ''),
        imageUrl: String(item.imageUrl || ''),
        quantity: Math.max(1, Math.min(20, Math.round(Number(item.quantity) || 1))),
        note: String(item.note || '').slice(0, 80),
        ...(typeof item.selectedVariant === 'string' && item.selectedVariant.trim()
          ? { selectedVariant: item.selectedVariant.trim().slice(0, 32) }
          : {}),
      }))
      .filter((item) => item.productId.length > 0 && item.title.length > 0)
      .slice(0, 20);
  } catch {
    return [];
  }
}

function formatReviewDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function ProductImageFrame({
  src,
  alt,
  sectorName,
  className = '',
}: {
  src: string;
  alt: string;
  sectorName: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-slate-200 px-6 text-center dark:from-[#0f162e] dark:via-[#0b1022] dark:to-[#151e3d] ${className}`}
      >
        <Package className="h-9 w-9 text-cyan-600/80 dark:text-cyan-300/80" aria-hidden="true" />
        <p className="mt-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          {sectorName}
        </p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

function StarRatingStrip({
  rating,
  sizeClass = 'h-3.5 w-3.5',
}: {
  rating: number;
  sizeClass?: string;
}) {
  const clamped = Math.max(0, Math.min(5, rating));
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((star) => {
        const diff = clamped - (star - 1);
        if (diff >= 0.75) {
          return (
            <Star
              key={star}
              className={`${sizeClass} fill-amber-400 text-amber-400 dark:fill-amber-300 dark:text-amber-300`}
            />
          );
        }
        if (diff >= 0.25) {
          return (
            <span key={star} className={`relative inline-block ${sizeClass}`}>
              <Star className={`${sizeClass} text-slate-300 dark:text-slate-700`} />
              <span className="absolute inset-y-0 left-0 w-1/2 overflow-hidden">
                <Star
                  className={`${sizeClass} fill-amber-400 text-amber-400 dark:fill-amber-300 dark:text-amber-300`}
                />
              </span>
            </span>
          );
        }
        return (
          <Star
            key={star}
            className={`${sizeClass} text-slate-300 dark:text-slate-700`}
          />
        );
      })}
    </span>
  );
}

export function ShopView({
  config,
  products,
  loading,
  isAdmin,
  brandName,
  contactSettings,
  savedProductIds = [],
  language = 'en',
  customerUser = null,
  initialProductId = null,
  onInitialProductConsumed,
  onToggleSaveProduct,
  onOpenOrderTracking,
  onBackToStore,
  onOpenAdminShop,
  onNotify,
}: ShopViewProps) {
  const [adminPreviewUnlocked, setAdminPreviewUnlocked] = useState(false);
  const [activeSectorId, setActiveSectorId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<ShopSortOption>('featured');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [copiedProductLink, setCopiedProductLink] = useState(false);
  const consumedInitialProductRef = useRef(false);
  const [selectedProduct, setSelectedProduct] = useState<ShopProduct | null>(null);
  const [selectedGalleryIndex, setSelectedGalleryIndex] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState('');
  const [modalTab, setModalTab] = useState<'order' | 'reviews'>('order');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const allUi = getUiText(language);
  const tShop = allUi.shop;
  const tCheckout = allUi.checkout;
  const paymentSettings = config.paymentSettings ?? DEFAULT_PAYMENT_SETTINGS;
  const deliverySettings = config.deliverySettings ?? DEFAULT_DELIVERY_SETTINGS;
  const flashSale = config.flashSale;

  // Delivery Zone + Payment + Printable Invoice state
  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone>('inside_dhaka');
  const [paymentMethod, setPaymentMethod] = useState<ShopPaymentMethod>(() =>
    paymentSettings.codEnabled !== false ? 'cod' : 'bkash',
  );
  const [paymentSenderNumber, setPaymentSenderNumber] = useState('');
  const [paymentTrxId, setPaymentTrxId] = useState('');
  const [invoiceData, setInvoiceData] = useState<OrderInvoiceData | null>(null);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);

  useEffect(() => {
    if (paymentSettings.codEnabled === false && paymentMethod === 'cod') {
      setPaymentMethod('bkash');
    }
  }, [paymentSettings.codEnabled, paymentMethod]);

  // Promo / Coupon code state
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<ShopCoupon | null>(null);
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  // Shopping Cart state (persisted in localStorage)
  const [cart, setCart] = useState<ShopCartItem[]>(() => readStoredShopCart());
  const [cartOpen, setCartOpen] = useState(false);
  const [cartName, setCartName] = useState('');
  const [cartPhone, setCartPhone] = useState('');
  const [cartLocation, setCartLocation] = useState('');
  const [cartNote, setCartNote] = useState('');
  const [cartHoneypot, setCartHoneypot] = useState('');
  const [cartSubmitting, setCartSubmitting] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [cartReceipt, setCartReceipt] = useState<{
    referenceCode: string;
    name: string;
    phone: string;
    location: string;
    totalItems: number;
  } | null>(null);

  // Single-product direct website order state inside modal
  const [orderName, setOrderName] = useState('');
  const [contactMethod, setContactMethod] = useState<InquiryContactMethod>('whatsapp');
  const [contactValue, setContactValue] = useState('');
  const [orderLocation, setOrderLocation] = useState('');
  const [variantNote, setVariantNote] = useState('');
  const [orderMessage, setOrderMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [orderReceipt, setOrderReceipt] = useState<{
    referenceCode: string;
    productTitle: string;
  } | null>(null);

  // Customer Reviews state for Shop products
  const [shopReviews, setShopReviews] = useState<PublicAppReview[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewName, setReviewName] = useState('');
  const [reviewEmail, setReviewEmail] = useState('');
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [reviewStarFilter, setReviewStarFilter] = useState<RatingStarTier | 'all'>('all');
  const [reviewSort, setReviewSort] = useState<'newest' | 'highest' | 'lowest'>('newest');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewHoneypot, setReviewHoneypot] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSubmittedRef, setReviewSubmittedRef] = useState<string | null>(null);

  // Sync cart to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(SHOP_CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore quota/private mode errors
    }
  }, [cart]);

  // Reset active sector filter if Admin removes that sector
  useEffect(() => {
    if (activeSectorId === 'all' || activeSectorId === '__saved__') return;
    if (!config.sectors.some((s) => s.id === activeSectorId)) {
      setActiveSectorId('all');
    }
  }, [config.sectors, activeSectorId]);

  const showLockedScreen = config.isLocked && !(isAdmin && adminPreviewUnlocked);

  // Load approved public shop product reviews when storefront is visible
  useEffect(() => {
    if (showLockedScreen) return;
    let cancelled = false;
    setReviewsLoading(true);
    Promise.all([
      fetchPublicShopReviews().catch(() => [] as PublicAppReview[]),
      fetchApprovedShopReviewsFromFirestore().catch(() => [] as PublicAppReview[]),
    ])
      .then(([srvReviews, fsReviews]) => {
        if (cancelled) return;
        const byId = new Map<string, PublicAppReview>();
        for (const r of fsReviews) byId.set(r.id, r);
        for (const r of srvReviews) {
          if (!byId.has(r.id)) byId.set(r.id, r);
        }
        setShopReviews(Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      })
      .finally(() => {
        if (!cancelled) setReviewsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showLockedScreen]);

  // Close product modal or cart drawer cleanly with Escape key
  useEffect(() => {
    if (!selectedProduct && !cartOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedProduct) setSelectedProduct(null);
        else if (cartOpen) setCartOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedProduct, cartOpen]);

  const cartTotals = useMemo(
    () => computeShopCartTotals(cart, appliedCoupon, deliveryZone, deliverySettings),
    [cart, appliedCoupon, deliveryZone, deliverySettings],
  );

  const reviewsByProductId = useMemo(() => {
    const map = new Map<string, PublicAppReview[]>();
    for (const review of shopReviews) {
      const list = map.get(review.appId) || [];
      list.push(review);
      map.set(review.appId, list);
    }
    return map;
  }, [shopReviews]);

  const publishedProductById = useMemo(() => {
    const map = new Map<string, ShopProduct>();
    for (const product of products) {
      if (product.published) map.set(product.id, product);
    }
    return map;
  }, [products]);

  const approvedStorefrontReviews = useMemo(
    () => filterReviewsForPublishedShopProducts(shopReviews, products),
    [shopReviews, products],
  );

  const ratingByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const product of products) {
      const revs = reviewsByProductId.get(toShopReviewTargetId(product.id)) || [];
      const avg = summarizeReviewRatings(revs).averageRating;
      if (avg !== null) {
        map.set(product.id, avg);
      }
    }
    return map;
  }, [products, reviewsByProductId]);

  const visibleProducts = useMemo(() => {
    if (activeSectorId === '__saved__') {
      const savedSet = new Set(savedProductIds);
      return filterShopProducts(products, 'all', searchQuery, {
        publishedOnly: !isAdmin,
        inStockOnly,
        sortBy,
        ratingByProductId,
      }).filter((item) => savedSet.has(item.id));
    }
    return filterShopProducts(products, activeSectorId, searchQuery, {
      publishedOnly: !isAdmin,
      inStockOnly,
      sortBy,
      ratingByProductId,
    });
  }, [products, activeSectorId, searchQuery, isAdmin, inStockOnly, sortBy, ratingByProductId, savedProductIds]);

  const sectorCounts = useMemo(() => {
    const scoped = products.filter((p) => (isAdmin ? true : p.published));
    const counts: Record<string, number> = { all: scoped.length };
    for (const sector of config.sectors) {
      counts[sector.id] = scoped.filter((p) => p.sectorId === sector.id).length;
    }
    return counts;
  }, [products, config.sectors, isAdmin]);

  const handleApplyCoupon = async (subtotalAmount?: number) => {
    const clean = normalizeCouponCode(couponCodeInput);
    if (!clean) {
      setCouponError('Enter a promo code first.');
      return;
    }
    setCouponError(null);
    setCouponValidating(true);
    try {
      let matchedCoupon: ShopCoupon | null = null;
      let serverReason = '';
      try {
        const res = await validateShopCoupon(clean, subtotalAmount);
        if (res.coupon) {
          matchedCoupon = res.coupon;
        }
      } catch (apiErr) {
        serverReason = apiErr instanceof Error ? apiErr.message : '';
        const fsCoupon = await validateCouponInFirestore(clean).catch(() => null);
        if (fsCoupon) {
          matchedCoupon = fsCoupon;
        }
      }

      if (!matchedCoupon) {
        setCouponError(serverReason || 'Promo code not found or expired.');
        setAppliedCoupon(null);
        return;
      }

      if (typeof subtotalAmount === 'number') {
        const check = calculateCouponDiscount(subtotalAmount, matchedCoupon);
        if (!check.valid) {
          setCouponError(check.reason || 'Coupon does not apply to this order.');
          setAppliedCoupon(null);
          return;
        }
      }

      setAppliedCoupon(matchedCoupon);
      setCouponCodeInput(matchedCoupon.code);
      onNotify(`Promo code ${matchedCoupon.code} applied!`);
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Unable to validate promo code.');
    } finally {
      setCouponValidating(false);
    }
  };

  const handleClearCoupon = () => {
    setAppliedCoupon(null);
    setCouponCodeInput('');
    setCouponError(null);
  };

  const handleAddToCart = (
    product: ShopProduct,
    note = '',
    openDrawer = false,
    variant = '',
  ) => {
    const fallbackVariant = variant || product.variants?.[0] || '';
    setCart((prev) => addItemToShopCart(prev, product, 1, note, fallbackVariant));
    setCartReceipt(null);
    onNotify(`Added "${product.title}" to cart.`);
    if (openDrawer) {
      setCartOpen(true);
    }
  };

  const openOrderModal = (product: ShopProduct, initialTab: 'order' | 'reviews' = 'order') => {
    setSelectedProduct(product);
    setSelectedGalleryIndex(0);
    setSelectedVariant(product.variants?.[0] || '');
    setCopiedProductLink(false);
    setModalTab(initialTab);
    setOrderError(null);
    setOrderReceipt(null);
    setVariantNote('');
    setOrderMessage('');
    setReviewError(null);
    setReviewSubmittedRef(null);
    setHoverRating(null);
    setReviewStarFilter('all');
    setReviewSort('newest');
  };

  useEffect(() => {
    if (!initialProductId || consumedInitialProductRef.current || showLockedScreen || products.length === 0) {
      return;
    }
    const target = products.find((p) => p.id === initialProductId && (isAdmin || p.published));
    if (target) {
      consumedInitialProductRef.current = true;
      openOrderModal(target, 'order');
      onInitialProductConsumed?.();
    }
  }, [initialProductId, isAdmin, onInitialProductConsumed, products, showLockedScreen]);

  const handleCopyProductLink = async (product: ShopProduct) => {
    const shareUrl = `${window.location.origin}/?product=${encodeURIComponent(product.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedProductLink(true);
      onNotify(tShop.shareProductCopied);
      window.setTimeout(() => setCopiedProductLink(false), 2600);
    } catch {
      onNotify(shareUrl);
    }
  };

  const syncInquiryBestEffort = async (
    payload: Parameters<typeof submitInquiryToFirestore>[0],
  ): Promise<void> => {
    try {
      await Promise.race([
        submitInquiryToFirestore(payload),
        new Promise<void>((resolve) => {
          setTimeout(resolve, 3500);
        }),
      ]);
    } catch {
      // Express persistence already succeeded; avoid blocking checkout on cloud sync errors
    }
  };

  const handleSubmitOrderInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setOrderError(null);

    if (honeypot.trim().length > 0) {
      setOrderReceipt({
        referenceCode: 'SHP-OK',
        productTitle: selectedProduct.title,
      });
      return;
    }

    if (orderLocation.trim().length < 4) {
      setOrderError('Please enter your delivery location / address.');
      return;
    }

    const payCheck = validateShopPaymentInput(
      paymentMethod,
      paymentSenderNumber,
      paymentTrxId,
      paymentSettings.codEnabled,
    );
    if (!payCheck.ok) {
      setOrderError(payCheck.error);
      return;
    }

    setSubmittingOrder(true);
    try {
      const combinedVariantNote = [selectedVariant, variantNote.trim()].filter(Boolean).join(' · ');
      const parsedUnit = parsePriceNumericValue(selectedProduct.priceText);
      const unitAmt = parsedUnit?.amount ?? 0;
      const couponCalc =
        unitAmt > 0 && appliedCoupon
          ? calculateCouponDiscount(unitAmt, appliedCoupon)
          : { valid: false, discountAmount: 0, finalTotal: unitAmt };
      const afterDiscount = couponCalc.valid ? couponCalc.finalTotal : unitAmt;
      const delCalc = calculateDeliveryFee(
        unitAmt > 0 ? afterDiscount : null,
        deliveryZone,
        deliverySettings,
      );

      const res = await submitShopOrderInquiry({
        name: orderName,
        contactMethod,
        contactValue,
        location: orderLocation,
        productId: selectedProduct.id,
        productTitle: selectedProduct.title,
        sectorName: selectedProduct.sectorName,
        priceText: selectedProduct.priceText,
        variantNote: combinedVariantNote,
        couponCode: appliedCoupon?.code,
        deliveryZone,
        paymentMethod,
        ...(paymentMethod !== 'cod'
          ? {
              paymentSenderNumber: paymentSenderNumber.trim(),
              paymentTrxId: paymentTrxId.trim(),
            }
          : {}),
        ...(customerUser?.uid ? { customerUid: customerUser.uid } : {}),
        message: orderMessage,
        companyWebsite: honeypot,
      });

      if (res.inquiry && !res.cloudSynced) {
        await syncInquiryBestEffort({
          id: res.inquiry.id,
          referenceCode: res.inquiry.referenceCode,
          kind: 'shop_order',
          name: res.inquiry.name,
          contactMethod: res.inquiry.contactMethod,
          contactValue: res.inquiry.contactValue,
          serviceId: res.inquiry.serviceId,
          serviceTitle: res.inquiry.serviceTitle,
          targetScope: res.inquiry.targetScope,
          couponCode: res.inquiry.couponCode,
          customerUid: customerUser?.uid,
          paymentMethod,
          ...(paymentMethod !== 'cod'
            ? {
                paymentSenderNumber: paymentSenderNumber.trim(),
                paymentTrxId: paymentTrxId.trim(),
              }
            : {}),
          deliveryZone,
          deliveryFee: delCalc.fee,
          urgency: 'standard',
          message: res.inquiry.message,
        });
      }

      const invoiceLine: OrderInvoiceLineItem = {
        title: selectedProduct.title,
        ...(combinedVariantNote ? { variant: combinedVariantNote } : {}),
        quantity: 1,
        unitPrice: unitAmt,
        lineTotal: unitAmt,
      };
      setInvoiceData({
        referenceCode: res.referenceCode,
        createdAt: new Date().toISOString(),
        customerName: orderName.trim() || 'Customer',
        contactMethod,
        contactValue: contactValue.trim(),
        deliveryAddress: orderLocation.trim(),
        deliveryZone,
        deliveryFee: delCalc.fee,
        paymentMethod,
        ...(paymentMethod !== 'cod'
          ? {
              paymentSenderNumber: paymentSenderNumber.trim(),
              paymentTrxId: paymentTrxId.trim(),
            }
          : {}),
        paymentVerified: false,
        ...(appliedCoupon?.code ? { couponCode: appliedCoupon.code } : {}),
        discountAmount: couponCalc.valid ? couponCalc.discountAmount : 0,
        subtotal: unitAmt,
        grandTotal: unitAmt > 0 ? afterDiscount + delCalc.fee : 0,
        items: [invoiceLine],
      });

      setOrderReceipt({
        referenceCode: res.referenceCode,
        productTitle: selectedProduct.title,
      });
      setOrderName('');
      setContactValue('');
      setOrderLocation('');
      setVariantNote('');
      setOrderMessage('');
      setPaymentSenderNumber('');
      setPaymentTrxId('');
      setAppliedCoupon(null);
      setCouponCodeInput('');
      onNotify(`Order ${res.referenceCode} sent to Admin Inbox.`);
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Unable to submit order.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleSubmitCartOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    setCartError(null);

    if (cartHoneypot.trim().length > 0) {
      setCartReceipt({
        referenceCode: 'SHP-OK',
        name: cartName || 'Customer',
        phone: cartPhone,
        location: cartLocation,
        totalItems: cartTotals.totalItems,
      });
      return;
    }

    if (cartLocation.trim().length < 4) {
      setCartError('Please enter your delivery location / address (at least 4 characters).');
      return;
    }

    const payCheck = validateShopPaymentInput(
      paymentMethod,
      paymentSenderNumber,
      paymentTrxId,
      paymentSettings.codEnabled,
    );
    if (!payCheck.ok) {
      setCartError(payCheck.error);
      return;
    }

    setCartSubmitting(true);
    try {
      const cartSnapshot = cart.map((item) => ({ ...item }));
      const totalsSnapshot = computeShopCartTotals(
        cartSnapshot,
        appliedCoupon,
        deliveryZone,
        deliverySettings,
      );

      const res = await submitShopOrderInquiry({
        name: cartName,
        contactMethod: 'whatsapp',
        contactValue: cartPhone,
        location: cartLocation,
        items: cartSnapshot,
        couponCode: appliedCoupon?.code,
        deliveryZone,
        paymentMethod,
        ...(paymentMethod !== 'cod'
          ? {
              paymentSenderNumber: paymentSenderNumber.trim(),
              paymentTrxId: paymentTrxId.trim(),
            }
          : {}),
        ...(customerUser?.uid ? { customerUid: customerUser.uid } : {}),
        message: cartNote,
        companyWebsite: cartHoneypot,
      });

      if (res.inquiry && !res.cloudSynced) {
        await syncInquiryBestEffort({
          id: res.inquiry.id,
          referenceCode: res.inquiry.referenceCode,
          kind: 'shop_order',
          name: res.inquiry.name,
          contactMethod: res.inquiry.contactMethod,
          contactValue: res.inquiry.contactValue,
          serviceId: res.inquiry.serviceId,
          serviceTitle: res.inquiry.serviceTitle,
          targetScope: res.inquiry.targetScope,
          couponCode: res.inquiry.couponCode,
          customerUid: customerUser?.uid,
          paymentMethod,
          ...(paymentMethod !== 'cod'
            ? {
                paymentSenderNumber: paymentSenderNumber.trim(),
                paymentTrxId: paymentTrxId.trim(),
              }
            : {}),
          deliveryZone,
          deliveryFee: totalsSnapshot.deliveryFee,
          urgency: 'standard',
          message: res.inquiry.message,
        });
      }

      const invoiceItems: OrderInvoiceLineItem[] = cartSnapshot.map((item) => {
        const parsed = parsePriceNumericValue(item.priceText);
        const unitPrice = parsed?.amount ?? 0;
        return {
          title: item.title,
          ...(item.selectedVariant ? { variant: item.selectedVariant } : {}),
          quantity: item.quantity,
          unitPrice,
          lineTotal: unitPrice * item.quantity,
        };
      });

      setInvoiceData({
        referenceCode: res.referenceCode,
        createdAt: new Date().toISOString(),
        customerName: cartName.trim(),
        contactMethod: 'whatsapp',
        contactValue: cartPhone.trim(),
        deliveryAddress: cartLocation.trim(),
        deliveryZone,
        deliveryFee: totalsSnapshot.deliveryFee,
        paymentMethod,
        ...(paymentMethod !== 'cod'
          ? {
              paymentSenderNumber: paymentSenderNumber.trim(),
              paymentTrxId: paymentTrxId.trim(),
            }
          : {}),
        paymentVerified: false,
        ...(appliedCoupon?.code ? { couponCode: appliedCoupon.code } : {}),
        discountAmount: totalsSnapshot.discountAmount,
        subtotal: totalsSnapshot.subtotalNumeric ?? 0,
        grandTotal: totalsSnapshot.grandTotalNumeric ?? 0,
        items: invoiceItems,
      });

      setCartReceipt({
        referenceCode: res.referenceCode,
        name: cartName.trim(),
        phone: cartPhone.trim(),
        location: cartLocation.trim(),
        totalItems: totalsSnapshot.totalItems,
      });
      setCart([]);
      setCartName('');
      setCartPhone('');
      setCartLocation('');
      setCartNote('');
      setPaymentSenderNumber('');
      setPaymentTrxId('');
      setAppliedCoupon(null);
      setCouponCodeInput('');
      onNotify(`Website order ${res.referenceCode} submitted!`);
    } catch (err) {
      setCartError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setCartSubmitting(false);
    }
  };

  const handleSubmitProductReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setReviewError(null);

    if (reviewHoneypot.trim().length > 0) {
      setReviewSubmittedRef('SR-OK');
      return;
    }

    setSubmittingReview(true);
    try {
      const res = await submitShopProductReview(selectedProduct.id, {
        productTitle: selectedProduct.title,
        sectorName: selectedProduct.sectorName,
        name: reviewName,
        email: reviewEmail,
        rating: reviewRating,
        comment: reviewComment,
        companyWebsite: reviewHoneypot,
      });

      if (res.inquiry && !res.cloudSynced) {
        await syncInquiryBestEffort({
          id: res.inquiry.id,
          referenceCode: res.inquiry.referenceCode,
          kind: 'shop_review',
          name: res.inquiry.name,
          contactMethod: res.inquiry.contactMethod,
          contactValue: res.inquiry.contactValue,
          serviceId: res.inquiry.serviceId,
          serviceTitle: res.inquiry.serviceTitle,
          targetScope: res.inquiry.targetScope,
          appId: res.inquiry.appId,
          appName: res.inquiry.appName,
          appVersion: res.inquiry.appVersion,
          rating: res.inquiry.rating,
          urgency: 'standard',
          message: res.inquiry.message,
        });
      }

      setReviewSubmittedRef(res.referenceCode);
      setReviewName('');
      setReviewEmail('');
      setReviewRating(5);
      setReviewComment('');
      onNotify(`Review ${res.referenceCode} submitted for moderation.`);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  // Full-Screen Coming Soon Lock View (default state before Admin unlocks Shop)
  if (showLockedScreen) {
    return (
      <main
        data-testid="shop-locked-screen"
        className="relative flex min-h-[calc(100vh-4rem)] flex-col justify-between overflow-hidden bg-[#f8fafc] dark:bg-[#070913]"
      >
        {/* Subtle full-viewport campaign backdrop with measured scrim */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {!heroImgFailed && (
            <img
              src={SHOP_HERO_BANNER_URL}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-full w-full object-cover opacity-20 dark:opacity-28"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-slate-50/92 via-slate-50/88 to-slate-100/96 dark:from-[#070913]/92 dark:via-[#070913]/82 dark:to-[#070913]/96" />
        </div>

        {/* Admin-only top bar notice when locked */}
        <div className="relative z-10 mx-auto w-full max-w-[1280px] px-5 pt-6 sm:px-8">
          {isAdmin ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/35 bg-white/95 px-4 py-3 text-xs text-slate-700 shadow-xs backdrop-blur-sm dark:border-cyan-400/30 dark:bg-[#0d1225]/95 dark:text-slate-200 dark:shadow-none">
              <span className="flex items-center gap-2 font-medium">
                <Lock className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                <span>Shop is currently locked with Coming Soon for public visitors.</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAdminPreviewUnlocked(true)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-200 dark:hover:bg-[#171e38]"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Preview Unlocked Store</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAdminShop}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700 whitespace-nowrap cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                >
                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Unlock in Admin</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Centered Full-Screen Coming Soon Content */}
        <section className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 py-16 text-center sm:px-8">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/35 bg-white text-cyan-700 shadow-sm dark:border-cyan-400/30 dark:bg-[#0d1225] dark:text-cyan-300 dark:shadow-none">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>

          <p className="mt-6 text-xs font-semibold tracking-wide text-cyan-700 dark:text-cyan-300">
            {brandName} Shop · Coming Soon
          </p>

          <h1 className="mt-2.5 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-slate-50">
            {config.lockTitle}
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
            {config.lockSubtitle}
          </p>

          {/* Clean unboxed upcoming sector preview (zero pills) */}
          {config.sectors.length > 0 && (
            <div className="mt-7 flex flex-col items-center gap-1 border-y border-slate-200/90 px-6 py-3 text-xs font-medium text-slate-600 sm:inline-flex sm:flex-row sm:gap-0 dark:border-slate-400/15 dark:text-slate-300">
              <span>Upcoming Sectors</span>
              <span
                className="mx-2.5 hidden text-slate-400 sm:inline dark:text-slate-600"
                aria-hidden="true"
              >
                ·
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {config.sectors.map((s) => s.name).join(' · ')}
              </span>
            </div>
          )}

          <div className="mt-8 flex items-center justify-center">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-cyan-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 whitespace-nowrap cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to App Store</span>
            </button>
          </div>
        </section>

        <div className="relative z-10 pb-8 text-center text-xs text-slate-500 dark:text-slate-400">
          Store status controlled directly via {brandName} Admin Console
        </div>
      </main>
    );
  }

  // Unlocked Storefront View (or Admin Preview Mode)
  const combinedProductWhatsAppNote = [selectedVariant, variantNote.trim()].filter(Boolean).join(' · ');
  const whatsappProductHref = selectedProduct
    ? buildWhatsAppShopOrderUrl(
        contactSettings.whatsappNumber,
        selectedProduct,
        combinedProductWhatsAppNote,
      )
    : null;
  const whatsappCartHref = buildWhatsAppShopCartUrl(
    contactSettings.whatsappNumber,
    cart,
    {
      name: cartName,
      phone: cartPhone,
      location: cartLocation,
      note: cartNote,
      deliveryZone,
      paymentMethod,
      paymentSenderNumber,
      paymentTrxId,
    },
    appliedCoupon,
    deliverySettings,
  );
  const facebookHref = getSafeWebUrl(contactSettings.facebookUrl);

  const selectedProductGallery = selectedProduct ? getProductGalleryUrls(selectedProduct) : [];
  const activeModalImageUrl =
    selectedProductGallery[selectedGalleryIndex] ?? selectedProduct?.imageUrl ?? '';
  const selectedParsedPrice = selectedProduct ? parsePriceNumericValue(selectedProduct.priceText) : null;
  const singleOrderCouponCalc =
    selectedParsedPrice && appliedCoupon
      ? calculateCouponDiscount(selectedParsedPrice.amount, appliedCoupon)
      : null;
  const singleOrderSubtotal = selectedParsedPrice
    ? singleOrderCouponCalc?.valid
      ? singleOrderCouponCalc.finalTotal
      : selectedParsedPrice.amount
    : null;
  const singleOrderDelivery = calculateDeliveryFee(
    singleOrderSubtotal,
    deliveryZone,
    deliverySettings,
  );

  const activeMerchantNumber =
    paymentMethod === 'bkash'
      ? paymentSettings.bkashNumber
      : paymentMethod === 'nagad'
        ? paymentSettings.nagadNumber
        : paymentMethod === 'rocket'
          ? paymentSettings.rocketNumber
          : '';

  const selectedProductReviews = selectedProduct
    ? reviewsByProductId.get(toShopReviewTargetId(selectedProduct.id)) || []
    : [];
  const selectedReviewSummary = summarizeReviewRatings(selectedProductReviews);
  const selectedRatingBreakdown = getRatingBreakdown(selectedProductReviews);
  const filteredModalReviews = filterAndSortReviews(selectedProductReviews, {
    starFilter: reviewStarFilter,
    sortBy: reviewSort,
  });

  return (
    <main data-testid="shop-storefront" className="flex-1 bg-[#f8fafc] dark:bg-[#070913]">
      {/* Subtle Single-Line Promotional Offer Strip */}
      {flashSale?.enabled && flashSale.title && (
        <div
          data-testid="shop-offer-strip"
          className="border-b border-cyan-500/20 bg-cyan-50/90 px-4 py-2 text-xs text-slate-900 dark:border-cyan-400/20 dark:bg-[#0d1630] dark:text-slate-100"
        >
          <div className="mx-auto flex max-w-[1280px] items-center justify-center gap-3 text-center">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
            <span className="truncate font-medium">{flashSale.title}</span>
            {flashSale.ctaText && (
              <button
                type="button"
                onClick={() =>
                  document.getElementById('shop-catalog')?.scrollIntoView({ behavior: 'smooth' })
                }
                className="shrink-0 font-semibold text-cyan-700 underline-offset-4 hover:underline cursor-pointer dark:text-cyan-300"
              >
                {flashSale.ctaText}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Admin preview notice banner when Shop is locked publicly */}
      {config.isLocked && isAdmin && adminPreviewUnlocked && (
        <div className="border-b border-amber-300 bg-amber-50 px-5 py-2.5 text-xs text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-amber-100">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3">
            <span className="font-medium">
              Admin Preview — Public visitors still see the full-screen Coming Soon lock.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAdminPreviewUnlocked(false)}
                className="rounded-md border border-amber-400/50 bg-white/80 px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-white cursor-pointer dark:bg-[#131932] dark:text-amber-100"
              >
                Show Lock Screen
              </button>
              <button
                type="button"
                onClick={onOpenAdminShop}
                className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700 cursor-pointer dark:bg-amber-400 dark:text-[#070913]"
              >
                Unlock Live Shop in Admin
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shop Hero Showcase (16:9 framed retail banner) */}
      <section className="border-b border-slate-200 bg-white dark:border-slate-400/12 dark:bg-[#090d1b]">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-stretch gap-8 px-5 py-10 sm:px-8 lg:grid-cols-12 lg:py-12">
          <div className="flex flex-col justify-center lg:col-span-5">
            <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
              {brandName} Merch &amp; Gear
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-50">
              Curated Cloths, Hardware Gadgets &amp; Everyday Accessories
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Add items to your cart and place orders straight from the website, or order directly
              via WhatsApp and Facebook. Verified customer reviews appear on every item.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  document.getElementById('shop-catalog')?.scrollIntoView({ behavior: 'smooth' })
                }
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 whitespace-nowrap cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                <span>Browse Collection</span>
              </button>
              <button
                type="button"
                data-testid="shop-hero-cart-button"
                onClick={() => setCartOpen(true)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-500/45 hover:text-cyan-800 whitespace-nowrap cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-100 dark:hover:border-cyan-400/45"
              >
                <ShoppingCart className="h-4 w-4 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                <span>
                  {tShop.cartBtn} ({cartTotals.totalItems})
                  {cartTotals.finalTotalLabel ? ` · ${cartTotals.finalTotalLabel}` : ''}
                </span>
              </button>
              {onOpenOrderTracking && (
                <button
                  type="button"
                  data-testid="shop-hero-track-button"
                  onClick={onOpenOrderTracking}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-500/45 hover:text-cyan-800 whitespace-nowrap cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-200 dark:hover:border-cyan-400/45"
                >
                  <Truck className="h-4 w-4 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                  <span>{tShop.trackOrderBtn}</span>
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950 lg:h-full dark:border-slate-400/16">
              {!heroImgFailed ? (
                <img
                  src={SHOP_HERO_BANNER_URL}
                  alt={`${brandName} Shop collection showcase`}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0b1022] to-[#172145] text-sm font-medium text-slate-300">
                  {config.sectors.map((s) => s.name).join(' · ')}
                </div>
              )}
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent"
                aria-hidden="true"
              />
              <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-100">
                <span className="font-medium">
                  {config.sectors.map((s) => s.name).join(' · ')}
                </span>
                <span className="font-mono tabular-nums text-cyan-300">
                  {sectorCounts.all} {sectorCounts.all === 1 ? 'item' : 'items'} live
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Shop Catalog Grid + Sector Filter Bar */}
      <section
        id="shop-catalog"
        aria-labelledby="shop-catalog-heading"
        className="mx-auto max-w-[1280px] px-5 py-12 sm:px-8 sm:py-16"
      >
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between dark:border-slate-400/12">
          <div>
            <h2
              id="shop-catalog-heading"
              className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50"
            >
              Shop Catalog
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Add items to your cart to order on the website, or message via WhatsApp &amp; Facebook.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-initial">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products…"
                aria-label="Search shop products"
                className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 sm:w-48 dark:border-slate-400/18 dark:bg-[#0d1225] dark:text-slate-100"
              />
            </div>

            <select
              data-testid="shop-sort-select"
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ShopSortOption)}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-cyan-500 focus:outline-none dark:border-slate-400/18 dark:bg-[#0d1225] dark:text-slate-200"
            >
              <option value="featured">{tShop.sortFeatured}</option>
              <option value="price_asc">{tShop.sortPriceAsc}</option>
              <option value="price_desc">{tShop.sortPriceDesc}</option>
              <option value="rating_desc">{tShop.sortRatingDesc}</option>
            </select>

            <button
              type="button"
              data-testid="shop-instock-toggle"
              aria-pressed={inStockOnly}
              onClick={() => setInStockOnly((prev) => !prev)}
              className={`min-h-[40px] rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                inStockOnly
                  ? 'border-emerald-500/60 bg-emerald-50 text-emerald-800 dark:border-emerald-400/45 dark:bg-emerald-500/16 dark:text-emerald-200'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-500/45 dark:border-slate-400/18 dark:bg-[#0d1225] dark:text-slate-300'
              }`}
            >
              {tShop.inStockOnly}
            </button>

            <button
              type="button"
              data-testid="shop-cart-button"
              onClick={() => setCartOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
            >
              <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View Cart ({cartTotals.totalItems})</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdminShop}
                className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-cyan-600/35 bg-cyan-50 px-3.5 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 whitespace-nowrap cursor-pointer dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200 dark:hover:bg-cyan-400/20"
              >
                Manage Shop
              </button>
            )}
          </div>
        </div>

        {/* Interactive Sector Tabs */}
        <div
          role="tablist"
          aria-label="Shop sectors"
          className="mt-6 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100/90 p-1.5 dark:border-slate-400/14 dark:bg-[#0d1225]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSectorId === 'all'}
            onClick={() => setActiveSectorId('all')}
            className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSectorId === 'all'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            All ({sectorCounts.all ?? 0})
          </button>
          {config.sectors.map((sector) => (
            <button
              key={sector.id}
              type="button"
              role="tab"
              aria-selected={activeSectorId === sector.id}
              onClick={() => setActiveSectorId(sector.id)}
              className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSectorId === sector.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {sector.name} ({sectorCounts[sector.id] ?? 0})
            </button>
          ))}
          {onToggleSaveProduct && (
            <button
              type="button"
              role="tab"
              data-testid="shop-tab-saved"
              aria-selected={activeSectorId === '__saved__'}
              onClick={() => setActiveSectorId('__saved__')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeSectorId === '__saved__'
                  ? 'bg-white text-rose-700 shadow-xs dark:bg-[#1a2240] dark:text-rose-300 dark:shadow-none'
                  : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Heart className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
              <span>
                {tShop.savedBtn} ({savedProductIds.length})
              </span>
            </button>
          )}
        </div>

        {/* Product Grid */}
        {loading && products.length === 0 ? (
          <div className="mt-12 flex items-center justify-center py-16 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-cyan-600 dark:text-cyan-300" />
            <span>Loading Shop catalog…</span>
          </div>
        ) : visibleProducts.length === 0 ? (
          <div
            data-testid="shop-empty-state"
            className="mt-8 rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
          >
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              No products in this selection yet
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
              {searchQuery
                ? 'Try clearing your search or switching to All sectors.'
                : 'New items added from the Admin Panel will appear here immediately.'}
            </p>
            {(searchQuery || activeSectorId !== 'all' || inStockOnly) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveSectorId('all');
                  setInStockOnly(false);
                }}
                className="mt-5 inline-flex min-h-[40px] items-center rounded-lg border border-cyan-600/35 bg-cyan-50 px-4 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 cursor-pointer dark:border-cyan-400/40 dark:bg-cyan-400/12 dark:text-cyan-200"
              >
                Show All Sectors
              </button>
            )}
          </div>
        ) : (
          <div
            data-testid="shop-product-grid"
            className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
          >
            {visibleProducts.map((product) => {
              const pReviews = reviewsByProductId.get(toShopReviewTargetId(product.id)) || [];
              const pSummary = summarizeReviewRatings(pReviews);
              const inCartCount = cart
                .filter((c) => c.productId === product.id)
                .reduce((acc, c) => acc + c.quantity, 0);
              const isProductSaved = savedProductIds.includes(product.id);
              const galleryCount = getProductGalleryUrls(product).length;

              return (
                <article
                  key={product.id}
                  data-testid={`shop-card-${product.id}`}
                  className={`group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-400/14 dark:bg-[#0d1225] ${ACCENT_CARD_CLASS[product.accentColor]}`}
                >
                  {/* Accent-matched subtle ambient hover glow wash + top shimmer (pointer-events-none) */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-300 group-hover:opacity-100 motion-reduce:hidden ${ACCENT_GLOW_WASH[product.accentColor]}`}
                  />
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-px opacity-0 transition-opacity duration-300 group-hover:opacity-100 motion-reduce:hidden ${ACCENT_TOP_HAIRLINE[product.accentColor]}`}
                  />

                  <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-slate-200/80 bg-slate-100 dark:border-slate-400/12 dark:bg-[#11162a]">
                    <button
                      type="button"
                      onClick={() => openOrderModal(product, 'order')}
                      aria-label={`View ${product.title} details`}
                      className="block h-full w-full text-left cursor-pointer"
                    >
                      <ProductImageFrame
                        src={product.imageUrl}
                        alt={product.title}
                        sectorName={product.sectorName}
                        className="transition-transform duration-300 ease-out group-hover:scale-[1.045] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                      />
                    </button>
                    {onToggleSaveProduct && (
                      <button
                        type="button"
                        data-testid={`save-shop-${product.id}`}
                        onClick={() => onToggleSaveProduct(product)}
                        aria-pressed={isProductSaved}
                        aria-label={isProductSaved ? `Remove ${product.title} from saved` : `Save ${product.title}`}
                        className={`absolute right-3 top-3 z-20 inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                          isProductSaved
                            ? 'border-rose-400/70 bg-rose-50/95 text-rose-600 dark:border-rose-400/50 dark:bg-[#1d1120]/95 dark:text-rose-300'
                            : 'border-slate-200/90 bg-white/90 text-slate-600 hover:text-rose-600 dark:border-slate-400/25 dark:bg-[#0d1225]/90 dark:text-slate-300 dark:hover:text-rose-300'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${isProductSaved ? 'fill-current' : ''}`} aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="relative z-10 flex flex-1 flex-col p-5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className={`font-medium ${ACCENT_LINK_CLASS[product.accentColor]}`}>
                        {product.sectorName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          product.inStock
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-orange-700 dark:text-orange-300'
                        }
                      >
                        {product.inStock
                          ? typeof product.stockCount === 'number' && product.stockCount > 0
                            ? `${product.stockCount} ${tShop.stockRemaining}`
                            : tShop.inStock
                          : tShop.outOfStock}
                      </span>
                      {(product.variants?.length ?? 0) > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{product.variants!.length} options</span>
                        </>
                      )}
                      {galleryCount > 1 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{galleryCount} photos</span>
                        </>
                      )}
                      {!product.published && isAdmin && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 dark:text-amber-300">Draft</span>
                        </>
                      )}
                    </div>

                    <h3 className="mt-2 font-display text-base font-semibold leading-snug text-slate-900 dark:text-slate-50">
                      <button
                        type="button"
                        onClick={() => openOrderModal(product, 'order')}
                        className="text-left transition-colors hover:text-cyan-700 cursor-pointer dark:hover:text-cyan-300"
                      >
                        {product.title}
                      </button>
                    </h3>

                    {product.specs && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {product.specs}
                      </p>
                    )}

                    {/* 5-Star Customer Rating Summary Strip */}
                    <div className="mt-2">
                      <button
                        type="button"
                        data-testid={`shop-card-rating-${product.id}`}
                        onClick={() => openOrderModal(product, 'reviews')}
                        aria-label={
                          pSummary.averageRating !== null
                            ? `${product.title} rated ${pSummary.averageRating.toFixed(1)} out of 5 from ${pSummary.totalCount} approved reviews. View reviews.`
                            : `No approved reviews yet for ${product.title}. Be the first to review.`
                        }
                        className="group/rating inline-flex items-center gap-1.5 text-xs cursor-pointer"
                      >
                        <StarRatingStrip
                          rating={pSummary.averageRating ?? 0}
                          sizeClass="h-3.5 w-3.5"
                        />
                        {pSummary.averageRating !== null ? (
                          <>
                            <span className="font-mono font-semibold tabular-nums text-slate-800 group-hover/rating:text-cyan-700 dark:text-slate-100 dark:group-hover/rating:text-cyan-300">
                              {pSummary.averageRating.toFixed(1)}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              ({pSummary.totalCount})
                            </span>
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-500 transition-colors group-hover/rating:text-cyan-700 dark:text-slate-400 dark:group-hover/rating:text-cyan-300">
                            No reviews yet · Rate
                          </span>
                        )}
                      </button>
                    </div>

                    <p className="mb-4 mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {product.description}
                    </p>

                    <div className="mt-auto border-t border-slate-100 pt-4 dark:border-slate-400/10">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                            {product.priceText}
                          </span>
                          {product.compareAtPriceText && (
                            <span className="font-mono text-xs tabular-nums text-slate-400 line-through">
                              {product.compareAtPriceText}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openOrderModal(product, 'reviews')}
                          className="text-xs font-medium text-slate-500 hover:text-cyan-700 cursor-pointer dark:text-slate-400 dark:hover:text-cyan-300"
                        >
                          {pSummary.totalCount > 0
                            ? `${pSummary.totalCount} ${pSummary.totalCount === 1 ? 'Review' : 'Reviews'}`
                            : 'Write Review'}
                        </button>
                      </div>

                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!product.inStock}
                          data-testid={`shop-add-cart-${product.id}`}
                          onClick={() => handleAddToCart(product)}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-500/45 hover:bg-cyan-50 hover:text-cyan-800 disabled:opacity-50 whitespace-nowrap cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-100 dark:hover:border-cyan-400/40 dark:hover:bg-cyan-400/12 dark:hover:text-cyan-200"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {inCartCount > 0 ? `Add More (${inCartCount})` : tShop.addToCart}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openOrderModal(product, 'order')}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 whitespace-nowrap cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                        >
                          <span>{tShop.orderNow}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Verified Customer Reviews Showcase for Approved Shop Products */}
      {approvedStorefrontReviews.length > 0 && (
        <section
          data-testid="shop-approved-reviews-section"
          aria-labelledby="shop-approved-reviews-heading"
          className="border-t border-slate-200 bg-white/70 dark:border-slate-400/12 dark:bg-[#090d1b]/65"
        >
          <div className="mx-auto max-w-[1280px] px-5 py-12 sm:px-8">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                  Verified Customer Feedback
                </p>
                <h2
                  id="shop-approved-reviews-heading"
                  className="mt-1 font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-50"
                >
                  Approved Reviews on Live Products
                </h2>
              </div>
              <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {approvedStorefrontReviews.length} approved{' '}
                {approvedStorefrontReviews.length === 1 ? 'review' : 'reviews'}
              </p>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {approvedStorefrontReviews.slice(0, 6).map((rev) => {
                const productId = extractShopProductId(rev.appId);
                const matchedProduct = publishedProductById.get(productId);
                if (!matchedProduct) return null;

                return (
                  <article
                    key={rev.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-cyan-500/40 dark:border-slate-400/14 dark:bg-[#0d1225] dark:hover:border-cyan-400/35"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        {typeof rev.rating === 'number' ? (
                          <div className="flex items-center gap-1.5">
                            <StarRatingStrip rating={rev.rating} sizeClass="h-3.5 w-3.5" />
                            <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                              {rev.rating.toFixed(1)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            Customer Feedback
                          </span>
                        )}
                        <span className="font-mono text-[11px] tabular-nums text-slate-400">
                          {formatReviewDate(rev.createdAt)}
                        </span>
                      </div>

                      <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        &ldquo;{rev.comment}&rdquo;
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-400/10">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {rev.authorName}
                      </span>
                      <button
                        type="button"
                        onClick={() => openOrderModal(matchedProduct, 'reviews')}
                        className="truncate font-medium text-cyan-700 hover:underline cursor-pointer dark:text-cyan-300"
                      >
                        {matchedProduct.title}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Slide-Over Shopping Cart & Website Checkout Drawer */}
      {cartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="shop-cart-drawer-title"
          data-testid="shop-cart-drawer"
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/65 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCartOpen(false);
          }}
        >
          <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-400/20 dark:bg-[#0b1022]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-400/14">
              <div className="flex items-center gap-2.5">
                <ShoppingCart className="h-4 w-4 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                <h2
                  id="shop-cart-drawer-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
                >
                  Your Cart ({cartTotals.totalItems})
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-orange-700 cursor-pointer dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-orange-300"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  aria-label="Close shopping cart"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {cartReceipt ? (
                <div
                  data-testid="shop-cart-order-receipt"
                  className="rounded-xl border border-emerald-500/35 bg-emerald-50/70 p-5 text-xs dark:border-emerald-400/30 dark:bg-emerald-500/10"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Website Order Confirmed</span>
                  </div>
                  <p className="mt-2.5 text-slate-700 dark:text-slate-200">
                    Order Reference:{' '}
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                      {cartReceipt.referenceCode}
                    </span>
                  </p>
                  <div className="mt-3 space-y-1 text-slate-600 dark:text-slate-300">
                    <p>
                      <span className="font-medium text-slate-800 dark:text-slate-100">Name:</span>{' '}
                      {cartReceipt.name}
                    </p>
                    <p>
                      <span className="font-medium text-slate-800 dark:text-slate-100">Phone:</span>{' '}
                      {cartReceipt.phone}
                    </p>
                    <p>
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        Location:
                      </span>{' '}
                      {cartReceipt.location}
                    </p>
                    <p>
                      <span className="font-medium text-slate-800 dark:text-slate-100">Items:</span>{' '}
                      {cartReceipt.totalItems}
                    </p>
                  </div>
                  <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                    Your order has been sent straight to our Admin Inbox. We will call or message
                    you shortly to confirm delivery.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {invoiceData && invoiceData.referenceCode === cartReceipt.referenceCode && (
                      <button
                        type="button"
                        data-testid="shop-cart-view-invoice"
                        onClick={() => setInvoiceModalOpen(true)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-600/40 bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer dark:border-emerald-400/35 dark:bg-[#0d1225] dark:text-emerald-200"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tCheckout.viewInvoice}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCartReceipt(null);
                        setCartOpen(false);
                      }}
                      className="inline-flex min-h-[38px] items-center rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer dark:bg-emerald-400 dark:text-[#070913]"
                    >
                      Continue Shopping
                    </button>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-16 text-center">
                  <ShoppingBag className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
                  <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Your cart is empty
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Add Cloths, Gadgets, or Accessories from the catalog to order on the website.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Cart Item List */}
                  <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-400/12 dark:border-slate-400/16">
                    {cart.map((item) => (
                      <div key={getShopCartItemKey(item)} className="p-3.5">
                        <div className="flex gap-3">
                          <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-400/16 dark:bg-[#11162a]">
                            <ProductImageFrame
                              src={item.imageUrl}
                              alt={item.title}
                              sectorName={item.sectorName}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-[11px] font-medium text-cyan-700 dark:text-cyan-300">
                                  {item.sectorName}
                                </p>
                                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                  {item.title}
                                </p>
                                {item.selectedVariant && (
                                  <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                    Option: {item.selectedVariant}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setCart((prev) =>
                                    removeShopCartItem(prev, item.productId, item.selectedVariant),
                                  )
                                }
                                aria-label={`Remove ${item.title} from cart`}
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-orange-50 hover:text-orange-700 cursor-pointer dark:hover:bg-orange-500/12 dark:hover:text-orange-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                                {item.priceText}
                              </span>
                              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-400/18 dark:bg-[#11162a]">
                                <button
                                  type="button"
                                  aria-label={`Decrease quantity of ${item.title}`}
                                  onClick={() =>
                                    setCart((prev) =>
                                      updateShopCartQuantity(
                                        prev,
                                        item.productId,
                                        item.quantity - 1,
                                        item.selectedVariant,
                                      ),
                                    )
                                  }
                                  className="inline-flex h-7 w-7 items-center justify-center text-slate-600 hover:text-slate-950 cursor-pointer dark:text-slate-300"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="w-7 text-center font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Increase quantity of ${item.title}`}
                                  onClick={() =>
                                    setCart((prev) =>
                                      updateShopCartQuantity(
                                        prev,
                                        item.productId,
                                        item.quantity + 1,
                                        item.selectedVariant,
                                      ),
                                    )
                                  }
                                  className="inline-flex h-7 w-7 items-center justify-center text-slate-600 hover:text-slate-950 cursor-pointer dark:text-slate-300"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </div>

                            <input
                              type="text"
                              value={item.note}
                              maxLength={80}
                              onChange={(e) =>
                                setCart((prev) =>
                                  updateShopCartItemNote(
                                    prev,
                                    item.productId,
                                    e.target.value,
                                    item.selectedVariant,
                                  ),
                                )
                              }
                              placeholder="Optional note (e.g., color/gift wrap)"
                              aria-label={`Note for ${item.title}`}
                              className="mt-2 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-cyan-500 dark:border-slate-400/16 dark:bg-[#090d1b] dark:text-slate-200"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Promo / Coupon Code Box */}
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-400/14 dark:bg-[#090d1b]">
                    <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                      <Tag className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                      <span>Promo Code</span>
                    </div>
                    {appliedCoupon ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-50/80 px-3 py-2 dark:border-emerald-400/30 dark:bg-emerald-500/10">
                        <div>
                          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                            {appliedCoupon.code}
                          </span>
                          <span className="ml-2 text-[11px] text-emerald-800 dark:text-emerald-200">
                            {appliedCoupon.label}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={handleClearCoupon}
                          className="text-[11px] font-semibold text-slate-600 hover:text-orange-700 cursor-pointer dark:text-slate-300 dark:hover:text-orange-300"
                        >
                          {tShop.removePromo}
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={couponCodeInput}
                          onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                          placeholder={tShop.promoCodePlaceholder}
                          aria-label="Promo code"
                          className="min-h-[36px] flex-1 rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs uppercase text-slate-900 placeholder:normal-case placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                        />
                        <button
                          type="button"
                          disabled={couponValidating}
                          onClick={() =>
                            void handleApplyCoupon(cartTotals.subtotalNumeric ?? undefined)
                          }
                          className="min-h-[36px] shrink-0 rounded-lg border border-cyan-600/35 bg-cyan-50 px-3 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-50 cursor-pointer dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200"
                        >
                          {couponValidating ? '…' : tShop.applyPromo}
                        </button>
                      </div>
                    )}
                    {(couponError || cartTotals.couponError) && (
                      <p className="text-[11px] text-orange-700 dark:text-orange-300">
                        {couponError || cartTotals.couponError}
                      </p>
                    )}
                  </div>

                  {/* Delivery Zone & Payment Method + Subtotal Summary */}
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-xs dark:border-slate-400/14 dark:bg-[#090d1b]">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">
                        Subtotal ({cartTotals.totalItems}{' '}
                        {cartTotals.totalItems === 1 ? 'item' : 'items'})
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                        {cartTotals.subtotalLabel ?? 'Custom price per item'}
                      </span>
                    </div>
                    {cartTotals.discountLabel && (
                      <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300">
                        <span>Promo Discount ({appliedCoupon?.code})</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {cartTotals.discountLabel}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-300">
                        Delivery ({deliveryZone === 'inside_dhaka' ? tCheckout.insideDhaka : tCheckout.outsideDhaka})
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                        {cartTotals.deliveryLabel ?? 'Calculated'}
                      </span>
                    </div>
                    {deliverySettings.freeDeliveryThreshold > 0 && cartTotals.subtotalNumeric !== null && (
                      <p className="text-[11px] font-medium text-cyan-700 dark:text-cyan-300">
                        {cartTotals.isFreeDelivery
                          ? tCheckout.freeDeliveryUnlocked
                          : `Add ৳${cartTotals.remainingForFree.toLocaleString('en-US')} more for free delivery`}
                      </p>
                    )}
                    <div className="flex items-center justify-between border-t border-slate-200 pt-2 dark:border-slate-400/12">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        Grand Total
                      </span>
                      <span className="font-mono text-sm font-bold tabular-nums text-cyan-700 dark:text-cyan-300">
                        {cartTotals.finalTotalLabel ?? cartTotals.subtotalLabel ?? 'Custom price per item'}
                      </span>
                    </div>
                  </div>

                  {/* Website Order Checkout Form -> Sends to Admin Inbox */}
                  <form
                    onSubmit={handleSubmitCartOrder}
                    data-testid="shop-cart-checkout-form"
                    className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-400/14"
                  >
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
                      Order From Website
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Enter your name, phone number, and delivery location to place your order
                      directly with ZenthioniX.
                    </p>

                    <div className="hidden" aria-hidden="true">
                      <label htmlFor="cart-hp">Company Website</label>
                      <input
                        id="cart-hp"
                        tabIndex={-1}
                        autoComplete="off"
                        value={cartHoneypot}
                        onChange={(e) => setCartHoneypot(e.target.value)}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="cart-customer-name"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Full Name
                      </label>
                      <input
                        id="cart-customer-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={cartName}
                        onChange={(e) => setCartName(e.target.value)}
                        placeholder="e.g., Rafiqul Islam"
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="cart-customer-phone"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Phone / WhatsApp Number
                      </label>
                      <input
                        id="cart-customer-phone"
                        type="tel"
                        required
                        minLength={7}
                        maxLength={24}
                        value={cartPhone}
                        onChange={(e) => setCartPhone(e.target.value)}
                        placeholder="+8801XXXXXXXXX"
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="cart-customer-location"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Delivery Location / Address
                      </label>
                      <textarea
                        id="cart-customer-location"
                        rows={2}
                        required
                        minLength={4}
                        maxLength={240}
                        value={cartLocation}
                        onChange={(e) => setCartLocation(e.target.value)}
                        placeholder="House, Road, Area, District (e.g., Dhanmondi 27, Dhaka)"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="cart-customer-note"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Extra Order Note (optional)
                      </label>
                      <input
                        id="cart-customer-note"
                        type="text"
                        maxLength={300}
                        value={cartNote}
                        onChange={(e) => setCartNote(e.target.value)}
                        placeholder="Preferred delivery time or special note"
                        className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                      />
                    </div>

                    {/* Delivery Zone & Mobile Banking Payment Selector */}
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-400/16 dark:bg-[#090d1b]">
                      <div>
                        <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          {tCheckout.deliveryZoneLabel}
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setDeliveryZone('inside_dhaka')}
                            className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                              deliveryZone === 'inside_dhaka'
                                ? 'border-cyan-600 bg-cyan-600/10 text-cyan-800 dark:border-cyan-400 dark:text-cyan-200'
                                : 'border-slate-200 bg-white text-slate-600 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300'
                            }`}
                          >
                            <div>{tCheckout.insideDhaka}</div>
                            <div className="font-mono text-[10px] opacity-80">৳{deliverySettings.dhakaFee}</div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeliveryZone('outside_dhaka')}
                            className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                              deliveryZone === 'outside_dhaka'
                                ? 'border-cyan-600 bg-cyan-600/10 text-cyan-800 dark:border-cyan-400 dark:text-cyan-200'
                                : 'border-slate-200 bg-white text-slate-600 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300'
                            }`}
                          >
                            <div>{tCheckout.outsideDhaka}</div>
                            <div className="font-mono text-[10px] opacity-80">৳{deliverySettings.outsideDhakaFee}</div>
                          </button>
                        </div>
                      </div>

                      <div>
                        <span className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          <CreditCard className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                          <span>{tCheckout.paymentMethodLabel}</span>
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {paymentSettings.codEnabled !== false && (
                            <button
                              type="button"
                              onClick={() => setPaymentMethod('cod')}
                              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                                paymentMethod === 'cod'
                                  ? 'border-cyan-600 bg-cyan-600 text-white dark:border-cyan-400 dark:bg-cyan-400 dark:text-[#070913]'
                                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300'
                              }`}
                            >
                              {tCheckout.cod}
                            </button>
                          )}
                          {(['bkash', 'nagad', 'rocket'] as const).map((methodKey) => (
                            <button
                              key={methodKey}
                              type="button"
                              onClick={() => setPaymentMethod(methodKey)}
                              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                                paymentMethod === methodKey
                                  ? 'border-cyan-600 bg-cyan-600 text-white dark:border-cyan-400 dark:bg-cyan-400 dark:text-[#070913]'
                                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300'
                              }`}
                            >
                              {tCheckout[methodKey]}
                            </button>
                          ))}
                        </div>
                      </div>

                      {paymentMethod !== 'cod' && (
                        <div className="space-y-2 rounded-lg border border-cyan-500/30 bg-white p-3 dark:border-cyan-400/25 dark:bg-[#11162a]">
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            {paymentSettings.instructions}
                          </p>
                          <p className="font-mono text-xs font-bold text-cyan-700 dark:text-cyan-300">
                            {tCheckout[paymentMethod]}:{' '}
                            {activeMerchantNumber || 'Contact on WhatsApp'}
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <input
                              type="tel"
                              value={paymentSenderNumber}
                              onChange={(e) => setPaymentSenderNumber(e.target.value)}
                              placeholder={tCheckout.senderLabel}
                              className="min-h-[36px] w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 dark:border-slate-400/20 dark:bg-[#090d1b] dark:text-slate-100"
                            />
                            <input
                              type="text"
                              value={paymentTrxId}
                              onChange={(e) => setPaymentTrxId(e.target.value)}
                              placeholder={tCheckout.trxLabel}
                              className="min-h-[36px] w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 dark:border-slate-400/20 dark:bg-[#090d1b] dark:text-slate-100"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {cartError && (
                      <p
                        role="alert"
                        className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/12 dark:text-orange-200"
                      >
                        {cartError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={cartSubmitting}
                      data-testid="shop-cart-checkout-submit"
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                    >
                      {cartSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {cartSubmitting ? 'Placing Order…' : 'Confirm & Place Website Order'}
                      </span>
                    </button>

                    {/* Optional WhatsApp / Facebook Direct Cart Shortcuts */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {whatsappCartHref && (
                        <a
                          href={whatsappCartHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                        >
                          <span>Order via WhatsApp</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                      {facebookHref && (
                        <a
                          href={facebookHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 whitespace-nowrap dark:border-sky-400/35 dark:bg-sky-500/12 dark:text-sky-200"
                        >
                          <span>Facebook Page</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Product Detail, Quick-Order & Customer Reviews Modal */}
      {selectedProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="shop-product-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedProduct(null);
          }}
        >
          <div className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-400/20 dark:bg-[#0b1022]">
            <button
              type="button"
              onClick={() => setSelectedProduct(null)}
              aria-label="Close product modal"
              className="absolute right-4 top-4 z-10 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="grid grid-cols-1 md:grid-cols-12">
              {/* Left Gallery & Details */}
              <div className="border-b border-slate-200 bg-slate-50 p-5 md:col-span-5 md:border-b-0 md:border-r dark:border-slate-400/14 dark:bg-[#090d1b]">
                <div className="aspect-[4/3] w-full overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-400/14 dark:bg-[#11162a]">
                  <ProductImageFrame
                    src={activeModalImageUrl}
                    alt={selectedProduct.title}
                    sectorName={selectedProduct.sectorName}
                  />
                </div>

                {selectedProductGallery.length > 1 && (
                  <div
                    className="mt-2.5 flex gap-2 overflow-x-auto pb-1"
                    aria-label={tShop.galleryPhotos}
                  >
                    {selectedProductGallery.map((url, idx) => (
                      <button
                        key={`${url}-${idx}`}
                        type="button"
                        onClick={() => setSelectedGalleryIndex(idx)}
                        aria-label={`View photo ${idx + 1} of ${selectedProductGallery.length}`}
                        className={`h-12 w-14 shrink-0 overflow-hidden rounded-lg border transition-colors cursor-pointer ${
                          selectedGalleryIndex === idx
                            ? 'border-cyan-500 ring-2 ring-cyan-500/30 dark:border-cyan-400'
                            : 'border-slate-200 opacity-75 hover:opacity-100 dark:border-slate-400/20'
                        }`}
                      >
                        <ProductImageFrame
                          src={url}
                          alt={`${selectedProduct.title} thumbnail ${idx + 1}`}
                          sectorName={selectedProduct.sectorName}
                        />
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className={`font-medium ${ACCENT_LINK_CLASS[selectedProduct.accentColor]}`}>
                    {selectedProduct.sectorName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      selectedProduct.inStock
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-orange-700 dark:text-orange-300'
                    }
                  >
                    {selectedProduct.inStock
                      ? typeof selectedProduct.stockCount === 'number' && selectedProduct.stockCount > 0
                        ? `${selectedProduct.stockCount} ${tShop.stockRemaining}`
                        : tShop.inStock
                      : tShop.outOfStock}
                  </span>
                  {selectedReviewSummary.totalCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-600 dark:text-amber-300">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                        {selectedReviewSummary.averageRating !== null
                          ? `${selectedReviewSummary.averageRating.toFixed(1)} (${selectedReviewSummary.totalCount})`
                          : `${selectedReviewSummary.totalCount}`}
                      </span>
                    </>
                  )}
                </div>

                <h2
                  id="shop-product-modal-title"
                  className="mt-1.5 font-display text-xl font-bold text-slate-900 dark:text-slate-50"
                >
                  {selectedProduct.title}
                </h2>

                <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
                  <p className="font-mono text-lg font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
                    {selectedProduct.priceText}
                  </p>
                  {selectedProduct.compareAtPriceText && (
                    <span className="font-mono text-sm tabular-nums text-slate-400 line-through">
                      {selectedProduct.compareAtPriceText}
                    </span>
                  )}
                </div>

                {selectedProduct.specs && (
                  <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                    {selectedProduct.specs}
                  </p>
                )}

                {(selectedProduct.variants?.length ?? 0) > 0 && (
                  <div className="mt-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {tShop.variantsLabel}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label={tShop.variantsLabel}>
                      {selectedProduct.variants!.map((variant) => {
                        const active = selectedVariant === variant;
                        return (
                          <button
                            key={variant}
                            type="button"
                            onClick={() => setSelectedVariant(variant)}
                            aria-pressed={active}
                            className={`min-h-[32px] rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                              active
                                ? 'border-cyan-600 bg-cyan-600 text-white dark:border-cyan-400 dark:bg-cyan-400 dark:text-[#070913]'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-cyan-500/45 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-200'
                            }`}
                          >
                            {variant}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {selectedProduct.description}
                </p>

                {/* Add to Cart + Instant WhatsApp / Facebook Quick Actions */}
                <div className="mt-5 space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-400/12">
                  <button
                    type="button"
                    disabled={!selectedProduct.inStock}
                    onClick={() => handleAddToCart(selectedProduct, variantNote, true, selectedVariant)}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add to Cart &amp; Checkout</span>
                  </button>

                  <div className="flex flex-wrap gap-2">
                    {whatsappProductHref ? (
                      <a
                        href={whatsappProductHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
                      >
                        <span>WhatsApp</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNotify('Add your WhatsApp number in Admin → Contact.')}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 whitespace-nowrap cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-300"
                      >
                        WhatsApp
                      </button>
                    )}

                    {facebookHref ? (
                      <a
                        href={facebookHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100 whitespace-nowrap dark:border-sky-400/35 dark:bg-sky-500/12 dark:text-sky-200 dark:hover:bg-sky-500/20"
                      >
                        <span>Facebook</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    data-testid="shop-product-share-link"
                    onClick={() => void handleCopyProductLink(selectedProduct)}
                    className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500/45 hover:text-cyan-700 cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-300 dark:hover:border-cyan-400/40 dark:hover:text-cyan-300"
                  >
                    {copiedProductLink ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {copiedProductLink ? tShop.shareProductCopied : tShop.shareProductLink}
                    </span>
                  </button>
                </div>
              </div>

              {/* Right Column: Segmented Order Form OR Customer Reviews */}
              <div className="p-5 sm:p-6 md:col-span-7">
                <div
                  role="tablist"
                  aria-label="Product actions"
                  className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-400/16 dark:bg-[#11162a]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={modalTab === 'order'}
                    onClick={() => setModalTab('order')}
                    className={`min-h-[34px] rounded-lg px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      modalTab === 'order'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    Order on Website
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="shop-modal-reviews-tab"
                    aria-selected={modalTab === 'reviews'}
                    onClick={() => setModalTab('reviews')}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      modalTab === 'reviews'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Customer Reviews ({selectedReviewSummary.totalCount})</span>
                  </button>
                </div>

                {modalTab === 'order' ? (
                  <div className="mt-4">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                      Direct Website Order
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      Submit your name, contact number, and delivery location—your order appears
                      immediately in ZenthioniX Admin Inbox.
                    </p>

                    {orderReceipt ? (
                      <div className="mt-6 rounded-xl border border-emerald-500/35 bg-emerald-50/70 p-5 text-xs dark:border-emerald-400/30 dark:bg-emerald-500/10">
                        <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-200">
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Order Received</span>
                        </div>
                        <p className="mt-2 text-slate-700 dark:text-slate-200">
                          Reference:{' '}
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                            {orderReceipt.referenceCode}
                          </span>
                        </p>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">
                          Item: {orderReceipt.productTitle}
                        </p>
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          {invoiceData && invoiceData.referenceCode === orderReceipt.referenceCode && (
                            <button
                              type="button"
                              data-testid="shop-order-view-invoice"
                              onClick={() => setInvoiceModalOpen(true)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer dark:bg-emerald-400 dark:text-[#070913]"
                            >
                              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{tCheckout.viewInvoice}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setOrderReceipt(null)}
                            className="inline-flex min-h-[36px] items-center rounded-lg border border-emerald-600/35 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 cursor-pointer dark:bg-[#0d1225] dark:text-emerald-200"
                          >
                            Place another order
                          </button>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleSubmitOrderInquiry} className="mt-4 space-y-3.5">
                        <div className="hidden" aria-hidden="true">
                          <label htmlFor="shop-hp">Company Website</label>
                          <input
                            id="shop-hp"
                            tabIndex={-1}
                            autoComplete="off"
                            value={honeypot}
                            onChange={(e) => setHoneypot(e.target.value)}
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="shop-order-name"
                            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Your Name
                          </label>
                          <input
                            id="shop-order-name"
                            type="text"
                            required
                            minLength={2}
                            maxLength={80}
                            value={orderName}
                            onChange={(e) => setOrderName(e.target.value)}
                            placeholder="e.g., Tanvir Ahmed"
                            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="shop-order-method"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                            >
                              Contact Method
                            </label>
                            <select
                              id="shop-order-method"
                              value={contactMethod}
                              onChange={(e) =>
                                setContactMethod(e.target.value as InquiryContactMethod)
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                            >
                              <option value="whatsapp">Phone / WhatsApp</option>
                              <option value="facebook">Facebook</option>
                              <option value="email">Email</option>
                            </select>
                          </div>
                          <div>
                            <label
                              htmlFor="shop-order-contact"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                            >
                              {contactMethod === 'whatsapp'
                                ? 'Phone / WhatsApp Number'
                                : contactMethod === 'email'
                                  ? 'Email Address'
                                  : 'Facebook Profile Link'}
                            </label>
                            <input
                              id="shop-order-contact"
                              type="text"
                              required
                              minLength={4}
                              maxLength={160}
                              value={contactValue}
                              onChange={(e) => setContactValue(e.target.value)}
                              placeholder={
                                contactMethod === 'whatsapp'
                                  ? '+8801XXXXXXXXX'
                                  : contactMethod === 'email'
                                    ? 'you@example.com'
                                    : 'https://facebook.com/...'
                              }
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="shop-order-location"
                            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Delivery Location / Address
                          </label>
                          <input
                            id="shop-order-location"
                            type="text"
                            required
                            minLength={4}
                            maxLength={240}
                            value={orderLocation}
                            onChange={(e) => setOrderLocation(e.target.value)}
                            placeholder="House, Road, Area, District (e.g., Uttara Sector 7, Dhaka)"
                            className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="shop-order-variant"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                            >
                              Size / Color / Quantity (optional)
                            </label>
                            <input
                              id="shop-order-variant"
                              type="text"
                              maxLength={80}
                              value={variantNote}
                              onChange={(e) => setVariantNote(e.target.value)}
                              placeholder="e.g., Size L · 1 pcs"
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="shop-order-message"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                            >
                              Additional Note (optional)
                            </label>
                            <input
                              id="shop-order-message"
                              type="text"
                              maxLength={300}
                              value={orderMessage}
                              onChange={(e) => setOrderMessage(e.target.value)}
                              placeholder="Delivery timing note…"
                              className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-cyan-500 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                            />
                          </div>
                        </div>

                        {/* Delivery Zone & Mobile Banking Payment Selector */}
                        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-400/16 dark:bg-[#090d1b]">
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setDeliveryZone('inside_dhaka')}
                              className={`rounded-md border px-2.5 py-1.5 text-left font-medium cursor-pointer ${
                                deliveryZone === 'inside_dhaka'
                                  ? 'border-cyan-600 bg-cyan-600/10 text-cyan-800 dark:border-cyan-400 dark:text-cyan-200'
                                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300'
                              }`}
                            >
                              {tCheckout.insideDhaka} · ৳{deliverySettings.dhakaFee}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeliveryZone('outside_dhaka')}
                              className={`rounded-md border px-2.5 py-1.5 text-left font-medium cursor-pointer ${
                                deliveryZone === 'outside_dhaka'
                                  ? 'border-cyan-600 bg-cyan-600/10 text-cyan-800 dark:border-cyan-400 dark:text-cyan-200'
                                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300'
                              }`}
                            >
                              {tCheckout.outsideDhaka} · ৳{deliverySettings.outsideDhakaFee}
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            {paymentSettings.codEnabled !== false && (
                              <button
                                type="button"
                                onClick={() => setPaymentMethod('cod')}
                                className={`rounded-md border px-2 py-1.5 font-medium cursor-pointer ${
                                  paymentMethod === 'cod'
                                    ? 'border-cyan-600 bg-cyan-600 text-white dark:border-cyan-400 dark:bg-cyan-400 dark:text-[#070913]'
                                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300'
                                }`}
                              >
                                {tCheckout.cod}
                              </button>
                            )}
                            {(['bkash', 'nagad', 'rocket'] as const).map((methodKey) => (
                              <button
                                key={methodKey}
                                type="button"
                                onClick={() => setPaymentMethod(methodKey)}
                                className={`rounded-md border px-2 py-1.5 font-medium cursor-pointer ${
                                  paymentMethod === methodKey
                                    ? 'border-cyan-600 bg-cyan-600 text-white dark:border-cyan-400 dark:bg-cyan-400 dark:text-[#070913]'
                                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300'
                                }`}
                              >
                                {tCheckout[methodKey]}
                              </button>
                            ))}
                          </div>

                          {paymentMethod !== 'cod' && (
                            <div className="space-y-2 rounded-md border border-cyan-500/30 bg-white p-2.5 dark:border-cyan-400/25 dark:bg-[#11162a]">
                              <p className="font-mono text-[11px] font-bold text-cyan-700 dark:text-cyan-300">
                                {tCheckout[paymentMethod]}: {activeMerchantNumber || 'Contact on WhatsApp'}
                              </p>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <input
                                  type="tel"
                                  value={paymentSenderNumber}
                                  onChange={(e) => setPaymentSenderNumber(e.target.value)}
                                  placeholder={tCheckout.senderLabel}
                                  className="min-h-[34px] w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 dark:border-slate-400/20 dark:bg-[#090d1b] dark:text-slate-100"
                                />
                                <input
                                  type="text"
                                  value={paymentTrxId}
                                  onChange={(e) => setPaymentTrxId(e.target.value)}
                                  placeholder={tCheckout.trxLabel}
                                  className="min-h-[34px] w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 dark:border-slate-400/20 dark:bg-[#090d1b] dark:text-slate-100"
                                />
                              </div>
                            </div>
                          )}

                          {singleOrderSubtotal !== null && (
                            <div className="flex items-center justify-between pt-1 text-[11px] text-slate-600 dark:text-slate-300">
                              <span>
                                Delivery: {singleOrderDelivery.isFree ? 'Free' : `৳${singleOrderDelivery.fee}`}
                              </span>
                              <span className="font-mono font-bold text-cyan-700 dark:text-cyan-300">
                                Total: ৳{(singleOrderSubtotal + singleOrderDelivery.fee).toLocaleString('en-US')}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Promo Code in Direct Order */}
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-400/16 dark:bg-[#090d1b]">
                          {appliedCoupon ? (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                                {appliedCoupon.code} ({appliedCoupon.label})
                                {singleOrderCouponCalc?.valid && selectedParsedPrice
                                  ? ` → ${formatCurrencyAmount(selectedParsedPrice.currency, singleOrderCouponCalc.finalTotal)}`
                                  : ''}
                              </span>
                              <button
                                type="button"
                                onClick={handleClearCoupon}
                                className="text-[11px] font-medium text-slate-500 hover:text-orange-700 cursor-pointer dark:text-slate-400"
                              >
                                {tShop.removePromo}
                              </button>
                            </div>
                          ) : (
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={couponCodeInput}
                                onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                                placeholder={tShop.promoCodePlaceholder}
                                aria-label="Direct order promo code"
                                className="min-h-[34px] flex-1 rounded-md border border-slate-200 bg-white px-2.5 font-mono text-xs uppercase text-slate-900 placeholder:normal-case placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                              />
                              <button
                                type="button"
                                disabled={couponValidating}
                                onClick={() =>
                                  void handleApplyCoupon(selectedParsedPrice?.amount ?? undefined)
                                }
                                className="min-h-[34px] shrink-0 rounded-md border border-cyan-600/35 bg-cyan-50 px-3 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-50 cursor-pointer dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200"
                              >
                                {couponValidating ? '…' : tShop.applyPromo}
                              </button>
                            </div>
                          )}
                          {couponError && (
                            <p className="mt-1.5 text-[11px] text-orange-700 dark:text-orange-300">
                              {couponError}
                            </p>
                          )}
                        </div>

                        {orderError && (
                          <p
                            role="alert"
                            className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/12 dark:text-orange-200"
                          >
                            {orderError}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={submittingOrder}
                          className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                        >
                          {submittingOrder ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{submittingOrder ? 'Sending Order…' : 'Place Order on Website'}</span>
                        </button>
                      </form>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-400/12">
                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                          Customer Reviews &amp; Ratings
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {selectedReviewSummary.totalCount > 0 &&
                          selectedReviewSummary.averageRating !== null
                            ? `Rated ${selectedReviewSummary.averageRating.toFixed(1)} out of 5 across ${selectedReviewSummary.totalCount} approved ${selectedReviewSummary.totalCount === 1 ? 'review' : 'reviews'}`
                            : 'Only admin-approved customer reviews appear publicly.'}
                        </p>
                      </div>
                    </div>

                    {/* Rating Summary & 5★–1★ Distribution Breakdown */}
                    {selectedReviewSummary.totalCount > 0 && (
                      <div
                        data-testid="shop-review-breakdown"
                        className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12 dark:border-slate-400/14 dark:bg-[#090d1b]"
                      >
                        <div className="flex flex-col justify-center sm:col-span-4 sm:border-r sm:border-slate-200 sm:pr-4 dark:sm:border-slate-400/12">
                          <span className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
                            {selectedRatingBreakdown.averageRating !== null
                              ? selectedRatingBreakdown.averageRating.toFixed(1)
                              : '—'}
                          </span>
                          <div className="mt-1.5">
                            <StarRatingStrip
                              rating={selectedRatingBreakdown.averageRating ?? 0}
                              sizeClass="h-4 w-4"
                            />
                          </div>
                          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {selectedRatingBreakdown.ratedCount} star{' '}
                            {selectedRatingBreakdown.ratedCount === 1 ? 'rating' : 'ratings'}
                          </p>
                        </div>

                        <div className="space-y-1.5 sm:col-span-8">
                          {selectedRatingBreakdown.breakdown.map((row) => {
                            const isFiltered = reviewStarFilter === row.stars;
                            return (
                              <button
                                key={row.stars}
                                type="button"
                                disabled={row.count === 0 && !isFiltered}
                                onClick={() =>
                                  setReviewStarFilter((prev) =>
                                    prev === row.stars ? 'all' : row.stars,
                                  )
                                }
                                aria-pressed={isFiltered}
                                className={`flex w-full items-center gap-2.5 rounded-md px-1.5 py-0.5 text-[11px] transition-colors disabled:cursor-default disabled:opacity-60 cursor-pointer ${
                                  isFiltered
                                    ? 'bg-amber-50 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200'
                                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                                }`}
                              >
                                <span className="w-7 shrink-0 text-left font-mono font-semibold tabular-nums">
                                  {row.stars}★
                                </span>
                                <progress
                                  className="zx-rating-bar flex-1"
                                  value={row.percentage}
                                  max={100}
                                  aria-label={`${row.stars} star reviews: ${row.count}`}
                                />
                                <span className="w-7 shrink-0 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                  {row.count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Filter & Sort Controls */}
                    {selectedProductReviews.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setReviewStarFilter('all')}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                              reviewStarFilter === 'all'
                                ? 'bg-slate-900 text-white dark:bg-cyan-400 dark:text-[#070913]'
                                : 'border border-slate-200 bg-white text-slate-600 hover:text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-300'
                            }`}
                          >
                            All ({selectedProductReviews.length})
                          </button>
                          {reviewStarFilter !== 'all' && (
                            <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300">
                              Showing {reviewStarFilter}★ only
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <label htmlFor="shop-review-sort" className="text-[11px] text-slate-500">
                            Sort:
                          </label>
                          <select
                            id="shop-review-sort"
                            value={reviewSort}
                            onChange={(e) =>
                              setReviewSort(e.target.value as 'newest' | 'highest' | 'lowest')
                            }
                            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-200"
                          >
                            <option value="newest">Newest</option>
                            <option value="highest">Highest Rated</option>
                            <option value="lowest">Lowest Rated</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {/* Approved Reviews List */}
                    {reviewsLoading && selectedProductReviews.length === 0 ? (
                      <div className="flex items-center py-4 text-xs text-slate-500">
                        <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                        <span>Loading reviews…</span>
                      </div>
                    ) : selectedProductReviews.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500 dark:border-slate-400/18 dark:text-slate-400">
                        No approved customer reviews yet. Be the first to leave a review below.
                      </p>
                    ) : filteredModalReviews.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 px-4 py-4 text-center text-xs text-slate-500 dark:border-slate-400/18 dark:text-slate-400">
                        <p>No reviews match the {reviewStarFilter}★ filter.</p>
                        <button
                          type="button"
                          onClick={() => setReviewStarFilter('all')}
                          className="mt-2 font-medium text-cyan-700 hover:underline cursor-pointer dark:text-cyan-300"
                        >
                          Show all reviews
                        </button>
                      </div>
                    ) : (
                      <div className="max-h-52 space-y-2.5 overflow-y-auto pr-1">
                        {filteredModalReviews.map((rev) => (
                          <div
                            key={rev.id}
                            className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-400/14 dark:bg-[#090d1b]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {rev.authorName}
                              </span>
                              <span className="font-mono text-[11px] tabular-nums text-slate-400">
                                {formatReviewDate(rev.createdAt)}
                              </span>
                            </div>
                            {typeof rev.rating === 'number' && (
                              <div className="mt-1 flex items-center gap-1.5">
                                <StarRatingStrip rating={rev.rating} sizeClass="h-3 w-3" />
                                <span className="font-mono text-[11px] tabular-nums text-amber-700 dark:text-amber-300">
                                  {rev.rating}/5
                                </span>
                              </div>
                            )}
                            <p className="mt-1.5 whitespace-pre-line leading-relaxed text-slate-600 dark:text-slate-300">
                              {rev.comment}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Submit Customer Review Form */}
                    {reviewSubmittedRef ? (
                      <div className="rounded-xl border border-emerald-500/35 bg-emerald-50/70 p-4 text-xs dark:border-emerald-400/30 dark:bg-emerald-500/10">
                        <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-200">
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Review Submitted ({reviewSubmittedRef})</span>
                        </div>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">
                          Thank you! Your review has been sent to our Admin Inbox and will appear on
                          this product once approved.
                        </p>
                        <button
                          type="button"
                          onClick={() => setReviewSubmittedRef(null)}
                          className="mt-3 rounded-lg border border-emerald-600/35 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 cursor-pointer dark:bg-[#0d1225] dark:text-emerald-200"
                        >
                          Write another review
                        </button>
                      </div>
                    ) : (
                      <form
                        onSubmit={handleSubmitProductReview}
                        data-testid="shop-review-form"
                        className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-400/12"
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Write a Customer Review
                        </p>
                        <div className="hidden" aria-hidden="true">
                          <label htmlFor="shop-review-hp">Company Website</label>
                          <input
                            id="shop-review-hp"
                            tabIndex={-1}
                            autoComplete="off"
                            value={reviewHoneypot}
                            onChange={(e) => setReviewHoneypot(e.target.value)}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            Rating:
                          </span>
                          <div
                            className="flex items-center gap-1"
                            role="group"
                            aria-label="Star rating"
                            onMouseLeave={() => setHoverRating(null)}
                          >
                            {[1, 2, 3, 4, 5].map((star) => {
                              const activeValue = hoverRating ?? reviewRating;
                              const isActive = star <= activeValue;
                              return (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() => setReviewRating(star)}
                                  onMouseEnter={() => setHoverRating(star)}
                                  aria-label={`Rate ${star} ${star === 1 ? 'star' : 'stars'} — ${STAR_RATING_LABELS[star]}`}
                                  aria-pressed={reviewRating === star}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md transition-transform duration-150 hover:scale-110 hover:bg-slate-100 cursor-pointer motion-reduce:hover:scale-100 dark:hover:bg-slate-800"
                                >
                                  <Star
                                    className={`h-4 w-4 transition-colors ${
                                      isActive
                                        ? 'fill-amber-400 text-amber-400 dark:fill-amber-300 dark:text-amber-300'
                                        : 'text-slate-300 dark:text-slate-600'
                                    }`}
                                  />
                                </button>
                              );
                            })}
                          </div>
                          <span className="font-mono text-[11px] font-medium text-amber-700 dark:text-amber-300">
                            {(hoverRating ?? reviewRating)}/5 · {STAR_RATING_LABELS[hoverRating ?? reviewRating]}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="shop-review-name"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                            >
                              Your Name
                            </label>
                            <input
                              id="shop-review-name"
                              type="text"
                              required
                              minLength={2}
                              maxLength={60}
                              value={reviewName}
                              onChange={(e) => setReviewName(e.target.value)}
                              placeholder="e.g., Nafis Rahman"
                              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="shop-review-email"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                            >
                              Email (optional, private)
                            </label>
                            <input
                              id="shop-review-email"
                              type="email"
                              maxLength={120}
                              value={reviewEmail}
                              onChange={(e) => setReviewEmail(e.target.value)}
                              placeholder="you@example.com"
                              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="shop-review-comment"
                            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                          >
                            Your Review
                          </label>
                          <textarea
                            id="shop-review-comment"
                            rows={2}
                            required
                            minLength={3}
                            maxLength={500}
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder="Share build quality, sizing, delivery speed…"
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-100"
                          />
                        </div>

                        {reviewError && (
                          <p
                            role="alert"
                            className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/12 dark:text-orange-200"
                          >
                            {reviewError}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={submittingReview}
                          className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913]"
                        >
                          {submittingReview ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{submittingReview ? 'Submitting…' : 'Submit Review'}</span>
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      <OrderInvoiceModal
        isOpen={invoiceModalOpen}
        invoice={invoiceData}
        language={language}
        onClose={() => setInvoiceModalOpen(false)}
      />
    </main>
  );
}
