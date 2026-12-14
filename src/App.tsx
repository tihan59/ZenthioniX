import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, History, Loader2, Mail, Scale, ShieldCheck, Sparkles, X } from 'lucide-react';
import {
  DEFAULT_CONTACT_SETTINGS,
  DEFAULT_STAGE_3D_SETTINGS,
  type AppRelease,
  type CustomerUser,
  type CyberService,
  type PublicAppReview,
  type SafetyGuide,
  type SemanticMatch,
  type ShopConfig,
  type ShopProduct,
  type SiteContactSettings,
  type SiteContentSettings,
  type SiteLanguage,
  type Stage3DSettings,
  type WishlistStorage,
} from './types';
import { CYBER_SERVICES } from './data/cyberServices';
import { STARTER_SAFETY_GUIDES } from './data/safetyGuides';
import { STARTER_SHOP_PRODUCTS } from './data/shopCatalog';
import { DEFAULT_SITE_CONTENT } from './data/defaultSiteContent';
import {
  fetchAdminShop,
  fetchAllPublicTestimonials,
  fetchPublicApps,
  fetchPublicGuides,
  fetchPublicServices,
  fetchPublicShop,
  fetchSiteContent,
  fetchSiteSettings,
  fetchStage3DSettings,
  getApkDownloadUrl,
  getVersionApkDownloadUrl,
  runSemanticSearch,
  trackAppDownload,
  updateStage3DSettings,
} from './lib/api';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  fetchAllApprovedReviewsFromFirestore,
  fetchAllShopProductsFromFirestore,
  fetchContactSettingsFromFirestore,
  fetchGuidesFromFirestore,
  fetchPublishedAppsFromFirestore,
  fetchServicesFromFirestore,
  fetchShopConfigFromFirestore,
  fetchShopProductsFromFirestore,
  fetchSiteContentFromFirestore,
  fetchStage3DSettingsFromFirestore,
  fetchUserWishlistFromFirestore,
  getFirebaseIdToken,
  isFirebaseAdminUser,
  isVerifiedFirebaseUser,
  saveStage3DSettingsToFirestore,
  saveUserWishlistToFirestore,
  subscribeToFirebaseAuth,
} from './lib/firebase';
import { filterAppsLocal, formatDownloads, formatFileSize, isSafeHttpsUrl } from './utils/apkHelpers';
import { getUiText, readStoredLanguage, saveStoredLanguage } from './utils/i18n';
import { cloneDefaultShopConfig } from './utils/shopHelpers';
import {
  applyThemeToDocument,
  getSystemPrefersDark,
  nextThemePreference,
  readStoredThemePreference,
  resolveTheme,
  writeStoredThemePreference,
  type ThemePreference,
} from './utils/theme';
import {
  readWishlist,
  toggleWishlistApp,
  toggleWishlistProduct,
  writeWishlist,
} from './utils/wishlistHelpers';
import { usePWAInstall } from './hooks/usePWAInstall';
import { AnnouncementBar } from './components/AnnouncementBar';
import { BrandMark, Header, type HeaderNotificationItem } from './components/Header';
import { OfflineIndicator } from './components/OfflineIndicator';
import { HeroShowcase3D } from './components/HeroShowcase3D';
import { SmartSearchBar, type SearchMode, type SortOption } from './components/SmartSearchBar';
import { AppCard } from './components/AppCard';
import { AppCompareModal } from './components/AppCompareModal';
import { AppDetailModal } from './components/AppDetailModal';
import { AppRequestModal } from './components/AppRequestModal';
import { CustomerAccountModal } from './components/CustomerAccountModal';
import { InstallGuideModal } from './components/InstallGuideModal';
import { OrderTrackingModal } from './components/OrderTrackingModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SecurityToolsSection } from './components/SecurityToolsSection';
import { CyberServicesSection } from './components/CyberServicesSection';
import { TestimonialsSection } from './components/TestimonialsSection';
import { SafetyGuidesSection } from './components/SafetyGuidesSection';
import { ShopView } from './components/ShopView';
import { FaqSection } from './components/FaqSection';
import { LegalModal } from './components/LegalModal';
import { AboutSection } from './components/AboutSection';
import { VersionHistoryModal } from './components/VersionHistoryModal';
import type { TimelineVersionItem } from './utils/versionHistoryHelpers';

const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((mod) => ({ default: mod.AdminPanel })),
);

function getRouteFromPath(pathname: string): 'store' | 'shop' | 'admin' {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'admin';
  if (pathname === '/shop' || pathname.startsWith('/shop/')) return 'shop';
  return 'store';
}

function getSafeExternalUrl(raw: string): string | null {
  if (!raw.trim()) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

function getWhatsAppHref(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return `https://wa.me/${digits}`;
}

function FacebookIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M22 12.06C22 6.504 17.523 2 12 2S2 6.504 2 12.06C2 17.082 5.657 21.245 10.438 22v-7.03H7.898v-2.91h2.54V9.845c0-2.522 1.492-3.915 3.777-3.915 1.094 0 2.238.196 2.238.196v2.476h-1.26c-1.243 0-1.63.776-1.63 1.572v1.886h2.773l-.443 2.91h-2.33V22C18.343 21.245 22 17.082 22 12.06Z" />
    </svg>
  );
}

function WhatsAppIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12.031 2C6.504 2 2.01 6.494 2.01 12.021c0 1.766.462 3.49 1.339 5.008L2 22l5.1-1.337a9.98 9.98 0 0 0 4.931 1.304h.004c5.526 0 10.02-4.494 10.02-10.021A9.96 9.96 0 0 0 19.12 4.86 9.95 9.95 0 0 0 12.031 2Zm5.847 14.234c-.247.694-1.434 1.326-1.989 1.41-.508.076-1.151.109-1.857-.116-.428-.136-.979-.318-1.682-.622-2.959-1.278-4.892-4.26-5.04-4.458-.148-.198-1.202-1.6-1.202-3.053 0-1.452.761-2.167 1.031-2.462.27-.296.59-.37.787-.37.197 0 .394.002.566.01.181.009.425-.069.665.507.246.593.837 2.045.911 2.193.074.148.123.321.025.519-.099.197-.148.321-.296.493-.148.173-.311.386-.444.519-.148.148-.302.309-.13.605.173.296.768 1.268 1.65 2.054 1.133 1.01 2.089 1.324 2.385 1.472.296.148.469.123.642-.074.172-.198.74-.864.938-1.16.197-.296.394-.247.665-.148.271.099 1.725.814 2.021.962.296.148.493.222.567.345.074.124.074.716-.173 1.41Z" />
    </svg>
  );
}

