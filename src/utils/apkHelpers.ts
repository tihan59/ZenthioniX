import { APP_CATEGORIES, type AppCategory, type AppRelease } from '../types';

export const VERSION_REGEX = /^v?[0-9]+\.[0-9]+(\.[0-9]+)?(-[a-zA-Z0-9.]+)?$/;
export const DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const PACKAGE_REGEX = /^[a-zA-Z0-9._]+$/;
export const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9._-]+$/;

/**
 * Formats raw byte count into a clean human-readable MB/KB/GB label.
 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0.0 MB';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return mb >= 100 ? `${mb.toFixed(0)} MB` : `${mb.toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Converts an app display name into a clean URL-safe lowercase slug.
 */
export function slugifyAppName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'zenthionix-app';
}

/**
 * Normalizes a semantic version string to always lead with lowercase `v`.
 */
export function normalizeVersion(version: string): string {
  const trimmed = version.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('v') || trimmed.startsWith('V')
    ? `v${trimmed.slice(1)}`
    : `v${trimmed}`;
}

/**
 * Builds a clean, header-safe APK download filename like `FaizoWorld-v1.4.2.apk`.
 */
export function buildApkDownloadFilename(appName: string, version: string): string {
  const cleanName = appName
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '')
    .slice(0, 48) || 'ZenthioniXApp';
  const cleanVersion = normalizeVersion(version)
    .replace(/[^a-zA-Z0-9.-]+/g, '')
    .slice(0, 24) || 'v1.0.0';
  return `${cleanName}-${cleanVersion}.apk`;
}

/**
 * Validates that a filename strictly ends with `.apk` (case-insensitive) and has no path separators.
 */
export function isValidApkFilename(filename: string): boolean {
  if (!filename || typeof filename !== 'string') return false;
  if (filename.includes('/') || filename.includes('\\') || filename.includes('\0')) return false;
  const trimmed = filename.trim();
  return trimmed.length > 4 && trimmed.toLowerCase().endsWith('.apk');
}

/**
 * Validates an external HTTPS URL with strict protocol and length bounds.
 */
