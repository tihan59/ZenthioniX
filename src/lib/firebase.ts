import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AppRelease } from '../types';

export const ADMIN_BOOTSTRAP_EMAIL = 'zenthionixhelp@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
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
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function isFirebaseAdminUser(user: User | null): boolean {
  if (!user) return false;
  return (
    user.emailVerified === true &&
    typeof user.email === 'string' &&
    user.email.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL
  );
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
  return onAuthStateChanged(auth, cb);
}

function toIsoString(value: unknown, fallback: string): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return fallback;
}

/**
 * Fetches published apps directly from Firestore (bounded query matching security rules).
 */
export async function fetchPublishedAppsFromFirestore(): Promise<AppRelease[]> {
  const path = 'apps';
  try {
    const q = query(collection(db, path), where('published', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const now = new Date().toISOString();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        slug: String(data.slug ?? d.id),
        packageId: String(data.packageId ?? ''),
        version: String(data.version ?? 'v1.0.0'),
        fileSizeBytes: Number(data.fileSizeBytes ?? 0),
        fileSizeLabel: String(data.fileSizeLabel ?? '0.0 MB'),
        category: data.category,
        releaseDate: String(data.releaseDate ?? now.slice(0, 10)),
        minAndroid: String(data.minAndroid ?? 'Android 9.0+'),
        description: String(data.description ?? ''),
        releaseNotes: String(data.releaseNotes ?? ''),
        iconUrl: String(data.iconUrl ?? ''),
        accentColor: data.accentColor ?? 'cyan',
        apkFileName: String(data.apkFileName ?? `${d.id}.apk`),
        downloadFileName: String(data.downloadFileName ?? `${d.id}.apk`),
        sha256: String(data.sha256 ?? ''),
        downloads: Number(data.downloads ?? 0),
        featured: Boolean(data.featured),
        published: Boolean(data.published),
        createdAt: toIsoString(data.createdAt, now),
        updatedAt: toIsoString(data.updatedAt, now),
      } as AppRelease;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Syncs a newly created or updated app release to Firestore when authenticated as Firebase Admin.
 */
export async function syncAppToFirestore(
  appData: AppRelease,
  isUpdate: boolean,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminUser(user)) return;

  const docPath = `apps/${appData.id}`;
  const payload = {
    name: appData.name.slice(0, 80),
    slug: appData.slug.slice(0, 80),
    packageId: appData.packageId.slice(0, 120),
    version: appData.version.slice(0, 32),
    fileSizeBytes: Math.max(0, Math.min(524_288_000, Math.round(appData.fileSizeBytes))),
    fileSizeLabel: appData.fileSizeLabel.slice(0, 24),
    category: appData.category,
    releaseDate: appData.releaseDate.slice(0, 10),
    minAndroid: appData.minAndroid.slice(0, 32),
    description: appData.description.slice(0, 600),
    releaseNotes: appData.releaseNotes.slice(0, 2500),
    iconUrl: appData.iconUrl.slice(0, 300),
    accentColor: appData.accentColor,
    apkFileName: appData.apkFileName.slice(0, 160),
    downloadFileName: appData.downloadFileName.slice(0, 160),
    sha256: appData.sha256.slice(0, 64),
    downloads: Math.max(0, Math.round(appData.downloads)),
    featured: Boolean(appData.featured),
    published: Boolean(appData.published),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'apps', appData.id), payload);
    } else {
      await setDoc(doc(db, 'apps', appData.id), {
        ...payload,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    // If updating a seeded doc that does not exist yet in Firestore, try create
    if (isUpdate && error instanceof Error && error.message.includes('No document to update')) {
      try {
        await setDoc(doc(db, 'apps', appData.id), {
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
  const docPath = `apps/${appId}`;
  try {
    await deleteDoc(doc(db, 'apps', appId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
