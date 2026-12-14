import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
  onIdTokenChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  writeBatch,
  query,
  where,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { sanitizeSiteContent } from '../utils/siteContentHelpers';
import {
  isSafeIconUrl,
  isSafeHttpsUrl,
  isValidCategory,
  sanitizeAppPermissions,
} from '../utils/apkHelpers';
import { isSafeScreenshotUrl } from '../utils/reviewHelpers';
import { sanitizeSafetyGuide } from '../utils/guideHelpers';
import {
  cloneDefaultShopConfig,
  formatOrderPaymentLabel,
  getOrderStageInfo,
  normalizeCouponCode,
  sanitizeShopConfig,
  sanitizeShopCoupon,
  sanitizeShopProduct,
} from '../utils/shopHelpers';
import type {
  AdminActivityLog,
  AppRelease,
  AppVersionEntry,
  CyberService,
  DailyDownloadRecord,
  DeliveryZone,
  InquiryKind,
  InquiryStatus,
  OrderTrackingStatus,
  PublicAppReview,
  SafetyGuide,
  ServiceInquiry,
  ShopConfig,
  ShopCoupon,
  ShopPaymentMethod,
  ShopProduct,
  SiteContactSettings,
  SiteContentSettings,
  Stage3DSettings,
  WishlistStorage,
} from '../types';
import { DATE_KEY_RE, sanitizeDailyDownloadRecords } from '../utils/downloadStatsHelpers';

export const ADMIN_BOOTSTRAP_EMAIL = 'zenthionixhelp@gmail.com';

const app = initializeApp(firebaseConfig);
const configuredDatabaseId =
  typeof firebaseConfig.firestoreDatabaseId === 'string'
    ? firebaseConfig.firestoreDatabaseId.trim()
    : '';
export const db = configuredDatabaseId
  ? getFirestore(app, configuredDatabaseId)
  : getFirestore(app);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate Firestore connectivity once on module boot
async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}
const firestoreConnectionPromise: Promise<boolean> = testConnection();

export function isVerifiedFirebaseUser(user: User | null): boolean {
  return Boolean(user && user.emailVerified === true);
}

export function isFirebaseAdminUser(user: User | null): boolean {
  if (!user) return false;
  return (
    user.emailVerified === true &&
    typeof user.email === 'string' &&
    user.email.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL
  );
}

export async function signInCustomerWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInAdminWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInAdminWithFirebaseEmail(
  email: string,
  password: string,
): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email, password);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function subscribeToFirebaseAuth(cb: (user: User | null) => void): () => void {
  return onIdTokenChanged(auth, cb);
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export function formatFirebaseAuthError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
  if (raw.includes('auth/unauthorized-domain')) {
    return `Domain "${host}" is not authorized in Firebase Console yet. Add "${host}" under Firebase Authentication → Settings → Authorized domains, then retry Google sign-in.`;
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before completing login.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Browser blocked the Google sign-in popup. Allow popups for this site and try again.';
  }
  return raw || 'Google sign-in failed.';
}

function toIsoString(value: unknown, fallback: string): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return fallback;
}

function safeDocId(rawId: string, prefix = 'doc'): string {
  const clean = rawId.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return clean || `${prefix}-${Date.now()}`;
}

function safeApkName(raw: string, fallbackSlug: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 150);
  if (cleaned.toLowerCase().endsWith('.apk') && cleaned.length >= 5) {
    return cleaned;
  }
  const base = fallbackSlug.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 120) || 'zenthionix-app';
  return `${base}.apk`;
}

function normalizeSha256(raw: string): string {
  const hex = raw.trim().replace(/[^a-fA-F0-9]/g, '').slice(0, 64);
  if (hex.length >= 16) return hex.toLowerCase();
  return '0'.repeat(64);
}

function mapDocToAppRelease(id: string, data: Record<string, unknown>): AppRelease {
  const now = new Date().toISOString();
  const screenshots = Array.isArray(data.screenshots)
    ? data.screenshots.filter((u): u is string => typeof u === 'string' && u.length > 0).slice(0, 6)
    : [];
  const externalApkUrl =
    typeof data.externalApkUrl === 'string' && isSafeHttpsUrl(data.externalApkUrl, 500)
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
    createdAt: toIsoString(data.createdAt, now),
    updatedAt: toIsoString(data.updatedAt, now),
  };
}

// ---------------- APPS COLLECTION ----------------

