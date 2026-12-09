import type { AppRelease, AppVersionEntry } from '../types';
import {
  DATE_REGEX,
  VERSION_REGEX,
  buildApkDownloadFilename,
  isSafeHttpsUrl,
  normalizeVersion,
} from './apkHelpers';

export const MAX_VERSION_HISTORY_ENTRIES = 40;

export interface TimelineVersionItem extends AppVersionEntry {
  isCurrent: boolean;
}

/**
 * Parses raw release notes text into clean bullet strings.
 */
export function parseReleaseNoteLines(releaseNotes: string): string[] {
  if (!releaseNotes || typeof releaseNotes !== 'string') return [];
  return releaseNotes
    .split(/\r?\n/)
    .map((line) => line.replace(/^[•\-*]\s*/, '').trim())
    .filter(Boolean);
}

/**
 * Generates a Firestore-safe deterministic version entry document ID.
 */
export function buildVersionEntryId(version: string, uniqueSeed?: string): string {
  const verSlug = normalizeVersion(version)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const seed = (uniqueSeed || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '')
    .slice(0, 12);
  const base = verSlug || 'v1-0-0';
  return seed ? `${base}-${seed}`.slice(0, 120) : base;
}

/**
 * Creates an immutable archived snapshot from an existing AppRelease before an update.
 */
export function createVersionSnapshotFromApp(
  app: AppRelease,
  archivedAt = new Date().toISOString(),
): AppVersionEntry {
  const version = normalizeVersion(app.version) || 'v1.0.0';
  const shaSeed = (app.sha256 || '').replace(/[^a-fA-F0-9]/g, '').slice(0, 8);
  const dateSeed = (app.releaseDate || '').replace(/[^0-9]/g, '').slice(0, 8);
  const id = buildVersionEntryId(version, `${dateSeed}${shaSeed}`);
  const safeExternal =
    app.externalApkUrl && isSafeHttpsUrl(app.externalApkUrl, 500)
      ? app.externalApkUrl.trim()
      : '';

  return {
    id,
    appId: app.id,
    version,
    releaseDate: DATE_REGEX.test(app.releaseDate)
      ? app.releaseDate
      : archivedAt.slice(0, 10),
    fileSizeBytes: Math.max(0, Math.round(app.fileSizeBytes || 0)),
    fileSizeLabel: (app.fileSizeLabel || '0.0 MB').trim().slice(0, 24) || '0.0 MB',
    minAndroid: (app.minAndroid || 'Android 9.0+').trim().slice(0, 32) || 'Android 9.0+',
    releaseNotes: (app.releaseNotes || '').trim().slice(0, 2500),
    apkFileName: app.apkFileName || buildApkDownloadFilename(app.name, version),
    downloadFileName: app.downloadFileName || buildApkDownloadFilename(app.name, version),
    ...(safeExternal ? { externalApkUrl: safeExternal } : {}),
    sha256: app.sha256 || '0'.repeat(64),
    hasCustomApk: Boolean(app.hasCustomApk || safeExternal),
    published: Boolean(app.published),
    archivedAt,
    createdAt: app.updatedAt || app.createdAt || archivedAt,
  };
}

/**
 * Determines whether updating an app represents a new releasable build/version
 * whose predecessor should be preserved in the version history changelog.
 */
export function shouldArchivePreviousRelease(
  previous: Pick<AppRelease, 'version' | 'apkFileName' | 'externalApkUrl' | 'sha256'>,
  next: Pick<AppRelease, 'version' | 'apkFileName' | 'externalApkUrl' | 'sha256'>,
): boolean {
  const prevVer = normalizeVersion(previous.version).toLowerCase();
  const nextVer = normalizeVersion(next.version).toLowerCase();
  if (prevVer !== nextVer) return true;
  if (previous.apkFileName !== next.apkFileName) return true;
  if ((previous.externalApkUrl || '').trim() !== (next.externalApkUrl || '').trim()) return true;
  if (previous.sha256 !== next.sha256) return true;
  return false;
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  pre: string;
}

