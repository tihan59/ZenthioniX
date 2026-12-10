import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  Lock,
  Loader2,
  MessageSquare,
  Minus,
  Package,
  Plus,
  Search,
  Send,
  ShoppingBag,
  ShoppingCart,
  Star,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { SHOP_HERO_BANNER_URL } from '../data/shopCatalog';
import {
  fetchPublicShopReviews,
  submitShopOrderInquiry,
  submitShopProductReview,
} from '../lib/api';
import {
  fetchApprovedShopReviewsFromFirestore,
  submitInquiryToFirestore,
} from '../lib/firebase';
import type {
  AccentColor,
  InquiryContactMethod,
  PublicAppReview,
  ShopCartItem,
  ShopConfig,
  ShopProduct,
  SiteContactSettings,
} from '../types';
import { summarizeReviewRatings, toShopReviewTargetId } from '../utils/reviewHelpers';
import {
  SHOP_CART_STORAGE_KEY,
  addItemToShopCart,
  buildWhatsAppShopCartUrl,
  buildWhatsAppShopOrderUrl,
  computeShopCartTotals,
  filterShopProducts,
  removeShopCartItem,
  updateShopCartItemNote,
  updateShopCartQuantity,
} from '../utils/shopHelpers';

interface ShopViewProps {
  config: ShopConfig;
  products: ShopProduct[];
  loading: boolean;
  isAdmin: boolean;
  brandName: string;
  contactSettings: SiteContactSettings;
  onBackToStore: () => void;
  onOpenAdminShop: () => void;
  onNotify: (msg: string) => void;
}

