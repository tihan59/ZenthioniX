import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppRelease, AppVersionEntry } from '../types.ts';
import {
  MAX_VERSION_HISTORY_ENTRIES,
  appendArchivedVersion,
  buildVersionEntryId,
  buildVersionTimeline,
  compareSemverDesc,
  createVersionSnapshotFromApp,
  isVersionDownloadable,
  parseReleaseNoteLines,
  shouldArchivePreviousRelease,
  validateVersionEntryInput,
} from './versionHistoryHelpers.ts';

function makeApp(overrides: Partial<AppRelease> = {}): AppRelease {
  return {
    id: 'sentinel-vpn',
    name: 'Sentinel VPN',
    slug: 'sentinel-vpn',
    packageId: 'com.zenthionix.sentinelvpn',
    version: 'v2.1.0',
    fileSizeBytes: 18_000_000,
    fileSizeLabel: '17.2 MB',
    category: 'Utilities & Security',
    releaseDate: '2026-10-01',
    minAndroid: 'Android 10.0+',
    description: 'Encrypted tunnel client with split routing.',
    releaseNotes: '• Added WireGuard kernel mode\n- Reduced battery draw by 18%',
    iconUrl: '',
    accentColor: 'cyan',
    apkFileName: 'sentinel-vpn-200.apk',
    downloadFileName: 'SentinelVPN-v2.1.0.apk',
    sha256: 'a'.repeat(64),
    downloads: 120,
    featured: true,
    published: true,
    hasCustomApk: true,
    createdAt: '2026-08-01T10:00:00.000Z',
    updatedAt: '2026-10-01T12:00:00.000Z',
    ...overrides,
  };
}

test('parseReleaseNoteLines cleans bullet prefixes and blank lines', () => {
  const lines = parseReleaseNoteLines(
    '• Faster TLS handshake\n- Fixed crash on Android 14\n\n* Updated icons\nPlain line',
  );
  assert.deepEqual(lines, [
    'Faster TLS handshake',
    'Fixed crash on Android 14',
    'Updated icons',
    'Plain line',
  ]);
  assert.deepEqual(parseReleaseNoteLines(''), []);
});

test('shouldArchivePreviousRelease triggers only on version or binary/URL/hash changes', () => {
  const base = makeApp();
  assert.equal(
    shouldArchivePreviousRelease(base, makeApp({ description: 'Updated marketing blurb' })),
    false,
  );
  assert.equal(shouldArchivePreviousRelease(base, makeApp({ version: 'v2.2.0' })), true);
  assert.equal(
    shouldArchivePreviousRelease(base, makeApp({ apkFileName: 'sentinel-vpn-201.apk' })),
    true,
  );
  assert.equal(
    shouldArchivePreviousRelease(
      base,
      makeApp({ externalApkUrl: 'https://releases.example.com/v2.1.0.apk' }),
    ),
    true,
  );
  assert.equal(shouldArchivePreviousRelease(base, makeApp({ sha256: 'b'.repeat(64) })), true);
});

test('createVersionSnapshotFromApp produces valid bounded Firestore-safe snapshot', () => {
  const app = makeApp({
    version: '1.9.4',
    externalApkUrl: 'https://cdn.example.com/sentinel-1.9.4.apk',
  });
  const snap = createVersionSnapshotFromApp(app, '2026-10-01T15:00:00.000Z');
  assert.equal(snap.appId, 'sentinel-vpn');
  assert.equal(snap.version, 'v1.9.4');
  assert.match(snap.id, /^[a-zA-Z0-9_-]+$/);
  assert.equal(snap.externalApkUrl, 'https://cdn.example.com/sentinel-1.9.4.apk');
  assert.equal(snap.published, true);
  assert.equal(snap.archivedAt, '2026-10-01T15:00:00.000Z');
});

test('compareSemverDesc orders higher versions and stable releases before betas', () => {
  const sorted = ['v1.0.0', 'v2.2.0', 'v2.10.0-beta', 'v2.10.0', 'v2.3.1'].sort(
    compareSemverDesc,
  );
  assert.deepEqual(sorted, ['v2.10.0', 'v2.10.0-beta', 'v2.3.1', 'v2.2.0', 'v1.0.0']);
});

