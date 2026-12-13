export const APP_CATEGORIES = [
  'Social & Worlds',
  'Utilities & Security',
  'Productivity',
  'Audio & Media',
  'Games',
  'Developer Tools',
  'Lifestyle',
] as const;

export type AppCategory = (typeof APP_CATEGORIES)[number];

export type AccentColor = 'cyan' | 'violet' | 'orange';

export interface AppVersionEntry {
  id: string;
  appId: string;
  version: string;
  releaseDate: string; // YYYY-MM-DD
  fileSizeBytes: number;
  fileSizeLabel: string;
  minAndroid: string;
  releaseNotes: string;
  apkFileName: string;
  downloadFileName: string;
  externalApkUrl?: string;
  sha256: string;
  hasCustomApk?: boolean;
  published: boolean;
  archivedAt?: string;
  createdAt: string;
}

export interface AppRelease {
  id: string;
  name: string;
  slug: string;
  packageId: string;
  version: string;
  fileSizeBytes: number;
  fileSizeLabel: string;
  category: AppCategory;
  releaseDate: string; // YYYY-MM-DD
  minAndroid: string;
  description: string;
  releaseNotes: string;
  iconUrl: string;
  screenshots?: string[];
  accentColor: AccentColor;
  apkFileName: string;
  downloadFileName: string;
  externalApkUrl?: string;
  sha256: string;
  downloads: number;
  featured: boolean;
  published: boolean;
  isSampleBuild?: boolean;
  hasCustomApk?: boolean;
  iconCropScale?: number;
  permissions?: string[];
  versionHistory?: AppVersionEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SemanticMatch {
  appId: string;
  score: number; // 0..1 cosine similarity
  app: AppRelease;
}

export interface AuthStatus {
  configured: boolean;
  needsSetup: boolean;
  envManaged: boolean;
  authenticated: boolean;
  username: string | null;
  authProvider: 'server' | 'firebase' | null;
  localUsername?: string | null;
  serverCloudSync?: boolean;
}

export type ChassisFinish = 'obsidian' | 'indigo' | 'copper';
export type CameraPreset = 'angle' | 'front' | 'rear' | 'top';

export interface Stage3DSettings {
  appId: string;
  finish: ChassisFinish;
  exploded: number; // 0..100
  cameraPreset: CameraPreset;
}

export const DEFAULT_STAGE_3D_SETTINGS: Stage3DSettings = {
  appId: '',
  finish: 'obsidian',
  exploded: 0,
  cameraPreset: 'angle',
};

export interface SiteContactSettings {
  facebookUrl: string;
  whatsappNumber: string;
  email: string;
}

export const DEFAULT_CONTACT_SETTINGS: SiteContactSettings = {
  facebookUrl: 'https://www.facebook.com/Zenthionix',
  whatsappNumber: '+8801744548785',
  email: 'zenthionixhelp@gmail.com',
};

export type CyberServiceIconKey =
  | 'shield'
  | 'smartphone'
  | 'bug'
  | 'lock'
  | 'server'
  | 'radar';

export interface CyberService {
  id: string;
  title: string;
  scope: string;
  turnaround: string;
  description: string;
  accentColor: AccentColor;
  iconKey: CyberServiceIconKey;
}

export type InquiryKind =
  | 'service'
  | 'app_review'
  | 'shop_order'
  | 'shop_review'
  | 'app_request'
  | 'bug_report'
  | 'return_request';
export type InquiryContactMethod = 'whatsapp' | 'email' | 'facebook' | 'none';
export type InquiryUrgency = 'standard' | 'urgent';
export type InquiryStatus = 'new' | 'in_progress' | 'replied' | 'closed';
export type SiteLanguage = 'en' | 'bn';
export type ShopPaymentMethod = 'cod' | 'bkash' | 'nagad' | 'rocket';
export type DeliveryZone = 'inside_dhaka' | 'outside_dhaka';
export type ShopSortOption = 'featured' | 'price_asc' | 'price_desc' | 'rating_desc';

export interface ServiceInquiry {
  id: string;
  referenceCode: string;
  kind?: InquiryKind;
  name: string;
  contactMethod: InquiryContactMethod;
  contactValue: string;
  serviceId: string;
  serviceTitle: string;
  targetScope: string;
  appId?: string;
  appName?: string;
  appVersion?: string;
  rating?: number;
  urgency: InquiryUrgency;
  message: string;
  status: InquiryStatus;
  adminNote: string;
  trackingNote?: string;
  couponCode?: string;
  customerUid?: string;
  paymentMethod?: ShopPaymentMethod;
  paymentSenderNumber?: string;
  paymentTrxId?: string;
  paymentVerified?: boolean;
  deliveryZone?: DeliveryZone;
  deliveryFee?: number;
  isPublic?: boolean;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicAppReview {
  id: string;
  appId: string;
  appName: string;
  appVersion: string;
  authorName: string;
  rating?: number;
  comment: string;
  createdAt: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface InstallStepItem {
  id: string;
  title: string;
  body: string;
}

export interface LegalPolicySection {
  id: string;
  title: string;
  body: string;
}

export interface SiteVisibilitySettings {
  showShowcase: boolean;
  showStatsStrip: boolean;
  showServices: boolean;
  showFaq: boolean;
  showAbout: boolean;
}

export interface SiteContentSettings {
  brand: {
    name: string;
    tagline: string;
    footerCopyright: string;
    pageTitleSuffix: string;
  };
  visibility: SiteVisibilitySettings;
  hero: {
    eyebrow: string;
    headline: string;
    subtitle: string;
    releaseNotesLabel: string;
    installGuideLabel: string;
  };
  catalog: {
    heading: string;
    subtitle: string;
    installBannerTitle: string;
    installBannerSubtitle: string;
  };
  servicesSection: {
    eyebrow: string;
    heading: string;
    subtitle: string;
    ctaLabel: string;
    authNoticeTitle: string;
    authNoticeBody: string;
    customInquiryLabel: string;
  };
  faq: {
    eyebrow: string;
    heading: string;
    subtitle: string;
    items: FaqItem[];
  };
  about: {
    heading: string;
    name: string;
    avatarUrl: string;
    bioLines: string[];
  };
  installGuide: {
    badge: string;
    title: string;
    intro: string;
    steps: InstallStepItem[];
  };
  legal: {
    effectiveLabel: string;
    privacySections: LegalPolicySection[];
    securitySections: LegalPolicySection[];
  };
  announcement?: SiteAnnouncement;
}

export interface SiteAnnouncement {
  enabled: boolean;
  text: string;
  ctaLabel: string;
  ctaHref: string;
  accentColor: AccentColor;
}

export interface DailyDownloadRecord {
  date: string; // YYYY-MM-DD (UTC)
  total: number;
  byApp: Record<string, number>;
  updatedAt?: string;
}

export type DownloadRangeDays = 7 | 14 | 30 | 90;

export const SAFETY_GUIDE_CATEGORIES = [
  'Mobile Security',
  'APK Safety',
  'Scam Defense',
  'Account Defense',
] as const;

export type SafetyGuideCategory = (typeof SAFETY_GUIDE_CATEGORIES)[number];

export type GuideLanguage = 'bn' | 'en';

export interface SafetyGuide {
  id: string;
  language: GuideLanguage;
  title: string;
  category: SafetyGuideCategory;
  readTime: string;
  updatedDate: string; // YYYY-MM-DD
  summary: string;
  steps: string[];
  proTip: string;
  accentColor: AccentColor;
  published: boolean;
  sortOrder?: number;
}

export interface ShopSector {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
}

export interface ShopPaymentSettings {
  bkashNumber: string;
  nagadNumber: string;
  rocketNumber: string;
  instructions: string;
  codEnabled: boolean;
}

export interface ShopDeliverySettings {
  dhakaFee: number;
  outsideDhakaFee: number;
  freeDeliveryThreshold: number;
}

export interface ShopFlashSale {
  enabled: boolean;
  title: string;
  endsAt: string;
  ctaText: string;
}

export interface ShopConfig {
  isLocked: boolean;
  lockTitle: string;
  lockSubtitle: string;
  sectors: ShopSector[];
  initialized: boolean;
  paymentSettings?: ShopPaymentSettings;
  deliverySettings?: ShopDeliverySettings;
  flashSale?: ShopFlashSale;
}

export interface ShopProduct {
  id: string;
  title: string;
  sectorId: string;
  sectorName: string;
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
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ShopCartItem {
  productId: string;
  title: string;
  sectorName: string;
  priceText: string;
  imageUrl: string;
  quantity: number;
  note: string;
  selectedVariant?: string;
}

export type CouponDiscountType = 'percent' | 'fixed';

export interface ShopCoupon {
  code: string;
  discountType: CouponDiscountType;
  amount: number;
  minOrderAmount: number;
  active: boolean;
  label: string;
  usedCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrderTrackingStatus {
  referenceCode: string;
  status: InquiryStatus;
  stageLabel: string;
  itemSummary: string;
  trackingNote: string;
  paymentLabel?: string;
  ownerUid?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WishlistStorage {
  appIds: string[];
  productIds: string[];
}

export interface CustomerUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}

export interface OrderInvoiceLineItem {
  title: string;
  variant?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderInvoiceData {
  referenceCode: string;
  createdAt: string;
  customerName: string;
  contactMethod: InquiryContactMethod;
  contactValue: string;
  deliveryAddress: string;
  deliveryZone: DeliveryZone;
  deliveryFee: number;
  paymentMethod: ShopPaymentMethod;
  paymentSenderNumber?: string;
  paymentTrxId?: string;
  paymentVerified?: boolean;
  couponCode?: string;
  discountAmount: number;
  subtotal: number;
  grandTotal: number;
  items: OrderInvoiceLineItem[];
}

export interface AdminActivityLog {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  actorEmail: string;
  createdAt: string;
}
