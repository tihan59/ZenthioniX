import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSampleApkBuffer, crc32 } from './apkZip';

test('crc32 matches standard IEEE 802.3 test vector', () => {
  assert.equal(crc32(Buffer.from('123456789', 'ascii')), 0xcbf43926);
});

test('buildSampleApkBuffer creates a valid PKZIP archive with manifest entries', () => {
  const buf = buildSampleApkBuffer({
    name: 'FaizoWorld',
    packageId: 'com.zenthionix.faizoworld',
    version: 'v1.4.2',
    category: 'Social & Worlds',
    releaseDate: '2026-11-28',
    minAndroid: 'Android 9.0+',
    description: 'Community worlds app.',
    releaseNotes: 'Performance updates.',
  });

  // Starts with PK local file header signature 0x04034b50
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  // Contains EOCD signature near the end
  assert.equal(buf.readUInt32LE(buf.length - 22), 0x06054b50);
  // Contains 3 files reported in EOCD
  assert.equal(buf.readUInt16LE(buf.length - 12), 3);
  assert.ok(buf.includes(Buffer.from('META-INF/MANIFEST.MF')));
  assert.ok(buf.includes(Buffer.from('AndroidManifest.xml')));
  assert.ok(buf.includes(Buffer.from('com.zenthionix.faizoworld')));
});
