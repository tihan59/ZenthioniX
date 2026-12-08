import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAppEmbeddingText, cosineSimilarity, rankBySimilarity } from './similarity';

test('cosineSimilarity computes exact values for orthogonal, identical, and opposite vectors', () => {
  assert.equal(Math.round(cosineSimilarity([1, 0, 0], [1, 0, 0]) * 1000) / 1000, 1);
  assert.equal(Math.round(cosineSimilarity([1, 0, 0], [0, 1, 0]) * 1000) / 1000, 0);
  assert.equal(Math.round(cosineSimilarity([2, 0], [-4, 0]) * 1000) / 1000, -1);
  assert.equal(cosineSimilarity([], []), 0);
  assert.equal(cosineSimilarity([0, 0, 0], [1, 2, 3]), 0);
  assert.equal(cosineSimilarity([1, 2], [1, 2, 3]), 0);
});

test('rankBySimilarity orders candidates descending and respects limit & minScore', () => {
  const ranked = rankBySimilarity(
    [1, 0, 0],
    [
      { item: 'low', vector: [0.1, 0.99, 0] },
      { item: 'best', vector: [0.98, 0.1, 0] },
      { item: 'mid', vector: [0.6, 0.8, 0] },
      { item: 'neg', vector: [-0.8, 0.2, 0] },
    ],
    { limit: 2, minScore: 0.2 },
  );

  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].item, 'best');
  assert.equal(ranked[1].item, 'mid');
  assert.ok(ranked[0].score > ranked[1].score);
});

test('buildAppEmbeddingText includes key semantic fields cleanly', () => {
  const text = buildAppEmbeddingText({
    name: 'VaultPulse',
    category: 'Utilities & Security',
    version: 'v2.1.0',
    description: 'Offline password manager',
    releaseNotes: 'Added StrongBox biometric unlock',
    packageId: 'com.zenthionix.vaultpulse',
    minAndroid: 'Android 10.0+',
  });
  assert.ok(text.includes('VaultPulse'));
  assert.ok(text.includes('Utilities & Security'));
  assert.ok(text.includes('Offline password manager'));
  assert.ok(text.includes('StrongBox'));
});
