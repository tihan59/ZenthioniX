import test from 'node:test';
import assert from 'node:assert/strict';
import type { AppRelease } from '../types.ts';
import {
  analyzePasswordStrength,
  inspectUrlSafety,
  matchSha256AgainstCatalog,
} from './securityToolsHelpers.ts';

test('analyzePasswordStrength distinguishes weak and strong passwords', () => {
  const weak = analyzePasswordStrength('123456');
  assert.equal(weak.tier, 'weak');
  assert.equal(weak.checks.noCommonPattern, false);

  const strong = analyzePasswordStrength('G7#kL9$mP2@xQ5!z');
  assert.equal(strong.tier, 'excellent');
  assert.equal(strong.checks.minLength12, true);
  assert.equal(strong.checks.hasSymbol, true);
  assert.ok(strong.entropyBits >= 80);
});

test('inspectUrlSafety catches javascript URIs, @ userinfo, and punycode', () => {
  const xss = inspectUrlSafety('javascript:alert(1)');
  assert.equal(xss.riskLevel, 'danger');

  const userinfo = inspectUrlSafety('https://paypal.com@evil-login.example/auth');
  assert.equal(userinfo.riskLevel, 'danger');

  const puny = inspectUrlSafety('https://xn--pypal-4ve.com/login');
  assert.equal(puny.riskLevel, 'danger');

  const clean = inspectUrlSafety('https://zenthionix.onrender.com/');
  assert.equal(clean.riskLevel, 'safe');
});

test('matchSha256AgainstCatalog finds matching published app checksum', () => {
  const sampleApps: AppRelease[] = [
    {
      id: 'zx-vault-test',
      name: 'ZenthioniX Vault',
      slug: 'zenthionix-vault',
      packageId: 'com.zenthionix.vault',
      version: '2.1.0',
      fileSizeBytes: 12_000_000,
      fileSizeLabel: '11.4 MB',
      category: 'Utilities & Security',
      releaseDate: '2026-10-01',
      minAndroid: 'Android 10+',
      description: 'Encrypted password vault.',
      releaseNotes: 'Initial hardened release.',
      iconUrl: '/icon.svg',
      accentColor: 'cyan',
      apkFileName: 'zenthionix-vault.apk',
      downloadFileName: 'zenthionix-vault.apk',
      sha256: 'a'.repeat(64),
      downloads: 42,
      featured: true,
      published: true,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-10-01T00:00:00Z',
    },
  ];
  const matched = matchSha256AgainstCatalog(sampleApps[0].sha256.toUpperCase(), sampleApps);
  assert.ok(matched);
  assert.equal(matched.app.id, sampleApps[0].id);
  assert.equal(matched.isArchivedVersion, false);
  assert.equal(matchSha256AgainstCatalog('b'.repeat(64), sampleApps), null);
});
