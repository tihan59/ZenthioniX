import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import {
  FieldValue,
  Timestamp,
  getFirestore,
  type Firestore,
} from 'firebase-admin/firestore';
import type {
  AdminActivityLog,
  AppRelease,
  AppVersionEntry,
  CyberService,
  DailyDownloadRecord,
  InquiryStatus,
  SafetyGuide,
  ServiceInquiry,
  ShopConfig,
  ShopCoupon,
  ShopProduct,
  SiteContactSettings,
  SiteContentSettings,
  Stage3DSettings,
} from '../types.ts';
import {
  isValidCategory,
  sanitizeAppPermissions,
} from '../utils/apkHelpers.ts';
import { sanitizeDailyDownloadRecords } from '../utils/downloadStatsHelpers.ts';
import { isValidSafetyGuideRecord, sanitizeSafetyGuide } from '../utils/guideHelpers.ts';
import { isValidCyberServiceRecord } from '../utils/serviceHelpers.ts';
import {
  cloneDefaultShopConfig,
  formatOrderPaymentLabel,
  getOrderStageInfo,
  normalizeCouponCode,
  sanitizeShopConfig,
  sanitizeShopCoupon,
  sanitizeShopProduct,
} from '../utils/shopHelpers.ts';
import { sanitizeSiteContent } from '../utils/siteContentHelpers.ts';
import { cloneDefaultSiteContent } from '../data/defaultSiteContent.ts';

export interface StoredAdminAuthRecord {
  username: string;
  salt: string;
  hash: string;
  claimedAt: string;
}

export type MediaBucket = 'icons' | 'screenshots' | 'branding';

export interface MediaDirectories {
  iconsDir: string;
  screenshotsDir: string;
  brandingDir: string;
}

export interface HydrationTargets {
  adminAuthFile: string;
  catalogFile: string;
  settingsFile: string;
  stage3DFile: string;
  siteContentFile: string;
  servicesFile: string;
  guidesFile: string;
  shopConfigFile: string;
  shopProductsFile: string;
  shopCouponsFile: string;
  inquiriesFile: string;
  downloadStatsFile: string;
  adminLogsFile: string;
  mediaDirs?: MediaDirectories;
}

const MAX_CLOUD_MEDIA_BYTES = 700 * 1024; // ~933 KB base64, safely under Firestore 1 MiB limit

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const FIREBASE_CONFIG_FILE = path.resolve(ROOT_DIR, 'firebase-applet-config.json');

let adminDb: Firestore | null = null;
let serverCloudSyncAvailable = false;
let lastProbeAt = 0;
let permissionWarningLogged = false;
let registeredTargets: HydrationTargets | null = null;
let hasReconciledWithCloud = false;
let inFlightReconcile: Promise<boolean> | null = null;
const PROBE_COOLDOWN_MS = 5_000;
const SERVER_OWNER_ID = 'server-admin';

function readFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } {
  try {
    if (!fs.existsSync(FIREBASE_CONFIG_FILE)) {
      return { projectId: '', firestoreDatabaseId: '' };
    }
    const raw = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_FILE, 'utf8')) as {
      projectId?: unknown;
      firestoreDatabaseId?: unknown;
    };
    const projectId = typeof raw.projectId === 'string' ? raw.projectId.trim() : '';
    const firestoreDatabaseId =
      typeof raw.firestoreDatabaseId === 'string' ? raw.firestoreDatabaseId.trim() : '';
    if (!projectId || projectId === 'remixed-project-id') {
      return { projectId: '', firestoreDatabaseId: '' };
    }
    return { projectId, firestoreDatabaseId };
  } catch {
    return { projectId: '', firestoreDatabaseId: '' };
  }
}

function getAdminFirestore(): Firestore | null {
  if (adminDb) return adminDb;
  const { projectId, firestoreDatabaseId } = readFirebaseConfig();
  if (!projectId) return null;

  try {
    const app = getApps().length ? getApp() : initializeApp({ projectId });
    const db =
      firestoreDatabaseId && firestoreDatabaseId !== '(default)'
        ? getFirestore(app, firestoreDatabaseId)
        : getFirestore(app);
    try {
      db.settings({ ignoreUndefinedProperties: true });
    } catch {
      // Ignore if settings were already applied on this Firestore instance
    }
    adminDb = db;
    return adminDb;
  } catch (err) {
    console.warn(
      'Unable to initialize server-side Firebase Admin SDK:',
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }
}

function isPermissionOrUnavailableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: unknown } | null)?.code;
  return (
    code === 7 ||
    code === 'permission-denied' ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('Could not load the default credentials') ||
    msg.includes('NOT_FOUND')
  );
}

function handleAdminSyncError(context: string, err: unknown): void {
  if (isPermissionOrUnavailableError(err)) {
    serverCloudSyncAvailable = false;
    if (!permissionWarningLogged) {
      permissionWarningLogged = true;
      console.warn(
        `[server-cloud-sync] Firestore Admin access unavailable (${context}). Grant Cloud Datastore User (roles/datastore.user) in IAM to enable permanent Username/Password cloud persistence.`,
      );
    }
    return;
  }
  console.warn(
    `[server-cloud-sync] Sync failed (${context}):`,
    err instanceof Error ? err.message : String(err),
  );
}

async function runSerializedReconcile(
  db: Firestore,
  targets: HydrationTargets,
): Promise<boolean> {
  if (inFlightReconcile) return inFlightReconcile;
  inFlightReconcile = reconcileCloudStateOnReady(db, targets)
    .then((ok) => {
      if (ok) {
        hasReconciledWithCloud = true;
      }
      return ok;
    })
    .finally(() => {
      inFlightReconcile = null;
    });
  return inFlightReconcile;
}

async function ensureServerFirestoreReady(options?: {
  forceProbe?: boolean;
  skipAutoReconcile?: boolean;
}): Promise<Firestore | null> {
  const db = getAdminFirestore();
  if (!db) return null;

  if (!serverCloudSyncAvailable) {
    const now = Date.now();
    if (!options?.forceProbe && now - lastProbeAt < PROBE_COOLDOWN_MS) {
      return null;
    }
    lastProbeAt = now;

    try {
      await db.doc('serverConfig/adminAuth').get();
      serverCloudSyncAvailable = true;
      permissionWarningLogged = false;
    } catch (err) {
      handleAdminSyncError('probe', err);
      return null;
    }
  }

  if (!options?.skipAutoReconcile && registeredTargets && !hasReconciledWithCloud) {
    await runSerializedReconcile(db, registeredTargets);
  }

  return serverCloudSyncAvailable ? db : null;
}

export async function refreshServerCloudSyncStatus(): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  return Boolean(db && serverCloudSyncAvailable);
}

export function isServerCloudSyncAvailable(): boolean {
  return serverCloudSyncAvailable;
}

function safeDocId(rawId: string, prefix = 'doc'): string {
  const clean = rawId.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return clean || `${prefix}-${Date.now()}`;
}

function toTimestamp(isoOrNow?: string): Timestamp {
  if (isoOrNow) {
    const parsed = Date.parse(isoOrNow);
    if (Number.isFinite(parsed)) {
      return Timestamp.fromMillis(parsed);
    }
  }
  return Timestamp.now();
}

function toIsoString(value: unknown, fallback: string): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value && typeof (value as { toDate?: unknown }).toDate === 'function') {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return fallback;
    }
  }
  if (typeof value === 'string' && value) return value;
  return fallback;
}