function parseSemverParts(raw: string): ParsedSemver | null {
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)(?:\.(\d+))?(?:-(.+))?$/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: match[3] ? Number(match[3]) : 0,
    pre: match[4] || '',
  };
}

/**
 * Compares two semantic version strings descending (`> 0` means `b` is newer than `a`, standard `.sort()` comparator).
 */
export function compareSemverDesc(aVersion: string, bVersion: string): number {
  const a = parseSemverParts(aVersion);
  const b = parseSemverParts(bVersion);
  if (!a && !b) return bVersion.localeCompare(aVersion);
  if (!a) return 1;
  if (!b) return -1;
  if (b.major !== a.major) return b.major - a.major;
  if (b.minor !== a.minor) return b.minor - a.minor;
  if (b.patch !== a.patch) return b.patch - a.patch;
  // Stable releases sort ahead of pre-releases with the same core tuple
  if (!a.pre && b.pre) return -1;
  if (a.pre && !b.pre) return 1;
  return b.pre.localeCompare(a.pre);
}

/**
 * Builds the chronological version history timeline for an app, placing the
 * live current release at the top and deduplicating/sorting older archived builds.
 */
export function buildVersionTimeline(
  currentApp: AppRelease,
  olderEntries: readonly AppVersionEntry[],
  includeUnpublished = false,
): TimelineVersionItem[] {
  const currentEntry: TimelineVersionItem = {
    id: 'current',
    appId: currentApp.id,
    version: normalizeVersion(currentApp.version) || currentApp.version,
    releaseDate: currentApp.releaseDate,
    fileSizeBytes: currentApp.fileSizeBytes,
    fileSizeLabel: currentApp.fileSizeLabel,
    minAndroid: currentApp.minAndroid,
    releaseNotes: currentApp.releaseNotes,
    apkFileName: currentApp.apkFileName,
    downloadFileName: currentApp.downloadFileName,
    ...(currentApp.externalApkUrl ? { externalApkUrl: currentApp.externalApkUrl } : {}),
    sha256: currentApp.sha256,
    hasCustomApk: Boolean(currentApp.hasCustomApk || currentApp.externalApkUrl),
    published: currentApp.published,
    createdAt: currentApp.updatedAt || currentApp.createdAt,
    isCurrent: true,
  };

  const currentFingerprint = `${currentEntry.version.toLowerCase()}|${currentEntry.sha256.toLowerCase()}|${(currentEntry.externalApkUrl || '').trim()}`;
  const seen = new Map<string, TimelineVersionItem>();

  for (const raw of olderEntries) {
    if (!raw || typeof raw !== 'object') continue;
    if (!includeUnpublished && !raw.published) continue;
    const normVer = normalizeVersion(raw.version) || raw.version;
    const fp = `${normVer.toLowerCase()}|${(raw.sha256 || '').toLowerCase()}|${(raw.externalApkUrl || '').trim()}`;
    if (fp === currentFingerprint) continue;

    const existing = seen.get(raw.id);
    if (!existing || raw.createdAt > existing.createdAt) {
      seen.set(raw.id, {
        ...raw,
        appId: currentApp.id,
        version: normVer,
        isCurrent: false,
      });
    }
  }

  const archived = Array.from(seen.values()).sort((a, b) => {
    const dateCmp = b.releaseDate.localeCompare(a.releaseDate);
    if (dateCmp !== 0) return dateCmp;
    const verCmp = compareSemverDesc(a.version, b.version);
    if (verCmp !== 0) return verCmp;
    return b.createdAt.localeCompare(a.createdAt);
  });

  return [currentEntry, ...archived.slice(0, MAX_VERSION_HISTORY_ENTRIES)];
}

/**
 * Checks whether a historical or current release entry has a downloadable APK artifact.
 */
export function isVersionDownloadable(
  entry: Pick<AppVersionEntry, 'hasCustomApk' | 'externalApkUrl' | 'apkFileName'>,
  isCurrent = false,
): boolean {
  if (isCurrent) return true;
  if (entry.externalApkUrl && isSafeHttpsUrl(entry.externalApkUrl, 500)) return true;
  return Boolean(entry.hasCustomApk && entry.apkFileName);
}