const ACCENT_LINK_CLASS: Record<AccentColor, string> = {
  cyan: 'text-cyan-700 dark:text-cyan-300',
  violet: 'text-violet-700 dark:text-violet-300',
  orange: 'text-orange-700 dark:text-orange-300',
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

export function ShopView({
  config,
  products,
  loading,
  isAdmin,
  brandName,
  contactSettings,
  onBackToStore,
  onOpenAdminShop,
  onNotify,
}: ShopViewProps) {
  const [adminPreviewUnlocked, setAdminPreviewUnlocked] = useState(false);
  const [activeSectorId, setActiveSectorId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<ShopProduct | null>(null);
  const [modalTab, setModalTab] = useState<'order' | 'reviews'>('order');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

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
    if (activeSectorId === 'all') return;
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

  const cartTotals = useMemo(() => computeShopCartTotals(cart), [cart]);

  const reviewsByProductId = useMemo(() => {
    const map = new Map<string, PublicAppReview[]>();
    for (const review of shopReviews) {
      const list = map.get(review.appId) || [];
      list.push(review);
      map.set(review.appId, list);
    }
    return map;
  }, [shopReviews]);

  const visibleProducts = useMemo(
    () =>
      filterShopProducts(products, activeSectorId, searchQuery, {
        publishedOnly: !isAdmin,
      }),
    [products, activeSectorId, searchQuery, isAdmin],
  );

  const sectorCounts = useMemo(() => {
    const scoped = products.filter((p) => (isAdmin ? true : p.published));
    const counts: Record<string, number> = { all: scoped.length };
    for (const sector of config.sectors) {
      counts[sector.id] = scoped.filter((p) => p.sectorId === sector.id).length;
    }
    return counts;
  }, [products, config.sectors, isAdmin]);

  const handleAddToCart = (product: ShopProduct, note = '', openDrawer = false) => {
    setCart((prev) => addItemToShopCart(prev, product, 1, note));
    setCartReceipt(null);
    onNotify(`Added "${product.title}" to cart.`);
    if (openDrawer) {
      setCartOpen(true);
    }
  };

  const openOrderModal = (product: ShopProduct, initialTab: 'order' | 'reviews' = 'order') => {
    setSelectedProduct(product);
    setModalTab(initialTab);
    setOrderError(null);
    setOrderReceipt(null);
    setVariantNote('');
    setOrderMessage('');
    setReviewError(null);
    setReviewSubmittedRef(null);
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

    setSubmittingOrder(true);
    try {
      const res = await submitShopOrderInquiry({
        name: orderName,
        contactMethod,
        contactValue,
        location: orderLocation,
        productId: selectedProduct.id,
        productTitle: selectedProduct.title,
        sectorName: selectedProduct.sectorName,
        priceText: selectedProduct.priceText,
        variantNote,
        message: orderMessage,
        companyWebsite: honeypot,
      });

      if (res.inquiry) {
        await submitInquiryToFirestore({
          id: res.inquiry.id,
          referenceCode: res.inquiry.referenceCode,
          kind: 'shop_order',
          name: res.inquiry.name,
          contactMethod: res.inquiry.contactMethod,
          contactValue: res.inquiry.contactValue,
          serviceId: res.inquiry.serviceId,
          serviceTitle: res.inquiry.serviceTitle,
          targetScope: res.inquiry.targetScope,
          urgency: 'standard',
          message: res.inquiry.message,
        }).catch(() => undefined);
      }

      setOrderReceipt({
        referenceCode: res.referenceCode,
        productTitle: selectedProduct.title,
      });
      setOrderName('');
      setContactValue('');
      setOrderLocation('');
      setVariantNote('');
      setOrderMessage('');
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

    setCartSubmitting(true);
    try {
      const res = await submitShopOrderInquiry({
        name: cartName,
        contactMethod: 'whatsapp',
        contactValue: cartPhone,
        location: cartLocation,
        items: cart,
        message: cartNote,
        companyWebsite: cartHoneypot,
      });

      if (res.inquiry) {
        await submitInquiryToFirestore({
          id: res.inquiry.id,
          referenceCode: res.inquiry.referenceCode,
          kind: 'shop_order',
          name: res.inquiry.name,
          contactMethod: res.inquiry.contactMethod,
          contactValue: res.inquiry.contactValue,
          serviceId: res.inquiry.serviceId,
          serviceTitle: res.inquiry.serviceTitle,
          targetScope: res.inquiry.targetScope,
          urgency: 'standard',
          message: res.inquiry.message,
        }).catch(() => undefined);
      }

      setCartReceipt({
        referenceCode: res.referenceCode,
        name: cartName.trim(),
        phone: cartPhone.trim(),
        location: cartLocation.trim(),
        totalItems: cartTotals.totalItems,
      });
      setCart([]);
      setCartName('');
      setCartPhone('');
      setCartLocation('');
      setCartNote('');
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

      if (res.inquiry) {
        await submitInquiryToFirestore({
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
        }).catch(() => undefined);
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
  const whatsappProductHref = selectedProduct
    ? buildWhatsAppShopOrderUrl(contactSettings.whatsappNumber, selectedProduct, variantNote)
    : null;
  const whatsappCartHref = buildWhatsAppShopCartUrl(contactSettings.whatsappNumber, cart, {
    name: cartName,
    phone: cartPhone,
    location: cartLocation,
    note: cartNote,
  });
  const facebookHref = getSafeWebUrl(contactSettings.facebookUrl);

  const selectedProductReviews = selectedProduct
    ? reviewsByProductId.get(toShopReviewTargetId(selectedProduct.id)) || []
    : [];
  const selectedReviewSummary = summarizeReviewRatings(selectedProductReviews);

  return (
    <main data-testid="shop-storefront" className="flex-1 bg-[#f8fafc] dark:bg-[#070913]">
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
                  Cart ({cartTotals.totalItems})
                  {cartTotals.subtotalLabel ? ` · ${cartTotals.subtotalLabel}` : ''}
                </span>
              </button>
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

          <div className="flex flex-wrap items-center gap-3">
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
                className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 sm:w-56 dark:border-slate-400/18 dark:bg-[#0d1225] dark:text-slate-100"
              />
            </div>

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
            {(searchQuery || activeSectorId !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveSectorId('all');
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
              const inCartItem = cart.find((c) => c.productId === product.id);

              return (
                <article
                  key={product.id}
                  data-testid={`shop-card-${product.id}`}
                  className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-400/14 dark:bg-[#0d1225] dark:hover:border-cyan-400/35 dark:hover:shadow-none"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-slate-200/80 bg-slate-100 dark:border-slate-400/12 dark:bg-[#11162a]">
                    <ProductImageFrame
                      src={product.imageUrl}
                      alt={product.title}
                      sectorName={product.sectorName}
                      className="transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                  </div>

                  <div className="flex flex-1 flex-col p-5">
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
                        {product.inStock ? 'In Stock' : 'Out of Stock'}
                      </span>
                      {pSummary.totalCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => openOrderModal(product, 'reviews')}
                            className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-amber-600 hover:underline cursor-pointer dark:text-amber-300"
                          >
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                            <span>
                              {pSummary.averageRating !== null
                                ? `${pSummary.averageRating.toFixed(1)} (${pSummary.totalCount})`
                                : `${pSummary.totalCount} reviews`}
                            </span>
                          </button>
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
                      {product.title}
                    </h3>

                    {product.specs && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {product.specs}
                      </p>
                    )}

                    <p className="mb-4 mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {product.description}
                    </p>

                    <div className="mt-auto border-t border-slate-100 pt-4 dark:border-slate-400/10">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                          {product.priceText}
                        </span>
                        <button
                          type="button"
                          onClick={() => openOrderModal(product, 'reviews')}
                          className="text-xs font-medium text-slate-500 hover:text-cyan-700 cursor-pointer dark:text-slate-400 dark:hover:text-cyan-300"
                        >
                          Reviews ({pSummary.totalCount})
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
                            {inCartItem ? `Add More (${inCartItem.quantity})` : 'Add to Cart'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openOrderModal(product, 'order')}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 whitespace-nowrap cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                        >
                          <span>Order Now</span>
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
                  <button
                    type="button"
                    onClick={() => {
                      setCartReceipt(null);
                      setCartOpen(false);
                    }}
                    className="mt-4 inline-flex min-h-[38px] items-center rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer dark:bg-emerald-400 dark:text-[#070913]"
                  >
                    Continue Shopping
                  </button>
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
                      <div key={item.productId} className="p-3.5">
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
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setCart((prev) => removeShopCartItem(prev, item.productId))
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
                                      updateShopCartQuantity(prev, item.productId, item.quantity - 1),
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
                                      updateShopCartQuantity(prev, item.productId, item.quantity + 1),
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
                                  updateShopCartItemNote(prev, item.productId, e.target.value),
                                )
                              }
                              placeholder="Optional size/color note (e.g., Size L)"
                              aria-label={`Variant note for ${item.title}`}
                              className="mt-2 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-cyan-500 dark:border-slate-400/16 dark:bg-[#090d1b] dark:text-slate-200"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Subtotal Summary */}
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs dark:border-slate-400/14 dark:bg-[#090d1b]">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      Estimated Total ({cartTotals.totalItems}{' '}
                      {cartTotals.totalItems === 1 ? 'item' : 'items'})
                    </span>
                    <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-50">
                      {cartTotals.subtotalLabel ?? 'Custom price per item'}
                    </span>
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
                    src={selectedProduct.imageUrl}
                    alt={selectedProduct.title}
                    sectorName={selectedProduct.sectorName}
                  />
                </div>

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
                    {selectedProduct.inStock ? 'In Stock' : 'Out of Stock'}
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

                <p className="mt-2 font-mono text-lg font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
                  {selectedProduct.priceText}
                </p>

                {selectedProduct.specs && (
                  <p className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                    {selectedProduct.specs}
                  </p>
                )}

                <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {selectedProduct.description}
                </p>

                {/* Add to Cart + Instant WhatsApp / Facebook Quick Actions */}
                <div className="mt-5 space-y-2.5 border-t border-slate-200 pt-4 dark:border-slate-400/12">
                  <button
                    type="button"
                    disabled={!selectedProduct.inStock}
                    onClick={() => handleAddToCart(selectedProduct, variantNote, true)}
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
                        <button
                          type="button"
                          onClick={() => setOrderReceipt(null)}
                          className="mt-4 inline-flex min-h-[36px] items-center rounded-lg border border-emerald-600/35 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 cursor-pointer dark:bg-[#0d1225] dark:text-emerald-200"
                        >
                          Place another order
                        </button>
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
                    <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-400/12">
                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                          Customer Reviews
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {selectedReviewSummary.totalCount > 0 &&
                          selectedReviewSummary.averageRating !== null
                            ? `Rated ${selectedReviewSummary.averageRating.toFixed(1)} out of 5 across ${selectedReviewSummary.totalCount} review(s)`
                            : 'Share your feedback after ordering this item.'}
                        </p>
                      </div>
                    </div>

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
                    ) : (
                      <div className="max-h-52 space-y-2.5 overflow-y-auto pr-1">
                        {selectedProductReviews.map((rev) => (
                          <div
                            key={rev.id}
                            className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-400/14 dark:bg-[#090d1b]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {rev.authorName}
                              </span>
                              <span className="font-mono text-[11px] text-slate-400">
                                {formatReviewDate(rev.createdAt)}
                              </span>
                            </div>
                            {typeof rev.rating === 'number' && (
                              <div className="mt-1 flex items-center gap-0.5 text-amber-500">
                                {Array.from({ length: 5 }).map((_, i) => (
                                  <Star
                                    key={i}
                                    className={`h-3 w-3 ${
                                      i < rev.rating!
                                        ? 'fill-amber-400 text-amber-400'
                                        : 'text-slate-300 dark:text-slate-700'
                                    }`}
                                  />
                                ))}
                              </div>
                            )}
                            <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-slate-300">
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

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            Rating:
                          </span>
                          <div className="flex items-center gap-1" role="group" aria-label="Star rating">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setReviewRating(star)}
                                aria-label={`Rate ${star} stars`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
                              >
                                <Star
                                  className={`h-4 w-4 ${
                                    star <= reviewRating
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-slate-300 dark:text-slate-600'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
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
    </main>
  );
}