function writeAtomicJson(filePath: string, data: unknown, mode = 0o600): void {
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode });
  fs.renameSync(tmpPath, filePath);
}

function readJsonArraySafe<T>(filePath: string): T[] | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

function readJsonObjectSafe<T extends Record<string, unknown>>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as T) : null;
  } catch {
    return null;
  }
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (
    value &&
    typeof value === 'object' &&
    !(value instanceof Timestamp) &&
    !(value instanceof Date) &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

// ---------------- ADMIN CREDENTIALS (SERVER-ONLY COLLECTION) ----------------

export async function loadAdminAuthFromFirestoreAdmin(): Promise<StoredAdminAuthRecord | null> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return null;
  try {
    const snap = await db.doc('serverConfig/adminAuth').get();
    if (!snap.exists) return null;
    const data = snap.data() as Record<string, unknown> | undefined;
    if (
      !data ||
      typeof data.username !== 'string' ||
      typeof data.salt !== 'string' ||
      typeof data.hash !== 'string'
    ) {
      return null;
    }
    return {
      username: data.username.trim(),
      salt: data.salt,
      hash: data.hash,
      claimedAt: toIsoString(data.claimedAt, new Date().toISOString()),
    };
  } catch (err) {
    handleAdminSyncError('loadAdminAuth', err);
    return null;
  }
}

