import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildApkDownloadFilename,
  filterAppsLocal,
  formatFileSize,
  formatReleaseDate,
  getAppInitials,
  isSafeIconUrl,
  isValidApkFilename,
  normalizeVersion,
  slugifyAppName,
  validateAppForm,
} from './apkHelpers';
import type { AppRelease } from '../types';

test('formatFileSize formats bytes cleanly across scales', () => {
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(29_779_558), '28.4 MB');
  assert.equal(formatFileSize(150 * 1024 * 1024), '150 MB');
  assert.equal(formatFileSize(-10), '0.0 MB');
});

test('buildApkDownloadFilename strips unsafe characters and normalizes version', () => {
  assert.equal(buildApkDownloadFilename('FaizoWorld', '1.0.0'), 'FaizoWorld-v1.0.0.apk');
  assert.equal(buildApkDownloadFilename('Kronos Focus', 'v1.2.0'), 'KronosFocus-v1.2.0.apk');
  assert.equal(
    buildApkDownloadFilename('Bad/Name";\r\nApp', 'V2.4.1-beta'),
    'BadNameApp-v2.4.1-beta.apk',
  );
});

test('isValidApkFilename rejects path traversal and non-apk extensions', () => {
  assert.equal(isValidApkFilename('FaizoWorld-v1.4.2.apk'), true);
  assert.equal(isValidApkFilename('BUILD.APK'), true);
  assert.equal(isValidApkFilename('../evil.apk'), false);
  assert.equal(isValidApkFilename('folder\\evil.apk'), false);
  assert.equal(isValidApkFilename('malware.exe'), false);
  assert.equal(isValidApkFilename('.apk'), false);
});

test('isSafeIconUrl blocks unsafe schemes and permits local or https URLs', () => {
  assert.equal(isSafeIconUrl(''), true);
  assert.equal(isSafeIconUrl('/src/assets/images/icon_faizoworld_123.jpg'), true);
  assert.equal(isSafeIconUrl('/api/icons/custom-icon.png'), true);
  assert.equal(isSafeIconUrl('https://cdn.example.com/icon.png'), true);
  assert.equal(isSafeIconUrl('http://insecure.example/icon.png'), false);
  assert.equal(isSafeIconUrl('javascript:alert(1)'), false);
  assert.equal(isSafeIconUrl('/api/icons/../../etc/passwd'), false);
});

test('slugifyAppName and normalizeVersion handle edge cases', () => {
  assert.equal(slugifyAppName('  NovaBeats Studio 3! '), 'novabeats-studio-3');
  assert.equal(slugifyAppName('***'), 'zenthionix-app');
  assert.equal(normalizeVersion('1.4.2'), 'v1.4.2');
  assert.equal(normalizeVersion('V2.0.0'), 'v2.0.0');
});

test('validateAppForm catches missing required fields and supports external https APK URLs', () => {
  const bad = validateAppForm({
    name: '',
    version: 'not-a-version',
    category: 'Unknown',
    description: 'hi',
    releaseDate: '12/07/2026',
    requireApk: true,
    apkFilename: 'archive.zip',
    externalApkUrl: 'http://insecure.example/app.apk',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.name);
  assert.ok(bad.errors.version);
  assert.ok(bad.errors.category);
  assert.ok(bad.errors.description);
  assert.ok(bad.errors.releaseDate);
  assert.ok(bad.errors.apk);
  assert.ok(bad.errors.externalApkUrl);

  const goodWithExternal = validateAppForm({
    name: 'FaizoWorld',
    version: 'v1.5.0',
    category: 'Social & Worlds',
    description: 'Official release with offline world caching.',
    releaseDate: '2026-12-07',
    packageId: 'com.zenthionix.faizoworld',
    requireApk: true,
    apkFilename: null,
    externalApkUrl: 'https://github.com/zenthionix/releases/download/v1.5.0/FaizoWorld.apk',
  });
  assert.equal(goodWithExternal.valid, true);
  assert.deepEqual(goodWithExternal.errors, {});
});

test('filterAppsLocal filters by category and keyword without mutating input', () => {
  const base = {
    version: 'v1.0.0',
    fileSizeLabel: '10.0 MB',
    releaseDate: '2026-11-01',
    minAndroid: 'Android 9.0+',
    releaseNotes: '',
    iconUrl: '',
    accentColor: 'cyan' as const,
    apkFileName: 'app.apk',
    downloadFileName: 'app.apk',
    sha256: 'a'.repeat(64),
    downloads: 100,
    featured: false,
    published: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  };
  const sampleApps: AppRelease[] = [
    {
      ...base,
      id: 'app-vault',
      slug: 'app-vault',
      name: 'Vault Tool',
      packageId: 'com.zenthionix.vault',
      category: 'Utilities & Security',
      fileSizeBytes: 15_000_000,
      description: 'Offline password vault and authenticator.',
    },
    {
      ...base,
      id: 'app-game',
      slug: 'app-game',
      name: 'Runner',
      packageId: 'com.zenthionix.runner',
      category: 'Games',
      fileSizeBytes: 36_000_000,
      description: 'Fast arcade runner game.',
    },
    {
      ...base,
      id: 'app-notes',
      slug: 'app-notes',
      name: 'Notes',
      packageId: 'com.zenthionix.notes',
      category: 'Developer Tools',
      fileSizeBytes: 8_000_000,
      description: 'Lightweight markdown scratchpad.',
    },
  ];

  const originalFirst = sampleApps[0].id;
  const games = filterAppsLocal(sampleApps, '', 'Games');
  assert.equal(games.length, 1);
  assert.equal(games[0].id, 'app-game');

  const queryHit = filterAppsLocal(sampleApps, 'password vault', 'All');
  assert.equal(queryHit.length, 1);
  assert.equal(queryHit[0].id, 'app-vault');

  const sortedSmallest = filterAppsLocal(sampleApps, '', 'All', 'size');
  assert.equal(sortedSmallest[0].id, 'app-notes');
  assert.equal(sampleApps[0].id, originalFirst);
});

test('formatReleaseDate and getAppInitials produce crisp labels', () => {
  assert.equal(formatReleaseDate('2026-11-28'), 'Nov 28, 2026');
  assert.equal(getAppInitials('FaizoWorld'), 'FA');
  assert.equal(getAppInitials('Kronos Focus'), 'KF');
});