export default function App() {
  const [initialAppId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('app');
    } catch {
      return null;
    }
  });
  const [initialProductId, setInitialProductId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('product');
    } catch {
      return null;
    }
  });
  const [route, setRoute] = useState<'store' | 'shop' | 'admin'>(() => {
    const base = getRouteFromPath(window.location.pathname);
    if (base !== 'store') return base;
    try {
      if (new URLSearchParams(window.location.search).get('product')) return 'shop';
    } catch {
      /* ignore */
    }
    return base;
  });
  const [requestedAdminTab, setRequestedAdminTab] = useState<'shop' | null>(null);
  const [apps, setApps] = useState<AppRelease[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Selected app displayed inside the interactive Three.js phone
  const [selected3DAppId, setSelected3DAppId] = useState<string>('');

  // Modals & collapsible inline guide
  const [detailApp, setDetailApp] = useState<AppRelease | null>(null);
  const [versionHistoryApp, setVersionHistoryApp] = useState<AppRelease | null>(null);
  const [compareAppIds, setCompareAppIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const consumedInitialAppRef = useRef(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [inlineGuideOpen, setInlineGuideOpen] = useState(false);
  const [appRequestOpen, setAppRequestOpen] = useState(false);
  const [trackOrderOpen, setTrackOrderOpen] = useState(false);
  const [trackOrderInitialRef, setTrackOrderInitialRef] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);

  // Language, Wishlist, Customer Account & PWA state
  const [language, setLanguage] = useState<SiteLanguage>(() => readStoredLanguage());
  const [wishlist, setWishlist] = useState<WishlistStorage>(() => readWishlist());
  const [customerUser, setCustomerUser] = useState<CustomerUser | null>(null);
  const [publicTestimonials, setPublicTestimonials] = useState<PublicAppReview[]>([]);
  const pwa = usePWAInstall();
  const ui = getUiText(language);

  // Search & filter state
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchMode, setSearchMode] = useState<SearchMode>('keyword');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [imageFile, setImageFile] = useState<File | null>(null);

  // Smart Search (gemini-embedding-2) state
  const [semanticMatches, setSemanticMatches] = useState<SemanticMatch[] | null>(null);
  const [semanticModeResult, setSemanticModeResult] = useState<
    'text' | 'image' | 'multimodal' | null
  >(null);
  const [semanticLoading, setSemanticLoading] = useState(false);
  const [semanticError, setSemanticError] = useState<string | null>(null);

  // Footer contact & social settings loaded from server
  const [contactSettings, setContactSettings] = useState<SiteContactSettings>(
    DEFAULT_CONTACT_SETTINGS,
  );

  // Cybersecurity services, Safety Guides & A-Z site content loaded from server / Firestore
  const [services, setServices] = useState<CyberService[]>(CYBER_SERVICES);
  const [guides, setGuides] = useState<SafetyGuide[]>(STARTER_SAFETY_GUIDES);
  const [shopConfig, setShopConfig] = useState<ShopConfig>(() => cloneDefaultShopConfig());
  const [shopProducts, setShopProducts] = useState<ShopProduct[]>(STARTER_SHOP_PRODUCTS);
  const [shopLoading, setShopLoading] = useState(true);
  const [initialGuideId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('guide');
    } catch {
      return null;
    }
  });
  const [siteContent, setSiteContent] = useState<SiteContentSettings>(DEFAULT_SITE_CONTENT);

  // Admin-configured 3D hero stage defaults loaded from server
  const [stageSettings, setStageSettings] = useState<Stage3DSettings>(DEFAULT_STAGE_3D_SETTINGS);
  const [legalTab, setLegalTab] = useState<'privacy' | 'security' | null>(null);

  // Memory-only admin session (never persisted to localStorage / sessionStorage)
  const [adminSession, setAdminSession] = useState<{
    token: string;
    username: string;
    provider?: 'server' | 'firebase';
  } | null>(null);
  const [cloudConnected, setCloudConnected] = useState(false);
  const isAdmin = Boolean(adminSession?.token);

  // Light / Dark theme state (follows device/mobile system preference automatically by default)
  const [themePreference, setThemePreference] = useState<ThemePreference>(() =>
    readStoredThemePreference(),
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => getSystemPrefersDark());
  const resolvedTheme = resolveTheme(themePreference, systemPrefersDark);

  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };
    setSystemPrefersDark(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const handleToggleTheme = useCallback(() => {
    const next = nextThemePreference(resolvedTheme, systemPrefersDark);
    setThemePreference(next);
    writeStoredThemePreference(next);
  }, [resolvedTheme, systemPrefersDark]);

  // Quiet single-line notification toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number>(0);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === 'bn' ? 'bn' : 'en';
  }, [language]);

  const handleToggleLanguage = useCallback(() => {
    setLanguage((prev) => {
      const next: SiteLanguage = prev === 'en' ? 'bn' : 'en';
      saveStoredLanguage(next);
      return next;
    });
  }, []);

  const handleToggleSaveApp = useCallback(
    (app: AppRelease) => {
      const wasSaved = wishlist.appIds.includes(app.id);
      const next = toggleWishlistApp(wishlist, app.id);
      setWishlist(next);
      showToast(
        wasSaved ? `Removed "${app.name}" from saved items.` : `Saved "${app.name}" to bookmarks.`,
      );
      if (customerUser?.uid) {
        void saveUserWishlistToFirestore(next).catch(() => undefined);
      }
    },
    [customerUser?.uid, showToast, wishlist],
  );

  const handleToggleCompareApp = useCallback(
    (app: AppRelease) => {
      setCompareAppIds((prev) => {
        if (prev.includes(app.id)) {
          return prev.filter((id) => id !== app.id);
        }
        if (prev.length >= 3) {
          showToast(ui.catalog.compareLimitNotice);
          return prev;
        }
        return [...prev, app.id];
      });
    },
    [showToast, ui.catalog.compareLimitNotice],
  );

  useEffect(() => {
    if (!initialAppId || consumedInitialAppRef.current || apps.length === 0) return;
    const target = apps.find(
      (a) => a.id === initialAppId || a.slug === initialAppId,
    );
    if (target) {
      consumedInitialAppRef.current = true;
      setDetailApp(target);
    }
  }, [apps, initialAppId]);

  const compareApps = useMemo(
    () =>
      compareAppIds
        .map((id) => apps.find((a) => a.id === id))
        .filter((a): a is AppRelease => Boolean(a)),
    [apps, compareAppIds],
  );

  const handleToggleSaveProduct = useCallback(
    (product: ShopProduct) => {
      const wasSaved = wishlist.productIds.includes(product.id);
      const next = toggleWishlistProduct(wishlist, product.id);
      setWishlist(next);
      showToast(
        wasSaved
          ? `Removed "${product.title}" from saved gear.`
          : `Saved "${product.title}" to bookmarks.`,
      );
      if (customerUser?.uid) {
        void saveUserWishlistToFirestore(next).catch(() => undefined);
      }
    },
    [customerUser?.uid, showToast, wishlist],
  );

  const handleRemoveSavedAppById = useCallback(
    (appId: string) => {
      const next = toggleWishlistApp(wishlist, appId);
      setWishlist(next);
      if (customerUser?.uid) {
        void saveUserWishlistToFirestore(next).catch(() => undefined);
      }
    },
    [customerUser?.uid, wishlist],
  );

  const handleRemoveSavedProductById = useCallback(
    (productId: string) => {
      const next = toggleWishlistProduct(wishlist, productId);
      setWishlist(next);
      if (customerUser?.uid) {
        void saveUserWishlistToFirestore(next).catch(() => undefined);
      }
    },
    [customerUser?.uid, wishlist],
  );

  // Subscribe to Firebase Auth (both verified Customer Google Sign-In & Admin Console)
  useEffect(() => {
    return subscribeToFirebaseAuth((user) => {
      if (isVerifiedFirebaseUser(user) && user) {
        setCustomerUser({
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || 'ZenthioniX Member',
          photoURL: user.photoURL || undefined,
        });
        void fetchUserWishlistFromFirestore(user.uid)
          .then((remote) => {
            const local = readWishlist();
            const merged: WishlistStorage = {
              appIds: Array.from(
                new Set([...local.appIds, ...(remote?.appIds ?? [])]),
              ).slice(0, 100),
              productIds: Array.from(
                new Set([...local.productIds, ...(remote?.productIds ?? [])]),
              ).slice(0, 100),
            };
            writeWishlist(merged);
            setWishlist(merged);
            const remoteDiffers =
              !remote ||
              merged.appIds.length !== remote.appIds.length ||
              merged.productIds.length !== remote.productIds.length;
            if (remoteDiffers) {
              void saveUserWishlistToFirestore(merged).catch(() => undefined);
            }
          })
          .catch(() => undefined);
      } else {
        setCustomerUser(null);
      }

      if (isFirebaseAdminUser(user)) {
        setCloudConnected(true);
        void getFirebaseIdToken().then((idToken) => {
          if (!idToken) return;
          setAdminSession({
            token: idToken,
            username: user?.email || ADMIN_BOOTSTRAP_EMAIL,
            provider: 'firebase',
          });
        });
      } else {
        setCloudConnected(false);
        setAdminSession((prev) => (prev?.provider === 'firebase' ? null : prev));
      }
    });
  }, []);

  // Load published catalog from Express API + Cloud Firestore (cloud wins over wiped server disk)
  const loadPublicCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [serverRes, cloudRes] = await Promise.allSettled([
        fetchPublicApps(),
        fetchPublishedAppsFromFirestore(),
      ]);

      const serverApps = serverRes.status === 'fulfilled' ? serverRes.value : [];
      const cloudApps = cloudRes.status === 'fulfilled' ? cloudRes.value : [];

      if (serverRes.status === 'rejected' && cloudRes.status === 'rejected') {
        throw new Error('Unable to refresh catalog.');
      }

      const byId = new Map<string, AppRelease>();
      for (const app of serverApps) {
        byId.set(app.id, app);
      }
      for (const cloudApp of cloudApps) {
        const existing = byId.get(cloudApp.id);
        byId.set(cloudApp.id, {
          ...cloudApp,
          downloads: Math.max(cloudApp.downloads || 0, existing?.downloads || 0),
        });
      }

      const merged = Array.from(byId.values());
      setApps(merged);
      setSelected3DAppId((prev) =>
        merged.some((a) => a.id === prev) ? prev : merged[0]?.id || '',
      );
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to refresh catalog.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const loadPublicTestimonials = useCallback(async () => {
    const [srv, fs] = await Promise.allSettled([
      fetchAllPublicTestimonials(),
      fetchAllApprovedReviewsFromFirestore(),
    ]);
    const byId = new Map<string, PublicAppReview>();
    if (srv.status === 'fulfilled') {
      for (const r of srv.value) byId.set(r.id, r);
    }
    if (fs.status === 'fulfilled') {
      for (const r of fs.value) byId.set(r.id, r);
    }
    setPublicTestimonials(
      Array.from(byId.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  }, []);

  useEffect(() => {
    void loadPublicCatalog();

    void Promise.allSettled([fetchSiteSettings(), fetchContactSettingsFromFirestore()]).then(
      ([srv, fs]) => {
        if (fs.status === 'fulfilled' && fs.value) {
          setContactSettings(fs.value);
        } else if (srv.status === 'fulfilled') {
          setContactSettings(srv.value);
        }
      },
    );

    void Promise.allSettled([fetchPublicServices(), fetchServicesFromFirestore()]).then(
      ([srv, fs]) => {
        if (fs.status === 'fulfilled' && fs.value.initialized) {
          setServices(fs.value.services);
        } else if (srv.status === 'fulfilled') {
          setServices(srv.value);
        }
      },
    );

    void Promise.allSettled([fetchPublicGuides(), fetchGuidesFromFirestore()]).then(
      ([srv, fs]) => {
        if (fs.status === 'fulfilled' && fs.value.initialized) {
          setGuides(fs.value.guides);
        } else if (srv.status === 'fulfilled') {
          setGuides(srv.value);
        }
      },
    );

    let shopCloudConfigApplied = false;
    let shopCloudProductsApplied = false;

    void fetchPublicShop()
      .then((srv) => {
        if (!shopCloudConfigApplied) {
          setShopConfig(srv.config);
        }
        if (!shopCloudProductsApplied && !srv.config.isLocked) {
          setShopProducts(srv.products);
        }
        setShopLoading(false);
      })
      .catch(() => {
        // Firestore or defaults will handle state
      });

    void Promise.allSettled([
      fetchShopConfigFromFirestore(),
      fetchShopProductsFromFirestore(),
    ]).then(([fsCfg, fsProds]) => {
      if (fsCfg.status === 'fulfilled' && fsCfg.value) {
        shopCloudConfigApplied = true;
        setShopConfig(fsCfg.value);
        if (fsCfg.value.isLocked) {
          shopCloudProductsApplied = true;
          setShopProducts([]);
        }
      }
      if (fsProds.status === 'fulfilled' && fsProds.value.initialized) {
        shopCloudProductsApplied = true;
        if (!(fsCfg.status === 'fulfilled' && fsCfg.value?.isLocked)) {
          setShopProducts(fsProds.value.products);
        }
      }
      setShopLoading(false);
    });

    void Promise.allSettled([fetchSiteContent(), fetchSiteContentFromFirestore()]).then(
      ([srv, fs]) => {
        if (fs.status === 'fulfilled' && fs.value) {
          setSiteContent(fs.value);
        } else if (srv.status === 'fulfilled') {
          setSiteContent(srv.value);
        }
      },
    );

    void Promise.allSettled([fetchStage3DSettings(), fetchStage3DSettingsFromFirestore()]).then(
      ([srv, fs]) => {
        const chosen =
          fs.status === 'fulfilled' && fs.value
            ? fs.value
            : srv.status === 'fulfilled'
              ? srv.value
              : null;
        if (chosen) {
          setStageSettings(chosen);
          if (chosen.appId) {
            setSelected3DAppId(chosen.appId);
          }
        }
      },
    );

    void loadPublicTestimonials();
  }, [loadPublicCatalog, loadPublicTestimonials]);

  // Refresh full Shop inventory (including drafts/locked catalog) whenever admin signs in
  useEffect(() => {
    if (!adminSession?.token) return;
    let cancelled = false;
    void Promise.allSettled([
      fetchAdminShop(adminSession.token),
      cloudConnected ? fetchShopConfigFromFirestore() : Promise.resolve(null),
      cloudConnected
        ? fetchAllShopProductsFromFirestore()
        : Promise.resolve({ initialized: false, products: [] as ShopProduct[] }),
    ]).then(([srv, fsCfg, fsProds]) => {
      if (cancelled) return;
      if (fsCfg.status === 'fulfilled' && fsCfg.value) {
        setShopConfig(fsCfg.value);
      } else if (srv.status === 'fulfilled') {
        setShopConfig(srv.value.config);
      }
      if (fsProds.status === 'fulfilled' && fsProds.value.initialized) {
        setShopProducts(fsProds.value.products);
      } else if (srv.status === 'fulfilled') {
        setShopProducts(srv.value.products);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [adminSession?.token, cloudConnected]);

  // Keep browser tab title synchronized with live brand settings
  useEffect(() => {
    const brand = siteContent.brand.name || DEFAULT_SITE_CONTENT.brand.name;
    const suffix = siteContent.brand.pageTitleSuffix || DEFAULT_SITE_CONTENT.brand.pageTitleSuffix;
    document.title =
      route === 'admin'
        ? `Admin Console — ${brand}`
        : route === 'shop'
          ? `Shop — ${brand}`
          : `${brand} — ${suffix}`;
  }, [route, siteContent.brand.name, siteContent.brand.pageTitleSuffix]);

  // Browser back/forward SPA navigation
  useEffect(() => {
    const onPopState = () => {
      setRoute(getRouteFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((target: 'store' | 'shop' | 'admin') => {
    const targetPath = target === 'admin' ? '/admin' : target === 'shop' ? '/shop' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const jumpToSection = useCallback(
    (sectionId: string) => {
      if (route !== 'store') {
        navigate('store');
        window.setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      } else {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }
    },
    [route, navigate],
  );

  const focusSearch = useCallback(() => {
    jumpToSection('catalog');
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 240);
  }, [jumpToSection]);

  // Direct APK download (external https:// URL when provided, else Express APK stream)
  const handleDirectDownload = useCallback(
    (app: AppRelease) => {
      const hasExternal = Boolean(app.externalApkUrl && isSafeHttpsUrl(app.externalApkUrl, 500));
      const url = hasExternal ? app.externalApkUrl! : getApkDownloadUrl(app.id);
      const link = document.createElement('a');
      link.href = url;
      link.download = app.downloadFileName;
      if (hasExternal) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      } else {
        link.rel = 'noopener';
      }
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (hasExternal) {
        trackAppDownload(app.id);
      }

      // Optimistically bump download counter in UI
      setApps((prev) =>
        prev.map((item) =>
          item.id === app.id ? { ...item, downloads: (item.downloads || 0) + 1 } : item,
        ),
      );
      setDetailApp((prev) =>
        prev && prev.id === app.id
          ? { ...prev, downloads: (prev.downloads || 0) + 1 }
          : prev,
      );
      showToast(`Downloading ${app.downloadFileName} (${app.fileSizeLabel})…`);
    },
    [showToast],
  );

  // Direct download for a specific current or archived release version
  const handleDownloadVersion = useCallback(
    (app: AppRelease, versionEntry: TimelineVersionItem) => {
      if (versionEntry.isCurrent) {
        handleDirectDownload(app);
        return;
      }
      const hasExternal = Boolean(
        versionEntry.externalApkUrl && isSafeHttpsUrl(versionEntry.externalApkUrl, 500),
      );
      const url = hasExternal
        ? versionEntry.externalApkUrl!
        : getVersionApkDownloadUrl(app.id, versionEntry.id);
      const link = document.createElement('a');
      link.href = url;
      link.download = versionEntry.downloadFileName;
      if (hasExternal) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      } else {
        link.rel = 'noopener';
      }
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (hasExternal) {
        trackAppDownload(app.id);
      }

      setApps((prev) =>
        prev.map((item) =>
          item.id === app.id ? { ...item, downloads: (item.downloads || 0) + 1 } : item,
        ),
      );
      showToast(`Downloading ${versionEntry.downloadFileName} (${versionEntry.fileSizeLabel})…`);
    },
    [handleDirectDownload, showToast],
  );

  const handlePreviewIn3D = useCallback(
    (app: AppRelease) => {
      if (!isAdmin) return;
      setSelected3DAppId(app.id);
      document.getElementById('showcase')?.scrollIntoView({ behavior: 'smooth' });
    },
    [isAdmin],
  );

  const handleSaveStage3D = useCallback(
    async (next: Stage3DSettings) => {
      if (!adminSession?.token) return;
      try {
        let saved = next;
        if (cloudConnected) {
          const freshToken = (await getFirebaseIdToken()) || adminSession.token;
          await saveStage3DSettingsToFirestore(next);
          saved = await updateStage3DSettings(next, freshToken).catch(() => next);
        } else {
          saved = await updateStage3DSettings(next, adminSession.token);
        }
        setStageSettings(saved);
        showToast('Saved 3D stage settings for all visitors.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to save 3D stage settings.');
      }
    },
    [adminSession?.token, cloudConnected, showToast],
  );

  const handleSubmitSemantic = useCallback(async () => {
    if (!query.trim() && !imageFile) return;
    setSemanticLoading(true);
    setSemanticError(null);
    try {
      const result = await runSemanticSearch({
        query: query.trim() || undefined,
        category,
        imageFile,
      });
      setSemanticMatches(result.matches);
      setSemanticModeResult(result.mode);
    } catch (err) {
      setSemanticError(err instanceof Error ? err.message : 'Smart Match search failed.');
      setSemanticMatches(null);
      setSemanticModeResult(null);
    } finally {
      setSemanticLoading(false);
    }
  }, [query, category, imageFile]);

  const handleSearchModeChange = (mode: SearchMode) => {
    setSearchMode(mode);
    setSemanticError(null);
    if (mode === 'keyword') {
      setSemanticMatches(null);
      setSemanticModeResult(null);
      setImageFile(null);
    }
  };

  const handleClearSearch = () => {
    setQuery('');
    setCategory('All');
    setImageFile(null);
    setSemanticMatches(null);
    setSemanticModeResult(null);
    setSemanticError(null);
  };

  // Reset any unsaved 3D app selection when admin signs out
  useEffect(() => {
    if (!isAdmin && stageSettings.appId) {
      setSelected3DAppId(stageSettings.appId);
    }
  }, [isAdmin, stageSettings.appId]);

  const selected3DApp = useMemo(() => {
    const activeId = isAdmin ? selected3DAppId : stageSettings.appId;
    return apps.find((a) => a.id === activeId) || apps[0] || null;
  }, [apps, isAdmin, selected3DAppId, stageSettings.appId]);

  const displayedItems = useMemo(() => {
    if (searchMode === 'semantic' && semanticMatches !== null) {
      const liveMap = new Map(apps.map((a) => [a.id, a]));
      return semanticMatches
        .filter((m) =>
          category === 'All'
            ? true
            : category === 'Saved'
              ? wishlist.appIds.includes(m.appId)
              : m.app.category === category,
        )
        .map((m) => ({
          app: liveMap.get(m.appId) || m.app,
          score: m.score,
        }));
    }
    const effectiveQuery = searchMode === 'semantic' ? '' : query;
    const baseApps =
      category === 'Saved' ? apps.filter((a) => wishlist.appIds.includes(a.id)) : apps;
    const filterCat = category === 'Saved' ? 'All' : category;
    return filterAppsLocal(baseApps, effectiveQuery, filterCat, sortBy).map((app) => ({
      app,
      score: undefined as number | undefined,
    }));
  }, [apps, category, query, searchMode, semanticMatches, sortBy, wishlist.appIds]);

  const recentUpdatedApps = useMemo(() => {
    return [...apps]
      .filter((app) => {
        if ((app.versionHistory?.length ?? 0) > 0) return true;
        const parsed = Date.parse(app.releaseDate);
        if (!Number.isFinite(parsed)) return false;
        return Date.now() - parsed <= 21 * 86_400_000;
      })
      .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))
      .slice(0, 3);
  }, [apps]);

  const totalDownloads = useMemo(
    () => apps.reduce((sum, a) => sum + (a.downloads || 0), 0),
    [apps],
  );
  const avgSizeBytes = useMemo(() => {
    if (apps.length === 0) return 0;
    return apps.reduce((sum, a) => sum + (a.fileSizeBytes || 0), 0) / apps.length;
  }, [apps]);
  const latestReleaseDate = useMemo(() => {
    if (apps.length === 0) return '—';
    return [...apps].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))[0].releaseDate;
  }, [apps]);

  const headerNotifications = useMemo<HeaderNotificationItem[]>(() => {
    const list: HeaderNotificationItem[] = [];
    if (siteContent.announcement?.enabled && siteContent.announcement.text.trim()) {
      list.push({
        id: `ann:${siteContent.announcement.text.trim().slice(0, 40)}`,
        title: siteContent.brand.name || 'ZenthioniX',
        subtitle: siteContent.announcement.text.trim(),
        dateLabel: 'Pinned',
        kind: 'announcement',
      });
    }
    const recent = [...apps]
      .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))
      .slice(0, 4);
    for (const app of recent) {
      list.push({
        id: `rel:${app.id}:${app.version}`,
        title: `${app.name} ${app.version}`,
        subtitle: app.releaseNotes.trim() || app.description,
        dateLabel: app.releaseDate,
        kind: 'release',
        appId: app.id,
      });
    }
    return list;
  }, [apps, siteContent.announcement, siteContent.brand.name]);

  const handleSelectNotification = useCallback(
    (item: HeaderNotificationItem) => {
      if (item.kind === 'release' && item.appId) {
        const matched = apps.find((a) => a.id === item.appId);
        if (matched) {
          if (route !== 'store') navigate('store');
          setDetailApp(matched);
          return;
        }
      }
      jumpToSection('catalog');
    },
    [apps, jumpToSection, navigate, route],
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col transition-colors duration-200 dark:bg-[#070913] dark:text-slate-100">
      <AnnouncementBar
        announcement={siteContent.announcement}
        onJumpToSection={jumpToSection}
        onNavigate={navigate}
      />

      <Header
        currentRoute={route}
        resolvedTheme={resolvedTheme}
        isSystemTheme={themePreference === 'system'}
        language={language}
        brandName={siteContent.brand.name}
        visibility={siteContent.visibility}
        customerUser={customerUser}
        notifications={headerNotifications}
        pwa={{
          canInstallPrompt: pwa.canInstallPrompt,
          isInstalled: pwa.isInstalled,
          isIOS: pwa.isIOS,
          onInstall: pwa.triggerInstall,
        }}
        onToggleTheme={handleToggleTheme}
        onToggleLanguage={handleToggleLanguage}
        onNavigate={navigate}
        onJumpToSection={jumpToSection}
        onOpenInstallGuide={() => setInstallGuideOpen(true)}
        onOpenAppRequest={() => setAppRequestOpen(true)}
        onOpenTrackOrder={() => {
          setTrackOrderInitialRef('');
          setTrackOrderOpen(true);
        }}
        onOpenAccount={() => setAccountOpen(true)}
        onSelectNotification={handleSelectNotification}
        onFocusSearch={focusSearch}
      />

      <OfflineIndicator isOnline={pwa.isOnline} language={language} />

      {route === 'admin' ? (
        <div className="flex-1">
          <Suspense
            fallback={
              <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-600 dark:text-slate-400">
                <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-cyan-600 dark:text-cyan-300" />
                <span>Loading admin console…</span>
              </div>
            }
          >
            <AdminPanel
              authToken={adminSession?.token || null}
              adminUsername={adminSession?.username || null}
              cloudConnected={cloudConnected}
              contactSettings={contactSettings}
              onContactSaved={setContactSettings}
              services={services}
              onServicesChanged={setServices}
              guides={guides}
              onGuidesChanged={setGuides}
              shopConfig={shopConfig}
              onShopConfigChanged={setShopConfig}
              shopProducts={shopProducts}
              onShopProductsChanged={setShopProducts}
              siteContent={siteContent}
              onSiteContentSaved={setSiteContent}
              requestedTab={requestedAdminTab}
              onRequestedTabHandled={() => setRequestedAdminTab(null)}
              onOpenShopPage={() => navigate('shop')}
              onAuthChange={setAdminSession}
              onCatalogMutated={loadPublicCatalog}
              onReviewsMutated={loadPublicTestimonials}
              onEdit3DStage={
                siteContent.visibility.showShowcase ? () => jumpToSection('showcase') : undefined
              }
              onNotify={showToast}
            />
          </Suspense>
        </div>
      ) : route === 'shop' ? (
        <ShopView
          config={shopConfig}
          products={shopProducts}
          loading={shopLoading}
          isAdmin={isAdmin}
          brandName={siteContent.brand.name}
          contactSettings={contactSettings}
          savedProductIds={wishlist.productIds}
          language={language}
          customerUser={customerUser}
          initialProductId={initialProductId}
          onInitialProductConsumed={() => setInitialProductId(null)}
          onToggleSaveProduct={handleToggleSaveProduct}
          onOpenOrderTracking={() => {
            setTrackOrderInitialRef('');
            setTrackOrderOpen(true);
          }}
          onBackToStore={() => navigate('store')}
          onOpenAdminShop={() => {
            setRequestedAdminTab('shop');
            navigate('admin');
          }}
          onNotify={showToast}
        />
      ) : (
        <main className="flex-1">
          {/* Full-Bleed Three.js 3D Studio Showcase (controls restricted to Admin) */}
          {siteContent.visibility.showShowcase && (
            <HeroShowcase3D
              apps={apps}
              selectedApp={selected3DApp}
              theme={resolvedTheme}
              isAdmin={isAdmin}
              stageSettings={stageSettings}
              heroCopy={siteContent.hero}
              onSaveStage={isAdmin ? handleSaveStage3D : undefined}
              onSelectApp={(a) => {
                if (isAdmin) setSelected3DAppId(a.id);
              }}
              onDownloadApp={handleDirectDownload}
              onOpenInstallGuide={() => setInstallGuideOpen(true)}
              onInspectDetails={(a) => setDetailApp(a)}
            />
          )}

          {/* Clean Full-Width 4-Column Storefront Proof Strip below the Hero */}
          {siteContent.visibility.showStatsStrip && (
            <section
              aria-label="Release overview"
              className="border-b border-slate-200 bg-white transition-colors duration-200 dark:border-slate-400/12 dark:bg-[#090d1b]"
            >
              <dl className="mx-auto grid max-w-[1280px] grid-cols-2 divide-x divide-y divide-slate-200 sm:grid-cols-4 sm:divide-y-0 dark:divide-slate-400/10">
                <div className="px-5 py-5 sm:px-8">
                  <dt className="text-xs text-slate-500">Published Releases</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {apps.length}
                  </dd>
                </div>
                <div className="px-5 py-5 sm:px-8">
                  <dt className="text-xs text-slate-500">Direct Downloads</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
                    {formatDownloads(totalDownloads)}
                  </dd>
                </div>
                <div className="px-5 py-5 sm:px-8">
                  <dt className="text-xs text-slate-500">Average APK Size</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {apps.length === 0 ? '—' : formatFileSize(avgSizeBytes)}
                  </dd>
                </div>
                <div className="px-5 py-5 sm:px-8">
                  <dt className="text-xs text-slate-500">Latest Build</dt>
                  <dd className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {latestReleaseDate}
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {/* Official App Store Grid Section */}
          <section
            id="catalog"
            aria-labelledby="catalog-heading"
            className="scroll-mt-16 mx-auto max-w-[1280px] px-5 py-12 sm:px-8 sm:py-16"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2
                  id="catalog-heading"
                  className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50"
                >
                  {siteContent.catalog.heading}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  {siteContent.catalog.subtitle}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  data-testid="catalog-request-app-btn"
                  onClick={() => setAppRequestOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 underline-offset-4 hover:text-violet-800 hover:underline whitespace-nowrap cursor-pointer dark:text-violet-300 dark:hover:text-violet-200"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{ui.hero.requestCustomApp}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInstallGuideOpen(true)}
                  className="self-start text-xs font-medium text-cyan-700 underline-offset-4 hover:text-cyan-800 hover:underline sm:self-auto whitespace-nowrap cursor-pointer dark:text-cyan-300 dark:hover:text-cyan-200"
                >
                  {ui.hero.howToInstall}
                </button>
              </div>
            </div>

            {/* Search, Multimodal Smart Match & Category Toolbar */}
            <div className="mt-7">
              <SmartSearchBar
                inputRef={searchInputRef}
                searchMode={searchMode}
                onSearchModeChange={handleSearchModeChange}
                query={query}
                onQueryChange={(val) => {
                  setQuery(val);
                  if (searchMode === 'semantic' && !val.trim() && !imageFile) {
                    setSemanticMatches(null);
                    setSemanticModeResult(null);
                  }
                }}
                category={category}
                onCategoryChange={setCategory}
                sortBy={sortBy}
                onSortByChange={setSortBy}
                imageFile={imageFile}
                onImageFileChange={setImageFile}
                onSubmitSemantic={handleSubmitSemantic}
                semanticLoading={semanticLoading}
                semanticError={semanticError}
                semanticActive={searchMode === 'semantic' && semanticMatches !== null}
                semanticResultMode={semanticModeResult}
                onClearAll={handleClearSearch}
                resultCount={displayedItems.length}
                totalCount={apps.length}
                savedCount={wishlist.appIds.length}
                language={language}
              />
            </div>

            {/* Recent Release Updates / Changelog Strip */}
            {recentUpdatedApps.length > 0 && category === 'All' && !query.trim() && searchMode === 'keyword' && (
              <div
                data-testid="recent-updates-strip"
                className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-xs dark:border-slate-400/14 dark:bg-[#0b1022] dark:shadow-none"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold text-cyan-700 dark:text-cyan-300">
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{ui.hero.recentUpdates}:</span>
                </span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  {recentUpdatedApps.map((upd) => (
                    <button
                      key={upd.id}
                      type="button"
                      onClick={() => setVersionHistoryApp(upd)}
                      className="inline-flex items-center gap-1.5 text-slate-700 transition-colors hover:text-cyan-700 cursor-pointer dark:text-slate-200 dark:hover:text-cyan-300"
                    >
                      <span className="font-semibold">{upd.name}</span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {upd.version}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Collapsible "How to Install APK" Quick Banner */}
            <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-400/14 dark:bg-[#0b1022] dark:shadow-none">
              <button
                type="button"
                onClick={() => setInlineGuideOpen((prev) => !prev)}
                aria-expanded={inlineGuideOpen}
                aria-controls="inline-install-guide"
                className="flex min-h-[48px] w-full items-center justify-between gap-4 px-5 py-3 text-left text-xs sm:text-sm cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-slate-800 font-medium dark:text-slate-200">
                  <ShieldCheck
                    className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-300"
                    aria-hidden="true"
                  />
                  <span>
                    {siteContent.catalog.installBannerTitle} ·{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      {siteContent.catalog.installBannerSubtitle}
                    </span>
                  </span>
                </span>
                {inlineGuideOpen ? (
                  <ChevronUp
                    className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                )}
              </button>
              {inlineGuideOpen && (
                <div
                  id="inline-install-guide"
                  className="grid grid-cols-1 gap-4 border-t border-slate-200 px-5 py-4 text-xs leading-relaxed text-slate-600 sm:grid-cols-3 dark:border-slate-400/12 dark:text-slate-300"
                >
                  {(siteContent.installGuide.steps.length > 0
                    ? siteContent.installGuide.steps.slice(0, 3)
                    : DEFAULT_SITE_CONTENT.installGuide.steps.slice(0, 3)
                  ).map((step, idx) => (
                    <div key={step.id}>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {idx + 1}. {step.title}
                      </p>
                      <p className="mt-1 text-slate-600 dark:text-slate-400">{step.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {catalogError && (
              <p
                role="alert"
                className="mt-6 rounded-lg border border-orange-300 bg-orange-50 px-4 py-3 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
              >
                {catalogError}
              </p>
            )}

            {/* App Cards Grid */}
            {catalogLoading && apps.length === 0 ? (
              <div className="mt-10 flex items-center justify-center py-16 text-sm text-slate-500 dark:text-slate-400">
                <Loader2
                  className="mr-2.5 h-4 w-4 animate-spin text-cyan-600 dark:text-cyan-300"
                  aria-hidden="true"
                />
                Loading official releases…
              </div>
            ) : apps.length === 0 ? (
              <div
                data-testid="app-catalog-empty"
                className="mt-8 rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
              >
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  No apps published yet
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
                  Official signed Android APK releases from {siteContent.brand.name} will appear
                  here as soon as they are uploaded.
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => navigate('admin')}
                    className="mt-5 inline-flex min-h-[40px] items-center rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-700 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                  >
                    Upload first APK in Admin
                  </button>
                )}
              </div>
            ) : displayedItems.length === 0 ? (
              <div className="mt-8 rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-xs dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none">
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {category === 'Saved' && wishlist.appIds.length === 0
                    ? ui.catalog.savedFilter
                    : 'No matching apps found'}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  {category === 'Saved' && wishlist.appIds.length === 0
                    ? ui.catalog.emptySaved
                    : 'Try another keyword, clear your category filter, or switch to Smart Match to search by meaning.'}
                </p>
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="mt-5 inline-flex min-h-[40px] items-center rounded-lg border border-cyan-600/35 bg-cyan-50 px-4 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 cursor-pointer dark:border-cyan-400/40 dark:bg-cyan-400/12 dark:text-cyan-200 dark:hover:bg-cyan-400/20"
                >
                  Show all {apps.length} apps
                </button>
              </div>
            ) : (
              <div
                data-testid="app-catalog-grid"
                className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
              >
                {displayedItems.map(({ app, score }) => (
                  <AppCard
                    key={app.id}
                    app={app}
                    similarityScore={score}
                    isSelectedIn3D={isAdmin && selected3DApp?.id === app.id}
                    canControl3D={isAdmin}
                    isSaved={wishlist.appIds.includes(app.id)}
                    isComparing={compareAppIds.includes(app.id)}
                    language={language}
                    onDownload={handleDirectDownload}
                    onOpenDetails={(a) => setDetailApp(a)}
                    onOpenVersionHistory={(a) => setVersionHistoryApp(a)}
                    onPreviewIn3D={handlePreviewIn3D}
                    onToggleSave={handleToggleSaveApp}
                    onToggleCompare={handleToggleCompareApp}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Interactive Client-Side Security Tools */}
          <SecurityToolsSection
            apps={apps}
            language={language}
            onOpenAppDetails={(a) => setDetailApp(a)}
          />

          {/* Authorized Cybersecurity Services & Client Request Section */}
          {siteContent.visibility.showServices && (
            <CyberServicesSection
              services={services}
              sectionCopy={siteContent.servicesSection}
              brandName={siteContent.brand.name}
              contactSettings={contactSettings}
              onNotify={showToast}
            />
          )}

          {/* Verified Client & App User Testimonials */}
          <TestimonialsSection reviews={publicTestimonials} language={language} />

          {/* Evergreen Cyber Safety & Tech Guides */}
          <SafetyGuidesSection
            guides={guides}
            initialGuideId={initialGuideId}
            preferredLanguage={language}
            onRequestHelp={() => jumpToSection('services')}
            onNotify={showToast}
          />

          {/* Frequently Asked Questions & Policy Shortcuts */}
          {siteContent.visibility.showFaq && (
            <FaqSection
              faqContent={siteContent.faq}
              language={language}
              onOpenLegal={(tab) => setLegalTab(tab)}
              onOpenInstallGuide={() => setInstallGuideOpen(true)}
            />
          )}

          {/* Minimal Founder About Me Section */}
          {siteContent.visibility.showAbout && (
            <AboutSection aboutContent={siteContent.about} />
          )}
        </main>
      )}

      {/* Clean Minimal Footer with Contact & Social Icons */}
      <footer className="border-t border-slate-200 bg-slate-100 transition-colors duration-200 dark:border-slate-400/12 dark:bg-[#060811]">
        <div className="mx-auto max-w-[1280px] px-5 py-8 sm:px-8">
          <div className="flex flex-col items-start justify-between gap-6 border-b border-slate-200 pb-6 md:flex-row md:items-center dark:border-slate-400/10">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <BrandMark />
              <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {siteContent.brand.name}
              </span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                ·
              </span>
              <span className="text-slate-600 dark:text-slate-400">
                {siteContent.brand.tagline}
              </span>
            </div>

            {/* Social & Contact Icon Links */}
            <nav
              aria-label={`${siteContent.brand.name} contact and social links`}
              className="flex flex-wrap items-center gap-2.5 text-xs"
            >
              {(() => {
                const safeFb = getSafeExternalUrl(contactSettings.facebookUrl);
                if (safeFb) {
                  return (
                    <a
                      href={safeFb}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="ZenthioniX Facebook Page"
                      className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:border-sky-500/50 hover:text-sky-700 dark:border-slate-400/14 dark:bg-[#0b1022] dark:text-slate-300 dark:hover:border-sky-400/45 dark:hover:text-sky-300"
                    >
                      <FacebookIcon className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span>Facebook</span>
                    </a>
                  );
                }
                return (
                  <button
                    type="button"
                    onClick={() =>
                      showToast('Add your Facebook page URL in Admin → Contact.')
                    }
                    aria-label="ZenthioniX Facebook Page (configure in Admin)"
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:border-sky-500/50 hover:text-sky-700 cursor-pointer dark:border-slate-400/14 dark:bg-[#0b1022] dark:text-slate-300 dark:hover:border-sky-400/45 dark:hover:text-sky-300"
                  >
                    <FacebookIcon className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span>Facebook</span>
                  </button>
                );
              })()}

              {(() => {
                const waHref = getWhatsAppHref(contactSettings.whatsappNumber);
                if (waHref) {
                  return (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`WhatsApp ZenthioniX at ${contactSettings.whatsappNumber}`}
                      className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:border-emerald-500/50 hover:text-emerald-700 dark:border-slate-400/14 dark:bg-[#0b1022] dark:text-slate-300 dark:hover:border-emerald-400/45 dark:hover:text-emerald-300"
                    >
                      <WhatsAppIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="font-mono tabular-nums">
                        {contactSettings.whatsappNumber}
                      </span>
                    </a>
                  );
                }
                return (
                  <button
                    type="button"
                    onClick={() =>
                      showToast('Add your WhatsApp number in Admin → Contact.')
                    }
                    aria-label="ZenthioniX WhatsApp (configure in Admin)"
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:border-emerald-500/50 hover:text-emerald-700 cursor-pointer dark:border-slate-400/14 dark:bg-[#0b1022] dark:text-slate-300 dark:hover:border-emerald-400/45 dark:hover:text-emerald-300"
                  >
                    <WhatsAppIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>WhatsApp</span>
                  </button>
                );
              })()}

              {contactSettings.email ? (
                <a
                  href={`mailto:${contactSettings.email}`}
                  aria-label={`Email ZenthioniX at ${contactSettings.email}`}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 transition-colors hover:border-cyan-500/50 hover:text-cyan-700 dark:border-slate-400/14 dark:bg-[#0b1022] dark:text-slate-300 dark:hover:border-cyan-400/45 dark:hover:text-cyan-300"
                >
                  <Mail
                    className="h-4 w-4 text-cyan-600 dark:text-cyan-300 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="break-all sm:break-normal">{contactSettings.email}</span>
                </a>
              ) : null}
            </nav>
          </div>

          <div className="mt-5 flex flex-col items-start justify-between gap-3 text-xs text-slate-500 sm:flex-row sm:items-center">
            <span>{siteContent.brand.footerCopyright}</span>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <button
                type="button"
                onClick={() => setInstallGuideOpen(true)}
                className="transition-colors hover:text-slate-900 cursor-pointer dark:hover:text-slate-200"
              >
                {ui.hero.howToInstall}
              </button>
              <button
                type="button"
                onClick={() => jumpToSection('security-tools')}
                className="transition-colors hover:text-slate-900 cursor-pointer dark:hover:text-slate-200"
              >
                {ui.nav.tools}
              </button>
              <button
                type="button"
                onClick={() => jumpToSection('guides')}
                className="transition-colors hover:text-slate-900 cursor-pointer dark:hover:text-slate-200"
              >
                {ui.nav.guides}
              </button>
              <button
                type="button"
                onClick={() => setTrackOrderOpen(true)}
                className="transition-colors hover:text-slate-900 cursor-pointer dark:hover:text-slate-200"
              >
                {ui.footer.trackOrder}
              </button>
              <button
                type="button"
                onClick={() => setAppRequestOpen(true)}
                className="transition-colors hover:text-slate-900 cursor-pointer dark:hover:text-slate-200"
              >
                {ui.footer.requestApp}
              </button>
              <PWAInstallButton
                canInstallPrompt={pwa.canInstallPrompt}
                isInstalled={pwa.isInstalled}
                isIOS={pwa.isIOS}
                language={language}
                onInstall={pwa.triggerInstall}
                variant="footer"
              />
              {siteContent.visibility.showFaq && (
                <button
                  type="button"
                  onClick={() => jumpToSection('faq')}
                  className="transition-colors hover:text-slate-900 cursor-pointer dark:hover:text-slate-200"
                >
                  {ui.nav.faq}
                </button>
              )}
              <button
                type="button"
                onClick={() => setLegalTab('privacy')}
                className="transition-colors hover:text-slate-900 cursor-pointer dark:hover:text-slate-200"
              >
                {ui.footer.privacy}
              </button>
              <button
                type="button"
                onClick={() => setLegalTab('security')}
                className="transition-colors hover:text-slate-900 cursor-pointer dark:hover:text-slate-200"
              >
                {ui.footer.security}
              </button>
              {siteContent.visibility.showAbout && (
                <button
                  type="button"
                  onClick={() => jumpToSection('about')}
                  className="transition-colors hover:text-slate-900 cursor-pointer dark:hover:text-slate-200"
                >
                  About Me
                </button>
              )}
              <a
                href="/shop"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('shop');
                }}
                className="transition-colors hover:text-slate-900 dark:hover:text-slate-200"
              >
                {ui.nav.shop}
              </a>
              <a
                href="/admin"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('admin');
                }}
                className="transition-colors hover:text-slate-900 dark:hover:text-slate-200"
              >
                {ui.nav.admin}
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* Detail, Version History, Install Guide, Order Tracking, Account, App Request & Legal Policy Modals */}
      <AppDetailModal
        app={detailApp}
        canControl3D={isAdmin}
        isSaved={detailApp ? wishlist.appIds.includes(detailApp.id) : false}
        isComparing={detailApp ? compareAppIds.includes(detailApp.id) : false}
        language={language}
        customerUser={customerUser}
        onClose={() => setDetailApp(null)}
        onDownload={handleDirectDownload}
        onPreviewIn3D={handlePreviewIn3D}
        onSelectApp={(a) => setDetailApp(a)}
        onOpenInstallGuide={() => setInstallGuideOpen(true)}
        onOpenVersionHistory={(a) => setVersionHistoryApp(a)}
        onToggleSave={handleToggleSaveApp}
        onToggleCompare={handleToggleCompareApp}
        onNotify={showToast}
      />

      <AppCompareModal
        apps={compareApps}
        open={compareModalOpen}
        language={language}
        onClose={() => setCompareModalOpen(false)}
        onRemoveApp={(appId) => setCompareAppIds((prev) => prev.filter((id) => id !== appId))}
        onClearAll={() => {
          setCompareAppIds([]);
          setCompareModalOpen(false);
        }}
        onDownload={handleDirectDownload}
        onOpenDetails={(a) => {
          setCompareModalOpen(false);
          setDetailApp(a);
        }}
      />

      <VersionHistoryModal
        app={versionHistoryApp}
        isAdmin={isAdmin}
        authToken={adminSession?.token || null}
        cloudConnected={cloudConnected}
        onClose={() => setVersionHistoryApp(null)}
        onDownloadVersion={handleDownloadVersion}
        onHistoryChanged={loadPublicCatalog}
        onNotify={showToast}
      />

      <InstallGuideModal
        open={installGuideOpen}
        guideContent={siteContent.installGuide}
        onClose={() => setInstallGuideOpen(false)}
      />

      <AppRequestModal
        open={appRequestOpen}
        language={language}
        cloudConnected={cloudConnected}
        onClose={() => setAppRequestOpen(false)}
        onNotify={showToast}
      />

      <OrderTrackingModal
        open={trackOrderOpen}
        initialRefCode={trackOrderInitialRef}
        language={language}
        cloudConnected={cloudConnected}
        customerUser={customerUser}
        onClose={() => {
          setTrackOrderOpen(false);
          setTrackOrderInitialRef('');
        }}
      />

      <CustomerAccountModal
        isOpen={accountOpen}
        customerUser={customerUser}
        language={language}
        wishlist={wishlist}
        apps={apps}
        shopProducts={shopProducts}
        onClose={() => setAccountOpen(false)}
        onRemoveSavedApp={handleRemoveSavedAppById}
        onRemoveSavedProduct={handleRemoveSavedProductById}
        onSelectApp={(a) => {
          if (route !== 'store') navigate('store');
          setDetailApp(a);
        }}
        onOpenShop={() => navigate('shop')}
        onTrackRef={(refCode) => {
          setTrackOrderInitialRef(refCode);
          setTrackOrderOpen(true);
        }}
      />

      <LegalModal
        activeTab={legalTab}
        contactEmail={contactSettings.email}
        legalContent={siteContent.legal}
        onChangeTab={(tab) => setLegalTab(tab)}
        onClose={() => setLegalTab(null)}
      />

      {/* Slim Sticky Bottom Compare Tray */}
      {route === 'store' && compareApps.length > 0 && (
        <div
          data-testid="app-compare-tray"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-cyan-500/30 bg-white/95 px-3 py-2 shadow-2xl backdrop-blur-md dark:border-cyan-400/25 dark:bg-[#090d1b]/95"
        >
          <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 overflow-hidden">
              <Scale
                className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-300"
                aria-hidden="true"
              />
              <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
                {compareApps.map((app) => (
                  <span
                    key={app.id}
                    className="inline-flex max-w-[115px] shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-100"
                  >
                    <span className="truncate">{app.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCompareAppIds((prev) => prev.filter((id) => id !== app.id))
                      }
                      aria-label={`Remove ${app.name} from comparison`}
                      className="text-slate-400 hover:text-orange-600 cursor-pointer dark:hover:text-orange-300"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                data-testid="app-compare-clear-btn"
                onClick={() => {
                  setCompareAppIds([]);
                  setCompareModalOpen(false);
                }}
                className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-300"
              >
                {ui.catalog.compareClear}
              </button>
              <button
                type="button"
                data-testid="app-compare-open-btn"
                onClick={() => setCompareModalOpen(true)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-cyan-600 px-3 text-[11px] font-semibold text-white hover:bg-cyan-700 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
              >
                <span>
                  {ui.catalog.compareNow} ({compareApps.length}/3)
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-5 z-40 flex max-w-sm items-center gap-3 rounded-xl border border-cyan-500/35 bg-white px-4 py-3 text-xs font-medium text-slate-900 shadow-2xl dark:border-cyan-400/35 dark:bg-[#0e152c] dark:text-slate-100 ${
            route === 'store' && compareApps.length > 0 ? 'bottom-16' : 'bottom-5'
          }`}
        >
          <span className="flex-1 leading-snug">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-500 hover:text-slate-900 cursor-pointer dark:text-slate-400 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