async function writeAdminAuthDoc(db: Firestore, record: StoredAdminAuthRecord): Promise<boolean> {
  try {
    await db.doc('serverConfig/adminAuth').set({
      username: record.username,
      salt: record.salt,
      hash: record.hash,
      claimedAt: record.claimedAt,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleAdminSyncError('syncAdminAuth', err);
    return false;
  }
}

export async function syncAdminAuthToFirestoreAdmin(
  record: StoredAdminAuthRecord,
): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeAdminAuthDoc(db, record);
}

// ---------------- APPS & VERSION HISTORY ----------------

function mapFirestoreDocToApp(
  id: string,
  data: Record<string, unknown>,
  versionHistory: AppVersionEntry[],
): AppRelease {
  const now = new Date().toISOString();
  const screenshots = Array.isArray(data.screenshots)
    ? data.screenshots.filter((u): u is string => typeof u === 'string' && u.length > 0).slice(0, 6)
    : [];
  const externalApkUrl =
    typeof data.externalApkUrl === 'string' && data.externalApkUrl.trim()
      ? data.externalApkUrl.trim()
      : '';
  const permissions = sanitizeAppPermissions(data.permissions);

  return {
    id,
    name: String(data.name ?? ''),
    slug: String(data.slug ?? id),
    packageId: String(data.packageId ?? 'com.zenthionix.app'),
    version: String(data.version ?? 'v1.0.0'),
    fileSizeBytes: Number(data.fileSizeBytes ?? 0),
    fileSizeLabel: String(data.fileSizeLabel ?? '0.0 MB'),
    category: isValidCategory(String(data.category ?? ''))
      ? (data.category as AppRelease['category'])
      : 'Utilities & Security',
    releaseDate: String(data.releaseDate ?? now.slice(0, 10)),
    minAndroid: String(data.minAndroid ?? 'Android 9.0+'),
    description: String(data.description ?? ''),
    releaseNotes: String(data.releaseNotes ?? ''),
    iconUrl: String(data.iconUrl ?? ''),
    screenshots,
    accentColor:
      data.accentColor === 'violet' || data.accentColor === 'orange' ? data.accentColor : 'cyan',
    apkFileName: String(data.apkFileName ?? `${id}.apk`),
    downloadFileName: String(data.downloadFileName ?? `${id}.apk`),
    ...(externalApkUrl ? { externalApkUrl } : {}),
    sha256: String(data.sha256 ?? ''),
    downloads: Number(data.downloads ?? 0),
    featured: Boolean(data.featured),
    published: Boolean(data.published),
    hasCustomApk: Boolean(data.hasCustomApk ?? Boolean(externalApkUrl)),
    ...(permissions.length > 0 ? { permissions } : {}),
    ...(versionHistory.length > 0 ? { versionHistory } : {}),
    createdAt: toIsoString(data.createdAt, now),
    updatedAt: toIsoString(data.updatedAt, now),
  };
}

async function writeAppToFirestore(db: Firestore, appData: AppRelease): Promise<boolean> {
  const docId = safeDocId(appData.id, 'app');
  const appRef = db.collection('apps').doc(docId);

  try {
    const payload = stripUndefined({
      name: appData.name.trim().slice(0, 80) || 'ZenthioniX App',
      slug:
        appData.slug
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 80) || 'zenthionix-app',
      packageId:
        appData.packageId.trim().replace(/[^a-zA-Z0-9._]/g, '').slice(0, 120) ||
        'com.zenthionix.app',
      version: appData.version.trim().slice(0, 32) || 'v1.0.0',
      fileSizeBytes: Math.max(0, Math.min(524_288_000, Math.round(appData.fileSizeBytes || 0))),
      fileSizeLabel: (appData.fileSizeLabel || '0.0 MB').trim().slice(0, 24),
      category: isValidCategory(appData.category) ? appData.category : 'Utilities & Security',
      releaseDate: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(appData.releaseDate)
        ? appData.releaseDate
        : new Date().toISOString().slice(0, 10),
      minAndroid: (appData.minAndroid || 'Android 9.0+').trim().slice(0, 32),
      description: appData.description.trim().slice(0, 600) || 'Official ZenthioniX release.',
      releaseNotes: (appData.releaseNotes || '').trim().slice(0, 2500),
      iconUrl: (appData.iconUrl || '').slice(0, 300),
      screenshots: Array.isArray(appData.screenshots) ? appData.screenshots.slice(0, 6) : [],
      accentColor:
        appData.accentColor === 'violet' || appData.accentColor === 'orange'
          ? appData.accentColor
          : 'cyan',
      apkFileName: appData.apkFileName || `${docId}.apk`,
      downloadFileName: appData.downloadFileName || `${docId}.apk`,
      externalApkUrl: (appData.externalApkUrl || '').slice(0, 500),
      sha256: (appData.sha256 || '0'.repeat(64)).slice(0, 64),
      downloads: Math.max(0, Math.round(appData.downloads || 0)),
      featured: Boolean(appData.featured),
      published: Boolean(appData.published),
      hasCustomApk: Boolean(appData.hasCustomApk || appData.externalApkUrl),
      permissions: sanitizeAppPermissions(appData.permissions),
      ownerId: SERVER_OWNER_ID,
      createdAt: toTimestamp(appData.createdAt),
      updatedAt: FieldValue.serverTimestamp(),
    });

    await appRef.set(payload, { merge: true });

    // Sync version history subcollection
    const existingVersionsSnap = await appRef.collection('versions').get();
    const keepIds = new Set<string>();
    const batch = db.batch();
    let batchOps = 0;

    for (const entry of appData.versionHistory ?? []) {
      const vId = safeDocId(entry.id, 'ver');
      keepIds.add(vId);
      batch.set(
        appRef.collection('versions').doc(vId),
        stripUndefined({
          appId: docId,
          version: entry.version,
          releaseDate: entry.releaseDate,
          fileSizeBytes: Math.max(0, Math.round(entry.fileSizeBytes || 0)),
          fileSizeLabel: entry.fileSizeLabel,
          minAndroid: entry.minAndroid,
          releaseNotes: entry.releaseNotes || '',
          apkFileName: entry.apkFileName,
          downloadFileName: entry.downloadFileName,
          externalApkUrl: entry.externalApkUrl || '',
          sha256: entry.sha256 || '0'.repeat(64),
          hasCustomApk: Boolean(entry.hasCustomApk || entry.externalApkUrl),
          published: Boolean(entry.published),
          ownerId: SERVER_OWNER_ID,
          createdAt: toTimestamp(entry.createdAt || entry.archivedAt),
          updatedAt: FieldValue.serverTimestamp(),
        }),
        { merge: true },
      );
      batchOps += 1;
    }

    for (const existingDoc of existingVersionsSnap.docs) {
      if (!keepIds.has(existingDoc.id)) {
        batch.delete(existingDoc.ref);
        batchOps += 1;
      }
    }

    if (batchOps > 0) {
      await batch.commit();
    }
    await db.doc('serverConfig/syncMeta').set(
      { catalogInitialized: true, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    return true;
  } catch (err) {
    handleAdminSyncError(`syncApp:${docId}`, err);
    return false;
  }
}

export async function syncAppToFirestoreAdmin(appData: AppRelease): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeAppToFirestore(db, appData);
}

async function deleteAppDocFromFirestore(db: Firestore, appId: string): Promise<boolean> {
  const docId = safeDocId(appId, 'app');
  try {
    const appRef = db.collection('apps').doc(docId);
    const versionsSnap = await appRef.collection('versions').get();
    if (!versionsSnap.empty) {
      const batch = db.batch();
      for (const vDoc of versionsSnap.docs) {
        batch.delete(vDoc.ref);
      }
      await batch.commit();
    }
    await appRef.delete();
    await db.doc('serverConfig/syncMeta').set(
      { catalogInitialized: true, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    return true;
  } catch (err) {
    handleAdminSyncError(`deleteApp:${docId}`, err);
    return false;
  }
}

async function writeAllCatalogToFirestore(db: Firestore, apps: AppRelease[]): Promise<boolean> {
  try {
    const existingSnap = await db.collection('apps').get();
    const activeIds = new Set(apps.map((a) => safeDocId(a.id, 'app')));
    for (const appItem of apps) {
      await writeAppToFirestore(db, appItem);
    }
    for (const docSnap of existingSnap.docs) {
      if (!activeIds.has(docSnap.id)) {
        await deleteAppDocFromFirestore(db, docSnap.id);
      }
    }
    await db.doc('serverConfig/syncMeta').set(
      { catalogInitialized: true, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    return true;
  } catch (err) {
    handleAdminSyncError('syncAllCatalog', err);
    return false;
  }
}

export async function syncAllCatalogToFirestoreAdmin(apps: AppRelease[]): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeAllCatalogToFirestore(db, apps);
}

export async function deleteAppFromFirestoreAdmin(appId: string): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return deleteAppDocFromFirestore(db, appId);
}

// ---------------- SERVICES & GUIDES ----------------

async function writeServicesToFirestore(
  db: Firestore,
  services: CyberService[],
): Promise<boolean> {
  try {
    const existingSnap = await db.collection('services').get();
    const keepIds = new Set<string>();
    const batch = db.batch();

    services.forEach((srv, idx) => {
      const docId = safeDocId(srv.id, 'srv');
      keepIds.add(docId);
      batch.set(
        db.collection('services').doc(docId),
        {
          title: srv.title,
          scope: srv.scope,
          turnaround: srv.turnaround,
          description: srv.description,
          accentColor: srv.accentColor,
          iconKey: srv.iconKey,
          active: true,
          sortOrder: idx,
          ownerId: SERVER_OWNER_ID,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });

    for (const existingDoc of existingSnap.docs) {
      if (!keepIds.has(existingDoc.id)) {
        batch.delete(existingDoc.ref);
      }
    }

    batch.set(
      db.doc('config/servicesMeta'),
      { initialized: true, ownerId: SERVER_OWNER_ID, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );

    await batch.commit();
    return true;
  } catch (err) {
    handleAdminSyncError('syncServices', err);
    return false;
  }
}

export async function syncServicesToFirestoreAdmin(services: CyberService[]): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeServicesToFirestore(db, services);
}

async function writeGuidesToFirestore(db: Firestore, guides: SafetyGuide[]): Promise<boolean> {
  try {
    const existingSnap = await db.collection('guides').get();
    const keepIds = new Set<string>();
    const batch = db.batch();

    guides.forEach((guide, idx) => {
      const clean = sanitizeSafetyGuide({
        ...guide,
        sortOrder: typeof guide.sortOrder === 'number' ? guide.sortOrder : idx,
      });
      const docId = safeDocId(clean.id, 'guide');
      keepIds.add(docId);
      batch.set(
        db.collection('guides').doc(docId),
        {
          language: clean.language,
          title: clean.title,
          category: clean.category,
          readTime: clean.readTime,
          updatedDate: clean.updatedDate,
          summary: clean.summary,
          steps: clean.steps,
          proTip: clean.proTip,
          accentColor: clean.accentColor,
          published: clean.published,
          sortOrder: clean.sortOrder ?? idx,
          ownerId: SERVER_OWNER_ID,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });

    for (const existingDoc of existingSnap.docs) {
      if (!keepIds.has(existingDoc.id)) {
        batch.delete(existingDoc.ref);
      }
    }

    batch.set(
      db.doc('config/guidesMeta'),
      { initialized: true, ownerId: SERVER_OWNER_ID, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );

    await batch.commit();
    return true;
  } catch (err) {
    handleAdminSyncError('syncGuides', err);
    return false;
  }
}

export async function syncGuidesToFirestoreAdmin(guides: SafetyGuide[]): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeGuidesToFirestore(db, guides);
}

// ---------------- CONFIG DOCUMENTS ----------------

async function writeContactSettingsToFirestore(
  db: Firestore,
  settings: SiteContactSettings,
): Promise<boolean> {
  try {
    await db.doc('config/contact').set({
      facebookUrl: settings.facebookUrl,
      whatsappNumber: settings.whatsappNumber,
      email: settings.email,
      ownerId: SERVER_OWNER_ID,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleAdminSyncError('syncContact', err);
    return false;
  }
}

export async function syncContactSettingsToFirestoreAdmin(
  settings: SiteContactSettings,
): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeContactSettingsToFirestore(db, settings);
}

async function writeStage3DSettingsToFirestore(
  db: Firestore,
  stage: Stage3DSettings,
): Promise<boolean> {
  try {
    await db.doc('config/stage').set({
      appId: stage.appId,
      finish: stage.finish,
      exploded: stage.exploded,
      cameraPreset: stage.cameraPreset,
      ownerId: SERVER_OWNER_ID,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleAdminSyncError('syncStage', err);
    return false;
  }
}

export async function syncStage3DSettingsToFirestoreAdmin(
  stage: Stage3DSettings,
): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeStage3DSettingsToFirestore(db, stage);
}

async function writeSiteContentToFirestore(
  db: Firestore,
  content: SiteContentSettings,
): Promise<boolean> {
  try {
    const clean = sanitizeSiteContent(content);
    await db.doc('config/siteContent').set(
      stripUndefined({
        ...clean,
        ownerId: SERVER_OWNER_ID,
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
    return true;
  } catch (err) {
    handleAdminSyncError('syncSiteContent', err);
    return false;
  }
}

export async function syncSiteContentToFirestoreAdmin(
  content: SiteContentSettings,
): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeSiteContentToFirestore(db, content);
}

// ---------------- SHOP CONFIG, PRODUCTS & COUPONS ----------------

async function writeShopConfigToFirestore(db: Firestore, config: ShopConfig): Promise<boolean> {
  try {
    const clean = sanitizeShopConfig(config);
    await db.doc('config/shopConfig').set(
      stripUndefined({
        isLocked: clean.isLocked,
        lockTitle: clean.lockTitle,
        lockSubtitle: clean.lockSubtitle,
        sectors: clean.sectors,
        initialized: true,
        paymentSettings: clean.paymentSettings,
        deliverySettings: clean.deliverySettings,
        flashSale: clean.flashSale,
        ownerId: SERVER_OWNER_ID,
        updatedAt: FieldValue.serverTimestamp(),
      }),
    );
    return true;
  } catch (err) {
    handleAdminSyncError('syncShopConfig', err);
    return false;
  }
}

export async function syncShopConfigToFirestoreAdmin(config: ShopConfig): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeShopConfigToFirestore(db, config);
}

async function writeShopProductsToFirestore(
  db: Firestore,
  products: ShopProduct[],
): Promise<boolean> {
  try {
    const existingSnap = await db.collection('shopProducts').get();
    const keepIds = new Set<string>();
    const batch = db.batch();
    let batchOps = 0;

    products.forEach((product, idx) => {
      const clean = sanitizeShopProduct({ ...product, sortOrder: product.sortOrder ?? idx });
      const docId = safeDocId(clean.id, 'prod');
      keepIds.add(docId);
      batch.set(
        db.collection('shopProducts').doc(docId),
        stripUndefined({
          title: clean.title,
          sectorId: clean.sectorId,
          sectorName: clean.sectorName,
          priceText: clean.priceText,
          compareAtPriceText: clean.compareAtPriceText ?? '',
          specs: clean.specs,
          description: clean.description,
          imageUrl: clean.imageUrl,
          galleryImages: clean.galleryImages ?? [],
          variants: clean.variants ?? [],
          stockCount:
            typeof clean.stockCount === 'number' ? clean.stockCount : FieldValue.delete(),
          inStock: clean.inStock,
          featured: clean.featured,
          published: clean.published,
          accentColor: clean.accentColor,
          sortOrder: clean.sortOrder ?? idx,
          ownerId: SERVER_OWNER_ID,
          createdAt: toTimestamp(clean.createdAt),
          updatedAt: FieldValue.serverTimestamp(),
        }),
        { merge: true },
      );
      batchOps += 1;
    });

    for (const existingDoc of existingSnap.docs) {
      if (!keepIds.has(existingDoc.id)) {
        batch.delete(existingDoc.ref);
        batchOps += 1;
      }
    }

    if (batchOps > 0) {
      await batch.commit();
    }
    const shopConfigRef = db.doc('config/shopConfig');
    const existingCfgSnap = await shopConfigRef.get();
    if (existingCfgSnap.exists) {
      await shopConfigRef.set(
        { initialized: true, ownerId: SERVER_OWNER_ID, updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
    } else {
      const defaults = cloneDefaultShopConfig();
      await writeShopConfigToFirestore(db, { ...defaults, initialized: true });
    }
    return true;
  } catch (err) {
    handleAdminSyncError('syncShopProducts', err);
    return false;
  }
}

export async function syncShopProductsToFirestoreAdmin(products: ShopProduct[]): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeShopProductsToFirestore(db, products);
}

async function writeShopCouponsToFirestore(
  db: Firestore,
  coupons: ShopCoupon[],
): Promise<boolean> {
  try {
    const existingSnap = await db.collection('coupons').get();
    const keepCodes = new Set<string>();
    const batch = db.batch();
    let batchOps = 0;

    for (const coupon of coupons) {
      const clean = sanitizeShopCoupon(coupon);
      if (clean.code.length < 2) continue;
      keepCodes.add(clean.code);
      batch.set(
        db.collection('coupons').doc(clean.code),
        {
          code: clean.code,
          discountType: clean.discountType,
          amount: clean.amount,
          minOrderAmount: clean.minOrderAmount,
          active: clean.active,
          label: clean.label,
          usedCount: clean.usedCount,
          ownerId: SERVER_OWNER_ID,
          createdAt: toTimestamp(clean.createdAt),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      batchOps += 1;
    }

    for (const existingDoc of existingSnap.docs) {
      if (!keepCodes.has(existingDoc.id)) {
        batch.delete(existingDoc.ref);
        batchOps += 1;
      }
    }

    if (batchOps > 0) {
      await batch.commit();
    }
    await db.doc('serverConfig/syncMeta').set(
      { couponsInitialized: true, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    return true;
  } catch (err) {
    handleAdminSyncError('syncShopCoupons', err);
    return false;
  }
}

export async function syncShopCouponsToFirestoreAdmin(coupons: ShopCoupon[]): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeShopCouponsToFirestore(db, coupons);
}

// ---------------- INQUIRIES, ORDER TRACKING, PUBLIC REVIEWS ----------------

async function writeInquiryToFirestore(db: Firestore, inquiry: ServiceInquiry): Promise<boolean> {
  const docId = safeDocId(inquiry.id, 'inq');
  try {
    await db
      .collection('inquiries')
      .doc(docId)
      .set(
        stripUndefined({
          referenceCode: inquiry.referenceCode,
          kind: inquiry.kind,
          name: inquiry.name,
          contactMethod: inquiry.contactMethod,
          contactValue: inquiry.contactValue,
          serviceId: inquiry.serviceId,
          serviceTitle: inquiry.serviceTitle,
          targetScope: inquiry.targetScope || '',
          appId: inquiry.appId || '',
          appName: inquiry.appName || '',
          appVersion: inquiry.appVersion || '',
          rating: typeof inquiry.rating === 'number' ? inquiry.rating : 0,
          urgency: inquiry.urgency || 'standard',
          message: inquiry.message,
          status: inquiry.status,
          adminNote: inquiry.adminNote || '',
          ...(inquiry.trackingNote !== undefined ? { trackingNote: inquiry.trackingNote } : {}),
          ...(inquiry.couponCode ? { couponCode: inquiry.couponCode } : {}),
          ...(inquiry.customerUid ? { customerUid: inquiry.customerUid } : {}),
          ...(inquiry.paymentMethod ? { paymentMethod: inquiry.paymentMethod } : {}),
          ...(inquiry.paymentSenderNumber ? { paymentSenderNumber: inquiry.paymentSenderNumber } : {}),
          ...(inquiry.paymentTrxId ? { paymentTrxId: inquiry.paymentTrxId } : {}),
          ...(inquiry.paymentVerified !== undefined ? { paymentVerified: inquiry.paymentVerified } : {}),
          ...(inquiry.deliveryZone ? { deliveryZone: inquiry.deliveryZone } : {}),
          ...(typeof inquiry.deliveryFee === 'number' ? { deliveryFee: inquiry.deliveryFee } : {}),
          isPublic: Boolean(inquiry.isPublic),
          createdAt: toTimestamp(inquiry.createdAt),
          updatedAt: FieldValue.serverTimestamp(),
        }),
        { merge: true },
      );

    if (inquiry.kind === 'shop_order' && inquiry.referenceCode) {
      const refCode = inquiry.referenceCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (refCode.length >= 3) {
        const trackingNote = inquiry.trackingNote ?? '';
        const stage = getOrderStageInfo(inquiry.status, trackingNote);
        const paymentLabel = formatOrderPaymentLabel(
          inquiry.paymentMethod,
          Boolean(inquiry.paymentVerified),
        );
        await db
          .collection('orderStatus')
          .doc(refCode)
          .set(
            stripUndefined({
              referenceCode: refCode,
              status: inquiry.status,
              stageLabel: stage.label.slice(0, 60),
              itemSummary: (inquiry.serviceTitle || 'Shop Order').slice(0, 200),
              trackingNote: trackingNote.slice(0, 240),
              ...(paymentLabel ? { paymentLabel: paymentLabel.slice(0, 60) } : {}),
              ...(inquiry.customerUid ? { ownerUid: inquiry.customerUid } : {}),
              createdAt: toTimestamp(inquiry.createdAt),
              updatedAt: FieldValue.serverTimestamp(),
            }),
            { merge: true },
          );
      }
    }

    if (inquiry.kind === 'app_review' || inquiry.kind === 'shop_review') {
      const reviewRef = db.collection('reviews').doc(docId);
      if (inquiry.isPublic) {
        await reviewRef.set({
          appId: inquiry.appId || 'shop',
          appName: inquiry.appName || '',
          appVersion: inquiry.appVersion || '',
          authorName: inquiry.name,
          rating: typeof inquiry.rating === 'number' ? inquiry.rating : 0,
          comment: inquiry.message,
          approved: true,
          ownerId: SERVER_OWNER_ID,
          createdAt: toTimestamp(inquiry.createdAt),
          updatedAt: FieldValue.serverTimestamp(),
        });
      } else {
        await reviewRef.delete().catch(() => undefined);
      }
    }

    await db.doc('serverConfig/syncMeta').set(
      { inquiriesInitialized: true, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    return true;
  } catch (err) {
    handleAdminSyncError(`syncInquiry:${docId}`, err);
    return false;
  }
}

export async function syncInquiryToFirestoreAdmin(inquiry: ServiceInquiry): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeInquiryToFirestore(db, inquiry);
}

export async function deleteInquiryFromFirestoreAdmin(
  inquiryId: string,
  referenceCode?: string,
): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  const docId = safeDocId(inquiryId, 'inq');
  try {
    const inqRef = db.collection('inquiries').doc(docId);
    let refToDelete = referenceCode?.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || '';
    if (!refToDelete) {
      const existingSnap = await inqRef.get().catch(() => null);
      const data = existingSnap?.data() as { referenceCode?: unknown; kind?: unknown } | undefined;
      if (data?.kind === 'shop_order' && typeof data.referenceCode === 'string') {
        refToDelete = data.referenceCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      }
    }
    await inqRef.delete();
    await db.collection('reviews').doc(docId).delete().catch(() => undefined);
    if (refToDelete.length >= 3) {
      await db.collection('orderStatus').doc(refToDelete).delete().catch(() => undefined);
    }
    await db.doc('serverConfig/syncMeta').set(
      { inquiriesInitialized: true, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    return true;
  } catch (err) {
    handleAdminSyncError(`deleteInquiry:${docId}`, err);
    return false;
  }
}

// ---------------- DOWNLOAD ANALYTICS & ADMIN ACTIVITY LOGS ----------------

async function writeDownloadStatsDayToFirestore(
  db: Firestore,
  record: DailyDownloadRecord,
): Promise<boolean> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(record.date)) return false;
  try {
    await db.collection('analytics').doc(record.date).set(
      {
        date: record.date,
        total: Math.max(0, Math.round(record.total)),
        byApp: record.byApp || {},
        ownerId: SERVER_OWNER_ID,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return true;
  } catch (err) {
    handleAdminSyncError(`syncAnalytics:${record.date}`, err);
    return false;
  }
}

export async function syncDownloadStatsDayToFirestoreAdmin(
  record: DailyDownloadRecord,
): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: false });
  if (!db) return false;
  return writeDownloadStatsDayToFirestore(db, record);
}

async function writeAdminLogToFirestore(db: Firestore, entry: AdminActivityLog): Promise<boolean> {
  const docId = safeDocId(entry.id, 'log');
  try {
    await db.collection('adminLogs').doc(docId).set({
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      summary: entry.summary,
      actorEmail: entry.actorEmail,
      ownerId: SERVER_OWNER_ID,
      createdAt: toTimestamp(entry.createdAt),
    });
    await db.doc('serverConfig/syncMeta').set(
      { adminLogsInitialized: true, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    return true;
  } catch (err) {
    handleAdminSyncError(`syncAdminLog:${docId}`, err);
    return false;
  }
}

export async function syncAdminLogToFirestoreAdmin(entry: AdminActivityLog): Promise<boolean> {
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  return writeAdminLogToFirestore(db, entry);
}

// ---------------- SERVER MEDIA BINARY PERSISTENCE (ICONS / SCREENSHOTS / BRANDING) ----------------

function mediaDocId(bucket: MediaBucket, filename: string): string | null {
  const base = path.basename(filename.trim());
  if (!base || base !== filename.trim() || base.includes('..') || !/^[a-zA-Z0-9._-]+$/.test(base)) {
    return null;
  }
  return safeDocId(`${bucket}__${base}`, bucket);
}

function resolveSafeMediaDest(baseDir: string, filename: string): string | null {
  const base = path.basename(filename.trim());
  if (!base || base !== filename.trim() || base.includes('..') || !/^[a-zA-Z0-9._-]+$/.test(base)) {
    return null;
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedDest = path.resolve(resolvedBase, base);
  if (!resolvedDest.startsWith(resolvedBase + path.sep)) return null;
  return resolvedDest;
}

export async function saveServerMediaToFirestoreAdmin(
  bucket: MediaBucket,
  filename: string,
  buffer: Buffer,
  mimeType: string,
): Promise<boolean> {
  if (!buffer || buffer.length === 0 || buffer.length > MAX_CLOUD_MEDIA_BYTES) {
    return false;
  }
  const docId = mediaDocId(bucket, filename);
  if (!docId) return false;
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  try {
    await db.collection('serverMedia').doc(docId).set({
      bucket,
      filename: path.basename(filename.trim()),
      mimeType,
      sizeBytes: buffer.length,
      dataBase64: buffer.toString('base64'),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleAdminSyncError(`saveMedia:${docId}`, err);
    return false;
  }
}

export async function deleteServerMediaFromFirestoreAdmin(
  bucket: MediaBucket,
  filename: string,
): Promise<boolean> {
  const docId = mediaDocId(bucket, filename);
  if (!docId) return false;
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return false;
  try {
    await db.collection('serverMedia').doc(docId).delete();
    return true;
  } catch (err) {
    handleAdminSyncError(`deleteMedia:${docId}`, err);
    return false;
  }
}

export async function loadServerMediaFromFirestoreAdmin(
  bucket: MediaBucket,
  filename: string,
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const docId = mediaDocId(bucket, filename);
  if (!docId) return null;
  const db = await ensureServerFirestoreReady({ forceProbe: true });
  if (!db) return null;
  try {
    const snap = await db.collection('serverMedia').doc(docId).get();
    if (!snap.exists) return null;
    const data = snap.data() as Record<string, unknown> | undefined;
    if (!data || typeof data.dataBase64 !== 'string' || !data.dataBase64) {
      return null;
    }
    const buf = Buffer.from(data.dataBase64, 'base64');
    if (buf.length === 0) return null;
    const mimeType = typeof data.mimeType === 'string' && data.mimeType ? data.mimeType : 'image/png';
    return { buffer: buf, mimeType };
  } catch (err) {
    handleAdminSyncError(`loadMedia:${docId}`, err);
    return null;
  }
}

// ---------------- STARTUP & ON-READY HYDRATION + LOCAL BACKFILL ----------------

async function reconcileCloudStateOnReady(
  db: Firestore,
  targets: HydrationTargets,
): Promise<boolean> {
  try {
    const syncMetaSnap = await db.doc('serverConfig/syncMeta').get();
    const syncMeta = (syncMetaSnap.data() || {}) as Record<string, unknown>;

    // 1. Admin Auth credentials (survives container restarts)
    const authSnap = await db.doc('serverConfig/adminAuth').get();
    if (authSnap.exists) {
      const d = authSnap.data() as Record<string, unknown>;
      if (typeof d.username === 'string' && typeof d.salt === 'string' && typeof d.hash === 'string') {
        writeAtomicJson(targets.adminAuthFile, {
          username: d.username.trim(),
          salt: d.salt,
          hash: d.hash,
          claimedAt: toIsoString(d.claimedAt, new Date().toISOString()),
        } satisfies StoredAdminAuthRecord);
      }
    } else {
      const localAuth = readJsonObjectSafe<StoredAdminAuthRecord & Record<string, unknown>>(
        targets.adminAuthFile,
      );
      if (localAuth?.username && localAuth?.salt && localAuth?.hash) {
        await writeAdminAuthDoc(db, {
          username: String(localAuth.username).trim(),
          salt: String(localAuth.salt),
          hash: String(localAuth.hash),
          claimedAt:
            typeof localAuth.claimedAt === 'string'
              ? localAuth.claimedAt
              : new Date().toISOString(),
        });
      }
    }

    // 2. Apps + version history
    const catalogInitialized = Boolean(syncMeta.catalogInitialized);
    const appsSnap = await db.collection('apps').get();
    if (!appsSnap.empty || catalogInitialized) {
      const hydratedApps: AppRelease[] = [];
      for (const appDoc of appsSnap.docs) {
        const verSnap = await appDoc.ref.collection('versions').get();
        const versions: AppVersionEntry[] = verSnap.docs.map((vDoc) => {
          const vd = vDoc.data() as Record<string, unknown>;
          const now = new Date().toISOString();
          const createdIso = toIsoString(vd.createdAt, now);
          const ext = typeof vd.externalApkUrl === 'string' ? vd.externalApkUrl.trim() : '';
          return {
            id: vDoc.id,
            appId: appDoc.id,
            version: String(vd.version ?? 'v1.0.0'),
            releaseDate: String(vd.releaseDate ?? now.slice(0, 10)),
            fileSizeBytes: Number(vd.fileSizeBytes ?? 0),
            fileSizeLabel: String(vd.fileSizeLabel ?? '0.0 MB'),
            minAndroid: String(vd.minAndroid ?? 'Android 9.0+'),
            releaseNotes: String(vd.releaseNotes ?? ''),
            apkFileName: String(vd.apkFileName ?? `${appDoc.id}-${vDoc.id}.apk`),
            downloadFileName: String(vd.downloadFileName ?? `${appDoc.id}-${vDoc.id}.apk`),
            ...(ext ? { externalApkUrl: ext } : {}),
            sha256: String(vd.sha256 ?? ''),
            hasCustomApk: Boolean(vd.hasCustomApk ?? Boolean(ext)),
            published: vd.published !== false,
            archivedAt: createdIso,
            createdAt: createdIso,
          };
        });
        hydratedApps.push(
          mapFirestoreDocToApp(appDoc.id, appDoc.data() as Record<string, unknown>, versions),
        );
      }
      writeAtomicJson(targets.catalogFile, hydratedApps, 0o644);
    } else {
      const localApps = readJsonArraySafe<AppRelease>(targets.catalogFile);
      if (localApps) {
        await writeAllCatalogToFirestore(db, localApps);
      }
    }

    // 3. Contact settings
    const contactSnap = await db.doc('config/contact').get();
    if (contactSnap.exists) {
      const d = contactSnap.data() as Record<string, unknown>;
      writeAtomicJson(targets.settingsFile, {
        facebookUrl: String(d.facebookUrl ?? ''),
        whatsappNumber: String(d.whatsappNumber ?? ''),
        email: String(d.email ?? ''),
      });
    } else {
      const localContact = readJsonObjectSafe<Record<string, unknown>>(targets.settingsFile);
      if (localContact) {
        await writeContactSettingsToFirestore(db, {
          facebookUrl: String(localContact.facebookUrl ?? ''),
          whatsappNumber: String(localContact.whatsappNumber ?? ''),
          email: String(localContact.email ?? ''),
        });
      }
    }

    // 4. Stage 3D settings
    const stageSnap = await db.doc('config/stage').get();
    if (stageSnap.exists) {
      const d = stageSnap.data() as Record<string, unknown>;
      writeAtomicJson(targets.stage3DFile, {
        appId: String(d.appId ?? ''),
        finish: d.finish === 'indigo' || d.finish === 'copper' ? d.finish : 'obsidian',
        exploded: Math.max(0, Math.min(100, Number(d.exploded ?? 0))),
        cameraPreset:
          d.cameraPreset === 'front' || d.cameraPreset === 'rear' || d.cameraPreset === 'top'
            ? d.cameraPreset
            : 'angle',
      });
    } else {
      const localStage = readJsonObjectSafe<Record<string, unknown>>(targets.stage3DFile);
      if (localStage) {
        await writeStage3DSettingsToFirestore(db, {
          appId: String(localStage.appId ?? ''),
          finish:
            localStage.finish === 'indigo' || localStage.finish === 'copper'
              ? localStage.finish
              : 'obsidian',
          exploded: Math.max(0, Math.min(100, Number(localStage.exploded ?? 0))),
          cameraPreset:
            localStage.cameraPreset === 'front' ||
            localStage.cameraPreset === 'rear' ||
            localStage.cameraPreset === 'top'
              ? localStage.cameraPreset
              : 'angle',
        });
      }
    }

    // 5. A-Z Site Content CMS
    const siteContentSnap = await db.doc('config/siteContent').get();
    if (siteContentSnap.exists) {
      writeAtomicJson(
        targets.siteContentFile,
        sanitizeSiteContent(siteContentSnap.data(), cloneDefaultSiteContent()),
      );
    } else {
      const localContent = readJsonObjectSafe<Record<string, unknown>>(targets.siteContentFile);
      if (localContent) {
        await writeSiteContentToFirestore(
          db,
          sanitizeSiteContent(localContent, cloneDefaultSiteContent()),
        );
      }
    }

    // 6. Services
    const servicesMetaSnap = await db.doc('config/servicesMeta').get();
    const servicesSnap = await db.collection('services').get();
    if (!servicesSnap.empty || servicesMetaSnap.data()?.initialized === true) {
      const list = servicesSnap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            sortOrder: Number(data.sortOrder ?? 0),
            service: {
              id: d.id,
              title: String(data.title ?? ''),
              scope: String(data.scope ?? ''),
              turnaround: String(data.turnaround ?? ''),
              description: String(data.description ?? ''),
              accentColor:
                data.accentColor === 'violet' || data.accentColor === 'orange'
                  ? data.accentColor
                  : 'cyan',
              iconKey: (data.iconKey || 'shield') as CyberService['iconKey'],
            } satisfies CyberService,
          };
        })
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((r) => r.service)
        .filter(isValidCyberServiceRecord);
      writeAtomicJson(targets.servicesFile, list);
    } else {
      const localServices = readJsonArraySafe<CyberService>(targets.servicesFile);
      if (localServices) {
        await writeServicesToFirestore(db, localServices.filter(isValidCyberServiceRecord));
      }
    }

    // 7. Safety Guides
    const guidesMetaSnap = await db.doc('config/guidesMeta').get();
    const guidesSnap = await db.collection('guides').get();
    if (!guidesSnap.empty || guidesMetaSnap.data()?.initialized === true) {
      const list = guidesSnap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return sanitizeSafetyGuide({
            id: d.id,
            language: data.language === 'en' ? 'en' : 'bn',
            title: String(data.title ?? ''),
            category: String(data.category ?? 'Mobile Security') as SafetyGuide['category'],
            readTime: String(data.readTime ?? '4 min read'),
            updatedDate: String(data.updatedDate ?? new Date().toISOString().slice(0, 10)),
            summary: String(data.summary ?? ''),
            steps: Array.isArray(data.steps)
              ? data.steps.filter((s): s is string => typeof s === 'string')
              : [],
            proTip: String(data.proTip ?? ''),
            accentColor:
              data.accentColor === 'violet' || data.accentColor === 'orange'
                ? data.accentColor
                : 'cyan',
            published: Boolean(data.published),
            sortOrder: Number(data.sortOrder ?? 0),
          });
        })
        .filter(isValidSafetyGuideRecord)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      writeAtomicJson(targets.guidesFile, list);
    } else {
      const localGuides = readJsonArraySafe<SafetyGuide>(targets.guidesFile);
      if (localGuides) {
        await writeGuidesToFirestore(
          db,
          localGuides.filter(isValidSafetyGuideRecord).map((g) => sanitizeSafetyGuide(g)),
        );
      }
    }

    // 8. Shop Config & Products & Coupons
    const shopConfigSnap = await db.doc('config/shopConfig').get();
    if (shopConfigSnap.exists) {
      writeAtomicJson(
        targets.shopConfigFile,
        sanitizeShopConfig(shopConfigSnap.data(), cloneDefaultShopConfig()),
      );
    } else {
      const localShopCfg = readJsonObjectSafe<Record<string, unknown>>(targets.shopConfigFile);
      if (localShopCfg) {
        await writeShopConfigToFirestore(
          db,
          sanitizeShopConfig(localShopCfg, cloneDefaultShopConfig()),
        );
      }
    }

    const shopProductsSnap = await db.collection('shopProducts').get();
    if (!shopProductsSnap.empty || shopConfigSnap.data()?.initialized === true) {
      const now = new Date().toISOString();
      const products = shopProductsSnap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return sanitizeShopProduct({
            id: d.id,
            title: String(data.title ?? ''),
            sectorId: String(data.sectorId ?? 'gadgets'),
            sectorName: String(data.sectorName ?? 'Gadgets'),
            priceText: String(data.priceText ?? '৳0'),
            compareAtPriceText:
              typeof data.compareAtPriceText === 'string' && data.compareAtPriceText
                ? data.compareAtPriceText
                : undefined,
            specs: String(data.specs ?? ''),
            description: String(data.description ?? ''),
            imageUrl: String(data.imageUrl ?? ''),
            galleryImages: Array.isArray(data.galleryImages)
              ? data.galleryImages.filter((u): u is string => typeof u === 'string')
              : undefined,
            variants: Array.isArray(data.variants)
              ? data.variants.filter((v): v is string => typeof v === 'string')
              : undefined,
            stockCount: typeof data.stockCount === 'number' ? data.stockCount : undefined,
            inStock: data.inStock !== false,
            featured: Boolean(data.featured),
            published: data.published !== false,
            accentColor:
              data.accentColor === 'violet' || data.accentColor === 'orange'
                ? data.accentColor
                : 'cyan',
            sortOrder: Number(data.sortOrder ?? 0),
            createdAt: toIsoString(data.createdAt, now),
            updatedAt: toIsoString(data.updatedAt, now),
          });
        })
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      writeAtomicJson(targets.shopProductsFile, products);
    } else {
      const localShopProds = readJsonArraySafe<ShopProduct>(targets.shopProductsFile);
      if (localShopProds) {
        await writeShopProductsToFirestore(
          db,
          localShopProds.map((p, idx) =>
            sanitizeShopProduct({ ...p, sortOrder: typeof p.sortOrder === 'number' ? p.sortOrder : idx }),
          ),
        );
      }
    }

    const couponsInitialized = Boolean(syncMeta.couponsInitialized);
    const couponsSnap = await db.collection('coupons').get();
    if (!couponsSnap.empty || couponsInitialized) {
      const now = new Date().toISOString();
      const coupons = couponsSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return sanitizeShopCoupon({
          code: normalizeCouponCode(String(data.code ?? d.id)),
          discountType: data.discountType === 'fixed' ? 'fixed' : 'percent',
          amount: Number(data.amount ?? 0),
          minOrderAmount: Number(data.minOrderAmount ?? 0),
          active: data.active !== false,
          label: String(data.label ?? ''),
          usedCount: Number(data.usedCount ?? 0),
          createdAt: toIsoString(data.createdAt, now),
          updatedAt: toIsoString(data.updatedAt, now),
        });
      });
      writeAtomicJson(targets.shopCouponsFile, coupons);
    } else {
      const localCoupons = readJsonArraySafe<ShopCoupon>(targets.shopCouponsFile);
      if (localCoupons) {
        await writeShopCouponsToFirestore(db, localCoupons);
      }
    }

    // 9. Inquiries / Orders / Reviews
    const inquiriesInitialized = Boolean(syncMeta.inquiriesInitialized);
    const inqSnap = await db.collection('inquiries').get();
    if (!inqSnap.empty || inquiriesInitialized) {
      const now = new Date().toISOString();
      const inquiries: ServiceInquiry[] = inqSnap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            referenceCode: String(data.referenceCode ?? d.id),
            kind: (data.kind || 'service') as ServiceInquiry['kind'],
            name: String(data.name ?? ''),
            contactMethod: (data.contactMethod || 'whatsapp') as ServiceInquiry['contactMethod'],
            contactValue: String(data.contactValue ?? ''),
            serviceId: String(data.serviceId ?? 'custom-engagement'),
            serviceTitle: String(data.serviceTitle ?? ''),
            targetScope: String(data.targetScope ?? ''),
            appId: String(data.appId ?? ''),
            appName: String(data.appName ?? ''),
            appVersion: String(data.appVersion ?? ''),
            rating: Number(data.rating ?? 0),
            urgency: data.urgency === 'urgent' ? 'urgent' : 'standard',
            message: String(data.message ?? ''),
            status: (data.status || 'new') as InquiryStatus,
            adminNote: String(data.adminNote ?? ''),
            ...(typeof data.trackingNote === 'string' ? { trackingNote: data.trackingNote } : {}),
            ...(typeof data.couponCode === 'string' && data.couponCode
              ? { couponCode: data.couponCode }
              : {}),
            ...(typeof data.customerUid === 'string' && data.customerUid
              ? { customerUid: data.customerUid }
              : {}),
            ...(typeof data.paymentMethod === 'string'
              ? { paymentMethod: data.paymentMethod as ServiceInquiry['paymentMethod'] }
              : {}),
            ...(typeof data.paymentSenderNumber === 'string' && data.paymentSenderNumber
              ? { paymentSenderNumber: data.paymentSenderNumber }
              : {}),
            ...(typeof data.paymentTrxId === 'string' && data.paymentTrxId
              ? { paymentTrxId: data.paymentTrxId }
              : {}),
            ...(typeof data.paymentVerified === 'boolean'
              ? { paymentVerified: data.paymentVerified }
              : {}),
            ...(typeof data.deliveryZone === 'string'
              ? { deliveryZone: data.deliveryZone as ServiceInquiry['deliveryZone'] }
              : {}),
            ...(typeof data.deliveryFee === 'number' ? { deliveryFee: data.deliveryFee } : {}),
            isPublic: Boolean(data.isPublic),
            createdAt: toIsoString(data.createdAt, now),
            updatedAt: toIsoString(data.updatedAt, now),
          } satisfies ServiceInquiry;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      writeAtomicJson(targets.inquiriesFile, inquiries);
    } else {
      const localInq = readJsonArraySafe<ServiceInquiry>(targets.inquiriesFile);
      if (localInq) {
        for (const item of localInq) {
          await writeInquiryToFirestore(db, item);
        }
        if (localInq.length === 0) {
          await db.doc('serverConfig/syncMeta').set(
            { inquiriesInitialized: true, updatedAt: FieldValue.serverTimestamp() },
            { merge: true },
          );
        }
      }
    }

    // 10. Download Analytics
    const analyticsSnap = await db.collection('analytics').get();
    if (!analyticsSnap.empty) {
      const stats = sanitizeDailyDownloadRecords(
        analyticsSnap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            date: String(data.date ?? d.id),
            total: Number(data.total ?? 0),
            byApp: (data.byApp && typeof data.byApp === 'object' ? data.byApp : {}) as Record<
              string,
              number
            >,
          };
        }),
      );
      writeAtomicJson(targets.downloadStatsFile, stats);
    } else {
      const localStats = readJsonArraySafe<DailyDownloadRecord>(targets.downloadStatsFile);
      if (localStats && localStats.length > 0) {
        for (const rec of sanitizeDailyDownloadRecords(localStats)) {
          await writeDownloadStatsDayToFirestore(db, rec);
        }
      }
    }

    // 11. Admin Activity Logs
    const adminLogsInitialized = Boolean(syncMeta.adminLogsInitialized);
    const logsSnap = await db.collection('adminLogs').get();
    if (!logsSnap.empty || adminLogsInitialized) {
      const now = new Date().toISOString();
      const logs: AdminActivityLog[] = logsSnap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            action: String(data.action ?? ''),
            targetType: String(data.targetType ?? ''),
            targetId: String(data.targetId ?? ''),
            summary: String(data.summary ?? ''),
            actorEmail: String(data.actorEmail ?? ''),
            createdAt: toIsoString(data.createdAt, now),
          } satisfies AdminActivityLog;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 200);
      writeAtomicJson(targets.adminLogsFile, logs);
    } else {
      const localLogs = readJsonArraySafe<AdminActivityLog>(targets.adminLogsFile);
      if (localLogs) {
        for (const entry of localLogs.slice(0, 200)) {
          await writeAdminLogToFirestore(db, entry);
        }
        if (localLogs.length === 0) {
          await db.doc('serverConfig/syncMeta').set(
            { adminLogsInitialized: true, updatedAt: FieldValue.serverTimestamp() },
            { merge: true },
          );
        }
      }
    }

    // 12. Uploaded Server Media (icons, screenshots, branding avatars)
    if (targets.mediaDirs) {
      const dirForBucket: Record<MediaBucket, string> = {
        icons: targets.mediaDirs.iconsDir,
        screenshots: targets.mediaDirs.screenshotsDir,
        branding: targets.mediaDirs.brandingDir,
      };
      const mediaSnap = await db.collection('serverMedia').get();
      const cloudMediaKeys = new Set<string>();
      for (const mDoc of mediaSnap.docs) {
        const data = mDoc.data() as Record<string, unknown>;
        const bucket = data.bucket;
        const filename = typeof data.filename === 'string' ? data.filename : '';
        const b64 = typeof data.dataBase64 === 'string' ? data.dataBase64 : '';
        if (
          (bucket !== 'icons' && bucket !== 'screenshots' && bucket !== 'branding') ||
          !filename ||
          !b64
        ) {
          continue;
        }
        cloudMediaKeys.add(`${bucket}:${filename}`);
        const dest = resolveSafeMediaDest(dirForBucket[bucket], filename);
        if (dest && !fs.existsSync(dest)) {
          try {
            const buf = Buffer.from(b64, 'base64');
            if (buf.length > 0) {
              fs.writeFileSync(dest, buf, { mode: 0o644 });
            }
          } catch {
            // ignore disk restore failure
          }
        }
      }

      // Backfill any pre-existing local media files missing from Firestore
      for (const [bucket, dirPath] of Object.entries(dirForBucket) as Array<[MediaBucket, string]>) {
        if (!fs.existsSync(dirPath)) continue;
        for (const entry of fs.readdirSync(dirPath)) {
          if (cloudMediaKeys.has(`${bucket}:${entry}`)) continue;
          const filePath = resolveSafeMediaDest(dirPath, entry);
          if (!filePath || !fs.existsSync(filePath)) continue;
          try {
            const stat = fs.statSync(filePath);
            if (!stat.isFile() || stat.size === 0 || stat.size > MAX_CLOUD_MEDIA_BYTES) continue;
            const ext = path.extname(entry).toLowerCase();
            const mime =
              ext === '.png'
                ? 'image/png'
                : ext === '.webp'
                  ? 'image/webp'
                  : ext === '.jpg' || ext === '.jpeg'
                    ? 'image/jpeg'
                    : null;
            if (!mime) continue;
            const docId = mediaDocId(bucket, entry);
            if (!docId) continue;
            const buf = fs.readFileSync(filePath);
            await db.collection('serverMedia').doc(docId).set({
              bucket,
              filename: entry,
              mimeType: mime,
              sizeBytes: buf.length,
              dataBase64: buf.toString('base64'),
              updatedAt: FieldValue.serverTimestamp(),
            });
          } catch {
            // ignore backfill error
          }
        }
      }
    }

    return true;
  } catch (err) {
    handleAdminSyncError('hydrate', err);
    return false;
  }
}

export async function hydrateServerDataFromFirestoreAdmin(
  targets: HydrationTargets,
): Promise<boolean> {
  registeredTargets = targets;
  const db = await ensureServerFirestoreReady({
    forceProbe: true,
    skipAutoReconcile: true,
  });
  if (!db) return false;
  return runSerializedReconcile(db, targets);
}
