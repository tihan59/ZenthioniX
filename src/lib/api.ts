import type {
  AdminActivityLog,
  AppRelease,
  AppVersionEntry,
  AuthStatus,
  CyberService,
  DailyDownloadRecord,
  InquiryContactMethod,
  InquiryStatus,
  InquiryUrgency,
  OrderTrackingStatus,
  PublicAppReview,
  SafetyGuide,
  SemanticMatch,
  ServiceInquiry,
  ShopCartItem,
  ShopConfig,
  ShopCoupon,
  ShopProduct,
  SiteContactSettings,
  SiteContentSettings,
  Stage3DSettings,
} from '../types';
import type { CyberServiceInput } from '../utils/serviceHelpers';
import type { SafetyGuideInput } from '../utils/guideHelpers';
import type { ShopProductInput } from '../utils/shopHelpers';
import type { ManualVersionInput, TimelineVersionItem } from '../utils/versionHistoryHelpers';

function authHeaders(token: string | null): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export class ApiHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
  }
}

async function parseJsonResponse<T>(resp: Response): Promise<T> {
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg =
      typeof (data as { error?: unknown })?.error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${resp.status})`;
    throw new ApiHttpError(msg, resp.status);
  }
  return data as T;
}

export async function fetchPublicApps(): Promise<AppRelease[]> {
  const resp = await fetch('/api/apps');
  const data = await parseJsonResponse<{ apps: AppRelease[] }>(resp);
  return data.apps;
}

export async function fetchAdminApps(token: string): Promise<AppRelease[]> {
  const resp = await fetch('/api/admin/apps', {
    headers: authHeaders(token),
  });
  const data = await parseJsonResponse<{ apps: AppRelease[] }>(resp);
  return data.apps;
}

export async function fetchAuthStatus(token: string | null): Promise<AuthStatus> {
  const resp = await fetch('/api/auth/status', {
    headers: authHeaders(token),
  });
  return parseJsonResponse<AuthStatus>(resp);
}

export async function setupInitialAdmin(
  username: string,
  password: string,
): Promise<{ token: string; username: string; authProvider: 'server' }> {
  const resp = await fetch('/api/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  return parseJsonResponse(resp);
}

export async function loginAdmin(
  username: string,
  password: string,
): Promise<{ token: string; username: string; authProvider: 'server' }> {
  const resp = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  return parseJsonResponse(resp);
}

export async function logoutAdmin(token: string | null): Promise<void> {
  if (!token) return;
  await fetch('/api/auth/logout', {
    method: 'POST',
    headers: authHeaders(token),
  }).catch(() => undefined);
}

export async function updateAdminCredentials(
  payload: { username: string; newPassword: string; currentPassword?: string },
  token: string,
): Promise<{ ok: boolean; username: string; token: string | null }> {
  const resp = await fetch('/api/auth/credentials', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}

export function uploadAppWithProgress(
  method: 'POST' | 'PUT',
  url: string,
  formData: FormData,
  token: string,
  onProgress: (percent: number) => void,
): Promise<AppRelease> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let body: { app?: AppRelease; error?: string } = {};
      try {
        body = JSON.parse(xhr.responseText || '{}');
      } catch {
        body = {};
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.app) {
        onProgress(100);
        resolve(body.app);
      } else {
        reject(new Error(body.error || `Upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading APK package.'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload was cancelled.'));
    };

    xhr.send(formData);
  });
}