export function isSafeHttpsUrl(url: string, maxLen = 500): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.length < 10 || trimmed.length > maxLen) return false;
  if (/\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Validates an icon URL to allow bundled assets, uploaded server paths, or permanent https:// URLs.
 */
export function isSafeIconUrl(url: string): boolean {
  if (!url) return true;
  if (url.length > 300 || url.includes('..')) return false;
  if (/^\/(src\/assets\/images|api\/icons|assets)\/[a-zA-Z0-9._/-]+$/.test(url)) {
    return true;
  }
  return isSafeHttpsUrl(url, 300);
}

/**
 * Checks whether a category string belongs to the official category allowlist.
 */
export function isValidCategory(value: string): value is AppCategory {
  return (APP_CATEGORIES as readonly string[]).includes(value);
}

export interface AppFormValidationInput {
  name: string;
  version: string;
  category: string;
  description: string;
  releaseDate: string;
  packageId?: string;
  requireApk?: boolean;
  apkFilename?: string | null;
  externalApkUrl?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

/**
 * Validates Admin Create/Edit App form inputs with exact blueprint bounds.
 */
export function validateAppForm(input: AppFormValidationInput): ValidationResult {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const version = input.version.trim();
  const description = input.description.trim();
  const releaseDate = input.releaseDate.trim();
  const externalApkUrl = (input.externalApkUrl || '').trim();

  if (name.length < 1 || name.length > 80) {
    errors.name = 'App name must be between 1 and 80 characters.';
  }
  if (!VERSION_REGEX.test(version) || version.length > 32) {
    errors.version = 'Use a valid semantic version such as v1.0.0 or v2.3.1-beta.';
  }
  if (!isValidCategory(input.category)) {
    errors.category = 'Select a valid app category.';
  }
  if (description.length < 4 || description.length > 600) {
    errors.description = 'Description must be between 4 and 600 characters.';
  }
  if (!DATE_REGEX.test(releaseDate)) {
    errors.releaseDate = 'Release date must use YYYY-MM-DD format.';
  }
  if (input.packageId && input.packageId.trim().length > 0) {
    const pkg = input.packageId.trim();
    if (pkg.length < 3 || pkg.length > 120 || !PACKAGE_REGEX.test(pkg)) {
      errors.packageId = 'Package ID must look like com.zenthionix.appname.';
    }
  }
  if (externalApkUrl && !isSafeHttpsUrl(externalApkUrl, 500)) {
    errors.externalApkUrl = 'External APK link must be a valid https:// URL.';
  }
  const hasExternalApk = Boolean(externalApkUrl && isSafeHttpsUrl(externalApkUrl, 500));
  if (input.requireApk) {
    if (!input.apkFilename && !hasExternalApk) {
      errors.apk = 'Attach an .apk file or paste a permanent https:// APK download link.';
    } else if (input.apkFilename && !isValidApkFilename(input.apkFilename)) {
      errors.apk = 'Only valid .apk Android package files are allowed.';
    }
  } else if (input.apkFilename && !isValidApkFilename(input.apkFilename)) {
    errors.apk = 'Only valid .apk Android package files are allowed.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Formats an ISO YYYY-MM-DD date string cleanly without timezone drift.
 */
export function formatReleaseDate(isoDate: string): string {
  if (!DATE_REGEX.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

/**
 * Formats compact download counts (e.g., 14,820 or 14.8k).
 */
export function formatDownloads(count: number): string {
  if (!Number.isFinite(count) || count < 0) return '0';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 10_000) return `${(count / 1_000).toFixed(1)}K`;
  return new Intl.NumberFormat('en-US').format(Math.round(count));
}

/**
 * Filters apps by category and instant keyword match.
 */
export function filterAppsLocal(
  apps: AppRelease[],
  query: string,
  category: string,
  sortBy: 'featured' | 'newest' | 'downloads' | 'size' = 'featured',
): AppRelease[] {
  const q = query.trim().toLowerCase();
  const filtered = apps.filter((app) => {
    if (category !== 'All' && app.category !== category) return false;
    if (!q) return true;
    const haystack = `${app.name} ${app.category} ${app.version} ${app.description} ${app.packageId} ${app.releaseNotes}`.toLowerCase();
    return haystack.includes(q);
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'newest') {
      return b.releaseDate.localeCompare(a.releaseDate);
    }
    if (sortBy === 'downloads') {
      return b.downloads - a.downloads;
    }
    if (sortBy === 'size') {
      return a.fileSizeBytes - b.fileSizeBytes;
    }
    // featured first, then newest
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    return b.releaseDate.localeCompare(a.releaseDate);
  });
}

/**
 * Extracts crisp two-letter initials for fallback gradient badges.
 */
export function getAppInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'ZX';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export interface AndroidPermissionMeta {
  key: string;
  labelEn: string;
  labelBn: string;
  reasonEn: string;
  reasonBn: string;
  tier: 'standard' | 'runtime' | 'special';
}

export const ANDROID_PERMISSION_CATALOG: readonly AndroidPermissionMeta[] = [
  {
    key: 'INTERNET',
    labelEn: 'Network & Internet Access',
    labelBn: 'ইন্টারনেট ও নেটওয়ার্ক অ্যাক্সেস',
    reasonEn: 'Required to check for updates, sync settings, or fetch online data.',
    reasonBn: 'অ্যাপ আপডেট যাচাই ও অনলাইন ডেটা লোড করার জন্য ব্যবহৃত হয়।',
    tier: 'standard',
  },
  {
    key: 'POST_NOTIFICATIONS',
    labelEn: 'Notifications',
    labelBn: 'নোটিফিকেশন',
    reasonEn: 'Shows alerts, reminders, or background progress notifications.',
    reasonBn: 'গুরুত্বপূর্ণ অ্যালার্ট বা প্রোগ্রেস নোটিফিকেশন দেখাতে ব্যবহৃত হয়।',
    tier: 'runtime',
  },
  {
    key: 'CAMERA',
    labelEn: 'Camera',
    labelBn: 'ক্যামেরা',
    reasonEn: 'Used for scanning QR codes or capturing photos inside the app.',
    reasonBn: 'QR কোড স্ক্যান বা ইন-অ্যাপ ছবি তোলার জন্য ব্যবহৃত হয়।',
    tier: 'runtime',
  },
  {
    key: 'READ_MEDIA_IMAGES',
    labelEn: 'Photos & Storage Read',
    labelBn: 'ছবি ও স্টোরেজ রিড',
    reasonEn: 'Lets you pick images or files you explicitly choose to open.',
    reasonBn: 'আপনার নির্বাচিত ছবি বা ফাইল অ্যাপে আপলোড/ওপেন করতে লাগে।',
    tier: 'runtime',
  },
  {
    key: 'ACCESS_FINE_LOCATION',
    labelEn: 'Precise Location',
    labelBn: 'লোকেশন অ্যাক্সেস',
    reasonEn: 'Used only when location-aware features or maps are active.',
    reasonBn: 'শুধুমাত্র লোকেশন বা ম্যাপ-ভিত্তিক ফিচার চালু থাকলে ব্যবহৃত হয়।',
    tier: 'runtime',
  },
  {
    key: 'RECORD_AUDIO',
    labelEn: 'Microphone',
    labelBn: 'মাইক্রোফোন',
    reasonEn: 'Allows voice input or audio recording when requested by the user.',
    reasonBn: 'ভয়েস ইনপুট বা অডিও রেকর্ডিং ফিচারে ব্যবহৃত হয়।',
    tier: 'runtime',
  },
  {
    key: 'BLUETOOTH_CONNECT',
    labelEn: 'Bluetooth Devices',
    labelBn: 'ব্লুটুথ সংযোগ',
    reasonEn: 'Connects with nearby paired audio or hardware accessories.',
    reasonBn: 'কাছাকাছি পেয়ার করা ব্লুটুথ ডিভাইসের সাথে সংযোগ করতে লাগে।',
    tier: 'runtime',
  },
  {
    key: 'FOREGROUND_SERVICE',
    labelEn: 'Background Task Service',
    labelBn: 'ব্যাকগ্রাউন্ড টাস্ক সার্ভিস',
    reasonEn: 'Keeps active downloads, playback, or security shields running visibly.',
    reasonBn: 'অ্যাক্টিভ ডাউনলোড বা প্রটেকশন সার্ভিস চালু রাখতে সহায়তা করে।',
    tier: 'standard',
  },
  {
    key: 'VIBRATE',
    labelEn: 'Haptic Vibration',
    labelBn: 'ভাইব্রেশন ফিডব্যাক',
    reasonEn: 'Provides subtle tactile feedback on alerts and actions.',
    reasonBn: 'অ্যালার্ট ও বাটন ট্যাপে হালকা ভাইব্রেশন ফিডব্যাক দেয়।',
    tier: 'standard',
  },
  {
    key: 'RECEIVE_BOOT_COMPLETED',
    labelEn: 'Start After Reboot',
    labelBn: 'রিস্টার্টের পর অটো-রিস্টোর',
    reasonEn: 'Restores scheduled reminders or protection rules after device restart.',
    reasonBn: 'ফোন রিস্টার্ট হওয়ার পর শিডিউল বা সিকিউরিটি রুল পুনরায় চালু করে।',
    tier: 'standard',
  },
  {
    key: 'REQUEST_INSTALL_PACKAGES',
    labelEn: 'Install Packages',
    labelBn: 'প্যাকেজ ইনস্টলার অনুমতি',
    reasonEn: 'Allows launching the system installer for verified APK updates.',
    reasonBn: 'ভেরিফায়েড APK আপডেট ইনস্টলার চালু করার অনুমতি।',
    tier: 'special',
  },
];

export function sanitizeAppPermissions(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[\n,]+/)
      : [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const normalized = item
      .trim()
      .replace(/^android\.permission\./i, '')
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    cleaned.push(normalized);
    if (cleaned.length >= 16) break;
  }
  return cleaned;
}

export function describeAndroidPermission(
  permKey: string,
  lang: 'en' | 'bn' = 'en',
): { key: string; label: string; reason: string; tier: 'standard' | 'runtime' | 'special' } {
  const normalized = permKey.trim().replace(/^android\.permission\./i, '').toUpperCase();
  const known = ANDROID_PERMISSION_CATALOG.find((item) => item.key === normalized);
  if (known) {
    return {
      key: known.key,
      label: lang === 'bn' ? known.labelBn : known.labelEn,
      reason: lang === 'bn' ? known.reasonBn : known.reasonEn,
      tier: known.tier,
    };
  }
  const readable = normalized
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
  return {
    key: normalized,
    label: readable || normalized,
    reason:
      lang === 'bn'
        ? 'অ্যাপের নির্দিষ্ট ফিচার সঠিকভাবে চালানোর জন্য এই সিস্টেম অনুমতিটি প্রয়োজন।'
        : 'Declared in AndroidManifest to support specific app functionality.',
    tier: 'runtime',
  };
}

