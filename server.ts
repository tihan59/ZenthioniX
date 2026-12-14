import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';
import { SEED_APPS } from './src/data/seedApps.ts';
import { CYBER_SERVICES } from './src/data/cyberServices.ts';
import { STARTER_SAFETY_GUIDES } from './src/data/safetyGuides.ts';
import { STARTER_SHOP_PRODUCTS } from './src/data/shopCatalog.ts';
import { cloneDefaultSiteContent } from './src/data/defaultSiteContent.ts';
import {
  buildApkDownloadFilename,
  formatFileSize,
  isSafeHttpsUrl,
  isSafeIconUrl,
  isValidApkFilename,
  isValidCategory,
  normalizeVersion,
  sanitizeAppPermissions,
  slugifyAppName,
  validateAppForm,
} from './src/utils/apkHelpers.ts';
import { buildAppEmbeddingText, rankBySimilarity } from './src/utils/similarity.ts';
import { validateAppFeedback } from './src/utils/feedbackHelpers.ts';
import {
  MAX_SCREENSHOTS,
  MAX_SCREENSHOT_BYTES,
  filterAllPublicShopReviews,
  filterPublicReviewsForApp,
  isSafeScreenshotUrl,
  reconcileKeptScreenshots,
  summarizeReviewRatings,
  toShopReviewTargetId,
} from './src/utils/reviewHelpers.ts';
import {
  buildRobotsTxt,
  buildSitemapXml,
  injectSeoMetaIntoHtml,
  normalizeSiteUrl,
} from './src/utils/seo.ts';
import {
  MAX_CYBER_SERVICES,
  isValidCyberServiceRecord,
  slugifyServiceId,
  validateCyberServiceInput,
} from './src/utils/serviceHelpers.ts';
import {
  MAX_SAFETY_GUIDES,
  isValidSafetyGuideRecord,
  sanitizeSafetyGuide,
  slugifyGuideId,
  validateSafetyGuideInput,
} from './src/utils/guideHelpers.ts';
import {
  MAX_SHOP_CART_ITEMS,
  MAX_SHOP_COUPONS,
  MAX_SHOP_ITEM_QTY,
  MAX_SHOP_PRODUCTS,
  buildUniqueShopProductId,
  calculateCouponDiscount,
  calculateDeliveryFee,
  canCustomerCancelOrder,
  canCustomerRequestReturn,
  cloneDefaultShopConfig,
  computeShopCartTotals,
  formatCartOrderSummary,
  formatOrderPaymentLabel,
  getOrderStageInfo,
  normalizeCouponCode,
  parsePriceNumericValue,
  sanitizeShopConfig,
  sanitizeShopCoupon,
  sanitizeShopProduct,
  validateShopCouponInput,
  validateShopPaymentInput,
  validateShopProductInput,
} from './src/utils/shopHelpers.ts';
import { sanitizeSiteContent } from './src/utils/siteContentHelpers.ts';
import {
  recordDownloadInBuckets,
  sanitizeDailyDownloadRecords,
} from './src/utils/downloadStatsHelpers.ts';
import {
  appendArchivedVersion,
  buildVersionEntryId,
  buildVersionTimeline,
  createVersionSnapshotFromApp,
  shouldArchivePreviousRelease,
  validateVersionEntryInput,
} from './src/utils/versionHistoryHelpers.ts';
import { buildSampleApkBuffer } from './src/server/apkZip.ts';
import {
  deleteAppFromFirestoreAdmin,
  deleteInquiryFromFirestoreAdmin,
  deleteServerMediaFromFirestoreAdmin,
  hydrateServerDataFromFirestoreAdmin,
  isServerCloudSyncAvailable,
  loadAdminAuthFromFirestoreAdmin,
  loadServerMediaFromFirestoreAdmin,
  refreshServerCloudSyncStatus,
  saveServerMediaToFirestoreAdmin,
  syncAdminAuthToFirestoreAdmin,
  syncAdminLogToFirestoreAdmin,
  syncAppToFirestoreAdmin,
  syncContactSettingsToFirestoreAdmin,
  syncDownloadStatsDayToFirestoreAdmin,
  syncGuidesToFirestoreAdmin,
  syncInquiryToFirestoreAdmin,
  syncServicesToFirestoreAdmin,
  syncShopConfigToFirestoreAdmin,
  syncShopCouponsToFirestoreAdmin,
  syncShopProductsToFirestoreAdmin,
  syncSiteContentToFirestoreAdmin,
  syncStage3DSettingsToFirestoreAdmin,
  type HydrationTargets,
  type MediaBucket,
} from './src/server/firestoreAdminSync.ts';
import {
  DEFAULT_CONTACT_SETTINGS,
  DEFAULT_STAGE_3D_SETTINGS,
  type AccentColor,
  type AdminActivityLog,
  type AppRelease,
  type AppVersionEntry,
  type CameraPreset,
  type ChassisFinish,
  type CyberService,
  type DailyDownloadRecord,
  type DeliveryZone,
  type InquiryContactMethod,
  type InquiryStatus,
  type InquiryUrgency,
  type OrderTrackingStatus,
  type PublicAppReview,
  type SafetyGuide,
  type ServiceInquiry,
  type ShopConfig,
  type ShopCoupon,
  type ShopPaymentMethod,
  type ShopProduct,
  type SiteContactSettings,
  type SiteContentSettings,
  type Stage3DSettings,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const DATA_DIR = path.resolve(__dirname, 'data');
const STORAGE_DIR = path.resolve(__dirname, 'storage');
const APKS_DIR = path.resolve(STORAGE_DIR, 'apks');
const ICONS_DIR = path.resolve(STORAGE_DIR, 'icons');
const SCREENSHOTS_DIR = path.resolve(STORAGE_DIR, 'screenshots');
const BRANDING_DIR = path.resolve(STORAGE_DIR, 'branding');
const ASSETS_IMAGES_DIR = path.resolve(__dirname, 'src', 'assets', 'images');
const DIST_IMAGES_DIR = path.resolve(__dirname, 'dist', 'src', 'assets', 'images');
const CATALOG_FILE = path.resolve(DATA_DIR, 'catalog.json');
const ADMIN_AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');
const SETTINGS_FILE = path.resolve(DATA_DIR, 'site-settings.json');
const STAGE_3D_FILE = path.resolve(DATA_DIR, 'stage-3d.json');
const INQUIRIES_FILE = path.resolve(DATA_DIR, 'inquiries.json');
const SERVICES_FILE = path.resolve(DATA_DIR, 'services.json');
const GUIDES_FILE = path.resolve(DATA_DIR, 'guides.json');
const SHOP_CONFIG_FILE = path.resolve(DATA_DIR, 'shop-config.json');
const SHOP_PRODUCTS_FILE = path.resolve(DATA_DIR, 'shop-products.json');
const SHOP_COUPONS_FILE = path.resolve(DATA_DIR, 'shop-coupons.json');
const SITE_CONTENT_FILE = path.resolve(DATA_DIR, 'site-content.json');
const DOWNLOAD_STATS_FILE = path.resolve(DATA_DIR, 'download-stats.json');
const ADMIN_LOGS_FILE = path.resolve(DATA_DIR, 'admin-logs.json');
const FIREBASE_CONFIG_FILE = path.resolve(__dirname, 'firebase-applet-config.json');

const BOOTSTRAP_ADMIN_USERNAME = (
  process.env.ADMIN_USERNAME ||
  process.env.ADMIN_EMAIL ||
  'zenthionix'
)
  .trim()
  .toLowerCase();

const USERNAME_RE = /^[a-zA-Z0-9._-]{3,32}$/;
const APK_MIME = 'application/vnd.android.package-archive';
const MAX_APK_BYTES = 250 * 1024 * 1024; // 250 MB
const MAX_ICON_BYTES = 5 * 1024 * 1024; // 5 MB
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const SAFE_BASENAME_RE = /^[a-zA-Z0-9._-]+$/;

// Ensure directories exist
for (const dir of [DATA_DIR, STORAGE_DIR, APKS_DIR, ICONS_DIR, SCREENSHOTS_DIR, BRANDING_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

// Read Firebase projectId for ID token verification if provisioned
let firebaseProjectId = '';
try {
  if (fs.existsSync(FIREBASE_CONFIG_FILE)) {
    const raw = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_FILE, 'utf8'));
    if (typeof raw?.projectId === 'string') {
      firebaseProjectId = raw.projectId;
    }
  }
} catch {
  firebaseProjectId = '';
}

// Ephemeral HMAC key fallback when SESSION_SECRET is unset
const SESSION_SECRET = process.env.SESSION_SECRET
  ? Buffer.from(process.env.SESSION_SECRET, 'utf8')
  : crypto.randomBytes(32);

interface StoredAdminAuth {
  username: string;
  salt: string;
  hash: string;
  claimedAt: string;
}

interface ActiveSession {
  username: string;
  expiresAt: number;
}

const activeSessions = new Map<string, ActiveSession>();

// Lightweight IP rate limiter for auth routes
const authAttempts = new Map<string, { count: number; resetAt: number }>();
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 20;

function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(ip, { count: 1, resetAt: now + AUTH_WINDOW_MS });
    return true;
  }
  if (entry.count >= AUTH_MAX_ATTEMPTS) return false;
  entry.count += 1;
  return true;
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPassword(password: string, stored: StoredAdminAuth): boolean {
  const derived = crypto.scryptSync(password, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function readStoredAdminAuth(): StoredAdminAuth | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const data = JSON.parse(fs.readFileSync(ADMIN_AUTH_FILE, 'utf8'));
    const rawUser =
      typeof data?.username === 'string'
        ? data.username
        : typeof data?.email === 'string'
          ? data.email
          : '';
    if (
      data &&
      rawUser &&
      typeof data.salt === 'string' &&
      typeof data.hash === 'string'
    ) {
      return {
        username: rawUser,
        salt: data.salt,
        hash: data.hash,
        claimedAt: typeof data.claimedAt === 'string' ? data.claimedAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function isEnvAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
}

function mintSessionToken(username: string): string {
  const id = crypto.randomBytes(24).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(id).digest('base64url');
  const token = `${id}.${sig}`;
  activeSessions.set(token, { username, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function verifyServerSessionToken(token: string): ActiveSession | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [id, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(id).digest('base64url');
  if (!constantTimeStringEqual(sig, expectedSig)) return null;
  const session = activeSessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    activeSessions.delete(token);
    return null;
  }
  return session;
}

const FIREBASE_ADMIN_EMAIL = 'zenthionixhelp@gmail.com';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedGoogleCerts && cachedGoogleCerts.expiresAt > now) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error('Failed to fetch Google Firebase verification certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheHeader = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheHeader.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  cachedGoogleCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}

async function verifyFirebaseIdToken(
  token: string,
): Promise<{ username: string; provider: 'firebase' } | null> {
  if (!firebaseProjectId || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      return null;
    }

    let certs = await getGooglePublicCerts(false);
    let certPem = certs[header.kid];
    if (!certPem) {
      certs = await getGooglePublicCerts(true);
      certPem = certs[header.kid];
    }
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(certPem, sigBuf)) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== firebaseProjectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) return null;
    if (typeof payload.sub !== 'string' || payload.sub.length === 0) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
    if (payload.email_verified !== true) return null;
    if (
      typeof payload.email !== 'string' ||
      payload.email.toLowerCase() !== FIREBASE_ADMIN_EMAIL
    ) {
      return null;
    }

    return { username: payload.email.toLowerCase(), provider: 'firebase' };
  } catch {
    return null;
  }
}

interface AuthenticatedRequest extends Request {
  adminUsername?: string;
  authProvider?: 'server' | 'firebase';
}

async function resolveAdminAuth(
  req: Request,
): Promise<{ username: string; provider: 'server' | 'firebase' } | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  if (!token) return null;

  const serverSession = verifyServerSessionToken(token);
  if (serverSession) {
    return { username: serverSession.username, provider: 'server' };
  }

  return verifyFirebaseIdToken(token);
}

async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authResult = await resolveAdminAuth(req);
  if (!authResult) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  req.adminUsername = authResult.username;
  req.authProvider = authResult.provider;
  next();
}

// Persistent catalog storage (seeded once with realistic ZenthioniX apps including FaizoWorld)
function loadCatalog(): AppRelease[] {
  try {
    if (fs.existsSync(CATALOG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        return parsed as AppRelease[];
      }
    }
  } catch (err) {
    console.error('Failed to read catalog.json, initializing seed catalog:', err);
  }
  const initial = SEED_APPS.map((item) => ({ ...item }));
  saveCatalog(initial);
  return initial;
}

function saveCatalog(apps: AppRelease[]): void {
  const tmpFile = `${CATALOG_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(apps, null, 2), 'utf8');
  fs.renameSync(tmpFile, CATALOG_FILE);
}

function loadDownloadStats(): DailyDownloadRecord[] {
  try {
    if (!fs.existsSync(DOWNLOAD_STATS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(DOWNLOAD_STATS_FILE, 'utf8'));
    return sanitizeDailyDownloadRecords(parsed);
  } catch (err) {
    console.error('Failed to read download-stats.json:', err);
    return [];
  }
}

function saveDownloadStats(records: DailyDownloadRecord[]): void {
  const tmpFile = `${DOWNLOAD_STATS_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(records, null, 2), 'utf8');
  fs.renameSync(tmpFile, DOWNLOAD_STATS_FILE);
}

function recordDownloadStat(appId: string): DailyDownloadRecord[] {
  const next = recordDownloadInBuckets(loadDownloadStats(), appId);
  saveDownloadStats(next);
  const todayKey = new Date().toISOString().slice(0, 10);
  const todayRec = next.find((r) => r.date === todayKey) ?? next[next.length - 1];
  if (todayRec) {
    void syncDownloadStatsDayToFirestoreAdmin(todayRec);
  }
  return next;
}

// Path confinement helper
function resolveConfinedPath(baseDir: string, unsafeFilename: string): string | null {
  const base = path.basename(unsafeFilename);
  if (!base || !SAFE_BASENAME_RE.test(base)) return null;
  const resolved = path.resolve(baseDir, base);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

// Inspect magic bytes for uploaded images (PNG, JPEG, WebP)
function detectImageMime(buf: Buffer): 'image/png' | 'image/jpeg' | 'image/webp' | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

function extensionForImageMime(mime: 'image/png' | 'image/jpeg' | 'image/webp'): string {
  if (mime === 'image/png') return '.png';
  if (mime === 'image/webp') return '.webp';
  return '.jpg';
}

function computeFileSha256(filePath: string): string {
  const hash = crypto.createHash('sha256');
  const data = fs.readFileSync(filePath);
  hash.update(data);
  return hash.digest('hex');
}

function mediaBucketForDir(baseDir: string): MediaBucket | null {
  const resolved = path.resolve(baseDir);
  if (resolved === path.resolve(ICONS_DIR)) return 'icons';
  if (resolved === path.resolve(SCREENSHOTS_DIR)) return 'screenshots';
  if (resolved === path.resolve(BRANDING_DIR)) return 'branding';
  return null;
}

function safeUnlink(baseDir: string, filename: string): void {
  const target = resolveConfinedPath(baseDir, filename);
  if (target && fs.existsSync(target)) {
    try {
      fs.unlinkSync(target);
    } catch {
      // ignore cleanup error
    }
  }
  const bucket = mediaBucketForDir(baseDir);
  if (bucket && filename) {
    void deleteServerMediaFromFirestoreAdmin(bucket, path.basename(filename));
  }
}

function parseScreenshotUrlCandidates(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item): item is string => typeof item === 'string')
          .map((u) => u.trim())
          .filter(Boolean);
      }
    } catch {
      // fallback to newline/comma splitting below
    }
  }
  return trimmed
    .split(/[\n,]+/)
    .map((u) => u.trim())
    .filter(Boolean);
}

// Multer setup (temp storage inside storage/apks or memory for small search images)
const uploadDisk = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, STORAGE_DIR);
    },
    filename: (_req, _file, cb) => {
      cb(null, `tmp-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`);
    },
  }),
  limits: {
    fileSize: MAX_APK_BYTES,
    files: 2 + MAX_SCREENSHOTS,
  },
});

const uploadSearchImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 4 * 1024 * 1024,
    files: 1,
  },
});

const uploadBrandingImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_ICON_BYTES,
    files: 1,
  },
});

function cleanupTempFiles(files?: Record<string, Express.Multer.File[]>): void {
  if (!files) return;
  for (const list of Object.values(files)) {
    for (const f of list) {
      if (f.path && fs.existsSync(f.path)) {
        try {
          fs.unlinkSync(f.path);
        } catch {
          // ignore
        }
      }
    }
  }
}