export async function fetchPublishedAppsFromFirestore(): Promise<AppRelease[]> {
  if (!(await firestoreConnectionPromise)) {
    throw new Error('Firestore database unavailable (offline).');
  }
  const path = 'apps';
  try {
    const q = query(collection(db, path), where('published', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapDocToAppRelease(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllAppsFromFirestore(): Promise<AppRelease[]> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return [];
  const path = 'apps';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapDocToAppRelease(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncAppToFirestore(appData: AppRelease, isUpdate: boolean): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const docId = safeDocId(appData.id, 'app');
  const docPath = `apps/${docId}`;
  const safeSlug =
    appData.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'zenthionix-app';
  const safePkg =
    appData.packageId.trim().replace(/[^a-zA-Z0-9._]/g, '').slice(0, 120) || 'com.zenthionix.app';
  const safeIcon = isSafeIconUrl(appData.iconUrl) ? appData.iconUrl.slice(0, 300) : '';
  const safeExternalApk =
    appData.externalApkUrl && isSafeHttpsUrl(appData.externalApkUrl, 500)
      ? appData.externalApkUrl.trim()
      : '';
  const safeShots = Array.isArray(appData.screenshots)
    ? appData.screenshots.filter((s) => isSafeScreenshotUrl(s)).slice(0, 6)
    : [];

  const payload = {
    name: appData.name.trim().slice(0, 80) || 'ZenthioniX App',
    slug: safeSlug,
    packageId: safePkg.length >= 3 ? safePkg : 'com.zenthionix.app',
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
    iconUrl: safeIcon,
    screenshots: safeShots,
    accentColor:
      appData.accentColor === 'violet' || appData.accentColor === 'orange'
        ? appData.accentColor
        : 'cyan',
    apkFileName: safeApkName(appData.apkFileName || '', safeSlug),
    downloadFileName: safeApkName(appData.downloadFileName || '', safeSlug),
    externalApkUrl: safeExternalApk,
    sha256: normalizeSha256(appData.sha256 || ''),
    downloads: Math.max(0, Math.round(appData.downloads || 0)),
    featured: Boolean(appData.featured),
    published: Boolean(appData.published),
    hasCustomApk: Boolean(appData.hasCustomApk || safeExternalApk),
    permissions: sanitizeAppPermissions(appData.permissions),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'apps', docId), payload);
    } else {
      await setDoc(doc(db, 'apps', docId), {
        ...payload,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (isUpdate && error instanceof Error && error.message.includes('No document to update')) {
      try {
        await setDoc(doc(db, 'apps', docId), {
          ...payload,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        });
        return;
      } catch (createErr) {
        handleFirestoreError(createErr, OperationType.CREATE, docPath);
      }
    }
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }
}

export async function removeAppFromFirestore(appId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;
  const docId = safeDocId(appId, 'app');
  const docPath = `apps/${docId}`;
  try {
    const versionsSnap = await getDocs(query(collection(db, 'apps', docId, 'versions'), limit(50))).catch(
      () => null,
    );
    if (versionsSnap && !versionsSnap.empty) {
      const batch = writeBatch(db);
      for (const vDoc of versionsSnap.docs) {
        batch.delete(vDoc.ref);
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'apps', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// ---------------- APP VERSION HISTORY SUBCOLLECTION ----------------

export async function fetchAppVersionHistoryFromFirestore(
  appId: string,
  includeUnpublished = false,
): Promise<AppVersionEntry[]> {
  const docId = safeDocId(appId, 'app');
  const path = `apps/${docId}/versions`;
  const canViewAll = includeUnpublished && isFirebaseAdminUser(auth.currentUser);
  try {
    const q = canViewAll
      ? query(collection(db, 'apps', docId, 'versions'), limit(40))
      : query(
          collection(db, 'apps', docId, 'versions'),
          where('published', '==', true),
          limit(40),
        );
    const snap = await getDocs(q);
    const now = new Date().toISOString();
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const externalApkUrl =
        typeof data.externalApkUrl === 'string' && isSafeHttpsUrl(data.externalApkUrl, 500)
          ? data.externalApkUrl.trim()
          : '';
      return {
        id: d.id,
        appId: docId,
        version: String(data.version ?? 'v1.0.0'),
        releaseDate: String(data.releaseDate ?? now.slice(0, 10)),
        fileSizeBytes: Number(data.fileSizeBytes ?? 0),
        fileSizeLabel: String(data.fileSizeLabel ?? 'Archive'),
        minAndroid: String(data.minAndroid ?? 'Android 9.0+'),
        releaseNotes: String(data.releaseNotes ?? ''),
        apkFileName: String(data.apkFileName ?? `${docId}.apk`),
        downloadFileName: String(data.downloadFileName ?? `${docId}.apk`),
        ...(externalApkUrl ? { externalApkUrl } : {}),
        sha256: String(data.sha256 ?? ''),
        hasCustomApk: Boolean(data.hasCustomApk ?? Boolean(externalApkUrl)),
        published: Boolean(data.published),
        createdAt: toIsoString(data.createdAt, now),
      } satisfies AppVersionEntry;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAppVersionEntryToFirestore(
  appId: string,
  entry: AppVersionEntry,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const docId = safeDocId(appId, 'app');
  const versionDocId = safeDocId(entry.id, 'ver');
  const docPath = `apps/${docId}/versions/${versionDocId}`;

  const rawVer = entry.version.trim().slice(0, 32);
  const safeVersion = /^v?[0-9]+[.][0-9]+([.][0-9]+)?(-[a-zA-Z0-9.]+)?$/.test(rawVer)
    ? rawVer
    : 'v1.0.0';
  const safeExternalApk =
    entry.externalApkUrl && isSafeHttpsUrl(entry.externalApkUrl, 500)
      ? entry.externalApkUrl.trim()
      : '';
  const safeSizeLabel = (entry.fileSizeLabel || 'Archive').trim().slice(0, 24);
  const safeMinAndroid = (entry.minAndroid || 'Android 9.0+').trim().slice(0, 32);

  const mutablePayload = {
    version: safeVersion,
    releaseDate: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(entry.releaseDate)
      ? entry.releaseDate
      : new Date().toISOString().slice(0, 10),
    fileSizeBytes: Math.max(0, Math.min(524_288_000, Math.round(entry.fileSizeBytes || 0))),
    fileSizeLabel: safeSizeLabel.length >= 2 ? safeSizeLabel : 'Archive',
    minAndroid: safeMinAndroid.length >= 3 ? safeMinAndroid : 'Android 9.0+',
    releaseNotes: (entry.releaseNotes || '').trim().slice(0, 2500),
    apkFileName: safeApkName(entry.apkFileName || '', `${docId}-${safeVersion}`),
    downloadFileName: safeApkName(entry.downloadFileName || '', `${docId}-${safeVersion}`),
    externalApkUrl: safeExternalApk,
    sha256: normalizeSha256(entry.sha256 || ''),
    hasCustomApk: Boolean(entry.hasCustomApk || safeExternalApk),
    published: Boolean(entry.published),
    updatedAt: serverTimestamp(),
  };

  try {
    const verRef = doc(db, 'apps', docId, 'versions', versionDocId);
    const existingSnap = await getDoc(verRef);
    if (existingSnap.exists()) {
      await updateDoc(verRef, mutablePayload);
    } else {
      await setDoc(verRef, {
        ...mutablePayload,
        appId: docId,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteAppVersionFromFirestore(
  appId: string,
  versionId: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;
  const docId = safeDocId(appId, 'app');
  const versionDocId = safeDocId(versionId, 'ver');
  const docPath = `apps/${docId}/versions/${versionDocId}`;
  try {
    await deleteDoc(doc(db, 'apps', docId, 'versions', versionDocId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// ---------------- SERVICES COLLECTION & META ----------------

export async function fetchServicesFromFirestore(): Promise<{
  initialized: boolean;
  services: CyberService[];
}> {
  if (!(await firestoreConnectionPromise)) {
    throw new Error('Firestore database unavailable (offline).');
  }
  try {
    const metaSnap = await getDoc(doc(db, 'config', 'servicesMeta'));
    const initialized = metaSnap.exists() && Boolean(metaSnap.data()?.initialized);
    const q = query(collection(db, 'services'), where('active', '==', true), limit(50));
    const snap = await getDocs(q);

    const rows = snap.docs
      .map((d) => {
        const data = d.data();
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
      .map((r) => r.service);

    return {
      initialized: initialized || rows.length > 0,
      services: rows,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'services');
  }
}

async function ensureServicesSeededInFirestore(seedServices: readonly CyberService[]): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const metaRef = doc(db, 'config', 'servicesMeta');
  const metaSnap = await getDoc(metaRef);
  if (metaSnap.exists() && metaSnap.data()?.initialized === true) {
    return;
  }

  const batch = writeBatch(db);
  batch.set(metaRef, {
    initialized: true,
    ownerId: user.uid,
    updatedAt: serverTimestamp(),
  });

  seedServices.slice(0, 24).forEach((svc, idx) => {
    const docId = safeDocId(svc.id, 'service');
    batch.set(doc(db, 'services', docId), {
      title: svc.title.trim().slice(0, 80),
      scope: svc.scope.trim().slice(0, 50),
      turnaround: svc.turnaround.trim().slice(0, 36),
      description: svc.description.trim().slice(0, 400),
      accentColor: svc.accentColor,
      iconKey: svc.iconKey,
      active: true,
      sortOrder: idx,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  await batch.commit();
}

export async function syncServiceToFirestore(
  service: CyberService,
  sortOrder: number,
  isUpdate: boolean,
  initialSeedServices: readonly CyberService[] = [],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const docId = safeDocId(service.id, 'service');
  const docPath = `services/${docId}`;
  try {
    await ensureServicesSeededInFirestore(initialSeedServices);
    const payload = {
      title: service.title.trim().slice(0, 80),
      scope: service.scope.trim().slice(0, 50),
      turnaround: service.turnaround.trim().slice(0, 36),
      description: service.description.trim().slice(0, 400),
      accentColor: service.accentColor,
      iconKey: service.iconKey,
      active: true,
      sortOrder: Math.max(0, Math.min(1000, Math.round(sortOrder))),
      updatedAt: serverTimestamp(),
    };

    if (isUpdate) {
      try {
        await updateDoc(doc(db, 'services', docId), payload);
      } catch (err) {
        if (err instanceof Error && err.message.includes('No document to update')) {
          await setDoc(doc(db, 'services', docId), {
            ...payload,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
        } else {
          throw err;
        }
      }
    } else {
      await setDoc(doc(db, 'services', docId), {
        ...payload,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }
}

export async function removeServiceFromFirestore(
  serviceId: string,
  remainingServices: readonly CyberService[] = [],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const docId = safeDocId(serviceId, 'service');
  const docPath = `services/${docId}`;
  try {
    await ensureServicesSeededInFirestore(remainingServices);
    await deleteDoc(doc(db, 'services', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// ---------------- SAFETY GUIDES COLLECTION & META ----------------

function mapDocToSafetyGuide(id: string, data: Record<string, unknown>): SafetyGuide {
  return sanitizeSafetyGuide({
    id,
    language: (data.language === 'bn' || data.language === 'en' ? data.language : undefined) as SafetyGuide['language'],
    title: String(data.title ?? ''),
    category: (data.category || 'Mobile Security') as SafetyGuide['category'],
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
}

export async function fetchGuidesFromFirestore(): Promise<{
  initialized: boolean;
  guides: SafetyGuide[];
}> {
  if (!(await firestoreConnectionPromise)) {
    throw new Error('Firestore database unavailable (offline).');
  }
  try {
    const metaSnap = await getDoc(doc(db, 'config', 'guidesMeta'));
    const initialized = metaSnap.exists() && Boolean(metaSnap.data()?.initialized);
    const q = query(collection(db, 'guides'), where('published', '==', true), limit(50));
    const snap = await getDocs(q);

    const rows = snap.docs
      .map((d) => mapDocToSafetyGuide(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    return {
      initialized: initialized || rows.length > 0,
      guides: rows,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'guides');
  }
}

export async function fetchAllGuidesFromFirestore(): Promise<{
  initialized: boolean;
  guides: SafetyGuide[];
}> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) {
    return { initialized: false, guides: [] };
  }
  try {
    const metaSnap = await getDoc(doc(db, 'config', 'guidesMeta'));
    const initialized = metaSnap.exists() && Boolean(metaSnap.data()?.initialized);
    const q = query(collection(db, 'guides'), limit(60));
    const snap = await getDocs(q);

    const rows = snap.docs
      .map((d) => mapDocToSafetyGuide(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    return {
      initialized: initialized || rows.length > 0,
      guides: rows,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'guides');
  }
}

async function ensureGuidesSeededInFirestore(seedGuides: readonly SafetyGuide[]): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const metaRef = doc(db, 'config', 'guidesMeta');
  const metaSnap = await getDoc(metaRef);
  if (metaSnap.exists() && metaSnap.data()?.initialized === true) {
    return;
  }

  const batch = writeBatch(db);
  batch.set(metaRef, {
    initialized: true,
    ownerId: user.uid,
    updatedAt: serverTimestamp(),
  });

  seedGuides.slice(0, 40).forEach((rawGuide, idx) => {
    const g = sanitizeSafetyGuide(rawGuide);
    const docId = safeDocId(g.id, 'guide');
    batch.set(doc(db, 'guides', docId), {
      language: g.language,
      title: g.title,
      category: g.category,
      readTime: g.readTime,
      updatedDate: g.updatedDate,
      summary: g.summary,
      steps: g.steps,
      proTip: g.proTip,
      accentColor: g.accentColor,
      published: g.published,
      sortOrder: typeof g.sortOrder === 'number' ? Math.max(0, Math.min(1000, Math.round(g.sortOrder))) : idx,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  await batch.commit();
}

export async function syncGuideToFirestore(
  guide: SafetyGuide,
  sortOrder: number,
  isUpdate: boolean,
  initialSeedGuides: readonly SafetyGuide[] = [],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const clean = sanitizeSafetyGuide(guide);
  const docId = safeDocId(clean.id, 'guide');
  const docPath = `guides/${docId}`;
  try {
    await ensureGuidesSeededInFirestore(initialSeedGuides);
    const payload = {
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
      sortOrder: Math.max(0, Math.min(1000, Math.round(sortOrder))),
      updatedAt: serverTimestamp(),
    };

    if (isUpdate) {
      try {
        await updateDoc(doc(db, 'guides', docId), payload);
      } catch (err) {
        if (err instanceof Error && err.message.includes('No document to update')) {
          await setDoc(doc(db, 'guides', docId), {
            ...payload,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
          });
        } else {
          throw err;
        }
      }
    } else {
      await setDoc(doc(db, 'guides', docId), {
        ...payload,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }
}

export async function removeGuideFromFirestore(
  guideId: string,
  remainingGuides: readonly SafetyGuide[] = [],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const docId = safeDocId(guideId, 'guide');
  const docPath = `guides/${docId}`;
  try {
    await ensureGuidesSeededInFirestore(remainingGuides);
    await deleteDoc(doc(db, 'guides', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// ---------------- CONFIG DOCUMENTS ----------------

export async function fetchSiteContentFromFirestore(): Promise<SiteContentSettings | null> {
  if (!(await firestoreConnectionPromise)) {
    throw new Error('Firestore database unavailable (offline).');
  }
  const docPath = 'config/siteContent';
  try {
    const snap = await getDoc(doc(db, 'config', 'siteContent'));
    if (!snap.exists()) return null;
    return sanitizeSiteContent(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveSiteContentToFirestore(content: SiteContentSettings): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const clean = sanitizeSiteContent(content);
  const docPath = 'config/siteContent';
  try {
    await setDoc(doc(db, 'config', 'siteContent'), {
      ...clean,
      ownerId: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function fetchContactSettingsFromFirestore(): Promise<SiteContactSettings | null> {
  if (!(await firestoreConnectionPromise)) {
    throw new Error('Firestore database unavailable (offline).');
  }
  const docPath = 'config/contact';
  try {
    const snap = await getDoc(doc(db, 'config', 'contact'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      facebookUrl: String(data.facebookUrl ?? ''),
      whatsappNumber: String(data.whatsappNumber ?? ''),
      email: String(data.email ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveContactSettingsToFirestore(
  settings: SiteContactSettings,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  let fbUrl = settings.facebookUrl.trim().slice(0, 240);
  if (fbUrl && !/^https?:\/\//i.test(fbUrl)) {
    fbUrl = `https://${fbUrl}`;
  }
  if (fbUrl && /\s/.test(fbUrl)) {
    fbUrl = '';
  }

  const docPath = 'config/contact';
  try {
    await setDoc(doc(db, 'config', 'contact'), {
      facebookUrl: fbUrl,
      whatsappNumber: settings.whatsappNumber.trim().slice(0, 32),
      email: settings.email.trim().slice(0, 160),
      ownerId: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function fetchStage3DSettingsFromFirestore(): Promise<Stage3DSettings | null> {
  if (!(await firestoreConnectionPromise)) {
    throw new Error('Firestore database unavailable (offline).');
  }
  const docPath = 'config/stage';
  try {
    const snap = await getDoc(doc(db, 'config', 'stage'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      appId: String(data.appId ?? ''),
      finish:
        data.finish === 'indigo' || data.finish === 'copper' ? data.finish : 'obsidian',
      exploded: Math.max(0, Math.min(100, Number(data.exploded ?? 0))),
      cameraPreset:
        data.cameraPreset === 'front' ||
        data.cameraPreset === 'rear' ||
        data.cameraPreset === 'top'
          ? data.cameraPreset
          : 'angle',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveStage3DSettingsToFirestore(stage: Stage3DSettings): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const docPath = 'config/stage';
  try {
    await setDoc(doc(db, 'config', 'stage'), {
      appId: stage.appId.trim().slice(0, 80),
      finish: stage.finish,
      exploded: Math.max(0, Math.min(100, Math.round(stage.exploded))),
      cameraPreset: stage.cameraPreset,
      ownerId: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

// ---------------- INQUIRIES & PUBLIC REVIEWS ----------------

export async function submitInquiryToFirestore(entry: {
  id: string;
  referenceCode: string;
  kind: InquiryKind;
  name: string;
  contactMethod: 'whatsapp' | 'email' | 'facebook' | 'none';
  contactValue: string;
  serviceId: string;
  serviceTitle: string;
  targetScope?: string;
  appId?: string;
  appName?: string;
  appVersion?: string;
  rating?: number;
  urgency?: 'standard' | 'urgent';
  message: string;
  couponCode?: string;
  customerUid?: string;
  paymentMethod?: ShopPaymentMethod;
  paymentSenderNumber?: string;
  paymentTrxId?: string;
  deliveryZone?: DeliveryZone;
  deliveryFee?: number;
}): Promise<void> {
  const docId = safeDocId(entry.id, 'inq');
  const docPath = `inquiries/${docId}`;
  const safeRef = entry.referenceCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24) || 'ZX-INQ';
  const cleanCoupon = entry.couponCode ? normalizeCouponCode(entry.couponCode) : '';
  const verifiedUserUid =
    auth.currentUser && auth.currentUser.emailVerified === true ? auth.currentUser.uid : '';
  const safeCustomerUid =
    verifiedUserUid && entry.customerUid === verifiedUserUid ? verifiedUserUid : verifiedUserUid;
  const payMethod: ShopPaymentMethod | undefined = entry.paymentMethod;
  const safeSender = (entry.paymentSenderNumber || '').trim().slice(0, 32);
  const safeTrx = (entry.paymentTrxId || '').trim().slice(0, 48);
  const safeZone: DeliveryZone | undefined = entry.deliveryZone;
  const safeFee =
    typeof entry.deliveryFee === 'number' && Number.isFinite(entry.deliveryFee) && entry.deliveryFee >= 0
      ? Math.min(100000, Math.round(entry.deliveryFee))
      : undefined;

  try {
    await setDoc(doc(db, 'inquiries', docId), {
      referenceCode: safeRef,
      kind: entry.kind,
      name: (entry.name.trim() || 'Anonymous User').slice(0, 80),
      contactMethod: entry.contactMethod,
      contactValue: entry.contactValue.trim().slice(0, 160),
      serviceId:
        (entry.serviceId.trim() || 'general').replace(/[^a-zA-Z0-9:_.-]/g, '-').slice(0, 120) ||
        'general',
      serviceTitle: (entry.serviceTitle.trim() || 'General Inquiry').slice(0, 120),
      targetScope: (entry.targetScope || '').trim().slice(0, 200),
      appId: (entry.appId || '').trim().replace(/[^a-zA-Z0-9:_.-]/g, '-').slice(0, 128),
      appName: (entry.appName || '').trim().slice(0, 80),
      appVersion: (entry.appVersion || '').trim().slice(0, 32),
      rating:
        typeof entry.rating === 'number' && Number.isFinite(entry.rating)
          ? Math.max(0, Math.min(5, Math.round(entry.rating)))
          : 0,
      urgency: entry.urgency === 'urgent' ? 'urgent' : 'standard',
      message: entry.message.trim().slice(0, 2000),
      status: 'new',
      adminNote: '',
      ...(cleanCoupon ? { couponCode: cleanCoupon } : {}),
      ...(safeCustomerUid ? { customerUid: safeCustomerUid } : {}),
      ...(payMethod ? { paymentMethod: payMethod, paymentVerified: false } : {}),
      ...(safeSender ? { paymentSenderNumber: safeSender } : {}),
      ...(safeTrx ? { paymentTrxId: safeTrx } : {}),
      ...(safeZone ? { deliveryZone: safeZone } : {}),
      ...(safeFee !== undefined ? { deliveryFee: safeFee } : {}),
      isPublic: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (entry.kind === 'shop_order' && safeRef.length >= 3) {
      const stage = getOrderStageInfo('new');
      await setDoc(doc(db, 'orderStatus', safeRef), {
        referenceCode: safeRef,
        status: 'new',
        stageLabel: stage.label.slice(0, 60),
        itemSummary: (entry.serviceTitle.trim() || 'ZenthioniX Shop Order').slice(0, 200),
        trackingNote: '',
        paymentLabel: formatOrderPaymentLabel(payMethod, false).slice(0, 60),
        ...(safeCustomerUid ? { ownerUid: safeCustomerUid } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

function docToServiceInquiry(id: string, data: Record<string, unknown>): ServiceInquiry {
  const now = new Date().toISOString();
  const ratingNum = Number(data.rating ?? 0);
  const kind: InquiryKind =
    data.kind === 'app_review' ||
    data.kind === 'shop_order' ||
    data.kind === 'shop_review' ||
    data.kind === 'app_request' ||
    data.kind === 'bug_report' ||
    data.kind === 'return_request'
      ? data.kind
      : 'service';
  const payMethod =
    data.paymentMethod === 'cod' ||
    data.paymentMethod === 'bkash' ||
    data.paymentMethod === 'nagad' ||
    data.paymentMethod === 'rocket'
      ? (data.paymentMethod as ShopPaymentMethod)
      : undefined;
  const delZone =
    data.deliveryZone === 'inside_dhaka' || data.deliveryZone === 'outside_dhaka'
      ? (data.deliveryZone as DeliveryZone)
      : undefined;
  return {
    id,
    referenceCode: String(data.referenceCode ?? ''),
    kind,
    name: String(data.name ?? ''),
    contactMethod: (data.contactMethod || 'none') as ServiceInquiry['contactMethod'],
    contactValue: String(data.contactValue ?? ''),
    serviceId: String(data.serviceId ?? ''),
    serviceTitle: String(data.serviceTitle ?? ''),
    targetScope: String(data.targetScope ?? ''),
    ...(data.appId ? { appId: String(data.appId) } : {}),
    ...(data.appName ? { appName: String(data.appName) } : {}),
    ...(data.appVersion ? { appVersion: String(data.appVersion) } : {}),
    ...(ratingNum >= 1 && ratingNum <= 5 ? { rating: ratingNum } : {}),
    urgency: data.urgency === 'urgent' ? 'urgent' : 'standard',
    message: String(data.message ?? ''),
    status: (data.status || 'new') as ServiceInquiry['status'],
    adminNote: String(data.adminNote ?? ''),
    ...(typeof data.trackingNote === 'string' && data.trackingNote ? { trackingNote: data.trackingNote } : {}),
    ...(typeof data.couponCode === 'string' && data.couponCode ? { couponCode: data.couponCode } : {}),
    ...(typeof data.customerUid === 'string' && data.customerUid ? { customerUid: data.customerUid } : {}),
    ...(payMethod ? { paymentMethod: payMethod } : {}),
    ...(typeof data.paymentSenderNumber === 'string' && data.paymentSenderNumber
      ? { paymentSenderNumber: data.paymentSenderNumber }
      : {}),
    ...(typeof data.paymentTrxId === 'string' && data.paymentTrxId
      ? { paymentTrxId: data.paymentTrxId }
      : {}),
    ...(typeof data.paymentVerified === 'boolean' ? { paymentVerified: data.paymentVerified } : {}),
    ...(delZone ? { deliveryZone: delZone } : {}),
    ...(typeof data.deliveryFee === 'number' ? { deliveryFee: data.deliveryFee } : {}),
    isPublic: Boolean(data.isPublic),
    createdAt: toIsoString(data.createdAt, now),
    updatedAt: toIsoString(data.updatedAt, now),
  };
}

export async function fetchInquiriesFromFirestore(): Promise<ServiceInquiry[]> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return [];
  const path = 'inquiries';
  try {
    const q = query(collection(db, path), limit(150));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => docToServiceInquiry(d.id, d.data() as Record<string, unknown>));
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateInquiryInFirestore(
  item: ServiceInquiry,
  patch: {
    status?: InquiryStatus;
    adminNote?: string;
    trackingNote?: string;
    paymentVerified?: boolean;
    isPublic?: boolean;
  },
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const docId = safeDocId(item.id, 'inq');
  const docPath = `inquiries/${docId}`;
  const nextStatus = patch.status ?? item.status;
  const nextAdminNote = (patch.adminNote ?? item.adminNote).slice(0, 1000);
  const nextTrackingNote = (patch.trackingNote ?? item.trackingNote ?? '').slice(0, 240);
  const nextPaymentVerified =
    patch.paymentVerified !== undefined ? patch.paymentVerified : item.paymentVerified;
  const nextIsPublic = patch.isPublic ?? Boolean(item.isPublic);

  try {
    await updateDoc(doc(db, 'inquiries', docId), {
      status: nextStatus,
      adminNote: nextAdminNote,
      ...(patch.trackingNote !== undefined || item.trackingNote !== undefined
        ? { trackingNote: nextTrackingNote }
        : {}),
      ...(patch.paymentVerified !== undefined && item.kind === 'shop_order'
        ? { paymentVerified: nextPaymentVerified }
        : {}),
      isPublic: nextIsPublic,
      updatedAt: serverTimestamp(),
    });

    if (item.kind === 'shop_order' && item.referenceCode) {
      const refKey = item.referenceCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
      if (refKey.length >= 3) {
        const statusRef = doc(db, 'orderStatus', refKey);
        const stage = getOrderStageInfo(nextStatus, nextTrackingNote);
        const paymentLabel = formatOrderPaymentLabel(item.paymentMethod, nextPaymentVerified).slice(0, 60);
        const existingStatus = await getDoc(statusRef).catch(() => null);
        if (existingStatus && existingStatus.exists()) {
          await updateDoc(statusRef, {
            status: nextStatus,
            stageLabel: stage.label.slice(0, 60),
            trackingNote: nextTrackingNote,
            paymentLabel,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        } else {
          await setDoc(statusRef, {
            referenceCode: refKey,
            status: nextStatus,
            stageLabel: stage.label.slice(0, 60),
            itemSummary: (item.serviceTitle || 'ZenthioniX Shop Order').slice(0, 200),
            trackingNote: nextTrackingNote,
            paymentLabel,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      }
    }

    if (
      patch.isPublic !== undefined &&
      (item.kind === 'app_review' || item.kind === 'shop_review') &&
      item.appId
    ) {
      const reviewRef = doc(db, 'reviews', docId);
      if (nextIsPublic) {
        const ratingNum =
          typeof item.rating === 'number' && item.rating >= 1 && item.rating <= 5
            ? Math.round(item.rating)
            : 0;
        const existingReview = await getDoc(reviewRef);
        if (existingReview.exists()) {
          await updateDoc(reviewRef, {
            approved: true,
            authorName: (item.name.trim() || 'Anonymous User').slice(0, 60),
            comment: item.message.trim().slice(0, 500),
            rating: ratingNum,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(reviewRef, {
            appId: item.appId.slice(0, 128),
            appName: (item.appName || '').slice(0, 80),
            appVersion: (item.appVersion || '').slice(0, 32),
            authorName: (item.name.trim() || 'Anonymous User').slice(0, 60),
            rating: ratingNum,
            comment: item.message.trim().slice(0, 500),
            approved: true,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await deleteDoc(reviewRef).catch(() => undefined);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteInquiryInFirestore(
  id: string,
  referenceCode?: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const docId = safeDocId(id, 'inq');
  const docPath = `inquiries/${docId}`;
  const cleanRef = (referenceCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  try {
    await deleteDoc(doc(db, 'inquiries', docId));
    await deleteDoc(doc(db, 'reviews', docId)).catch(() => undefined);
    if (cleanRef.length >= 3) {
      await deleteDoc(doc(db, 'orderStatus', cleanRef)).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function fetchApprovedReviewsFromFirestore(
  appId: string,
): Promise<PublicAppReview[]> {
  const path = 'reviews';
  try {
    const q = query(collection(db, path), where('approved', '==', true), limit(100));
    const snap = await getDocs(q);
    const now = new Date().toISOString();
    const list: PublicAppReview[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      if (String(data.appId ?? '') !== appId) continue;
      const ratingNum = Number(data.rating ?? 0);
      list.push({
        id: d.id,
        appId: String(data.appId ?? ''),
        appName: String(data.appName ?? ''),
        appVersion: String(data.appVersion ?? ''),
        authorName: String(data.authorName ?? 'Anonymous User'),
        ...(ratingNum >= 1 && ratingNum <= 5 ? { rating: ratingNum } : {}),
        comment: String(data.comment ?? ''),
        createdAt: toIsoString(data.createdAt, now),
      });
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllApprovedReviewsFromFirestore(): Promise<PublicAppReview[]> {
  const path = 'reviews';
  try {
    const q = query(collection(db, path), where('approved', '==', true), limit(80));
    const snap = await getDocs(q);
    const now = new Date().toISOString();
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ratingNum = Number(data.rating ?? 0);
        return {
          id: d.id,
          appId: String(data.appId ?? ''),
          appName: String(data.appName ?? ''),
          appVersion: String(data.appVersion ?? ''),
          authorName: String(data.authorName ?? 'Anonymous User'),
          ...(ratingNum >= 1 && ratingNum <= 5 ? { rating: ratingNum } : {}),
          comment: String(data.comment ?? ''),
          createdAt: toIsoString(data.createdAt, now),
        } satisfies PublicAppReview;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchApprovedShopReviewsFromFirestore(): Promise<PublicAppReview[]> {
  const path = 'reviews';
  try {
    const q = query(collection(db, path), where('approved', '==', true), limit(150));
    const snap = await getDocs(q);
    const now = new Date().toISOString();
    const list: PublicAppReview[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      const targetId = String(data.appId ?? '');
      if (!targetId.startsWith('shop:')) continue;
      const ratingNum = Number(data.rating ?? 0);
      list.push({
        id: d.id,
        appId: targetId,
        appName: String(data.appName ?? ''),
        appVersion: String(data.appVersion ?? ''),
        authorName: String(data.authorName ?? 'Anonymous User'),
        ...(ratingNum >= 1 && ratingNum <= 5 ? { rating: ratingNum } : {}),
        comment: String(data.comment ?? ''),
        createdAt: toIsoString(data.createdAt, now),
      });
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------- DOWNLOAD ANALYTICS COLLECTION ----------------

export async function fetchDownloadStatsFromFirestore(): Promise<DailyDownloadRecord[]> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return [];

  const path = 'analytics';
  try {
    const q = query(collection(db, path), limit(365));
    const snap = await getDocs(q);
    const now = new Date().toISOString();
    const raw = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        date: typeof data.date === 'string' ? data.date : d.id,
        total: Number(data.total ?? 0),
        byApp:
          data.byApp && typeof data.byApp === 'object' && !Array.isArray(data.byApp)
            ? (data.byApp as Record<string, number>)
            : {},
        updatedAt: toIsoString(data.updatedAt, now),
      };
    });
    return sanitizeDailyDownloadRecords(raw);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDownloadStatDayToFirestore(record: DailyDownloadRecord): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;
  if (!DATE_KEY_RE.test(record.date)) return;

  const dateKey = record.date;
  const docPath = `analytics/${dateKey}`;
  const cleanByApp: Record<string, number> = {};
  let appSum = 0;
  for (const [appId, val] of Object.entries(record.byApp || {}).slice(0, 100)) {
    const cleanId = appId.trim().slice(0, 128);
    const count = Number.isFinite(Number(val)) ? Math.max(0, Math.floor(Number(val))) : 0;
    if (cleanId && count > 0) {
      cleanByApp[cleanId] = count;
      appSum += count;
    }
  }
  const safeTotal = Math.max(
    Number.isFinite(Number(record.total)) ? Math.max(0, Math.floor(Number(record.total))) : 0,
    appSum,
  );

  try {
    const ref = doc(db, 'analytics', dateKey);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        total: safeTotal,
        byApp: cleanByApp,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        date: dateKey,
        total: safeTotal,
        byApp: cleanByApp,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

// ---------------- SHOP CONFIG & PRODUCTS ----------------

function docToShopProduct(id: string, data: Record<string, unknown>): ShopProduct {
  return sanitizeShopProduct({
    id,
    title: String(data.title ?? ''),
    sectorId: String(data.sectorId ?? 'cloths'),
    sectorName: String(data.sectorName ?? 'Cloths'),
    priceText: String(data.priceText ?? ''),
    compareAtPriceText: typeof data.compareAtPriceText === 'string' ? data.compareAtPriceText : undefined,
    specs: String(data.specs ?? ''),
    description: String(data.description ?? ''),
    imageUrl: String(data.imageUrl ?? ''),
    galleryImages: Array.isArray(data.galleryImages) ? (data.galleryImages as string[]) : undefined,
    variants: Array.isArray(data.variants) ? (data.variants as string[]) : undefined,
    stockCount: typeof data.stockCount === 'number' ? data.stockCount : undefined,
    inStock: data.inStock !== false,
    featured: Boolean(data.featured),
    published: data.published !== false,
    accentColor:
      data.accentColor === 'violet' || data.accentColor === 'orange' ? data.accentColor : 'cyan',
    sortOrder: Number(data.sortOrder ?? 0),
    createdAt: toIsoString(data.createdAt, new Date().toISOString()),
    updatedAt: toIsoString(data.updatedAt, new Date().toISOString()),
  });
}

export async function fetchShopConfigFromFirestore(): Promise<ShopConfig | null> {
  if (!(await firestoreConnectionPromise)) {
    throw new Error('Firestore database unavailable (offline).');
  }
  const docPath = 'config/shopConfig';
  try {
    const snap = await getDoc(doc(db, 'config', 'shopConfig'));
    if (!snap.exists()) return null;
    return sanitizeShopConfig(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function fetchShopProductsFromFirestore(): Promise<{
  initialized: boolean;
  products: ShopProduct[];
}> {
  if (!(await firestoreConnectionPromise)) {
    throw new Error('Firestore database unavailable (offline).');
  }
  const path = 'shopProducts';
  try {
    const metaSnap = await getDoc(doc(db, 'config', 'shopConfig'));
    if (!metaSnap.exists()) {
      return { initialized: false, products: [] };
    }
    const metaData = metaSnap.data();
    const initialized = metaData?.initialized === true;
    if (metaData?.isLocked !== false) {
      return { initialized, products: [] };
    }
    const q = query(collection(db, path), where('published', '==', true), limit(100));
    const snap = await getDocs(q);
    if (snap.empty && !initialized) {
      return { initialized: false, products: [] };
    }
    const products = snap.docs
      .map((d) => docToShopProduct(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    return { initialized: true, products };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllShopProductsFromFirestore(): Promise<{
  initialized: boolean;
  products: ShopProduct[];
}> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) {
    return { initialized: false, products: [] };
  }
  const path = 'shopProducts';
  try {
    const metaSnap = await getDoc(doc(db, 'config', 'shopConfig'));
    const initialized = metaSnap.exists() && metaSnap.data()?.initialized === true;
    const snap = await getDocs(query(collection(db, path), limit(100)));
    if (snap.empty && !initialized) {
      return { initialized: false, products: [] };
    }
    const products = snap.docs
      .map((d) => docToShopProduct(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    return { initialized: true, products };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function ensureShopSeededInFirestore(
  fallbackConfig: ShopConfig,
  seedProducts: readonly ShopProduct[],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const metaRef = doc(db, 'config', 'shopConfig');
  const metaSnap = await getDoc(metaRef);
  if (metaSnap.exists() && metaSnap.data()?.initialized === true) {
    return;
  }

  const cleanConfig = sanitizeShopConfig(fallbackConfig, cloneDefaultShopConfig());
  const batch = writeBatch(db);
  batch.set(metaRef, {
    isLocked: cleanConfig.isLocked,
    lockTitle: cleanConfig.lockTitle,
    lockSubtitle: cleanConfig.lockSubtitle,
    sectors: cleanConfig.sectors,
    paymentSettings: cleanConfig.paymentSettings,
    deliverySettings: cleanConfig.deliverySettings,
    flashSale: cleanConfig.flashSale,
    initialized: true,
    ownerId: user.uid,
    updatedAt: serverTimestamp(),
  });

  seedProducts.forEach((product, idx) => {
    const clean = sanitizeShopProduct(product);
    const docId = safeDocId(clean.id, `prod_${idx}`);
    batch.set(doc(db, 'shopProducts', docId), {
      title: clean.title,
      sectorId: clean.sectorId,
      sectorName: clean.sectorName,
      priceText: clean.priceText,
      specs: clean.specs,
      description: clean.description,
      imageUrl: clean.imageUrl,
      inStock: clean.inStock,
      featured: clean.featured,
      published: clean.published,
      accentColor: clean.accentColor,
      sortOrder: idx,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  await batch.commit();
}

export async function saveShopConfigToFirestore(
  config: ShopConfig,
  seedProducts: readonly ShopProduct[] = [],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const clean = sanitizeShopConfig(config, cloneDefaultShopConfig());
  const docPath = 'config/shopConfig';
  try {
    await ensureShopSeededInFirestore(clean, seedProducts);
    await setDoc(doc(db, 'config', 'shopConfig'), {
      isLocked: clean.isLocked,
      lockTitle: clean.lockTitle,
      lockSubtitle: clean.lockSubtitle,
      sectors: clean.sectors,
      paymentSettings: clean.paymentSettings,
      deliverySettings: clean.deliverySettings,
      flashSale: clean.flashSale,
      initialized: true,
      ownerId: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function syncShopProductToFirestore(
  product: ShopProduct,
  sortOrder: number,
  isUpdate: boolean,
  fallbackConfig: ShopConfig,
  seedProducts: readonly ShopProduct[] = [],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const clean = sanitizeShopProduct(product);
  const docId = safeDocId(clean.id, 'product');
  const docPath = `shopProducts/${docId}`;
  try {
    await ensureShopSeededInFirestore(fallbackConfig, seedProducts);
    const basePayload = {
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
      inStock: clean.inStock,
      featured: clean.featured,
      published: clean.published,
      accentColor: clean.accentColor,
      sortOrder: Math.max(0, Math.min(1000, Math.round(sortOrder))),
      updatedAt: serverTimestamp(),
    };

    const createPayload = {
      ...basePayload,
      ...(clean.stockCount !== undefined ? { stockCount: clean.stockCount } : {}),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
    };

    if (isUpdate) {
      try {
        await updateDoc(doc(db, 'shopProducts', docId), {
          ...basePayload,
          stockCount: clean.stockCount !== undefined ? clean.stockCount : deleteField(),
        });
      } catch (err) {
        if (err instanceof Error && err.message.includes('No document to update')) {
          await setDoc(doc(db, 'shopProducts', docId), createPayload);
        } else {
          throw err;
        }
      }
    } else {
      await setDoc(doc(db, 'shopProducts', docId), createPayload);
    }
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }
}

export async function removeShopProductFromFirestore(
  productId: string,
  fallbackConfig: ShopConfig,
  remainingProducts: readonly ShopProduct[] = [],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const docId = safeDocId(productId, 'product');
  const docPath = `shopProducts/${docId}`;
  try {
    await ensureShopSeededInFirestore(fallbackConfig, remainingProducts);
    await deleteDoc(doc(db, 'shopProducts', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// ---------------- PROMO COUPONS & ORDER TRACKING ----------------

export async function lookupOrderTrackingInFirestore(
  refCode: string,
): Promise<OrderTrackingStatus | null> {
  const cleanRef = refCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  if (cleanRef.length < 3) return null;
  const docPath = `orderStatus/${cleanRef}`;
  try {
    const snap = await getDoc(doc(db, 'orderStatus', cleanRef));
    if (!snap.exists()) return null;
    const data = snap.data();
    const now = new Date().toISOString();
    const status: InquiryStatus =
      data.status === 'in_progress' || data.status === 'replied' || data.status === 'closed'
        ? data.status
        : 'new';
    const trackingNote = String(data.trackingNote ?? '');
    return {
      referenceCode: String(data.referenceCode ?? cleanRef),
      status,
      stageLabel: String(data.stageLabel ?? getOrderStageInfo(status, trackingNote).label),
      itemSummary: String(data.itemSummary ?? 'Shop Order'),
      trackingNote,
      ...(typeof data.paymentLabel === 'string' && data.paymentLabel
        ? { paymentLabel: data.paymentLabel }
        : {}),
      createdAt: toIsoString(data.createdAt, now),
      updatedAt: toIsoString(data.updatedAt, now),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function cancelMyOrderInFirestore(
  inquiryId: string | null,
  referenceCode: string,
  reason?: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Please sign in with a verified Google account to cancel this order.');
  }

  const cleanRef = referenceCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  const cleanReason = (reason || '').trim().slice(0, 160);
  const trackingNote = cleanReason ? `Cancelled by customer: ${cleanReason}` : 'Cancelled by customer';
  const stage = getOrderStageInfo('closed', trackingNote);
  let updatedAny = false;

  if (inquiryId) {
    const docId = safeDocId(inquiryId, 'inq');
    await updateDoc(doc(db, 'inquiries', docId), {
      status: 'closed',
      trackingNote,
      updatedAt: serverTimestamp(),
    });
    updatedAny = true;
  }

  if (cleanRef.length >= 3) {
    try {
      await updateDoc(doc(db, 'orderStatus', cleanRef), {
        status: 'closed',
        stageLabel: stage.label.slice(0, 60),
        trackingNote,
        updatedAt: serverTimestamp(),
      });
      updatedAny = true;
    } catch (err) {
      if (!updatedAny) throw err;
    }
  }

  if (!updatedAny) {
    throw new Error('Unable to locate this order for cancellation.');
  }
}

export async function validateCouponInFirestore(code: string): Promise<ShopCoupon | null> {
  const cleanCode = normalizeCouponCode(code);
  if (cleanCode.length < 2) return null;
  const docPath = `coupons/${cleanCode}`;
  try {
    const snap = await getDoc(doc(db, 'coupons', cleanCode));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return sanitizeShopCoupon({
      code: cleanCode,
      discountType: data.discountType === 'fixed' ? 'fixed' : 'percent',
      amount: Number(data.amount ?? 0),
      minOrderAmount: Number(data.minOrderAmount ?? 0),
      active: data.active === true,
      label: String(data.label ?? ''),
      usedCount: Number(data.usedCount ?? 0),
      createdAt: toIsoString(data.createdAt, new Date().toISOString()),
      updatedAt: toIsoString(data.updatedAt, new Date().toISOString()),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function fetchAdminCouponsFromFirestore(): Promise<ShopCoupon[]> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return [];
  const path = 'coupons';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return sanitizeShopCoupon({
        code: String(data.code ?? d.id),
        discountType: data.discountType === 'fixed' ? 'fixed' : 'percent',
        amount: Number(data.amount ?? 0),
        minOrderAmount: Number(data.minOrderAmount ?? 0),
        active: data.active !== false,
        label: String(data.label ?? ''),
        usedCount: Number(data.usedCount ?? 0),
        createdAt: toIsoString(data.createdAt, new Date().toISOString()),
        updatedAt: toIsoString(data.updatedAt, new Date().toISOString()),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCouponToFirestore(
  coupon: Omit<ShopCoupon, 'usedCount' | 'createdAt' | 'updatedAt'>,
  isUpdate: boolean,
  existingUsedCount = 0,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;
  const cleanCode = normalizeCouponCode(coupon.code);
  if (cleanCode.length < 2) return;
  const docPath = `coupons/${cleanCode}`;
  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'coupons', cleanCode), {
        discountType: coupon.discountType,
        amount: coupon.amount,
        minOrderAmount: coupon.minOrderAmount,
        active: coupon.active,
        label: coupon.label.slice(0, 60),
        usedCount: Math.max(0, Math.round(existingUsedCount)),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'coupons', cleanCode), {
        code: cleanCode,
        discountType: coupon.discountType,
        amount: coupon.amount,
        minOrderAmount: coupon.minOrderAmount,
        active: coupon.active,
        label: coupon.label.slice(0, 60),
        usedCount: Math.max(0, Math.round(existingUsedCount)),
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }
}

export async function deleteCouponFromFirestore(code: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;
  const cleanCode = normalizeCouponCode(code);
  if (cleanCode.length < 2) return;
  const docPath = `coupons/${cleanCode}`;
  try {
    await deleteDoc(doc(db, 'coupons', cleanCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// ---------------- CUSTOMER ACCOUNT PORTAL & SYNCED WISHLIST ----------------

export async function fetchUserWishlistFromFirestore(
  uid: string,
): Promise<WishlistStorage | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== uid) return null;
  const docPath = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const rawW = (data.wishlist || {}) as Record<string, unknown>;
    const appIds = Array.isArray(rawW.appIds)
      ? rawW.appIds.filter((x): x is string => typeof x === 'string').slice(0, 100)
      : [];
    const productIds = Array.isArray(rawW.productIds)
      ? rawW.productIds.filter((x): x is string => typeof x === 'string').slice(0, 100)
      : [];
    return { appIds, productIds };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveUserWishlistToFirestore(
  wishlist: WishlistStorage,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const docId = safeDocId(user.uid, 'user');
  const docPath = `users/${docId}`;
  const cleanWishlist: WishlistStorage = {
    appIds: Array.from(new Set(wishlist.appIds.map((id) => id.trim()).filter(Boolean))).slice(0, 100),
    productIds: Array.from(new Set(wishlist.productIds.map((id) => id.trim()).filter(Boolean))).slice(0, 100),
  };
  try {
    const userRef = doc(db, 'users', docId);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      await updateDoc(userRef, {
        displayName: (user.displayName || '').slice(0, 80),
        email: (user.email || '').slice(0, 160),
        wishlist: cleanWishlist,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: (user.displayName || '').slice(0, 80),
        email: (user.email || '').slice(0, 160),
        wishlist: cleanWishlist,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function fetchMyOrdersFromFirestore(uid: string): Promise<ServiceInquiry[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== uid) return [];
  const path = 'inquiries';
  try {
    const q = query(collection(db, path), where('customerUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToServiceInquiry(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------- ADMIN ACTIVITY LOGS ----------------

export async function fetchAdminLogsFromFirestore(): Promise<AdminActivityLog[]> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return [];
  const path = 'adminLogs';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    const now = new Date().toISOString();
    return snap.docs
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
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function logAdminActivityToFirestore(
  entry: Omit<AdminActivityLog, 'id' | 'createdAt'>,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `adminLogs/${logId}`;
  try {
    await setDoc(doc(db, 'adminLogs', logId), {
      action: entry.action.trim().slice(0, 48) || 'update',
      targetType: entry.targetType.trim().slice(0, 32) || 'system',
      targetId: entry.targetId.trim().slice(0, 128),
      summary: entry.summary.trim().slice(0, 240) || 'Admin update',
      actorEmail: (entry.actorEmail || user.email || '').trim().slice(0, 160),
      ownerId: user.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