export async function deleteAppRelease(id: string, token: string): Promise<void> {
  const resp = await fetch(`/api/apps/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  await parseJsonResponse<{ ok: boolean }>(resp);
}

export async function runSemanticSearch(params: {
  query?: string;
  category?: string;
  imageFile?: File | null;
}): Promise<{ model: string; mode: 'text' | 'image' | 'multimodal'; matches: SemanticMatch[] }> {
  if (params.imageFile) {
    const form = new FormData();
    if (params.query) form.append('query', params.query);
    if (params.category) form.append('category', params.category);
    form.append('image', params.imageFile);
    const resp = await fetch('/api/search/semantic', {
      method: 'POST',
      body: form,
    });
    return parseJsonResponse(resp);
  }

  const resp = await fetch('/api/search/semantic', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: params.query || '',
      category: params.category || 'All',
    }),
  });
  return parseJsonResponse(resp);
}

export async function fetchSimilarApps(
  appId: string,
): Promise<{ model: string; matches: SemanticMatch[] }> {
  const resp = await fetch(`/api/search/similar/${encodeURIComponent(appId)}`);
  return parseJsonResponse(resp);
}

export function getApkDownloadUrl(appId: string): string {
  return `/api/apks/${encodeURIComponent(appId)}/download`;
}

export function getVersionApkDownloadUrl(appId: string, versionId: string): string {
  return `/api/apps/${encodeURIComponent(appId)}/versions/${encodeURIComponent(versionId)}/download`;
}

export function trackAppDownload(appId: string): void {
  const url = `/api/apks/${encodeURIComponent(appId)}/track`;
  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const sent = navigator.sendBeacon(url, new Blob([], { type: 'application/json' }));
      if (sent) return;
    } catch {
      // fall back to keepalive fetch
    }
  }
  void fetch(url, { method: 'POST', keepalive: true }).catch(() => undefined);
}

export async function fetchAdminDownloadStats(token: string): Promise<DailyDownloadRecord[]> {
  const resp = await fetch('/api/admin/download-stats', {
    headers: authHeaders(token),
  });
  const data = await parseJsonResponse<{ records: DailyDownloadRecord[] }>(resp);
  return data.records;
}

export async function fetchAppVersions(
  appId: string,
  token?: string | null,
): Promise<TimelineVersionItem[]> {
  const resp = await fetch(`/api/apps/${encodeURIComponent(appId)}/versions`, {
    headers: authHeaders(token ?? null),
  });
  const data = await parseJsonResponse<{ versions: TimelineVersionItem[] }>(resp);
  return data.versions;
}

export async function addAdminAppVersion(
  appId: string,
  input: ManualVersionInput,
  token: string,
): Promise<{ version: AppVersionEntry; versions: TimelineVersionItem[] }> {
  const resp = await fetch(`/api/apps/${encodeURIComponent(appId)}/versions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(input),
  });
  return parseJsonResponse(resp);
}

export async function deleteAdminAppVersion(
  appId: string,
  versionId: string,
  token: string,
): Promise<TimelineVersionItem[]> {
  const resp = await fetch(
    `/api/apps/${encodeURIComponent(appId)}/versions/${encodeURIComponent(versionId)}`,
    {
      method: 'DELETE',
      headers: authHeaders(token),
    },
  );
  const data = await parseJsonResponse<{ ok: boolean; versions: TimelineVersionItem[] }>(resp);
  return data.versions;
}

export async function fetchSiteSettings(): Promise<SiteContactSettings> {
  const resp = await fetch('/api/settings');
  const data = await parseJsonResponse<{ settings: SiteContactSettings }>(resp);
  return data.settings;
}

export async function updateSiteSettings(
  settings: SiteContactSettings,
  token: string,
): Promise<SiteContactSettings> {
  const resp = await fetch('/api/admin/settings', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(settings),
  });
  const data = await parseJsonResponse<{ settings: SiteContactSettings }>(resp);
  return data.settings;
}

export async function fetchStage3DSettings(): Promise<Stage3DSettings> {
  const resp = await fetch('/api/stage-3d');
  const data = await parseJsonResponse<{ stage: Stage3DSettings }>(resp);
  return data.stage;
}

export async function updateStage3DSettings(
  stage: Stage3DSettings,
  token: string,
): Promise<Stage3DSettings> {
  const resp = await fetch('/api/admin/stage-3d', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(stage),
  });
  const data = await parseJsonResponse<{ stage: Stage3DSettings }>(resp);
  return data.stage;
}