// Server-side Gemini client for gemini-embedding-2
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable Smart Search.',
    );
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Normalize / combine one or more returned embedding vectors into a single unit vector
function extractNormalizedVector(
  embeddings: Array<{ values?: number[] }> | undefined,
): number[] {
  if (!embeddings || embeddings.length === 0) {
    throw new Error('Embedding response was empty.');
  }
  const valid = embeddings
    .map((e) => e.values)
    .filter((v): v is number[] => Array.isArray(v) && v.length > 0);
  if (valid.length === 0) {
    throw new Error('Embedding response did not contain numeric vectors.');
  }
  const dim = valid[0].length;
  const combined = new Array<number>(dim).fill(0);
  for (const vec of valid) {
    if (vec.length !== dim) continue;
    for (let i = 0; i < dim; i++) {
      combined[i] += vec[i];
    }
  }
  let normSq = 0;
  for (let i = 0; i < dim; i++) {
    normSq += combined[i] * combined[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < dim; i++) {
      combined[i] /= norm;
    }
  }
  return combined;
}

// Read an app's icon bytes safely for multimodal gemini-embedding-2 indexing
function readAppIconForEmbedding(
  iconUrl: string,
): { data: string; mimeType: 'image/png' | 'image/jpeg' | 'image/webp' } | null {
  if (!iconUrl || !isSafeIconUrl(iconUrl)) return null;
  let resolved: string | null = null;
  if (iconUrl.startsWith('/src/assets/images/')) {
    const filename = iconUrl.slice('/src/assets/images/'.length);
    resolved =
      resolveConfinedPath(ASSETS_IMAGES_DIR, filename) ||
      resolveConfinedPath(DIST_IMAGES_DIR, filename);
    if (resolved && !fs.existsSync(resolved)) {
      resolved = resolveConfinedPath(DIST_IMAGES_DIR, filename);
    }
  } else if (iconUrl.startsWith('/api/icons/')) {
    const filename = iconUrl.slice('/api/icons/'.length);
    resolved = resolveConfinedPath(ICONS_DIR, filename);
  }
  if (!resolved || !fs.existsSync(resolved)) return null;
  try {
    const stats = fs.statSync(resolved);
    if (stats.size > 2 * 1024 * 1024) return null;
    const buf = fs.readFileSync(resolved);
    const mimeType = detectImageMime(buf);
    if (!mimeType) return null;
    return { data: buf.toString('base64'), mimeType };
  } catch {
    return null;
  }
}

// In-memory embedding cache keyed by appId
const embeddingCache = new Map<string, { fingerprint: string; vector: number[] }>();

async function embedMultimodalContent(
  ai: GoogleGenAI,
  text?: string,
  image?: { data: string; mimeType: string } | null,
): Promise<number[]> {
  const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];
  if (text && text.trim().length > 0) {
    parts.push({ text: text.trim() });
  }
  if (image) {
    parts.push({
      inlineData: {
        data: image.data,
        mimeType: image.mimeType,
      },
    });
  }
  if (parts.length === 0) {
    throw new Error('Provide a text query or an image to compute embeddings.');
  }

  const result = await ai.models.embedContent({
    model: 'gemini-embedding-2',
    contents: { parts },
  });

  return extractNormalizedVector(result.embeddings);
}

async function getAppEmbedding(ai: GoogleGenAI, app: AppRelease): Promise<number[]> {
  const fingerprint = `${app.updatedAt}|${app.name}|${app.version}|${app.category}|${app.description}|${app.iconUrl}`;
  const cached = embeddingCache.get(app.id);
  if (cached && cached.fingerprint === fingerprint) {
    return cached.vector;
  }

  const text = buildAppEmbeddingText(app);
  const iconData = readAppIconForEmbedding(app.iconUrl);
  const vector = await embedMultimodalContent(ai, text, iconData);
  embeddingCache.set(app.id, { fingerprint, vector });
  return vector;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key was rejected. Please verify your key in Settings > Secrets.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Embedding quota temporarily exceeded. Please retry shortly or check your API tier in Settings > Secrets.',
    };
  }
  if (raw.includes('404') || raw.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: 'The gemini-embedding-2 model returned not found for this API key.',
    };
  }
  return { status: 502, message: `Smart search error: ${raw}` };
}

function sanitizeAccent(raw: unknown): AccentColor {
  if (raw === 'cyan' || raw === 'violet' || raw === 'orange') return raw;
  return 'cyan';
}

