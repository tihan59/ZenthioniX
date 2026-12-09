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