export async function submitServiceInquiry(payload: {
  name: string;
  contactMethod: InquiryContactMethod;
  contactValue: string;
  serviceId: string;
  targetScope?: string;
  urgency: InquiryUrgency;
  message: string;
  authorized: boolean;
  companyWebsite?: string; // honeypot
}): Promise<{
  ok: boolean;
  id?: string;
  referenceCode: string;
  cloudSynced?: boolean;
  inquiry?: ServiceInquiry;
  message: string;
}> {
  const resp = await fetch('/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}

export async function submitAppFeedback(
  appId: string,
  payload: {
    comment: string;
    name?: string;
    email?: string;
    rating?: number;
    website?: string; // honeypot
  },
): Promise<{
  ok: boolean;
  id?: string;
  referenceCode: string;
  cloudSynced?: boolean;
  inquiry?: ServiceInquiry;
  message: string;
}> {
  const resp = await fetch(`/api/apps/${encodeURIComponent(appId)}/feedback`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}

export async function fetchPublicAppReviews(appId: string): Promise<{
  reviews: PublicAppReview[];
  summary: { totalCount: number; ratedCount: number; averageRating: number | null };
}> {
  const resp = await fetch(`/api/apps/${encodeURIComponent(appId)}/reviews`);
  return parseJsonResponse(resp);
}

export async function fetchAdminInquiries(
  token: string,
): Promise<{ inquiries: ServiceInquiry[]; unreadCount: number }> {
  const resp = await fetch('/api/admin/inquiries', {
    headers: authHeaders(token),
  });
  return parseJsonResponse(resp);
}

export async function updateAdminInquiry(
  id: string,
  patch: {
    status?: InquiryStatus;
    adminNote?: string;
    trackingNote?: string;
    paymentVerified?: boolean;
    isPublic?: boolean;
  },
  token: string,
): Promise<ServiceInquiry> {
  const resp = await fetch(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(patch),
  });
  const data = await parseJsonResponse<{ inquiry: ServiceInquiry }>(resp);
  return data.inquiry;
}

export async function submitAppRequest(payload: {
  kind?: 'app_request' | 'bug_report';
  name: string;
  contactMethod: InquiryContactMethod;
  contactValue: string;
  appTitle: string;
  platformFocus: string;
  appId?: string;
  appVersion?: string;
  deviceModel?: string;
  androidVersion?: string;
  urgency: InquiryUrgency;
  description: string;
  companyWebsite?: string;
}): Promise<{
  ok: boolean;
  id?: string;
  referenceCode: string;
  cloudSynced?: boolean;
  inquiry?: ServiceInquiry;
  message: string;
}> {
  const resp = await fetch('/api/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}

export async function deleteAdminInquiry(id: string, token: string): Promise<void> {
  const resp = await fetch(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  await parseJsonResponse<{ ok: boolean }>(resp);
}

// ---------------- CYBERSECURITY SERVICES ----------------

export async function fetchPublicServices(): Promise<CyberService[]> {
  const resp = await fetch('/api/services');
  const data = await parseJsonResponse<{ services: CyberService[] }>(resp);
  return data.services;
}

export async function createAdminService(
  input: CyberServiceInput,
  token: string,
): Promise<{ service: CyberService; services: CyberService[] }> {
  const resp = await fetch('/api/admin/services', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(input),
  });
  return parseJsonResponse(resp);
}

export async function updateAdminService(
  id: string,
  input: CyberServiceInput,
  token: string,
): Promise<{ service: CyberService; services: CyberService[] }> {
  const resp = await fetch(`/api/admin/services/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(input),
  });
  return parseJsonResponse(resp);
}

export async function deleteAdminService(id: string, token: string): Promise<CyberService[]> {
  const resp = await fetch(`/api/admin/services/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  const data = await parseJsonResponse<{ ok: boolean; services: CyberService[] }>(resp);
  return data.services;
}

// ---------------- CYBER SAFETY & TECH GUIDES ----------------

export async function fetchPublicGuides(): Promise<SafetyGuide[]> {
  const resp = await fetch('/api/guides');
  const data = await parseJsonResponse<{ guides: SafetyGuide[] }>(resp);
  return data.guides;
}

export async function fetchAdminGuides(token: string): Promise<SafetyGuide[]> {
  const resp = await fetch('/api/admin/guides', {
    headers: authHeaders(token),
  });
  const data = await parseJsonResponse<{ guides: SafetyGuide[] }>(resp);
  return data.guides;
}

export async function createAdminGuide(
  input: SafetyGuideInput,
  token: string,
): Promise<{ guide: SafetyGuide; guides: SafetyGuide[] }> {
  const resp = await fetch('/api/admin/guides', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(input),
  });
  return parseJsonResponse(resp);
}

export async function updateAdminGuide(
  id: string,
  input: SafetyGuideInput,
  token: string,
): Promise<{ guide: SafetyGuide; guides: SafetyGuide[] }> {
  const resp = await fetch(`/api/admin/guides/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(input),
  });
  return parseJsonResponse(resp);
}

export async function deleteAdminGuide(id: string, token: string): Promise<SafetyGuide[]> {
  const resp = await fetch(`/api/admin/guides/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  const data = await parseJsonResponse<{ ok: boolean; guides: SafetyGuide[] }>(resp);
  return data.guides;
}

// ---------------- A-Z SITE CONTENT CMS ----------------

export async function fetchSiteContent(): Promise<SiteContentSettings> {
  const resp = await fetch('/api/site-content');
  const data = await parseJsonResponse<{ content: SiteContentSettings }>(resp);
  return data.content;
}

export async function updateSiteContent(
  content: SiteContentSettings,
  token: string,
): Promise<SiteContentSettings> {
  const resp = await fetch('/api/admin/site-content', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(content),
  });
  const data = await parseJsonResponse<{ content: SiteContentSettings }>(resp);
  return data.content;
}

export async function resetSiteContent(token: string): Promise<SiteContentSettings> {
  const resp = await fetch('/api/admin/site-content/reset', {
    method: 'POST',
    headers: authHeaders(token),
  });
  const data = await parseJsonResponse<{ content: SiteContentSettings }>(resp);
  return data.content;
}

export async function uploadAdminAvatar(
  file: File,
  token: string,
): Promise<{ avatarUrl: string; content: SiteContentSettings }> {
  const form = new FormData();
  form.append('avatar', file);
  const resp = await fetch('/api/admin/site-content/avatar', {
    method: 'POST',
    headers: authHeaders(token),
    body: form,
  });
  return parseJsonResponse(resp);
}

// ---------------- SHOP MODULE ----------------

export async function fetchPublicShop(): Promise<{
  config: ShopConfig;
  products: ShopProduct[];
}> {
  const resp = await fetch('/api/shop');
  return parseJsonResponse(resp);
}

export async function fetchAdminShop(token: string): Promise<{
  config: ShopConfig;
  products: ShopProduct[];
}> {
  const resp = await fetch('/api/admin/shop', {
    headers: authHeaders(token),
  });
  return parseJsonResponse(resp);
}

export async function updateAdminShopConfig(
  config: ShopConfig,
  token: string,
): Promise<ShopConfig> {
  const resp = await fetch('/api/admin/shop/config', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(config),
  });
  const data = await parseJsonResponse<{ config: ShopConfig }>(resp);
  return data.config;
}

export async function createAdminShopProduct(
  input: ShopProductInput,
  token: string,
): Promise<{ product: ShopProduct; products: ShopProduct[] }> {
  const resp = await fetch('/api/admin/shop/products', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(input),
  });
  return parseJsonResponse(resp);
}

export async function updateAdminShopProduct(
  id: string,
  input: ShopProductInput,
  token: string,
): Promise<{ product: ShopProduct; products: ShopProduct[] }> {
  const resp = await fetch(`/api/admin/shop/products/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(input),
  });
  return parseJsonResponse(resp);
}

export async function deleteAdminShopProduct(
  id: string,
  token: string,
): Promise<ShopProduct[]> {
  const resp = await fetch(`/api/admin/shop/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  const data = await parseJsonResponse<{ ok: boolean; products: ShopProduct[] }>(resp);
  return data.products;
}

export async function submitShopOrderInquiry(payload: {
  name: string;
  contactMethod: InquiryContactMethod;
  contactValue: string;
  location?: string;
  productId?: string;
  productTitle?: string;
  sectorName?: string;
  priceText?: string;
  variantNote?: string;
  couponCode?: string;
  deliveryZone?: 'inside_dhaka' | 'outside_dhaka';
  paymentMethod?: 'cod' | 'bkash' | 'nagad' | 'rocket';
  paymentSenderNumber?: string;
  paymentTrxId?: string;
  customerUid?: string;
  items?: ShopCartItem[];
  message?: string;
  companyWebsite?: string;
}): Promise<{
  ok: boolean;
  id?: string;
  referenceCode: string;
  cloudSynced?: boolean;
  inquiry?: ServiceInquiry;
  message: string;
}> {
  const resp = await fetch('/api/shop/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}

export async function trackShopOrder(refCode: string): Promise<OrderTrackingStatus> {
  const resp = await fetch(`/api/shop/orders/track/${encodeURIComponent(refCode.trim())}`);
  const data = await parseJsonResponse<{ tracking: OrderTrackingStatus }>(resp);
  return data.tracking;
}

export async function cancelShopOrder(
  refCode: string,
  reason?: string,
): Promise<{
  ok: boolean;
  cloudSynced?: boolean;
  tracking: OrderTrackingStatus;
  inquiry: ServiceInquiry;
}> {
  const resp = await fetch(`/api/shop/orders/${encodeURIComponent(refCode.trim())}/cancel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...(reason?.trim() ? { reason: reason.trim() } : {}) }),
  });
  return parseJsonResponse(resp);
}

export async function submitOrderReturnRequest(
  refCode: string,
  payload: {
    requestType?: 'return' | 'warranty' | 'exchange';
    reason: string;
    name?: string;
    contactMethod?: InquiryContactMethod;
    contactValue?: string;
    customerUid?: string;
  },
): Promise<{
  ok: boolean;
  id?: string;
  referenceCode: string;
  cloudSynced?: boolean;
  inquiry?: ServiceInquiry;
  message: string;
}> {
  const resp = await fetch(`/api/shop/orders/${encodeURIComponent(refCode.trim())}/return`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}

export async function validateShopCoupon(
  code: string,
  subtotalAmount?: number,
): Promise<{ coupon: ShopCoupon; discountAmount?: number; finalTotal?: number }> {
  const resp = await fetch('/api/shop/coupons/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, ...(subtotalAmount ? { subtotalAmount } : {}) }),
  });
  return parseJsonResponse(resp);
}

export async function fetchAdminShopCoupons(token: string): Promise<ShopCoupon[]> {
  const resp = await fetch('/api/admin/shop/coupons', {
    headers: authHeaders(token),
  });
  const data = await parseJsonResponse<{ coupons: ShopCoupon[] }>(resp);
  return data.coupons;
}

export async function createAdminShopCoupon(
  payload: Omit<ShopCoupon, 'usedCount' | 'createdAt' | 'updatedAt'>,
  token: string,
): Promise<{ coupon: ShopCoupon; coupons: ShopCoupon[] }> {
  const resp = await fetch('/api/admin/shop/coupons', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}

export async function updateAdminShopCoupon(
  code: string,
  patch: Partial<Omit<ShopCoupon, 'code' | 'usedCount' | 'createdAt' | 'updatedAt'>>,
  token: string,
): Promise<{ coupon: ShopCoupon; coupons: ShopCoupon[] }> {
  const resp = await fetch(`/api/admin/shop/coupons/${encodeURIComponent(code)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(patch),
  });
  return parseJsonResponse(resp);
}

export async function deleteAdminShopCoupon(code: string, token: string): Promise<ShopCoupon[]> {
  const resp = await fetch(`/api/admin/shop/coupons/${encodeURIComponent(code)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  const data = await parseJsonResponse<{ ok: boolean; coupons: ShopCoupon[] }>(resp);
  return data.coupons;
}

export async function fetchPublicShopReviews(): Promise<PublicAppReview[]> {
  const resp = await fetch('/api/shop/reviews');
  const data = await parseJsonResponse<{ reviews: PublicAppReview[] }>(resp);
  return data.reviews;
}

export async function fetchAllPublicTestimonials(): Promise<PublicAppReview[]> {
  const resp = await fetch('/api/reviews');
  const data = await parseJsonResponse<{ reviews: PublicAppReview[] }>(resp);
  return data.reviews;
}

export async function fetchAdminActivityLogs(token: string): Promise<AdminActivityLog[]> {
  const resp = await fetch('/api/admin/activity-logs', {
    headers: authHeaders(token),
  });
  const data = await parseJsonResponse<{ logs: AdminActivityLog[] }>(resp);
  return data.logs;
}

export async function createAdminActivityLog(
  payload: Omit<AdminActivityLog, 'id' | 'createdAt'>,
  token: string,
): Promise<{ log: AdminActivityLog; logs: AdminActivityLog[] }> {
  const resp = await fetch('/api/admin/activity-logs', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(token),
    },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}

export async function submitShopProductReview(
  productId: string,
  payload: {
    productTitle: string;
    sectorName: string;
    name: string;
    email?: string;
    rating?: number;
    comment: string;
    companyWebsite?: string;
  },
): Promise<{
  ok: boolean;
  id?: string;
  referenceCode: string;
  cloudSynced?: boolean;
  inquiry?: ServiceInquiry;
  message: string;
}> {
  const resp = await fetch(`/api/shop/products/${encodeURIComponent(productId)}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(resp);
}