function parseBool(raw: unknown, fallback: boolean): boolean {
  if (typeof raw === 'boolean') return raw;
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  return fallback;
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  // Basic security headers (never block iframe embedding via X-Frame-Options)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Hydrate persistent state from Cloud Firestore (when server Admin IAM is enabled) before loading catalog
  const hydrationTargets: HydrationTargets = {
    adminAuthFile: ADMIN_AUTH_FILE,
    catalogFile: CATALOG_FILE,
    settingsFile: SETTINGS_FILE,
    stage3DFile: STAGE_3D_FILE,
    siteContentFile: SITE_CONTENT_FILE,
    servicesFile: SERVICES_FILE,
    guidesFile: GUIDES_FILE,
    shopConfigFile: SHOP_CONFIG_FILE,
    shopProductsFile: SHOP_PRODUCTS_FILE,
    shopCouponsFile: SHOP_COUPONS_FILE,
    inquiriesFile: INQUIRIES_FILE,
    downloadStatsFile: DOWNLOAD_STATS_FILE,
    adminLogsFile: ADMIN_LOGS_FILE,
    mediaDirs: {
      iconsDir: ICONS_DIR,
      screenshotsDir: SCREENSHOTS_DIR,
      brandingDir: BRANDING_DIR,
    },
  };
  const hydrationPromise = hydrateServerDataFromFirestoreAdmin(hydrationTargets).catch(() => false);
  await Promise.race([
    hydrationPromise,
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 4000)),
  ]);

  // Initialize catalog once at startup
  loadCatalog();

  const ensureStoredAdminAuthSynced = async (): Promise<StoredAdminAuth | null> => {
    await Promise.race([
      hydrationPromise,
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1500)),
    ]);
    const cloudReady = await refreshServerCloudSyncStatus();
    if (cloudReady) {
      const remote = await loadAdminAuthFromFirestoreAdmin();
      if (remote) {
        const local = readStoredAdminAuth();
        if (
          !local ||
          local.username !== remote.username ||
          local.salt !== remote.salt ||
          local.hash !== remote.hash
        ) {
          const tmpPath = `${ADMIN_AUTH_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
          fs.writeFileSync(tmpPath, JSON.stringify(remote, null, 2), { encoding: 'utf8', mode: 0o600 });
          fs.renameSync(tmpPath, ADMIN_AUTH_FILE);
        }
        return remote;
      }
    }
    return readStoredAdminAuth();
  };

  // ---------------- AUTH ROUTES ----------------

  app.get('/api/auth/status', async (req, res) => {
    const envManaged = isEnvAdminConfigured();
    const stored = await ensureStoredAdminAuthSynced();
    const configured = envManaged || Boolean(stored);
    const current = await resolveAdminAuth(req);
    res.json({
      configured,
      needsSetup: !configured,
      envManaged,
      serverCloudSync: isServerCloudSyncAvailable(),
      authenticated: Boolean(current),
      username: current?.username || null,
      authProvider: current?.provider || null,
      localUsername: current
        ? stored?.username || (envManaged ? BOOTSTRAP_ADMIN_USERNAME : null)
        : null,
    });
  });

  // One-time first-run admin setup when ADMIN_PASSWORD env var is unset and unclaimed
  app.post('/api/auth/setup', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many authentication attempts. Try again later.' });
      return;
    }

    if (isEnvAdminConfigured() || (await ensureStoredAdminAuthSynced())) {
      res.status(409).json({
        error: 'Admin account is already configured. Public sign-up is disabled.',
      });
      return;
    }

    const username =
      typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!USERNAME_RE.test(username)) {
      res.status(400).json({
        error: 'Username must be 3–32 characters using letters, numbers, dots, hyphens, or underscores.',
      });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const record: StoredAdminAuth = {
      username,
      salt,
      hash,
      claimedAt: new Date().toISOString(),
    };

    try {
      // Atomic exclusive create (`wx`) prevents race-condition double claims
      fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(record, null, 2), {
        encoding: 'utf8',
        flag: 'wx',
        mode: 0o600,
      });
    } catch {
      res.status(409).json({
        error: 'Admin account was already configured. Please sign in.',
      });
      return;
    }

    await syncAdminAuthToFirestoreAdmin(record);

    const token = mintSessionToken(username);
    res.status(201).json({ token, username, authProvider: 'server' });
  });

  app.post('/api/auth/login', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait and try again.' });
      return;
    }

    const username =
      typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const stored = await ensureStoredAdminAuthSynced();
    if (stored) {
      const userOk = constantTimeStringEqual(username, stored.username.toLowerCase());
      const passOk = verifyPassword(password, stored);
      if (!userOk || !passOk) {
        res.status(401).json({ error: 'Invalid admin username or password.' });
        return;
      }
      const token = mintSessionToken(stored.username);
      res.json({ token, username: stored.username, authProvider: 'server' });
      return;
    }

    if (isEnvAdminConfigured()) {
      const envPassword = process.env.ADMIN_PASSWORD!.trim();
      const userOk = constantTimeStringEqual(username, BOOTSTRAP_ADMIN_USERNAME);
      const passOk = constantTimeStringEqual(password, envPassword);
      if (!userOk || !passOk) {
        res.status(401).json({ error: 'Invalid admin username or password.' });
        return;
      }
      const token = mintSessionToken(BOOTSTRAP_ADMIN_USERNAME);
      res.json({ token, username: BOOTSTRAP_ADMIN_USERNAME, authProvider: 'server' });
      return;
    }

    res.status(409).json({
      error: 'No admin account has been set up yet. Complete the first-run setup above.',
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      const token = header.slice('Bearer '.length).trim();
      activeSessions.delete(token);
    }
    res.json({ ok: true });
  });

  // Update admin username & password from inside the authenticated Admin Console
  app.post('/api/auth/credentials', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many credential attempts. Please wait and try again.' });
      return;
    }

    const newUsername =
      typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';

    if (!USERNAME_RE.test(newUsername)) {
      res.status(400).json({
        error:
          'Username must be 3–32 characters using letters, numbers, dots, hyphens, or underscores.',
      });
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 128 || !newPassword.trim()) {
      res.status(400).json({
        error: 'New password must be 8–128 characters and cannot be blank spaces.',
      });
      return;
    }

    const stored = await ensureStoredAdminAuthSynced();
    const envConfigured = isEnvAdminConfigured();
    const verifyAgainstExisting = (candidate: string): boolean => {
      if (stored) return verifyPassword(candidate, stored);
      if (envConfigured) return constantTimeStringEqual(candidate, process.env.ADMIN_PASSWORD!.trim());
      return true;
    };

    if (stored || envConfigured) {
      if (req.authProvider !== 'firebase') {
        if (!currentPassword || !verifyAgainstExisting(currentPassword)) {
          res.status(401).json({ error: 'Current password is incorrect.' });
          return;
        }
      } else if (currentPassword.length > 0 && !verifyAgainstExisting(currentPassword)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    const { salt, hash } = hashPassword(newPassword);
    const record: StoredAdminAuth = {
      username: newUsername,
      salt,
      hash,
      claimedAt: stored?.claimedAt || new Date().toISOString(),
    };

    try {
      const tmpPath = `${ADMIN_AUTH_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(record, null, 2), {
        encoding: 'utf8',
        mode: 0o600,
      });
      fs.renameSync(tmpPath, ADMIN_AUTH_FILE);
    } catch {
      res.status(500).json({ error: 'Unable to save updated admin credentials.' });
      return;
    }

    await syncAdminAuthToFirestoreAdmin(record);

    // Rotate active server sessions so old credentials/tokens cannot be reused
    activeSessions.clear();
    const newToken =
      req.authProvider === 'server' ? mintSessionToken(newUsername) : null;

    res.json({
      ok: true,
      username: newUsername,
      token: newToken,
    });
  });

  // ---------------- PUBLIC CATALOG & FILE ROUTES ----------------

  app.get('/api/apps', (_req, res) => {
    const apps = loadCatalog().filter((a) => a.published);
    res.json({ apps });
  });

  app.get('/api/apps/:id', (req, res) => {
    const id = req.params.id;
    const found = loadCatalog().find((a) => (a.id === id || a.slug === id) && a.published);
    if (!found) {
      res.status(404).json({ error: 'App not found.' });
      return;
    }
    res.json({ app: found });
  });

  // Serve uploaded icons safely with confined path check
  const serveStoredMedia = async (
    bucket: MediaBucket,
    baseDir: string,
    filename: string,
    res: Response,
    notFoundMsg: string,
    invalidTypeMsg: string,
  ): Promise<void> => {
    const resolved = resolveConfinedPath(baseDir, filename);
    if (!resolved) {
      res.status(404).json({ error: notFoundMsg });
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    const mime =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : ext === '.jpg' || ext === '.jpeg'
            ? 'image/jpeg'
            : null;
    if (!mime) {
      res.status(400).json({ error: invalidTypeMsg });
      return;
    }

    if (!fs.existsSync(resolved)) {
      const restored = await loadServerMediaFromFirestoreAdmin(bucket, path.basename(resolved));
      if (!restored) {
        res.status(404).json({ error: notFoundMsg });
        return;
      }
      try {
        fs.writeFileSync(resolved, restored.buffer, { mode: 0o644 });
      } catch {
        // still serve from restored buffer even if disk write fails
      }
      res.setHeader('Content-Type', restored.mimeType || mime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.end(restored.buffer);
      return;
    }

    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    fs.createReadStream(resolved).pipe(res);
  };

  app.get('/api/icons/:filename', async (req, res) => {
    await serveStoredMedia('icons', ICONS_DIR, req.params.filename, res, 'Icon not found.', 'Invalid icon type.');
  });

  // Serve uploaded app screenshots safely with confined path check
  app.get('/api/screenshots/:filename', async (req, res) => {
    await serveStoredMedia(
      'screenshots',
      SCREENSHOTS_DIR,
      req.params.filename,
      res,
      'Screenshot not found.',
      'Invalid screenshot type.',
    );
  });

  // Serve uploaded branding / profile images safely with confined path check
  app.get('/api/branding/:filename', async (req, res) => {
    await serveStoredMedia(
      'branding',
      BRANDING_DIR,
      req.params.filename,
      res,
      'Image not found.',
      'Invalid image type.',
    );
  });

  // Direct APK file download with proper Android MIME type & Content-Disposition
  app.get('/api/apks/:id/download', async (req, res) => {
    const id = req.params.id;
    const apps = loadCatalog();
    const index = apps.findIndex((a) => a.id === id || a.slug === id);
    if (index === -1) {
      res.status(404).json({ error: 'APK release not found.' });
      return;
    }

    const appRecord = apps[index];
    if (!appRecord.published) {
      const admin = await resolveAdminAuth(req);
      if (!admin) {
        res.status(404).json({ error: 'APK release not found.' });
        return;
      }
    }

    const cleanDownloadName = buildApkDownloadFilename(appRecord.name, appRecord.version);

    // Increment persistent download counter & daily download stats
    apps[index] = {
      ...appRecord,
      downloads: (Number(appRecord.downloads) || 0) + 1,
    };
    saveCatalog(apps);
    recordDownloadStat(appRecord.id);
    void syncAppToFirestoreAdmin(apps[index]);

    // Serve real uploaded APK binary if present in storage/apks
    const storedPath = resolveConfinedPath(APKS_DIR, appRecord.apkFileName);
    if (storedPath && fs.existsSync(storedPath)) {
      res.setHeader('Content-Type', APK_MIME);
      res.setHeader('Content-Disposition', `attachment; filename="${cleanDownloadName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      const stat = fs.statSync(storedPath);
      res.setHeader('Content-Length', String(stat.size));
      fs.createReadStream(storedPath).pipe(res);
      return;
    }

    // Redirect to permanent HTTPS APK download URL if configured
    if (appRecord.externalApkUrl && isSafeHttpsUrl(appRecord.externalApkUrl, 500)) {
      res.redirect(302, appRecord.externalApkUrl);
      return;
    }

    res.setHeader('Content-Type', APK_MIME);
    res.setHeader('Content-Disposition', `attachment; filename="${cleanDownloadName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    // Otherwise serve a spec-compliant PKZIP sample APK archive immediately
    const sampleBuf = buildSampleApkBuffer({
      name: appRecord.name,
      packageId: appRecord.packageId,
      version: appRecord.version,
      category: appRecord.category,
      releaseDate: appRecord.releaseDate,
      minAndroid: appRecord.minAndroid,
      description: appRecord.description,
      releaseNotes: appRecord.releaseNotes,
    });
    res.setHeader('Content-Length', String(sampleBuf.length));
    res.end(sampleBuf);
  });

  // Public & Admin version history changelog timeline for a specific app
  app.get('/api/apps/:id/versions', async (req: Request, res: Response) => {
    const id = req.params.id;
    const found = loadCatalog().find((a) => a.id === id || a.slug === id);
    if (!found) {
      res.status(404).json({ error: 'App not found.' });
      return;
    }
    const admin = await resolveAdminAuth(req);
    if (!found.published && !admin) {
      res.status(404).json({ error: 'App not found.' });
      return;
    }
    const versions = buildVersionTimeline(found, found.versionHistory ?? [], Boolean(admin));
    res.json({ versions });
  });

  // Download a specific archived or current APK release from version history
  app.get('/api/apps/:id/versions/:versionId/download', async (req: Request, res: Response) => {
    const id = req.params.id;
    const versionId = req.params.versionId;
    const apps = loadCatalog();
    const index = apps.findIndex((a) => a.id === id || a.slug === id);
    if (index === -1) {
      res.status(404).json({ error: 'APK release not found.' });
      return;
    }

    const appRecord = apps[index];
    const admin = await resolveAdminAuth(req);
    if (!appRecord.published && !admin) {
      res.status(404).json({ error: 'APK release not found.' });
      return;
    }

    const isCurrent = versionId === 'current';
    const target = isCurrent
      ? appRecord
      : (appRecord.versionHistory ?? []).find((v) => v.id === versionId);

    if (!target || (!target.published && !admin)) {
      res.status(404).json({ error: 'Requested APK version not found.' });
      return;
    }

    const cleanDownloadName = buildApkDownloadFilename(appRecord.name, target.version);

    apps[index] = {
      ...appRecord,
      downloads: (Number(appRecord.downloads) || 0) + 1,
    };
    saveCatalog(apps);
    recordDownloadStat(appRecord.id);
    void syncAppToFirestoreAdmin(apps[index]);

    const storedPath = target.hasCustomApk
      ? resolveConfinedPath(APKS_DIR, target.apkFileName)
      : null;
    if (storedPath && fs.existsSync(storedPath)) {
      res.setHeader('Content-Type', APK_MIME);
      res.setHeader('Content-Disposition', `attachment; filename="${cleanDownloadName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      const stat = fs.statSync(storedPath);
      res.setHeader('Content-Length', String(stat.size));
      fs.createReadStream(storedPath).pipe(res);
      return;
    }

    if (target.externalApkUrl && isSafeHttpsUrl(target.externalApkUrl, 500)) {
      res.redirect(302, target.externalApkUrl);
      return;
    }

    res.setHeader('Content-Type', APK_MIME);
    res.setHeader('Content-Disposition', `attachment; filename="${cleanDownloadName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    const sampleBuf = buildSampleApkBuffer({
      name: appRecord.name,
      packageId: appRecord.packageId,
      version: target.version,
      category: appRecord.category,
      releaseDate: target.releaseDate,
      minAndroid: target.minAndroid,
      description: appRecord.description,
      releaseNotes: target.releaseNotes,
    });
    res.setHeader('Content-Length', String(sampleBuf.length));
    res.end(sampleBuf);
  });

  // Track external-URL APK downloads without blocking direct HTTPS redirect/navigation
  const downloadTrackAttempts = new Map<string, { count: number; resetAt: number }>();
  app.post('/api/apks/:id/track', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const bucket = downloadTrackAttempts.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      downloadTrackAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    } else if (bucket.count >= 40) {
      res.status(429).json({ error: 'Too many download tracking requests.' });
      return;
    } else {
      bucket.count += 1;
    }

    const id = req.params.id;
    const apps = loadCatalog();
    const index = apps.findIndex((a) => a.id === id || a.slug === id);
    if (index === -1 || !apps[index].published) {
      res.status(404).json({ error: 'APK release not found.' });
      return;
    }

    const nextCount = (Number(apps[index].downloads) || 0) + 1;
    apps[index] = {
      ...apps[index],
      downloads: nextCount,
    };
    saveCatalog(apps);
    recordDownloadStat(apps[index].id);
    void syncAppToFirestoreAdmin(apps[index]);

    res.json({ ok: true, downloads: nextCount });
  });

  // Admin: Read daily download statistics time-series
  app.get('/api/admin/download-stats', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ records: loadDownloadStats() });
  });

  // ---------------- GEMINI EMBEDDING 2 SMART SEARCH ----------------

  app.post(
    '/api/search/semantic',
    uploadSearchImage.single('image'),
    async (req: Request, res: Response) => {
      try {
        const queryText =
          typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 400) : '';
        const categoryFilter =
          typeof req.body?.category === 'string' ? req.body.category.trim() : 'All';

        let imagePayload: { data: string; mimeType: string } | null = null;
        if (req.file) {
          const detected = detectImageMime(req.file.buffer);
          if (!detected) {
            res.status(400).json({
              error: 'Unsupported image format. Upload a PNG, JPEG, or WebP screenshot/icon.',
            });
            return;
          }
          imagePayload = {
            data: req.file.buffer.toString('base64'),
            mimeType: detected,
          };
        }

        if (!queryText && !imagePayload) {
          res.status(400).json({ error: 'Enter a search query or upload an image to match apps.' });
          return;
        }

        const ai = getGeminiClient();
        const publishedApps = loadCatalog().filter((a) => {
          if (!a.published) return false;
          if (categoryFilter && categoryFilter !== 'All' && a.category !== categoryFilter) {
            return false;
          }
          return true;
        });

        if (publishedApps.length === 0) {
          res.json({
            model: 'gemini-embedding-2',
            mode: imagePayload && queryText ? 'multimodal' : imagePayload ? 'image' : 'text',
            matches: [],
          });
          return;
        }

        const [queryVector, ...appVectors] = await Promise.all([
          embedMultimodalContent(ai, queryText || undefined, imagePayload),
          ...publishedApps.map((item) => getAppEmbedding(ai, item)),
        ]);

        const ranked = rankBySimilarity(
          queryVector,
          publishedApps.map((item, idx) => ({ item, vector: appVectors[idx] })),
        );

        res.json({
          model: 'gemini-embedding-2',
          mode: imagePayload && queryText ? 'multimodal' : imagePayload ? 'image' : 'text',
          matches: ranked.map((r) => ({
            appId: r.item.id,
            score: Number(r.score.toFixed(4)),
            app: r.item,
          })),
        });
      } catch (err) {
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    },
  );

  app.get('/api/search/similar/:id', async (req: Request, res: Response) => {
    try {
      const targetId = req.params.id;
      const publishedApps = loadCatalog().filter((a) => a.published);
      const target = publishedApps.find((a) => a.id === targetId || a.slug === targetId);
      if (!target) {
        res.status(404).json({ error: 'App not found.' });
        return;
      }
      const others = publishedApps.filter((a) => a.id !== target.id);
      if (others.length === 0) {
        res.json({ model: 'gemini-embedding-2', matches: [] });
        return;
      }

      const ai = getGeminiClient();
      const [targetVec, ...otherVecs] = await Promise.all([
        getAppEmbedding(ai, target),
        ...others.map((o) => getAppEmbedding(ai, o)),
      ]);

      const ranked = rankBySimilarity(
        targetVec,
        others.map((item, idx) => ({ item, vector: otherVecs[idx] })),
        { limit: 3 },
      );

      res.json({
        model: 'gemini-embedding-2',
        matches: ranked.map((r) => ({
          appId: r.item.id,
          score: Number(r.score.toFixed(4)),
          app: r.item,
        })),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // ---------------- PROTECTED ADMIN ROUTES ----------------

  app.get('/api/admin/apps', requireAdmin, (_req, res) => {
    res.json({ apps: loadCatalog() });
  });

  app.post(
    '/api/apps',
    requireAdmin,
    uploadDisk.fields([
      { name: 'apk', maxCount: 1 },
      { name: 'icon', maxCount: 1 },
      { name: 'screenshots', maxCount: MAX_SCREENSHOTS },
    ]),
    async (req: AuthenticatedRequest, res: Response) => {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const storedScreenshotNames: string[] = [];
      try {
        const apkFile = files?.apk?.[0];
        const iconFile = files?.icon?.[0];
        const screenshotFiles = files?.screenshots ?? [];

        const name = String(req.body?.name ?? '').trim();
        const rawVersion = String(req.body?.version ?? '').trim();
        const category = String(req.body?.category ?? '').trim();
        const description = String(req.body?.description ?? '').trim();
        const releaseNotes = String(req.body?.releaseNotes ?? '').trim().slice(0, 2500);
        const releaseDate =
          String(req.body?.releaseDate ?? '').trim() || new Date().toISOString().slice(0, 10);
        const minAndroid =
          String(req.body?.minAndroid ?? 'Android 9.0+').trim().slice(0, 32) || 'Android 9.0+';
        const rawPackageId = String(req.body?.packageId ?? '').trim();
        const accentColor = sanitizeAccent(req.body?.accentColor);
        const featured = parseBool(req.body?.featured, false);
        const published = parseBool(req.body?.published, true);
        const rawExternalApkUrl = String(req.body?.externalApkUrl ?? '').trim();
        const rawIconUrlInput = String(req.body?.iconUrlInput ?? '').trim();
        const rawFileSizeLabel = String(req.body?.fileSizeLabelInput ?? '').trim().slice(0, 24);
        const rawScreenshotUrls = String(req.body?.screenshotUrlsInput ?? '').trim();
        let rawPermissions: unknown = req.body?.permissions;
        if (typeof rawPermissions === 'string' && rawPermissions.trim().startsWith('[')) {
          try {
            rawPermissions = JSON.parse(rawPermissions);
          } catch {
            // fallback to comma/line parsing
          }
        }
        const permissions = sanitizeAppPermissions(rawPermissions);

        const validation = validateAppForm({
          name,
          version: rawVersion,
          category,
          description,
          releaseDate,
          packageId: rawPackageId || undefined,
          requireApk: true,
          apkFilename: apkFile?.originalname ?? null,
          externalApkUrl: rawExternalApkUrl,
        });

        const hasExternalApk = Boolean(rawExternalApkUrl && isSafeHttpsUrl(rawExternalApkUrl, 500));
        if (!validation.valid || (!apkFile && !hasExternalApk)) {
          cleanupTempFiles(files);
          res.status(400).json({
            error: Object.values(validation.errors)[0] || 'Invalid app form submission.',
            fieldErrors: validation.errors,
          });
          return;
        }

        if (!isValidCategory(category)) {
          cleanupTempFiles(files);
          res.status(400).json({ error: 'Invalid category.' });
          return;
        }

        if (apkFile && !isValidApkFilename(apkFile.originalname)) {
          cleanupTempFiles(files);
          res.status(400).json({ error: 'Only .apk Android package files are accepted.' });
          return;
        }

        const version = normalizeVersion(rawVersion);
        const apps = loadCatalog();
        const baseSlug = slugifyAppName(name);
        let slug = baseSlug;
        let suffix = 2;
        while (apps.some((a) => a.id === slug || a.slug === slug)) {
          slug = `${baseSlug}-${suffix++}`;
        }

        const packageId =
          rawPackageId || `com.zenthionix.${slug.replace(/[^a-z0-9]/g, '') || 'app'}`;

        // Validate and move icon if uploaded, or accept safe HTTPS URL
        let iconUrl = '';
        if (iconFile) {
          if (iconFile.size > MAX_ICON_BYTES) {
            cleanupTempFiles(files);
            res.status(400).json({ error: 'App icon must be 5 MB or smaller.' });
            return;
          }
          const iconBuf = fs.readFileSync(iconFile.path);
          const mime = detectImageMime(iconBuf);
          if (!mime) {
            cleanupTempFiles(files);
            res.status(400).json({ error: 'App icon must be a valid PNG, JPEG, or WebP image.' });
            return;
          }
          const storedIconName = `${slug}-${Date.now()}${extensionForImageMime(mime)}`;
          const iconDest = resolveConfinedPath(ICONS_DIR, storedIconName);
          if (!iconDest) {
            cleanupTempFiles(files);
            res.status(400).json({ error: 'Invalid icon destination filename.' });
            return;
          }
          fs.renameSync(iconFile.path, iconDest);
          void saveServerMediaToFirestoreAdmin('icons', storedIconName, iconBuf, mime);
          iconUrl = `/api/icons/${storedIconName}`;
        } else if (rawIconUrlInput) {
          if (!isSafeIconUrl(rawIconUrlInput)) {
            cleanupTempFiles(files);
            res.status(400).json({ error: 'Icon URL must be a valid https:// image link.' });
            return;
          }
          iconUrl = rawIconUrlInput;
        }

        // Validate and store optional app screenshots (files + safe https:// links, max 6)
        const screenshots: string[] = [];
        for (const shot of screenshotFiles.slice(0, MAX_SCREENSHOTS)) {
          if (shot.size > MAX_SCREENSHOT_BYTES) {
            for (const f of storedScreenshotNames) safeUnlink(SCREENSHOTS_DIR, f);
            cleanupTempFiles(files);
            res.status(400).json({ error: 'Each screenshot must be 5 MB or smaller.' });
            return;
          }
          const shotBuf = fs.readFileSync(shot.path);
          const shotMime = detectImageMime(shotBuf);
          if (!shotMime) {
            for (const f of storedScreenshotNames) safeUnlink(SCREENSHOTS_DIR, f);
            cleanupTempFiles(files);
            res.status(400).json({
              error: 'Screenshots must be valid PNG, JPEG, or WebP images.',
            });
            return;
          }
          const storedShotName = `${slug}-shot-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${extensionForImageMime(shotMime)}`;
          const shotDest = resolveConfinedPath(SCREENSHOTS_DIR, storedShotName);
          if (!shotDest) {
            for (const f of storedScreenshotNames) safeUnlink(SCREENSHOTS_DIR, f);
            cleanupTempFiles(files);
            res.status(400).json({ error: 'Invalid screenshot destination filename.' });
            return;
          }
          fs.renameSync(shot.path, shotDest);
          void saveServerMediaToFirestoreAdmin('screenshots', storedShotName, shotBuf, shotMime);
          storedScreenshotNames.push(storedShotName);
          screenshots.push(`/api/screenshots/${storedShotName}`);
        }
        if (rawScreenshotUrls && screenshots.length < MAX_SCREENSHOTS) {
          const urlCandidates = parseScreenshotUrlCandidates(rawScreenshotUrls);
          for (const candidate of urlCandidates) {
            if (screenshots.length >= MAX_SCREENSHOTS) break;
            if (isSafeScreenshotUrl(candidate) && !screenshots.includes(candidate)) {
              screenshots.push(candidate);
            }
          }
        }

        const downloadFileName = buildApkDownloadFilename(name, version);
        let storedApkName = downloadFileName;
        let sha256 = crypto.createHash('sha256').update(`${slug}:${version}:${rawExternalApkUrl}`).digest('hex');
        let fileSizeBytes = 0;
        let fileSizeLabel = rawFileSizeLabel || 'Direct APK';
        let hasCustomApk = false;

        if (apkFile) {
          storedApkName = `${slug}-${Date.now()}.apk`;
          const apkDest = resolveConfinedPath(APKS_DIR, storedApkName);
          if (!apkDest) {
            for (const f of storedScreenshotNames) safeUnlink(SCREENSHOTS_DIR, f);
            cleanupTempFiles(files);
            res.status(400).json({ error: 'Invalid APK storage filename.' });
            return;
          }
          fs.renameSync(apkFile.path, apkDest);
          sha256 = computeFileSha256(apkDest);
          fileSizeBytes = apkFile.size;
          fileSizeLabel = formatFileSize(fileSizeBytes);
          hasCustomApk = true;
        }

        const now = new Date().toISOString();

        const created: AppRelease = {
          id: slug,
          name,
          slug,
          packageId,
          version,
          fileSizeBytes,
          fileSizeLabel,
          category,
          releaseDate,
          minAndroid,
          description,
          releaseNotes,
          iconUrl,
          ...(screenshots.length > 0 ? { screenshots } : {}),
          accentColor,
          apkFileName: storedApkName,
          downloadFileName,
          ...(hasExternalApk ? { externalApkUrl: rawExternalApkUrl } : {}),
          sha256,
          downloads: 0,
          featured,
          published,
          isSampleBuild: false,
          hasCustomApk,
          ...(permissions.length > 0 ? { permissions } : {}),
          createdAt: now,
          updatedAt: now,
        };

        apps.unshift(created);
        saveCatalog(apps);
        embeddingCache.delete(created.id);
        await syncAppToFirestoreAdmin(created);

        res.status(201).json({ app: created });
      } catch (err) {
        for (const f of storedScreenshotNames) safeUnlink(SCREENSHOTS_DIR, f);
        cleanupTempFiles(files);
        console.error('Upload app error:', err);
        res.status(500).json({ error: 'Failed to publish app release.' });
      }
    },
  );

  app.put(
    '/api/apps/:id',
    requireAdmin,
    uploadDisk.fields([
      { name: 'apk', maxCount: 1 },
      { name: 'icon', maxCount: 1 },
      { name: 'screenshots', maxCount: MAX_SCREENSHOTS },
    ]),
    async (req: AuthenticatedRequest, res: Response) => {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const newlyStoredShots: string[] = [];
      try {
        const id = req.params.id;
        const apps = loadCatalog();
        const idx = apps.findIndex((a) => a.id === id);
        if (idx === -1) {
          cleanupTempFiles(files);
          res.status(404).json({ error: 'App not found.' });
          return;
        }

        const existing = apps[idx];
        const apkFile = files?.apk?.[0];
        const iconFile = files?.icon?.[0];
        const screenshotFiles = files?.screenshots ?? [];

        const name = String(req.body?.name ?? existing.name).trim();
        const rawVersion = String(req.body?.version ?? existing.version).trim();
        const category = String(req.body?.category ?? existing.category).trim();
        const description = String(req.body?.description ?? existing.description).trim();
        const releaseNotes = String(req.body?.releaseNotes ?? existing.releaseNotes)
          .trim()
          .slice(0, 2500);
        const releaseDate = String(req.body?.releaseDate ?? existing.releaseDate).trim();
        const minAndroid = String(req.body?.minAndroid ?? existing.minAndroid)
          .trim()
          .slice(0, 32);
        const packageId = String(req.body?.packageId ?? existing.packageId).trim();
        const accentColor =
          req.body?.accentColor !== undefined
            ? sanitizeAccent(req.body.accentColor)
            : existing.accentColor;
        const featured = parseBool(req.body?.featured, existing.featured);
        const published = parseBool(req.body?.published, existing.published);
        const clearIcon = parseBool(req.body?.clearIcon, false);
        const rawExternalApkUrl =
          req.body?.externalApkUrl !== undefined
            ? String(req.body.externalApkUrl).trim()
            : existing.externalApkUrl || '';
        const rawIconUrlInput = String(req.body?.iconUrlInput ?? '').trim();
        const rawFileSizeLabel = String(req.body?.fileSizeLabelInput ?? '').trim().slice(0, 24);
        const rawScreenshotUrls = String(req.body?.screenshotUrlsInput ?? '').trim();
        let nextPermissions = existing.permissions;
        if (req.body?.permissions !== undefined) {
          let rawPermInput: unknown = req.body.permissions;
          if (typeof rawPermInput === 'string' && rawPermInput.trim().startsWith('[')) {
            try {
              rawPermInput = JSON.parse(rawPermInput);
            } catch {
              // fallback to comma/line parsing
            }
          }
          const cleanedPerm = sanitizeAppPermissions(rawPermInput);
          nextPermissions = cleanedPerm.length > 0 ? cleanedPerm : undefined;
        }

        const validation = validateAppForm({
          name,
          version: rawVersion,
          category,
          description,
          releaseDate,
          packageId,
          requireApk: false,
          apkFilename: apkFile?.originalname ?? null,
          externalApkUrl: rawExternalApkUrl,
        });

        if (!validation.valid) {
          cleanupTempFiles(files);
          res.status(400).json({
            error: Object.values(validation.errors)[0] || 'Invalid app update data.',
            fieldErrors: validation.errors,
          });
          return;
        }

        if (!isValidCategory(category)) {
          cleanupTempFiles(files);
          res.status(400).json({ error: 'Invalid category.' });
          return;
        }

        const version = normalizeVersion(rawVersion);
        let iconUrl = existing.iconUrl;
        let iconCropScale = existing.iconCropScale;

        if (clearIcon) {
          if (existing.iconUrl.startsWith('/api/icons/')) {
            safeUnlink(ICONS_DIR, existing.iconUrl.slice('/api/icons/'.length));
          }
          iconUrl = '';
          iconCropScale = undefined;
        }

        if (iconFile) {
          if (iconFile.size > MAX_ICON_BYTES) {
            cleanupTempFiles(files);
            res.status(400).json({ error: 'App icon must be 5 MB or smaller.' });
            return;
          }
          const iconBuf = fs.readFileSync(iconFile.path);
          const mime = detectImageMime(iconBuf);
          if (!mime) {
            cleanupTempFiles(files);
            res.status(400).json({ error: 'App icon must be a valid PNG, JPEG, or WebP image.' });
            return;
          }
          const storedIconName = `${existing.slug}-${Date.now()}${extensionForImageMime(mime)}`;
          const iconDest = resolveConfinedPath(ICONS_DIR, storedIconName);
          if (!iconDest) {
            cleanupTempFiles(files);
            res.status(400).json({ error: 'Invalid icon destination filename.' });
            return;
          }
          fs.renameSync(iconFile.path, iconDest);
          if (existing.iconUrl.startsWith('/api/icons/')) {
            safeUnlink(ICONS_DIR, existing.iconUrl.slice('/api/icons/'.length));
          }
          void saveServerMediaToFirestoreAdmin('icons', storedIconName, iconBuf, mime);
          iconUrl = `/api/icons/${storedIconName}`;
          iconCropScale = undefined;
        } else if (rawIconUrlInput && !clearIcon) {
          if (!isSafeIconUrl(rawIconUrlInput)) {
            cleanupTempFiles(files);
            res.status(400).json({ error: 'Icon URL must be a valid https:// image link.' });
            return;
          }
          if (existing.iconUrl.startsWith('/api/icons/') && existing.iconUrl !== rawIconUrlInput) {
            safeUnlink(ICONS_DIR, existing.iconUrl.slice('/api/icons/'.length));
          }
          iconUrl = rawIconUrlInput;
          iconCropScale = undefined;
        }

        let apkFileName = existing.apkFileName;
        let fileSizeBytes = existing.fileSizeBytes;
        let fileSizeLabel = rawFileSizeLabel || existing.fileSizeLabel;
        let sha256 = existing.sha256;
        let isSampleBuild = existing.isSampleBuild;
        let hasCustomApk = existing.hasCustomApk;

        if (apkFile) {
          if (!isValidApkFilename(apkFile.originalname)) {
            cleanupTempFiles(files);
            res.status(400).json({ error: 'Only .apk Android package files are accepted.' });
            return;
          }
          const newStoredApk = `${existing.slug}-${Date.now()}.apk`;
          const apkDest = resolveConfinedPath(APKS_DIR, newStoredApk);
          if (!apkDest) {
            cleanupTempFiles(files);
            res.status(400).json({ error: 'Invalid APK destination filename.' });
            return;
          }
          fs.renameSync(apkFile.path, apkDest);
          apkFileName = newStoredApk;
          fileSizeBytes = apkFile.size;
          fileSizeLabel = formatFileSize(fileSizeBytes);
          sha256 = computeFileSha256(apkDest);
          isSampleBuild = false;
          hasCustomApk = true;
        }

        // Reconcile existing screenshots (strictly intersected with this app's owned URLs)
        let parsedKeep: unknown = undefined;
        if (typeof req.body?.keepScreenshots === 'string' && req.body.keepScreenshots.trim()) {
          try {
            parsedKeep = JSON.parse(req.body.keepScreenshots);
          } catch {
            cleanupTempFiles(files);
            res.status(400).json({ error: 'Invalid screenshot list format.' });
            return;
          }
        }
        const { kept: keptScreenshots, removed: removedScreenshots } = reconcileKeptScreenshots(
          existing.screenshots ?? [],
          parsedKeep,
        );
        const remainingSlots = Math.max(0, MAX_SCREENSHOTS - keptScreenshots.length);
        if (screenshotFiles.length > remainingSlots) {
          cleanupTempFiles(files);
          res.status(400).json({
            error: `You can keep up to ${MAX_SCREENSHOTS} screenshots per app.`,
          });
          return;
        }

        const addedScreenshots: string[] = [];
        for (const shot of screenshotFiles) {
          if (shot.size > MAX_SCREENSHOT_BYTES) {
            for (const f of newlyStoredShots) safeUnlink(SCREENSHOTS_DIR, f);
            cleanupTempFiles(files);
            res.status(400).json({ error: 'Each screenshot must be 5 MB or smaller.' });
            return;
          }
          const shotBuf = fs.readFileSync(shot.path);
          const shotMime = detectImageMime(shotBuf);
          if (!shotMime) {
            for (const f of newlyStoredShots) safeUnlink(SCREENSHOTS_DIR, f);
            cleanupTempFiles(files);
            res.status(400).json({
              error: 'Screenshots must be valid PNG, JPEG, or WebP images.',
            });
            return;
          }
          const storedShotName = `${existing.slug}-shot-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${extensionForImageMime(shotMime)}`;
          const shotDest = resolveConfinedPath(SCREENSHOTS_DIR, storedShotName);
          if (!shotDest) {
            for (const f of newlyStoredShots) safeUnlink(SCREENSHOTS_DIR, f);
            cleanupTempFiles(files);
            res.status(400).json({ error: 'Invalid screenshot destination filename.' });
            return;
          }
          fs.renameSync(shot.path, shotDest);
          void saveServerMediaToFirestoreAdmin('screenshots', storedShotName, shotBuf, shotMime);
          newlyStoredShots.push(storedShotName);
          addedScreenshots.push(`/api/screenshots/${storedShotName}`);
        }

        const nextScreenshots = [...keptScreenshots, ...addedScreenshots];
        if (rawScreenshotUrls && nextScreenshots.length < MAX_SCREENSHOTS) {
          const urlCandidates = parseScreenshotUrlCandidates(rawScreenshotUrls);
          for (const candidate of urlCandidates) {
            if (nextScreenshots.length >= MAX_SCREENSHOTS) break;
            if (isSafeScreenshotUrl(candidate) && !nextScreenshots.includes(candidate)) {
              nextScreenshots.push(candidate);
            }
          }
        }
        for (const remUrl of removedScreenshots) {
          if (remUrl.startsWith('/api/screenshots/')) {
            safeUnlink(SCREENSHOTS_DIR, remUrl.slice('/api/screenshots/'.length));
          }
        }

        const safeExternalApk =
          rawExternalApkUrl && isSafeHttpsUrl(rawExternalApkUrl, 500) ? rawExternalApkUrl : '';

        let nextVersionHistory = existing.versionHistory ? [...existing.versionHistory] : [];
        let newlyArchivedVersion: AppVersionEntry | null = null;
        if (
          shouldArchivePreviousRelease(existing, {
            version,
            apkFileName,
            externalApkUrl: safeExternalApk,
            sha256,
          })
        ) {
          const snapshot = createVersionSnapshotFromApp(existing);
          const { nextHistory, pruned } = appendArchivedVersion(nextVersionHistory, snapshot);
          nextVersionHistory = nextHistory;
          newlyArchivedVersion = snapshot;
          for (const dropped of pruned) {
            if (
              dropped.hasCustomApk &&
              dropped.apkFileName !== apkFileName &&
              !nextHistory.some((item) => item.apkFileName === dropped.apkFileName)
            ) {
              safeUnlink(APKS_DIR, dropped.apkFileName);
            }
          }
        } else if (
          existing.hasCustomApk &&
          existing.apkFileName !== apkFileName &&
          !nextVersionHistory.some((item) => item.apkFileName === existing.apkFileName)
        ) {
          safeUnlink(APKS_DIR, existing.apkFileName);
        }

        const updated: AppRelease = {
          ...existing,
          name,
          packageId,
          version,
          category,
          description,
          releaseNotes,
          releaseDate,
          minAndroid,
          accentColor,
          featured,
          published,
          iconUrl,
          iconCropScale,
          screenshots: nextScreenshots,
          apkFileName,
          downloadFileName: buildApkDownloadFilename(name, version),
          ...(safeExternalApk ? { externalApkUrl: safeExternalApk } : {}),
          fileSizeBytes,
          fileSizeLabel,
          sha256,
          isSampleBuild,
          hasCustomApk,
          ...(nextPermissions && nextPermissions.length > 0 ? { permissions: nextPermissions } : {}),
          ...(nextVersionHistory.length > 0 ? { versionHistory: nextVersionHistory } : {}),
          updatedAt: new Date().toISOString(),
        };
        if (!nextPermissions || nextPermissions.length === 0) {
          delete updated.permissions;
        }
        if (!safeExternalApk) {
          delete updated.externalApkUrl;
        }

        apps[idx] = updated;
        saveCatalog(apps);
        embeddingCache.delete(updated.id);
        await syncAppToFirestoreAdmin(updated);

        res.json({ app: updated, archivedVersion: newlyArchivedVersion });
      } catch (err) {
        for (const f of newlyStoredShots) safeUnlink(SCREENSHOTS_DIR, f);
        cleanupTempFiles(files);
        console.error('Update app error:', err);
        res.status(500).json({ error: 'Failed to update app release.' });
      }
    },
  );

  // Admin: Add an older/historical release entry + changelog notes for an app
  app.post(
    '/api/apps/:id/versions',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = req.params.id;
      const apps = loadCatalog();
      const idx = apps.findIndex((a) => a.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'App not found.' });
        return;
      }

      const existing = apps[idx];
      const validated = validateVersionEntryInput({
        version: req.body?.version,
        releaseDate: req.body?.releaseDate,
        releaseNotes: req.body?.releaseNotes,
        minAndroid: req.body?.minAndroid,
        fileSizeLabel: req.body?.fileSizeLabel,
        externalApkUrl: req.body?.externalApkUrl,
        sha256: req.body?.sha256,
        published: req.body?.published,
      });

      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const now = new Date().toISOString();
      const v = validated.value;
      const baseId = buildVersionEntryId(v.version, v.releaseDate.replace(/-/g, ''));
      const usedIds = new Set((existing.versionHistory ?? []).map((item) => item.id));
      const entryId = usedIds.has(baseId)
        ? `${baseId}-${crypto.randomBytes(2).toString('hex')}`
        : baseId;
      const dlName = buildApkDownloadFilename(existing.name, v.version);
      const sha256 =
        v.sha256 ||
        crypto
          .createHash('sha256')
          .update(`${existing.id}:${v.version}:${v.releaseDate}:${v.externalApkUrl}`)
          .digest('hex');

      const createdEntry: AppVersionEntry = {
        id: entryId,
        appId: existing.id,
        version: v.version,
        releaseDate: v.releaseDate,
        fileSizeBytes: 0,
        fileSizeLabel: v.fileSizeLabel,
        minAndroid: v.minAndroid,
        releaseNotes: v.releaseNotes,
        apkFileName: dlName,
        downloadFileName: dlName,
        ...(v.externalApkUrl ? { externalApkUrl: v.externalApkUrl } : {}),
        sha256,
        hasCustomApk: Boolean(v.externalApkUrl),
        published: v.published,
        archivedAt: now,
        createdAt: now,
      };

      const { nextHistory, pruned } = appendArchivedVersion(existing.versionHistory, createdEntry);
      for (const dropped of pruned) {
        if (
          dropped.hasCustomApk &&
          dropped.apkFileName !== existing.apkFileName &&
          !nextHistory.some((item) => item.apkFileName === dropped.apkFileName)
        ) {
          safeUnlink(APKS_DIR, dropped.apkFileName);
        }
      }

      const updatedApp: AppRelease = {
        ...existing,
        versionHistory: nextHistory,
        updatedAt: now,
      };
      apps[idx] = updatedApp;
      saveCatalog(apps);
      await syncAppToFirestoreAdmin(updatedApp);

      const versions = buildVersionTimeline(updatedApp, nextHistory, true);
      res.status(201).json({ version: createdEntry, versions });
    },
  );

  // Admin: Delete a specific archived historical version entry
  app.delete(
    '/api/apps/:id/versions/:versionId',
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = req.params.id;
      const versionId = req.params.versionId;
      if (versionId === 'current') {
        res.status(400).json({ error: 'Cannot delete the active live release from version history.' });
        return;
      }

      const apps = loadCatalog();
      const idx = apps.findIndex((a) => a.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'App not found.' });
        return;
      }

      const existing = apps[idx];
      const currentHistory = existing.versionHistory ?? [];
      const target = currentHistory.find((item) => item.id === versionId);
      if (!target) {
        res.status(404).json({ error: 'Version entry not found.' });
        return;
      }

      const nextHistory = currentHistory.filter((item) => item.id !== versionId);
      if (
        target.hasCustomApk &&
        target.apkFileName !== existing.apkFileName &&
        !nextHistory.some((item) => item.apkFileName === target.apkFileName)
      ) {
        safeUnlink(APKS_DIR, target.apkFileName);
      }

      const updatedApp: AppRelease = {
        ...existing,
        versionHistory: nextHistory,
        updatedAt: new Date().toISOString(),
      };
      if (nextHistory.length === 0) {
        delete updatedApp.versionHistory;
      }
      apps[idx] = updatedApp;
      saveCatalog(apps);
      await syncAppToFirestoreAdmin(updatedApp);

      const versions = buildVersionTimeline(updatedApp, nextHistory, true);
      res.json({ ok: true, id: versionId, versions });
    },
  );

  app.delete('/api/apps/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const apps = loadCatalog();
    const idx = apps.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'App not found.' });
      return;
    }

    const [removed] = apps.splice(idx, 1);
    saveCatalog(apps);
    embeddingCache.delete(removed.id);

    if (removed.hasCustomApk) {
      safeUnlink(APKS_DIR, removed.apkFileName);
    }
    for (const hist of removed.versionHistory ?? []) {
      if (hist.hasCustomApk && hist.apkFileName) {
        safeUnlink(APKS_DIR, hist.apkFileName);
      }
    }
    if (removed.iconUrl.startsWith('/api/icons/')) {
      safeUnlink(ICONS_DIR, removed.iconUrl.slice('/api/icons/'.length));
    }
    for (const shotUrl of removed.screenshots ?? []) {
      if (shotUrl.startsWith('/api/screenshots/')) {
        safeUnlink(SCREENSHOTS_DIR, shotUrl.slice('/api/screenshots/'.length));
      }
    }

    await deleteAppFromFirestoreAdmin(removed.id);

    res.json({ ok: true, id: removed.id });
  });

  // Public & admin-managed footer contact / social links
  const loadSiteSettings = (): SiteContactSettings => {
    try {
      if (!fs.existsSync(SETTINGS_FILE)) return { ...DEFAULT_CONTACT_SETTINGS };
      const parsed = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
      return {
        facebookUrl: typeof parsed?.facebookUrl === 'string' ? parsed.facebookUrl : '',
        whatsappNumber: typeof parsed?.whatsappNumber === 'string' ? parsed.whatsappNumber : '',
        email:
          typeof parsed?.email === 'string' ? parsed.email : DEFAULT_CONTACT_SETTINGS.email,
      };
    } catch {
      return { ...DEFAULT_CONTACT_SETTINGS };
    }
  };

  app.get('/api/settings', (_req: Request, res: Response) => {
    res.json({ settings: loadSiteSettings() });
  });

  app.put('/api/admin/settings', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawFb = typeof body.facebookUrl === 'string' ? body.facebookUrl.trim() : '';
    const rawWa = typeof body.whatsappNumber === 'string' ? body.whatsappNumber.trim() : '';
    const rawEmail = typeof body.email === 'string' ? body.email.trim() : '';

    if (rawFb.length > 240) {
      res.status(400).json({ error: 'Facebook page URL is too long.' });
      return;
    }
    let normalizedFb = '';
    if (rawFb) {
      const candidate = /^https?:\/\//i.test(rawFb) ? rawFb : `https://${rawFb}`;
      try {
        const parsedUrl = new URL(candidate);
        if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
          res.status(400).json({ error: 'Facebook URL must use http or https.' });
          return;
        }
        normalizedFb = parsedUrl.toString();
      } catch {
        res.status(400).json({ error: 'Enter a valid Facebook page URL (e.g. https://facebook.com/YourPage).' });
        return;
      }
    }

    if (rawWa.length > 32) {
      res.status(400).json({ error: 'WhatsApp number is too long.' });
      return;
    }
    if (rawWa) {
      if (!/^[+\d\s\-()]+$/.test(rawWa)) {
        res.status(400).json({ error: 'WhatsApp number may only include digits, +, spaces, and dashes.' });
        return;
      }
      const digits = rawWa.replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 15) {
        res.status(400).json({ error: 'Enter a valid WhatsApp number with country code (7–15 digits).' });
        return;
      }
    }

    if (rawEmail.length > 160) {
      res.status(400).json({ error: 'Email address is too long.' });
      return;
    }
    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }

    const nextSettings: SiteContactSettings = {
      facebookUrl: normalizedFb,
      whatsappNumber: rawWa,
      email: rawEmail,
    };

    const tmpPath = `${SETTINGS_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(nextSettings, null, 2), 'utf8');
    fs.renameSync(tmpPath, SETTINGS_FILE);
    await syncContactSettingsToFirestoreAdmin(nextSettings);

    res.json({ settings: nextSettings });
  });

  // Public read + admin-only update for the hero 3D phone stage configuration
  const ALLOWED_FINISHES = new Set<ChassisFinish>(['obsidian', 'indigo', 'copper']);
  const ALLOWED_CAMERA_PRESETS = new Set<CameraPreset>(['angle', 'front', 'rear', 'top']);

  const loadStage3DSettings = (): Stage3DSettings => {
    try {
      if (!fs.existsSync(STAGE_3D_FILE)) return { ...DEFAULT_STAGE_3D_SETTINGS };
      const parsed = JSON.parse(fs.readFileSync(STAGE_3D_FILE, 'utf8'));
      const finish: ChassisFinish = ALLOWED_FINISHES.has(parsed?.finish)
        ? parsed.finish
        : DEFAULT_STAGE_3D_SETTINGS.finish;
      const cameraPreset: CameraPreset = ALLOWED_CAMERA_PRESETS.has(parsed?.cameraPreset)
        ? parsed.cameraPreset
        : DEFAULT_STAGE_3D_SETTINGS.cameraPreset;
      const rawExp = Number(parsed?.exploded);
      const exploded = Number.isFinite(rawExp)
        ? Math.min(100, Math.max(0, Math.round(rawExp)))
        : DEFAULT_STAGE_3D_SETTINGS.exploded;
      const appId =
        typeof parsed?.appId === 'string' && parsed.appId.trim().length <= 80
          ? parsed.appId.trim()
          : DEFAULT_STAGE_3D_SETTINGS.appId;
      return { appId, finish, exploded, cameraPreset };
    } catch {
      return { ...DEFAULT_STAGE_3D_SETTINGS };
    }
  };

  app.get('/api/stage-3d', (_req: Request, res: Response) => {
    res.json({ stage: loadStage3DSettings() });
  });

  app.put('/api/admin/stage-3d', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawAppId = typeof body.appId === 'string' ? body.appId.trim() : '';
    const rawFinish = typeof body.finish === 'string' ? body.finish.trim() : '';
    const rawPreset = typeof body.cameraPreset === 'string' ? body.cameraPreset.trim() : '';
    const rawExploded = Number(body.exploded);

    if (!ALLOWED_FINISHES.has(rawFinish as ChassisFinish)) {
      res.status(400).json({ error: 'Invalid chassis finish.' });
      return;
    }
    if (!ALLOWED_CAMERA_PRESETS.has(rawPreset as CameraPreset)) {
      res.status(400).json({ error: 'Invalid camera angle preset.' });
      return;
    }
    if (!Number.isFinite(rawExploded) || rawExploded < 0 || rawExploded > 100) {
      res.status(400).json({ error: 'Exploded layer value must be between 0 and 100.' });
      return;
    }
    if (rawAppId.length > 80 || (rawAppId && !/^[a-zA-Z0-9_-]+$/.test(rawAppId))) {
      res.status(400).json({ error: 'Selected app ID format is invalid.' });
      return;
    }

    const nextStage: Stage3DSettings = {
      appId: rawAppId || DEFAULT_STAGE_3D_SETTINGS.appId,
      finish: rawFinish as ChassisFinish,
      exploded: Math.round(rawExploded),
      cameraPreset: rawPreset as CameraPreset,
    };

    const tmpPath = `${STAGE_3D_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(nextStage, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, STAGE_3D_FILE);
    await syncStage3DSettingsToFirestoreAdmin(nextStage);

    res.json({ stage: nextStage });
  });

  // ---------------- CYBERSECURITY SERVICE INQUIRIES (PUBLIC SUBMIT + ADMIN INBOX) ----------------
  const inquiryAttempts = new Map<string, { count: number; resetAt: number }>();
  const INQUIRY_WINDOW_MS = 15 * 60 * 1000;
  const INQUIRY_MAX_PER_WINDOW = 10;

  const checkInquiryRateLimit = (ip: string): boolean => {
    const now = Date.now();
    const entry = inquiryAttempts.get(ip);
    if (!entry || entry.resetAt <= now) {
      inquiryAttempts.set(ip, { count: 1, resetAt: now + INQUIRY_WINDOW_MS });
      return true;
    }
    if (entry.count >= INQUIRY_MAX_PER_WINDOW) return false;
    entry.count += 1;
    return true;
  };

  const loadInquiries = (): ServiceInquiry[] => {
    try {
      if (!fs.existsSync(INQUIRIES_FILE)) return [];
      const parsed = JSON.parse(fs.readFileSync(INQUIRIES_FILE, 'utf8'));
      return Array.isArray(parsed) ? (parsed as ServiceInquiry[]) : [];
    } catch {
      return [];
    }
  };

  const saveInquiries = (items: ServiceInquiry[]): void => {
    const tmpPath = `${INQUIRIES_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(items, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, INQUIRIES_FILE);
  };

  // ---------------- CYBERSECURITY SERVICES CRUD ----------------

  const loadServices = (): CyberService[] => {
    try {
      if (!fs.existsSync(SERVICES_FILE)) {
        return CYBER_SERVICES.map((s) => ({ ...s }));
      }
      const parsed = JSON.parse(fs.readFileSync(SERVICES_FILE, 'utf8'));
      if (!Array.isArray(parsed)) return CYBER_SERVICES.map((s) => ({ ...s }));
      return parsed.filter(isValidCyberServiceRecord);
    } catch {
      return CYBER_SERVICES.map((s) => ({ ...s }));
    }
  };

  const saveServices = (items: CyberService[]): void => {
    const tmpPath = `${SERVICES_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(items, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, SERVICES_FILE);
  };

  app.get('/api/services', (_req, res) => {
    res.json({ services: loadServices() });
  });

  app.post('/api/admin/services', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const validated = validateCyberServiceInput(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }
    const existing = loadServices();
    if (existing.length >= MAX_CYBER_SERVICES) {
      res.status(400).json({ error: `Maximum ${MAX_CYBER_SERVICES} services allowed.` });
      return;
    }
    const id = slugifyServiceId(
      validated.value.title,
      existing.map((s) => s.id),
    );
    const created: CyberService = { id, ...validated.value };
    const next = [...existing, created];
    saveServices(next);
    await syncServicesToFirestoreAdmin(next);
    res.status(201).json({ service: created, services: next });
  });

  app.put('/api/admin/services/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const targetId = req.params.id;
    const validated = validateCyberServiceInput(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }
    const existing = loadServices();
    const idx = existing.findIndex((s) => s.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }
    const updated: CyberService = { id: targetId, ...validated.value };
    existing[idx] = updated;
    saveServices(existing);
    await syncServicesToFirestoreAdmin(existing);
    res.json({ service: updated, services: existing });
  });

  app.delete('/api/admin/services/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const targetId = req.params.id;
    const existing = loadServices();
    const idx = existing.findIndex((s) => s.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }
    existing.splice(idx, 1);
    saveServices(existing);
    await syncServicesToFirestoreAdmin(existing);
    res.json({ ok: true, id: targetId, services: existing });
  });

  // ---------------- CYBER SAFETY & TECH GUIDES CRUD ----------------

  const loadGuides = (): SafetyGuide[] => {
    try {
      if (!fs.existsSync(GUIDES_FILE)) {
        return STARTER_SAFETY_GUIDES.map((g, idx) => ({ ...g, sortOrder: g.sortOrder ?? idx }));
      }
      const parsed = JSON.parse(fs.readFileSync(GUIDES_FILE, 'utf8'));
      if (!Array.isArray(parsed)) {
        return STARTER_SAFETY_GUIDES.map((g, idx) => ({ ...g, sortOrder: g.sortOrder ?? idx }));
      }
      return parsed.filter(isValidSafetyGuideRecord).map((g, idx) =>
        sanitizeSafetyGuide({ ...g, sortOrder: typeof g.sortOrder === 'number' ? g.sortOrder : idx }),
      );
    } catch {
      return STARTER_SAFETY_GUIDES.map((g, idx) => ({ ...g, sortOrder: g.sortOrder ?? idx }));
    }
  };

  const saveGuides = (items: SafetyGuide[]): void => {
    const tmpPath = `${GUIDES_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(items, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, GUIDES_FILE);
  };

  app.get('/api/guides', (_req, res) => {
    res.json({ guides: loadGuides().filter((g) => g.published) });
  });

  app.get('/api/admin/guides', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ guides: loadGuides() });
  });

  app.post('/api/admin/guides', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const validated = validateSafetyGuideInput(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }
    const existing = loadGuides();
    if (existing.length >= MAX_SAFETY_GUIDES) {
      res.status(400).json({ error: `Maximum ${MAX_SAFETY_GUIDES} safety guides allowed.` });
      return;
    }
    const id = slugifyGuideId(
      validated.value.title,
      existing.map((g) => g.id),
      validated.value.language,
    );
    const created: SafetyGuide = sanitizeSafetyGuide({
      id,
      ...validated.value,
      sortOrder: existing.length,
    });
    const next = [...existing, created];
    saveGuides(next);
    await syncGuidesToFirestoreAdmin(next);
    res.status(201).json({ guide: created, guides: next });
  });

  app.put('/api/admin/guides/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const targetId = req.params.id;
    const validated = validateSafetyGuideInput(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }
    const existing = loadGuides();
    const idx = existing.findIndex((g) => g.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Guide not found.' });
      return;
    }
    const updated: SafetyGuide = sanitizeSafetyGuide({
      id: targetId,
      ...validated.value,
      sortOrder: existing[idx].sortOrder ?? idx,
    });
    existing[idx] = updated;
    saveGuides(existing);
    await syncGuidesToFirestoreAdmin(existing);
    res.json({ guide: updated, guides: existing });
  });

  app.delete('/api/admin/guides/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const targetId = req.params.id;
    const existing = loadGuides();
    const idx = existing.findIndex((g) => g.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Guide not found.' });
      return;
    }
    existing.splice(idx, 1);
    saveGuides(existing);
    await syncGuidesToFirestoreAdmin(existing);
    res.json({ ok: true, id: targetId, guides: existing });
  });

  // ---------------- ZENTHIONIX SHOP MODULE (LOCK + SECTORS + PRODUCTS) ----------------

  const loadShopConfig = (): ShopConfig => {
    try {
      if (!fs.existsSync(SHOP_CONFIG_FILE)) {
        return cloneDefaultShopConfig();
      }
      const parsed = JSON.parse(fs.readFileSync(SHOP_CONFIG_FILE, 'utf8'));
      return sanitizeShopConfig(parsed, cloneDefaultShopConfig());
    } catch {
      return cloneDefaultShopConfig();
    }
  };

  const saveShopConfig = (config: ShopConfig): void => {
    const tmpPath = `${SHOP_CONFIG_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(config, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, SHOP_CONFIG_FILE);
  };

  const loadShopProducts = (): ShopProduct[] => {
    try {
      if (!fs.existsSync(SHOP_PRODUCTS_FILE)) {
        return STARTER_SHOP_PRODUCTS.map((p, idx) =>
          sanitizeShopProduct({ ...p, sortOrder: p.sortOrder ?? idx }),
        );
      }
      const parsed = JSON.parse(fs.readFileSync(SHOP_PRODUCTS_FILE, 'utf8'));
      if (!Array.isArray(parsed)) {
        return STARTER_SHOP_PRODUCTS.map((p, idx) =>
          sanitizeShopProduct({ ...p, sortOrder: p.sortOrder ?? idx }),
        );
      }
      return parsed
        .filter((item): item is Partial<ShopProduct> & { id: string } => Boolean(item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string'))
        .map((item, idx) => sanitizeShopProduct({ ...item, sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : idx }));
    } catch {
      return STARTER_SHOP_PRODUCTS.map((p, idx) =>
        sanitizeShopProduct({ ...p, sortOrder: p.sortOrder ?? idx }),
      );
    }
  };

  const saveShopProducts = (products: ShopProduct[]): void => {
    const tmpPath = `${SHOP_PRODUCTS_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(products, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, SHOP_PRODUCTS_FILE);
  };

  app.get('/api/shop', (_req, res) => {
    const config = loadShopConfig();
    const products = config.isLocked ? [] : loadShopProducts().filter((p) => p.published);
    res.json({ config, products });
  });

  app.get('/api/admin/shop', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.json({
      config: loadShopConfig(),
      products: loadShopProducts(),
    });
  });

  app.put('/api/admin/shop/config', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const current = loadShopConfig();
    const next = sanitizeShopConfig(req.body, current);
    next.initialized = true;
    saveShopConfig(next);
    await syncShopConfigToFirestoreAdmin(next);

    // Sync renamed sector names onto existing products
    const sectorById = new Map(next.sectors.map((s) => [s.id, s.name]));
    const products = loadShopProducts();
    let productsChanged = false;
    const updatedProducts = products.map((product) => {
      const latestName = sectorById.get(product.sectorId);
      if (latestName && latestName !== product.sectorName) {
        productsChanged = true;
        return { ...product, sectorName: latestName };
      }
      return product;
    });
    if (productsChanged) {
      saveShopProducts(updatedProducts);
      await syncShopProductsToFirestoreAdmin(updatedProducts);
    }

    res.json({ config: next, products: updatedProducts });
  });

  app.post('/api/admin/shop/products', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const config = loadShopConfig();
    const validated = validateShopProductInput(req.body, config.sectors);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }
    const existing = loadShopProducts();
    if (existing.length >= MAX_SHOP_PRODUCTS) {
      res.status(400).json({ error: `Maximum ${MAX_SHOP_PRODUCTS} shop products allowed.` });
      return;
    }
    const id = buildUniqueShopProductId(
      validated.value.title,
      existing.map((p) => p.id),
    );
    const nowIso = new Date().toISOString();
    const created: ShopProduct = sanitizeShopProduct({
      id,
      ...validated.value,
      sortOrder: existing.length,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    const next = [...existing, created];
    saveShopProducts(next);
    await syncShopProductsToFirestoreAdmin(next);
    res.status(201).json({ product: created, products: next });
  });

  app.put('/api/admin/shop/products/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const targetId = req.params.id;
    const config = loadShopConfig();
    const validated = validateShopProductInput(req.body, config.sectors);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }
    const existing = loadShopProducts();
    const idx = existing.findIndex((p) => p.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Shop product not found.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const updated: ShopProduct = sanitizeShopProduct({
      id: targetId,
      ...validated.value,
      sortOrder: existing[idx].sortOrder ?? idx,
      createdAt: existing[idx].createdAt ?? nowIso,
      updatedAt: nowIso,
    });
    existing[idx] = updated;
    saveShopProducts(existing);
    await syncShopProductsToFirestoreAdmin(existing);
    res.json({ product: updated, products: existing });
  });

  app.delete('/api/admin/shop/products/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const targetId = req.params.id;
    const existing = loadShopProducts();
    const idx = existing.findIndex((p) => p.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Shop product not found.' });
      return;
    }
    existing.splice(idx, 1);
    saveShopProducts(existing);
    await syncShopProductsToFirestoreAdmin(existing);
    res.json({ ok: true, id: targetId, products: existing });
  });

  const loadShopCoupons = (): ShopCoupon[] => {
    try {
      if (!fs.existsSync(SHOP_COUPONS_FILE)) return [];
      const parsed = JSON.parse(fs.readFileSync(SHOP_COUPONS_FILE, 'utf8'));
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item): item is Partial<ShopCoupon> & { code: string } =>
          Boolean(item && typeof item === 'object' && typeof (item as { code?: unknown }).code === 'string'),
        )
        .map((item) => sanitizeShopCoupon(item));
    } catch {
      return [];
    }
  };

  const saveShopCoupons = (coupons: ShopCoupon[]): void => {
    const tmpPath = `${SHOP_COUPONS_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(coupons, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, SHOP_COUPONS_FILE);
  };

  app.get('/api/admin/shop/coupons', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ coupons: loadShopCoupons() });
  });

  app.post('/api/admin/shop/coupons', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const validated = validateShopCouponInput(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }
    const existing = loadShopCoupons();
    if (existing.length >= MAX_SHOP_COUPONS) {
      res.status(400).json({ error: `Maximum ${MAX_SHOP_COUPONS} promo codes allowed.` });
      return;
    }
    if (existing.some((c) => c.code === validated.value.code)) {
      res.status(409).json({ error: `Promo code ${validated.value.code} already exists.` });
      return;
    }
    const nowIso = new Date().toISOString();
    const created: ShopCoupon = {
      ...validated.value,
      usedCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const next = [created, ...existing];
    saveShopCoupons(next);
    await syncShopCouponsToFirestoreAdmin(next);
    res.status(201).json({ coupon: created, coupons: next });
  });

  app.patch('/api/admin/shop/coupons/:code', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const targetCode = normalizeCouponCode(req.params.code || '');
    const existing = loadShopCoupons();
    const idx = existing.findIndex((c) => c.code === targetCode);
    if (idx === -1) {
      res.status(404).json({ error: 'Promo code not found.' });
      return;
    }
    const current = existing[idx];
    const body = (req.body || {}) as Record<string, unknown>;
    const merged = validateShopCouponInput({
      code: current.code,
      discountType: body.discountType ?? current.discountType,
      amount: body.amount ?? current.amount,
      minOrderAmount: body.minOrderAmount ?? current.minOrderAmount,
      active: body.active !== undefined ? Boolean(body.active) : current.active,
      label: body.label ?? current.label,
    });
    if (!merged.ok) {
      res.status(400).json({ error: merged.error });
      return;
    }
    const updated: ShopCoupon = {
      ...merged.value,
      usedCount: current.usedCount,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    };
    existing[idx] = updated;
    saveShopCoupons(existing);
    await syncShopCouponsToFirestoreAdmin(existing);
    res.json({ coupon: updated, coupons: existing });
  });

  app.delete('/api/admin/shop/coupons/:code', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const targetCode = normalizeCouponCode(req.params.code || '');
    const existing = loadShopCoupons();
    const idx = existing.findIndex((c) => c.code === targetCode);
    if (idx === -1) {
      res.status(404).json({ error: 'Promo code not found.' });
      return;
    }
    existing.splice(idx, 1);
    saveShopCoupons(existing);
    await syncShopCouponsToFirestoreAdmin(existing);
    res.json({ ok: true, code: targetCode, coupons: existing });
  });

  // Public single promo code validation (never lists all coupons)
  app.post('/api/shop/coupons/validate', (req: Request, res: Response) => {
    const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
    const cleanCode = normalizeCouponCode(rawCode);
    if (cleanCode.length < 2) {
      res.status(400).json({ error: 'Enter a valid promo code.' });
      return;
    }
    const found = loadShopCoupons().find((c) => c.code === cleanCode && c.active);
    if (!found) {
      res.status(404).json({ error: 'Promo code is invalid or expired.' });
      return;
    }
    const subtotalAmount = Number(req.body?.subtotalAmount);
    if (Number.isFinite(subtotalAmount) && subtotalAmount > 0) {
      const calc = calculateCouponDiscount(subtotalAmount, found);
      if (!calc.valid) {
        res.status(400).json({ error: calc.reason || 'Coupon does not apply to this order.' });
        return;
      }
      res.json({ coupon: found, discountAmount: calc.discountAmount, finalTotal: calc.finalTotal });
      return;
    }
    res.json({ coupon: found });
  });

  // Public PII-stripped Shop Order Tracking lookup by referenceCode
  app.get('/api/shop/orders/track/:ref', (req: Request, res: Response) => {
    const rawRef = typeof req.params.ref === 'string' ? req.params.ref : '';
    const cleanRef = rawRef.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
    if (cleanRef.length < 3) {
      res.status(400).json({ error: 'Enter a valid order reference code (e.g. SHP-A1B2).' });
      return;
    }
    const found = loadInquiries().find(
      (i) => i.kind === 'shop_order' && i.referenceCode.toUpperCase() === cleanRef,
    );
    if (!found) {
      res.status(404).json({ error: `No shop order found with reference ${cleanRef}.` });
      return;
    }
    const stage = getOrderStageInfo(found.status, found.trackingNote);
    const tracking: OrderTrackingStatus = {
      referenceCode: found.referenceCode,
      status: found.status,
      stageLabel: stage.label,
      itemSummary: found.serviceTitle.replace(/^Shop Order\s*—\s*/i, '').slice(0, 200),
      trackingNote: (found.trackingNote || '').slice(0, 240),
      paymentLabel: formatOrderPaymentLabel(found.paymentMethod, found.paymentVerified),
      createdAt: found.createdAt,
      updatedAt: found.updatedAt,
    };
    res.json({ tracking });
  });

  // Self-service order cancellation while order is still pending ('new')
  app.post('/api/shop/orders/:ref/cancel', async (req: Request, res: Response) => {
    const rawRef = typeof req.params.ref === 'string' ? req.params.ref : '';
    const cleanRef = rawRef.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
    if (cleanRef.length < 3) {
      res.status(400).json({ error: 'Invalid order reference code.' });
      return;
    }

    const inquiries = loadInquiries();
    const idx = inquiries.findIndex(
      (i) => i.kind === 'shop_order' && i.referenceCode.toUpperCase() === cleanRef,
    );
    if (idx === -1) {
      res.status(404).json({ error: `No shop order found with reference ${cleanRef}.` });
      return;
    }

    const current = inquiries[idx];
    if (!canCustomerCancelOrder(current.status, current.trackingNote)) {
      res.status(409).json({
        error: 'Only pending orders awaiting confirmation can be cancelled online.',
      });
      return;
    }

    const rawReason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 160) : '';
    const nowIso = new Date().toISOString();
    const trackingNote = rawReason
      ? `Cancelled by customer: ${rawReason}`
      : 'Cancelled by customer';

    const updated: ServiceInquiry = {
      ...current,
      status: 'closed',
      trackingNote,
      updatedAt: nowIso,
    };
    inquiries[idx] = updated;
    saveInquiries(inquiries);
    const cloudSynced = await syncInquiryToFirestoreAdmin(updated);

    const stage = getOrderStageInfo(updated.status, updated.trackingNote);
    const tracking: OrderTrackingStatus = {
      referenceCode: updated.referenceCode,
      status: updated.status,
      stageLabel: stage.label,
      itemSummary: updated.serviceTitle.replace(/^Shop Order\s*—\s*/i, '').slice(0, 200),
      trackingNote: updated.trackingNote || '',
      paymentLabel: formatOrderPaymentLabel(updated.paymentMethod, updated.paymentVerified),
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };

    res.json({ ok: true, cloudSynced, tracking, inquiry: updated });
  });

  // Customer Return / Warranty Request linked to an existing Shop Order reference code
  app.post('/api/shop/orders/:ref/return', async (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkInquiryRateLimit(ip)) {
      res.status(429).json({
        error: 'Too many requests sent recently. Please wait a few minutes and try again.',
      });
      return;
    }

    const rawRef = typeof req.params.ref === 'string' ? req.params.ref : '';
    const cleanRef = rawRef.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
    if (cleanRef.length < 3) {
      res.status(400).json({ error: 'Invalid order reference code.' });
      return;
    }

    const inquiries = loadInquiries();
    const order = inquiries.find(
      (i) => i.kind === 'shop_order' && i.referenceCode.toUpperCase() === cleanRef,
    );
    if (!order) {
      res.status(404).json({ error: `No shop order found with reference ${cleanRef}.` });
      return;
    }

    if (!canCustomerRequestReturn(order.status, order.trackingNote)) {
      res.status(409).json({
        error: 'Return or warranty requests are available after order confirmation or delivery.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawType = typeof body.requestType === 'string' ? body.requestType.trim().toLowerCase() : 'return';
    const requestType =
      rawType === 'warranty' || rawType === 'exchange' ? rawType : 'return';
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 1500) : '';
    if (reason.length < 10) {
      res.status(400).json({
        error: 'Please describe the issue or reason for return/warranty (at least 10 characters).',
      });
      return;
    }

    const rawName = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const name = rawName.length >= 2 ? rawName : order.name;
    const rawMethod = typeof body.contactMethod === 'string' ? body.contactMethod.trim() : '';
    const contactMethod: InquiryContactMethod = ALLOWED_METHODS.has(rawMethod as InquiryContactMethod)
      ? (rawMethod as InquiryContactMethod)
      : order.contactMethod;
    const rawContact = typeof body.contactValue === 'string' ? body.contactValue.trim().slice(0, 160) : '';
    const contactValue = rawContact.length >= 4 ? rawContact : order.contactValue;
    const customerUid =
      typeof body.customerUid === 'string'
        ? body.customerUid.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)
        : order.customerUid || '';

    const nowIso = new Date().toISOString();
    const referenceCode = `RET-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const typeLabel =
      requestType === 'warranty'
        ? 'Warranty Claim'
        : requestType === 'exchange'
          ? 'Exchange Request'
          : 'Return Request';

    const entry: ServiceInquiry = {
      id: `ret_${crypto.randomBytes(8).toString('hex')}`,
      referenceCode,
      kind: 'return_request',
      name,
      contactMethod,
      contactValue,
      serviceId: `shop:return:${order.referenceCode}`,
      serviceTitle: `${typeLabel} — ${order.referenceCode}`.slice(0, 120),
      targetScope: `${order.referenceCode} · ${order.serviceTitle.replace(/^Shop Order\s*—\s*/i, '')}`.slice(0, 200),
      urgency: 'urgent',
      message: `Original Order: ${order.referenceCode}\nRequest Type: ${typeLabel}\nReason / Issue:\n${reason}`.slice(0, 2000),
      status: 'new',
      adminNote: '',
      ...(customerUid ? { customerUid } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    inquiries.unshift(entry);
    saveInquiries(inquiries.slice(0, 500));
    const cloudSynced = await syncInquiryToFirestoreAdmin(entry);

    res.status(201).json({
      ok: true,
      id: entry.id,
      referenceCode,
      cloudSynced,
      inquiry: entry,
      message: `Your ${typeLabel.toLowerCase()} (${referenceCode}) has been submitted to Admin Inbox.`,
    });
  });

  app.post('/api/shop/inquiries', async (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkInquiryRateLimit(ip)) {
      res.status(429).json({
        error: 'Too many order inquiries sent recently. Please wait a few minutes and try again.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.companyWebsite === 'string' && body.companyWebsite.trim().length > 0) {
      res.status(201).json({
        ok: true,
        referenceCode: `SHP-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        message: 'Thank you! Your order inquiry has been received.',
      });
      return;
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const rawMethod = typeof body.contactMethod === 'string' ? body.contactMethod.trim() : 'whatsapp';
    const contactMethod: InquiryContactMethod = ALLOWED_METHODS.has(rawMethod as InquiryContactMethod)
      ? (rawMethod as InquiryContactMethod)
      : 'whatsapp';
    const contactValue = typeof body.contactValue === 'string' ? body.contactValue.trim() : '';
    const location = typeof body.location === 'string' ? body.location.trim().slice(0, 240) : '';
    const productId = typeof body.productId === 'string' ? body.productId.trim().slice(0, 80) : '';
    const productTitle =
      typeof body.productTitle === 'string' ? body.productTitle.trim().slice(0, 80) : 'Shop Item';
    const sectorName =
      typeof body.sectorName === 'string' ? body.sectorName.trim().slice(0, 36) : 'Shop';
    const priceText =
      typeof body.priceText === 'string' ? body.priceText.trim().slice(0, 48) : '';
    const variantNote =
      typeof body.variantNote === 'string' ? body.variantNote.trim().slice(0, 80) : '';
    const rawCouponCode = typeof body.couponCode === 'string' ? normalizeCouponCode(body.couponCode) : '';
    const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';
    const deliveryZone: DeliveryZone =
      body.deliveryZone === 'outside_dhaka' ? 'outside_dhaka' : 'inside_dhaka';
    const rawPayMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod.trim() : 'cod';
    const paymentMethod: ShopPaymentMethod =
      rawPayMethod === 'bkash' || rawPayMethod === 'nagad' || rawPayMethod === 'rocket'
        ? rawPayMethod
        : 'cod';
    const paymentSenderNumber =
      typeof body.paymentSenderNumber === 'string'
        ? body.paymentSenderNumber.trim().slice(0, 32)
        : '';
    const paymentTrxId =
      typeof body.paymentTrxId === 'string'
        ? body.paymentTrxId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
        : '';
    const customerUid =
      typeof body.customerUid === 'string'
        ? body.customerUid.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)
        : '';

    // Parse optional multi-item cart payload
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const cartItems = rawItems
      .slice(0, MAX_SHOP_CART_ITEMS)
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
      .map((entry) => ({
        productId: String(entry.productId || 'item').trim().slice(0, 80),
        title: String(entry.title || 'Shop Item').trim().slice(0, 80),
        sectorName: String(entry.sectorName || 'Shop').trim().slice(0, 36),
        priceText: String(entry.priceText || '').trim().slice(0, 48),
        imageUrl: '',
        quantity: Math.max(1, Math.min(MAX_SHOP_ITEM_QTY, Math.round(Number(entry.quantity) || 1))),
        note: String(entry.note || '').trim().slice(0, 80),
        ...(typeof entry.selectedVariant === 'string' && entry.selectedVariant.trim()
          ? { selectedVariant: entry.selectedVariant.trim().slice(0, 32) }
          : {}),
      }))
      .filter((item) => item.title.length > 0);

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Please enter your name (2–80 characters).' });
      return;
    }
    if (contactValue.length < 4 || contactValue.length > 160) {
      res.status(400).json({ error: 'Please enter a valid phone/WhatsApp number, email, or Facebook link.' });
      return;
    }
    if (contactMethod === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactValue)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (contactMethod === 'whatsapp') {
      const digits = contactValue.replace(/\D/g, '');
      if (!/^[+\d\s\-()]+$/.test(contactValue) || digits.length < 7 || digits.length > 15) {
        res.status(400).json({ error: 'Please enter a valid phone / WhatsApp number (7–15 digits).' });
        return;
      }
    }

    const shopConfig = loadShopConfig();
    const payCheck = validateShopPaymentInput(
      paymentMethod,
      paymentSenderNumber,
      paymentTrxId,
      shopConfig.paymentSettings?.codEnabled !== false,
    );
    if (!payCheck.ok) {
      res.status(400).json({ error: payCheck.error });
      return;
    }

    const isCartOrder = cartItems.length > 0;
    if (isCartOrder && location.length < 4) {
      res.status(400).json({ error: 'Please enter your delivery location / address (at least 4 characters).' });
      return;
    }
    if (!isCartOrder && location.length === 0 && rawMessage.length < 4) {
      res.status(400).json({ error: 'Please include delivery location or order details (4–2000 characters).' });
      return;
    }

    const couponsList = loadShopCoupons();
    let appliedCoupon: ShopCoupon | null = null;
    if (rawCouponCode) {
      const foundCoupon = couponsList.find((c) => c.code === rawCouponCode && c.active);
      if (foundCoupon) {
        if (isCartOrder) {
          const preTotals = computeShopCartTotals(cartItems, foundCoupon);
          if (!preTotals.couponError) {
            appliedCoupon = foundCoupon;
          }
        } else {
          const parsedSingle = parsePriceNumericValue(priceText);
          if (parsedSingle) {
            const calc = calculateCouponDiscount(parsedSingle.amount, foundCoupon);
            if (calc.valid) {
              appliedCoupon = foundCoupon;
            }
          }
        }
      }
    }

    let computedDeliveryFee = 0;
    if (isCartOrder) {
      const cartTotals = computeShopCartTotals(
        cartItems,
        appliedCoupon,
        deliveryZone,
        shopConfig.deliverySettings,
      );
      computedDeliveryFee = cartTotals.deliveryFee;
    } else {
      const parsedSingle = parsePriceNumericValue(priceText);
      const afterDiscountSingle =
        parsedSingle && appliedCoupon
          ? calculateCouponDiscount(parsedSingle.amount, appliedCoupon).finalTotal
          : parsedSingle
            ? parsedSingle.amount
            : null;
      computedDeliveryFee = calculateDeliveryFee(
        afterDiscountSingle,
        deliveryZone,
        shopConfig.deliverySettings,
      ).fee;
    }

    const nowIso = new Date().toISOString();
    const referenceCode = `SHP-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const safeProductId = productId.replace(/[^a-zA-Z0-9:_.-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
    let serviceId = `shop:${safeProductId || 'custom'}`;
    let serviceTitle = `Shop Order — ${productTitle}`.slice(0, 120);
    const zoneShort = deliveryZone === 'outside_dhaka' ? 'Outside Dhaka' : 'Inside Dhaka';
    const paymentShort =
      paymentMethod === 'cod'
        ? 'COD'
        : `${paymentMethod.toUpperCase()} (${paymentTrxId})`;

    let targetScope = [
      location ? `Location: ${location}` : '',
      zoneShort,
      paymentShort,
      sectorName,
      priceText,
      variantNote,
      appliedCoupon ? `Coupon: ${appliedCoupon.code}` : '',
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 200);
    let formattedMessage = rawMessage;

    if (isCartOrder) {
      const totals = computeShopCartTotals(
        cartItems,
        appliedCoupon,
        deliveryZone,
        shopConfig.deliverySettings,
      );
      serviceId = 'shop:cart';
      serviceTitle = `Shop Cart Order (${totals.totalItems} ${totals.totalItems === 1 ? 'item' : 'items'})`;
      targetScope = [
        `Location: ${location}`,
        zoneShort,
        paymentShort,
        totals.finalTotalLabel
          ? `Total: ${totals.finalTotalLabel}`
          : totals.subtotalLabel
            ? `Total: ${totals.subtotalLabel}`
            : `${totals.totalItems} items`,
        appliedCoupon ? `Coupon: ${appliedCoupon.code}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 200);
      formattedMessage = formatCartOrderSummary(
        cartItems,
        {
          name,
          phone: contactValue,
          location,
          note: rawMessage,
          deliveryZone,
          paymentMethod,
          paymentSenderNumber,
          paymentTrxId,
        },
        appliedCoupon,
        shopConfig.deliverySettings,
      );
    } else if (location) {
      formattedMessage = [
        `Customer: ${name}`,
        `Contact (${contactMethod}): ${contactValue}`,
        `Delivery Location: ${location} [${zoneShort}]`,
        `Delivery Fee: ${computedDeliveryFee === 0 ? 'Free' : `৳${computedDeliveryFee}`}`,
        `Payment: ${paymentMethod === 'cod' ? 'Cash on Delivery' : `${paymentMethod.toUpperCase()} (Sender: ${paymentSenderNumber}, TrxID: ${paymentTrxId})`}`,
        `Product: ${productTitle} (${sectorName}) — ${priceText}`,
        variantNote ? `Variant / Qty: ${variantNote}` : '',
        appliedCoupon ? `Promo Code Applied: ${appliedCoupon.code} (${appliedCoupon.label})` : '',
        rawMessage ? `Note: ${rawMessage}` : '',
      ]
        .filter(Boolean)
        .join('\n')
        .slice(0, 2000);
    }

    let couponsUpdated = false;
    let nextCoupons: ShopCoupon[] = couponsList;
    if (appliedCoupon) {
      nextCoupons = couponsList.map((c) =>
        c.code === appliedCoupon!.code
          ? { ...c, usedCount: (c.usedCount || 0) + 1, updatedAt: nowIso }
          : c,
      );
      saveShopCoupons(nextCoupons);
      couponsUpdated = true;
    }

    const entry: ServiceInquiry = {
      id: `shp_${crypto.randomBytes(8).toString('hex')}`,
      referenceCode,
      kind: 'shop_order',
      name,
      contactMethod,
      contactValue,
      serviceId,
      serviceTitle,
      targetScope,
      urgency: 'standard',
      message: formattedMessage,
      status: 'new',
      adminNote: '',
      trackingNote: '',
      ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
      ...(customerUid ? { customerUid } : {}),
      paymentMethod,
      ...(paymentSenderNumber ? { paymentSenderNumber } : {}),
      ...(paymentTrxId ? { paymentTrxId } : {}),
      paymentVerified: false,
      deliveryZone,
      deliveryFee: computedDeliveryFee,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const existing = loadInquiries();
    existing.unshift(entry);
    saveInquiries(existing.slice(0, 500));
    if (couponsUpdated) {
      await syncShopCouponsToFirestoreAdmin(nextCoupons);
    }
    const cloudSynced = await syncInquiryToFirestoreAdmin(entry);

    res.status(201).json({
      ok: true,
      id: entry.id,
      referenceCode,
      cloudSynced,
      inquiry: entry,
      message: 'Thank you! Your order has been received. Save your reference code to track delivery status.',
    });
  });

  // Public approved Shop product reviews (zero PII)
  app.get('/api/shop/reviews', (_req: Request, res: Response) => {
    const reviews = filterAllPublicShopReviews(loadInquiries());
    res.json({ reviews });
  });

  // Public customer review submission for a Shop product (held in Admin Inbox until approved)
  app.post('/api/shop/products/:id/reviews', async (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkInquiryRateLimit(ip)) {
      res.status(429).json({
        error: 'Too many reviews sent recently. Please wait a few minutes and try again.',
      });
      return;
    }

    const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(rawId)) {
      res.status(400).json({ error: 'Invalid product identifier.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.companyWebsite === 'string' && body.companyWebsite.trim().length > 0) {
      res.status(201).json({
        ok: true,
        referenceCode: `SR-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        message: 'Thank you! Your product review has been submitted.',
      });
      return;
    }

    const productRecord = loadShopProducts().find((p) => p.id === rawId && p.published);
    const productTitle =
      productRecord?.title ||
      (typeof body.productTitle === 'string' && body.productTitle.trim().slice(0, 80)) ||
      'Shop Product';
    const sectorName =
      productRecord?.sectorName ||
      (typeof body.sectorName === 'string' && body.sectorName.trim().slice(0, 36)) ||
      'Shop';

    const validated = validateAppFeedback(body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const nowIso = new Date().toISOString();
    const referenceCode = `SR-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const hasEmail = validated.value.email.length > 0;
    const targetAppId = toShopReviewTargetId(rawId);

    const entry: ServiceInquiry = {
      id: `sr_${crypto.randomBytes(8).toString('hex')}`,
      referenceCode,
      kind: 'shop_review',
      name: validated.value.name,
      contactMethod: hasEmail ? 'email' : 'none',
      contactValue: hasEmail ? validated.value.email : '',
      serviceId: targetAppId,
      serviceTitle: `Shop Review — ${productTitle}`,
      targetScope: `${productTitle} (${sectorName})`,
      appId: targetAppId,
      appName: productTitle,
      appVersion: sectorName,
      ...(validated.value.rating !== undefined ? { rating: validated.value.rating } : {}),
      urgency: 'standard',
      message: validated.value.comment,
      status: 'new',
      adminNote: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const existing = loadInquiries();
    existing.unshift(entry);
    saveInquiries(existing.slice(0, 500));
    const cloudSynced = await syncInquiryToFirestoreAdmin(entry);

    res.status(201).json({
      ok: true,
      id: entry.id,
      referenceCode,
      cloudSynced,
      inquiry: entry,
      message: 'Thank you for your review! It will appear on the product once approved.',
    });
  });

  // ---------------- A-Z SITE CONTENT CMS ----------------

  const loadSiteContent = (): SiteContentSettings => {
    try {
      if (!fs.existsSync(SITE_CONTENT_FILE)) {
        return cloneDefaultSiteContent();
      }
      const parsed = JSON.parse(fs.readFileSync(SITE_CONTENT_FILE, 'utf8'));
      return sanitizeSiteContent(parsed, cloneDefaultSiteContent());
    } catch {
      return cloneDefaultSiteContent();
    }
  };

  const saveSiteContent = (content: SiteContentSettings): void => {
    const tmpPath = `${SITE_CONTENT_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(content, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, SITE_CONTENT_FILE);
  };

  app.get('/api/site-content', (_req, res) => {
    res.json({ content: loadSiteContent() });
  });

  app.put('/api/admin/site-content', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const current = loadSiteContent();
    const next = sanitizeSiteContent(req.body, current);
    if (
      current.about.avatarUrl.startsWith('/api/branding/') &&
      current.about.avatarUrl !== next.about.avatarUrl
    ) {
      safeUnlink(BRANDING_DIR, current.about.avatarUrl.slice('/api/branding/'.length));
    }
    saveSiteContent(next);
    await syncSiteContentToFirestoreAdmin(next);
    res.json({ content: next });
  });

  app.post(
    '/api/admin/site-content/reset',
    requireAdmin,
    async (_req: AuthenticatedRequest, res: Response) => {
      const current = loadSiteContent();
      if (current.about.avatarUrl.startsWith('/api/branding/')) {
        safeUnlink(BRANDING_DIR, current.about.avatarUrl.slice('/api/branding/'.length));
      }
      const fresh = cloneDefaultSiteContent();
      saveSiteContent(fresh);
      await syncSiteContentToFirestoreAdmin(fresh);
      res.json({ content: fresh });
    },
  );

  app.post(
    '/api/admin/site-content/avatar',
    requireAdmin,
    uploadBrandingImage.single('avatar'),
    async (req: AuthenticatedRequest, res: Response) => {
      if (!req.file || !req.file.buffer) {
        res.status(400).json({ error: 'Please select a PNG, JPEG, or WebP image (max 5 MB).' });
        return;
      }
      const detected = detectImageMime(req.file.buffer);
      if (!detected) {
        res.status(400).json({ error: 'Unsupported image format. Use PNG, JPEG, or WebP.' });
        return;
      }
      const ext = detected === 'image/png' ? '.png' : detected === 'image/webp' ? '.webp' : '.jpg';
      const storedName = `avatar-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
      const destPath = resolveConfinedPath(BRANDING_DIR, storedName);
      if (!destPath) {
        res.status(500).json({ error: 'Unable to store image.' });
        return;
      }
      fs.writeFileSync(destPath, req.file.buffer, { mode: 0o644 });

      const current = loadSiteContent();
      if (current.about.avatarUrl.startsWith('/api/branding/')) {
        safeUnlink(BRANDING_DIR, current.about.avatarUrl.slice('/api/branding/'.length));
      }
      await saveServerMediaToFirestoreAdmin('branding', storedName, req.file.buffer, detected);
      const avatarUrl = `/api/branding/${storedName}`;
      const next: SiteContentSettings = {
        ...current,
        about: {
          ...current.about,
          avatarUrl,
        },
      };
      saveSiteContent(next);
      await syncSiteContentToFirestoreAdmin(next);
      res.status(201).json({ avatarUrl, content: next });
    },
  );

  const ALLOWED_METHODS = new Set<InquiryContactMethod>(['whatsapp', 'email', 'facebook']);
  const ALLOWED_URGENCY = new Set<InquiryUrgency>(['standard', 'urgent']);
  const ALLOWED_STATUS = new Set<InquiryStatus>(['new', 'in_progress', 'replied', 'closed']);

  app.post('/api/inquiries', async (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkInquiryRateLimit(ip)) {
      res.status(429).json({
        error: 'Too many requests sent recently. Please wait a few minutes and try again.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;

    // Silent honeypot for automated spam bots
    if (typeof body.companyWebsite === 'string' && body.companyWebsite.trim().length > 0) {
      res.status(201).json({
        ok: true,
        referenceCode: `ZX-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        message: 'Thank you! Your request has been received. We will contact you as soon as possible.',
      });
      return;
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const rawMethod = typeof body.contactMethod === 'string' ? body.contactMethod.trim() : 'whatsapp';
    const contactMethod: InquiryContactMethod = ALLOWED_METHODS.has(rawMethod as InquiryContactMethod)
      ? (rawMethod as InquiryContactMethod)
      : 'whatsapp';
    const contactValue = typeof body.contactValue === 'string' ? body.contactValue.trim() : '';
    const serviceId = typeof body.serviceId === 'string' ? body.serviceId.trim() : '';
    const targetScope = typeof body.targetScope === 'string' ? body.targetScope.trim() : '';
    const rawUrgency = typeof body.urgency === 'string' ? body.urgency.trim() : 'standard';
    const urgency: InquiryUrgency = ALLOWED_URGENCY.has(rawUrgency as InquiryUrgency)
      ? (rawUrgency as InquiryUrgency)
      : 'standard';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const authorized = body.authorized === true;

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Please enter your name (2–80 characters).' });
      return;
    }
    if (contactValue.length < 4 || contactValue.length > 160) {
      res.status(400).json({ error: 'Please enter a valid WhatsApp number, email, or Facebook link.' });
      return;
    }
    if (contactMethod === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactValue)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (contactMethod === 'whatsapp') {
      const digits = contactValue.replace(/\D/g, '');
      if (!/^[+\d\s\-()]+$/.test(contactValue) || digits.length < 7 || digits.length > 15) {
        res.status(400).json({ error: 'Please enter a valid WhatsApp number (7–15 digits).' });
        return;
      }
    }
    if (targetScope.length > 200) {
      res.status(400).json({ error: 'Target site/app field is too long (max 200 characters).' });
      return;
    }
    if (message.length < 10 || message.length > 2000) {
      res.status(400).json({ error: 'Please describe your issue or request (10–2000 characters).' });
      return;
    }
    if (!authorized) {
      res.status(400).json({
        error: 'Please confirm that you own or have authorized permission for this request.',
      });
      return;
    }

    const matchedService = loadServices().find((s) => s.id === serviceId);
    const resolvedServiceId = matchedService ? matchedService.id : 'custom';
    const resolvedServiceTitle = matchedService ? matchedService.title : 'Custom Cyber Service';

    const nowIso = new Date().toISOString();
    const referenceCode = `ZX-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const entry: ServiceInquiry = {
      id: `inq_${crypto.randomBytes(8).toString('hex')}`,
      referenceCode,
      kind: 'service',
      name,
      contactMethod,
      contactValue,
      serviceId: resolvedServiceId,
      serviceTitle: resolvedServiceTitle,
      targetScope,
      urgency,
      message,
      status: 'new',
      adminNote: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const existing = loadInquiries();
    existing.unshift(entry);
    // Keep file bounded to last 500 inquiries
    saveInquiries(existing.slice(0, 500));
    const cloudSynced = await syncInquiryToFirestoreAdmin(entry);

    res.status(201).json({
      ok: true,
      id: entry.id,
      referenceCode,
      cloudSynced,
      inquiry: entry,
      message:
        'Thank you! Your request has been received. We will contact you as soon as possible.',
    });
  });

  // Public Custom App / Feature Proposal Request OR App Bug / Beta Report -> Admin Inbox
  app.post('/api/requests', async (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkInquiryRateLimit(ip)) {
      res.status(429).json({
        error: 'Too many requests sent recently. Please wait a few minutes and try again.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const isBugReport = body.kind === 'bug_report';
    if (typeof body.companyWebsite === 'string' && body.companyWebsite.trim().length > 0) {
      res.status(201).json({
        ok: true,
        referenceCode: `${isBugReport ? 'BG' : 'AR'}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        message: isBugReport
          ? 'Thank you! Your bug/beta report has been received.'
          : 'Thank you! Your app request has been sent to our studio.',
      });
      return;
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const rawMethod = typeof body.contactMethod === 'string' ? body.contactMethod.trim() : 'whatsapp';
    const contactValue = typeof body.contactValue === 'string' ? body.contactValue.trim() : '';
    const contactMethod: InquiryContactMethod =
      isBugReport && (rawMethod === 'none' || !contactValue)
        ? 'none'
        : ALLOWED_METHODS.has(rawMethod as InquiryContactMethod)
          ? (rawMethod as InquiryContactMethod)
          : 'whatsapp';
    const appTitle = typeof body.appTitle === 'string' ? body.appTitle.trim() : '';
    const platformFocus = typeof body.platformFocus === 'string' ? body.platformFocus.trim().slice(0, 60) : 'Custom Android App';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const appId = typeof body.appId === 'string' ? body.appId.trim().slice(0, 128) : '';
    const appVersion = typeof body.appVersion === 'string' ? body.appVersion.trim().slice(0, 32) : '';
    const deviceModel = typeof body.deviceModel === 'string' ? body.deviceModel.trim().slice(0, 64) : '';
    const androidVersion = typeof body.androidVersion === 'string' ? body.androidVersion.trim().slice(0, 32) : '';
    const rawUrgency = typeof body.urgency === 'string' ? body.urgency.trim() : 'standard';
    const urgency: InquiryUrgency = ALLOWED_URGENCY.has(rawUrgency as InquiryUrgency)
      ? (rawUrgency as InquiryUrgency)
      : 'standard';

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Please enter your name (2–80 characters).' });
      return;
    }
    if (contactMethod !== 'none' && (contactValue.length < 4 || contactValue.length > 160)) {
      res.status(400).json({ error: 'Please enter a valid WhatsApp number, email, or Facebook link.' });
      return;
    }
    if (contactMethod === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactValue)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (contactMethod === 'whatsapp') {
      const digits = contactValue.replace(/\D/g, '');
      if (!/^[+\d\s\-()]+$/.test(contactValue) || digits.length < 7 || digits.length > 15) {
        res.status(400).json({ error: 'Please enter a valid WhatsApp number (7–15 digits).' });
        return;
      }
    }
    if (appTitle.length < 2 || appTitle.length > 80) {
      res.status(400).json({ error: 'Please enter a short app or feature title (2–80 characters).' });
      return;
    }
    if (description.length < 10 || description.length > 2000) {
      res.status(400).json({ error: 'Please describe the issue, beta device, or idea (10–2000 characters).' });
      return;
    }

    const nowIso = new Date().toISOString();
    const referenceCode = `${isBugReport ? 'BG' : 'AR'}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const targetScope = isBugReport
      ? [platformFocus, deviceModel, androidVersion, appVersion].filter(Boolean).join(' · ').slice(0, 200)
      : platformFocus;
    const entry: ServiceInquiry = {
      id: `${isBugReport ? 'bg' : 'req'}_${crypto.randomBytes(8).toString('hex')}`,
      referenceCode,
      kind: isBugReport ? 'bug_report' : 'app_request',
      name,
      contactMethod,
      contactValue,
      serviceId: isBugReport ? `bug:${appId || 'general'}` : 'app_request:custom',
      serviceTitle: isBugReport
        ? `Bug / Beta — ${appTitle}`.slice(0, 120)
        : `App Request — ${appTitle}`.slice(0, 120),
      targetScope,
      ...(appId ? { appId } : {}),
      appName: appTitle,
      ...(appVersion ? { appVersion } : {}),
      urgency,
      message: description,
      status: 'new',
      adminNote: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const existing = loadInquiries();
    existing.unshift(entry);
    saveInquiries(existing.slice(0, 500));
    const cloudSynced = await syncInquiryToFirestoreAdmin(entry);

    res.status(201).json({
      ok: true,
      id: entry.id,
      referenceCode,
      cloudSynced,
      inquiry: entry,
      message: isBugReport
        ? 'Thank you! Your bug report / beta signup has been sent to our studio.'
        : 'Thank you! Your custom app / feature request has been received.',
    });
  });

  // Public app comment/review submission -> lands directly in the Admin Inbox
  app.post('/api/apps/:id/feedback', async (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkInquiryRateLimit(ip)) {
      res.status(429).json({
        error: 'Too many submissions sent recently. Please wait a few minutes and try again.',
      });
      return;
    }

    const appId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const appRecord = loadCatalog().find((a) => a.id === appId && a.published);
    if (!appRecord) {
      res.status(404).json({ error: 'App not found.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;

    // Silent honeypot for automated spam bots
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      res.status(201).json({
        ok: true,
        referenceCode: `FB-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        message: 'Thank you for your feedback! Your review has been sent to our inbox.',
      });
      return;
    }

    const validated = validateAppFeedback({
      comment: body.comment,
      name: body.name,
      email: body.email,
      rating: body.rating,
    });
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const nowIso = new Date().toISOString();
    const referenceCode = `FB-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const hasEmail = validated.value.email.length > 0;
    const entry: ServiceInquiry = {
      id: `fb_${crypto.randomBytes(8).toString('hex')}`,
      referenceCode,
      kind: 'app_review',
      name: validated.value.name,
      contactMethod: hasEmail ? 'email' : 'none',
      contactValue: hasEmail ? validated.value.email : '',
      serviceId: `app_review:${appRecord.id}`,
      serviceTitle: `App Review — ${appRecord.name}`,
      targetScope: `${appRecord.name} ${appRecord.version} (${appRecord.packageId})`,
      appId: appRecord.id,
      appName: appRecord.name,
      appVersion: appRecord.version,
      ...(validated.value.rating !== undefined ? { rating: validated.value.rating } : {}),
      urgency: 'standard',
      message: validated.value.comment,
      status: 'new',
      adminNote: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const existing = loadInquiries();
    existing.unshift(entry);
    saveInquiries(existing.slice(0, 500));
    const cloudSynced = await syncInquiryToFirestoreAdmin(entry);

    res.status(201).json({
      ok: true,
      id: entry.id,
      referenceCode,
      cloudSynced,
      inquiry: entry,
      message: 'Thank you for your feedback! Your review has been sent to our inbox.',
    });
  });

  // Public read-only endpoint returning all approved app & shop testimonials (zero PII)
  app.get('/api/reviews', (_req: Request, res: Response) => {
    const reviews: PublicAppReview[] = loadInquiries()
      .filter((item) => item.isPublic === true && (item.kind === 'app_review' || item.kind === 'shop_review'))
      .map((item) => ({
        id: item.id,
        appId: item.appId || item.serviceId,
        appName: item.appName || item.serviceTitle,
        appVersion: item.appVersion || '',
        authorName: (item.name || 'Verified User').trim() || 'Verified User',
        ...(typeof item.rating === 'number' && item.rating >= 1 && item.rating <= 5
          ? { rating: item.rating }
          : {}),
        comment: item.message,
        createdAt: item.createdAt,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 40);
    res.json({ reviews });
  });

  // Public read-only endpoint returning strictly admin-approved app reviews (zero PII)
  app.get('/api/apps/:id/reviews', (req: Request, res: Response) => {
    const appId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const appRecord = loadCatalog().find((a) => a.id === appId && a.published);
    if (!appRecord) {
      res.status(404).json({ error: 'App not found.' });
      return;
    }
    const reviews = filterPublicReviewsForApp(loadInquiries(), appRecord.id);
    const summary = summarizeReviewRatings(reviews);
    res.json({ reviews, summary });
  });

  app.get('/api/admin/inquiries', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const items = loadInquiries().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const unreadCount = items.filter((i) => i.status === 'new').length;
    res.json({ inquiries: items, unreadCount });
  });

  app.patch('/api/admin/inquiries/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const body = (req.body || {}) as Record<string, unknown>;
    const items = loadInquiries();
    const idx = items.findIndex((i) => i.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }

    const next = { ...items[idx] };
    if (typeof body.status === 'string') {
      if (!ALLOWED_STATUS.has(body.status as InquiryStatus)) {
        res.status(400).json({ error: 'Invalid inquiry status.' });
        return;
      }
      next.status = body.status as InquiryStatus;
    }
    if (typeof body.adminNote === 'string') {
      if (body.adminNote.length > 1000) {
        res.status(400).json({ error: 'Admin note is too long (max 1000 characters).' });
        return;
      }
      next.adminNote = body.adminNote.trim();
    }
    if (typeof body.trackingNote === 'string') {
      if (body.trackingNote.length > 240) {
        res.status(400).json({ error: 'Public tracking note is too long (max 240 characters).' });
        return;
      }
      next.trackingNote = body.trackingNote.trim();
    }
    if (body.paymentVerified !== undefined) {
      if (typeof body.paymentVerified !== 'boolean') {
        res.status(400).json({ error: 'paymentVerified must be a boolean.' });
        return;
      }
      if (next.kind !== 'shop_order') {
        res.status(400).json({ error: 'Only shop orders support payment verification.' });
        return;
      }
      next.paymentVerified = body.paymentVerified;
    }
    if (body.isPublic !== undefined) {
      if (typeof body.isPublic !== 'boolean') {
        res.status(400).json({ error: 'isPublic must be a boolean.' });
        return;
      }
      if (next.kind !== 'app_review' && next.kind !== 'shop_review') {
        res.status(400).json({
          error: 'Only app or shop reviews can be published publicly. Orders and service requests stay strictly private.',
        });
        return;
      }
      next.isPublic = body.isPublic;
      next.approvedAt = body.isPublic ? new Date().toISOString() : undefined;
    }
    next.updatedAt = new Date().toISOString();

    items[idx] = next;
    saveInquiries(items);
    await syncInquiryToFirestoreAdmin(next);
    res.json({ inquiry: next });
  });

  app.delete('/api/admin/inquiries/:id', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const id = req.params.id;
    const items = loadInquiries();
    const idx = items.findIndex((i) => i.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }
    const [removed] = items.splice(idx, 1);
    saveInquiries(items);
    await deleteInquiryFromFirestoreAdmin(id, removed?.referenceCode);
    res.json({ ok: true, id });
  });

  // ---------------- ADMIN ACTIVITY LOGS ----------------

  const loadAdminLogs = (): AdminActivityLog[] => {
    try {
      if (!fs.existsSync(ADMIN_LOGS_FILE)) return [];
      const parsed = JSON.parse(fs.readFileSync(ADMIN_LOGS_FILE, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const saveAdminLogs = (logs: AdminActivityLog[]): void => {
    const tmpPath = `${ADMIN_LOGS_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(logs.slice(0, 200), null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
    fs.renameSync(tmpPath, ADMIN_LOGS_FILE);
  };

  app.get('/api/admin/activity-logs', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ logs: loadAdminLogs() });
  });

  app.post('/api/admin/activity-logs', requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action.trim().slice(0, 48) : '';
    const targetType = typeof body.targetType === 'string' ? body.targetType.trim().slice(0, 32) : '';
    const targetId = typeof body.targetId === 'string' ? body.targetId.trim().slice(0, 128) : '';
    const summary = typeof body.summary === 'string' ? body.summary.trim().slice(0, 240) : '';
    const actorEmail =
      typeof body.actorEmail === 'string' && body.actorEmail.trim()
        ? body.actorEmail.trim().slice(0, 160)
        : req.adminUsername || 'admin';
    if (!action || !targetType || !summary) {
      res.status(400).json({ error: 'action, targetType, and summary are required.' });
      return;
    }
    const created: AdminActivityLog = {
      id: `log_${crypto.randomBytes(6).toString('hex')}`,
      action,
      targetType,
      targetId,
      summary,
      actorEmail,
      createdAt: new Date().toISOString(),
    };
    const next = [created, ...loadAdminLogs()].slice(0, 200);
    saveAdminLogs(next);
    await syncAdminLogToFirestoreAdmin(created);
    res.status(201).json({ log: created, logs: next });
  });

  // Multer error handler so oversized uploads return clear JSON errors
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'Uploaded file exceeds maximum allowed size limit.' });
        return;
      }
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    next(err);
  });

  // ---------------- SEO ROUTES (robots.txt & sitemap.xml) ----------------

  const resolvePublicSiteUrl = (): string => normalizeSiteUrl(process.env.APP_URL);

  app.get('/robots.txt', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildRobotsTxt(resolvePublicSiteUrl()));
  });

  app.get('/sitemap.xml', (_req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      buildSitemapXml(
        resolvePublicSiteUrl(),
        [{ path: '/', changefreq: 'weekly', priority: '1.0', lastmod: today }],
        today
      )
    );
  });

  // Prevent search engines from indexing the private admin console
  app.use(['/admin', '/admin/*'], (_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  // ---------------- VITE / STATIC SPA SERVING ----------------

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      plugins: [
        {
          name: 'disable-hmr-websocket-client',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              const patched = code.replace(
                /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                `const transport = normalizeModuleRunnerTransport({
  async connect() {},
  async disconnect() {},
  send() {},
});`,
              );
              if (patched !== code) {
                return { code: patched, map: null };
              }
            }
            return null;
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.resolve(distDir, 'index.html');
    const cachedProdHtml = fs.existsSync(indexHtmlPath)
      ? injectSeoMetaIntoHtml(fs.readFileSync(indexHtmlPath, 'utf-8'), {
          siteUrl: resolvePublicSiteUrl(),
          googleVerification: process.env.GOOGLE_SITE_VERIFICATION,
        })
      : null;

    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          // Vite fingerprinted JS/CSS bundles can be cached immutably
          if (/[/\\]assets[/\\].*-[A-Za-z0-9_-]{8,}\.(js|css|woff2?)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(png|jpe?g|webp|svg|ico)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      if (cachedProdHtml) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(cachedProdHtml);
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZenthioniX server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