test('buildVersionTimeline places current release first, deduplicates, and respects visibility', () => {
  const current = makeApp({ version: 'v2.1.0', releaseDate: '2026-10-01', sha256: 'c'.repeat(64) });
  const duplicateCurrent: AppVersionEntry = {
    ...createVersionSnapshotFromApp(current),
    id: 'dup-current',
  };
  const olderPublished: AppVersionEntry = {
    id: 'v2-0-0',
    appId: current.id,
    version: 'v2.0.0',
    releaseDate: '2026-09-10',
    fileSizeBytes: 17_000_000,
    fileSizeLabel: '16.2 MB',
    minAndroid: 'Android 9.0+',
    releaseNotes: '• Redesign',
    apkFileName: 'sentinel-200.apk',
    downloadFileName: 'SentinelVPN-v2.0.0.apk',
    sha256: 'd'.repeat(64),
    hasCustomApk: true,
    published: true,
    createdAt: '2026-09-10T10:00:00.000Z',
  };
  const olderDraft: AppVersionEntry = {
    ...olderPublished,
    id: 'v1-5-0',
    version: 'v1.5.0',
    releaseDate: '2026-08-05',
    sha256: 'e'.repeat(64),
    published: false,
  };

  const publicTimeline = buildVersionTimeline(
    current,
    [duplicateCurrent, olderDraft, olderPublished],
    false,
  );
  assert.equal(publicTimeline.length, 2);
  assert.equal(publicTimeline[0].isCurrent, true);
  assert.equal(publicTimeline[0].version, 'v2.1.0');
  assert.equal(publicTimeline[1].isCurrent, false);
  assert.equal(publicTimeline[1].version, 'v2.0.0');

  const adminTimeline = buildVersionTimeline(
    current,
    [duplicateCurrent, olderDraft, olderPublished],
    true,
  );
  assert.equal(adminTimeline.length, 3);
  assert.equal(adminTimeline[2].version, 'v1.5.0');
});

test('appendArchivedVersion deduplicates same ID and caps list to MAX_VERSION_HISTORY_ENTRIES', () => {
  const baseApp = makeApp();
  let history: AppVersionEntry[] = [];
  for (let i = 0; i < MAX_VERSION_HISTORY_ENTRIES + 3; i++) {
    const snap = createVersionSnapshotFromApp(
      makeApp({
        version: `v1.${i}.0`,
        sha256: `${(i % 9) + 1}`.repeat(64),
        releaseDate: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`,
      }),
    );
    snap.id = buildVersionEntryId(snap.version, String(i));
    const res = appendArchivedVersion(history, snap);
    history = res.nextHistory;
  }
  assert.equal(history.length, MAX_VERSION_HISTORY_ENTRIES);
});

test('isVersionDownloadable and validateVersionEntryInput enforce safe download & metadata rules', () => {
  assert.equal(isVersionDownloadable({ apkFileName: 'x.apk', hasCustomApk: false }, true), true);
  assert.equal(isVersionDownloadable({ apkFileName: 'x.apk', hasCustomApk: false }, false), false);
  assert.equal(
    isVersionDownloadable(
      {
        apkFileName: 'x.apk',
        hasCustomApk: false,
        externalApkUrl: 'https://github.com/org/repo/releases/download/v1.0/app.apk',
      },
      false,
    ),
    true,
  );

  const badUrl = validateVersionEntryInput({
    version: 'v1.0.0',
    releaseDate: '2026-05-01',
    releaseNotes: 'Initial release',
    externalApkUrl: 'javascript:alert(1)',
  });
  assert.equal(badUrl.ok, false);

  const ok = validateVersionEntryInput({
    version: '1.2.3',
    releaseDate: '2026-05-01',
    releaseNotes: '• Offline cache\n• Stability fixes',
    minAndroid: 'Android 9.0+',
    fileSizeLabel: '14.8 MB',
    externalApkUrl: 'https://example.com/app-v1.2.3.apk',
    sha256: 'ABCDEF1234567890',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.version, 'v1.2.3');
    assert.equal(ok.value.sha256, 'abcdef1234567890');
  }
});