/**
 * Prepends a new archived snapshot cleanly into an existing version history list,
 * preserving unique IDs and capping the stored archive length.
 */
export function appendArchivedVersion(
  existingHistory: readonly AppVersionEntry[] | undefined,
  snapshot: AppVersionEntry,
): { nextHistory: AppVersionEntry[]; pruned: AppVersionEntry[] } {
  const list = Array.isArray(existingHistory) ? [...existingHistory] : [];
  const filtered = list.filter((item) => item.id !== snapshot.id);
  const combined = [snapshot, ...filtered];
  return {
    nextHistory: combined.slice(0, MAX_VERSION_HISTORY_ENTRIES),
    pruned: combined.slice(MAX_VERSION_HISTORY_ENTRIES),
  };
}

export interface ManualVersionInput {
  version: string;
  releaseDate: string;
  releaseNotes?: string;
  minAndroid?: string;
  fileSizeLabel?: string;
  externalApkUrl?: string;
  sha256?: string;
  published?: boolean;
}

export interface ValidatedManualVersion {
  version: string;
  releaseDate: string;
  releaseNotes: string;
  minAndroid: string;
  fileSizeLabel: string;
  externalApkUrl: string;
  sha256: string;
  published: boolean;
}

/**
 * Validates admin-entered historical APK version metadata with exact Firestore/backend bounds.
 */
export function validateVersionEntryInput(
  raw: ManualVersionInput,
): { ok: true; value: ValidatedManualVersion } | { ok: false; error: string } {
  const versionRaw = typeof raw.version === 'string' ? raw.version.trim() : '';
  if (!VERSION_REGEX.test(versionRaw) || versionRaw.length > 32) {
    return {
      ok: false,
      error: 'Use a valid semantic version such as v1.0.0 or v2.1.0-beta.',
    };
  }
  const version = normalizeVersion(versionRaw);

  const releaseDate = typeof raw.releaseDate === 'string' ? raw.releaseDate.trim() : '';
  if (!DATE_REGEX.test(releaseDate)) {
    return { ok: false, error: 'Release date must use YYYY-MM-DD format.' };
  }

  const releaseNotes =
    typeof raw.releaseNotes === 'string' ? raw.releaseNotes.trim().slice(0, 2500) : '';
  if (releaseNotes.length === 0) {
    return {
      ok: false,
      error: 'Enter changelog release notes for this version (at least 1 line).',
    };
  }

  const minAndroid =
    (typeof raw.minAndroid === 'string' ? raw.minAndroid.trim().slice(0, 32) : '') ||
    'Android 9.0+';
  if (minAndroid.length < 3) {
    return { ok: false, error: 'Minimum Android version must be at least 3 characters.' };
  }

  const fileSizeLabel =
    (typeof raw.fileSizeLabel === 'string' ? raw.fileSizeLabel.trim().slice(0, 24) : '') ||
    'Archive';
  if (fileSizeLabel.length < 2) {
    return { ok: false, error: 'File size label must be at least 2 characters.' };
  }

  const externalApkUrl =
    typeof raw.externalApkUrl === 'string' ? raw.externalApkUrl.trim() : '';
  if (externalApkUrl && !isSafeHttpsUrl(externalApkUrl, 500)) {
    return { ok: false, error: 'External APK link must be a valid https:// URL.' };
  }

  const shaRaw = typeof raw.sha256 === 'string' ? raw.sha256.trim() : '';
  let sha256 = '';
  if (shaRaw) {
    if (!/^[a-fA-F0-9]{16,64}$/.test(shaRaw)) {
      return { ok: false, error: 'SHA-256 digest must be 16–64 hexadecimal characters.' };
    }
    sha256 = shaRaw.toLowerCase();
  }

  return {
    ok: true,
    value: {
      version,
      releaseDate,
      releaseNotes,
      minAndroid,
      fileSizeLabel,
      externalApkUrl,
      sha256,
      published: raw.published !== false,
    },
  };
}
