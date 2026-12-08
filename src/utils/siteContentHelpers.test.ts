import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';
import {
  MAX_BIO_LINES,
  MAX_FAQ_ITEMS,
  isSafeAvatarUrl,
  sanitizeSiteContent,
} from './siteContentHelpers';

test('isSafeAvatarUrl permits local assets, branding API, and HTTPS URLs while blocking XSS/traversal', () => {
  assert.equal(isSafeAvatarUrl('/assets/founder-avatar.jpg'), true);
  assert.equal(isSafeAvatarUrl('/api/branding/avatar-123.webp'), true);
  assert.equal(isSafeAvatarUrl('https://cdn.example.com/photo.jpg'), true);
  assert.equal(isSafeAvatarUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAvatarUrl('data:image/svg+xml,<svg/>'), false);
  assert.equal(isSafeAvatarUrl('/assets/../etc/passwd'), false);
  assert.equal(isSafeAvatarUrl('/api/branding/../../secret.json'), false);
});

test('sanitizeSiteContent preserves defaults for missing sections and applies valid edits', () => {
  const out = sanitizeSiteContent({
    brand: { name: '  MyBrand  ' },
    visibility: { showFaq: false },
    about: {
      name: 'Horram Tihan',
      avatarUrl: '/api/branding/custom-1.png',
      bioLines: ['Builder', '  ', 'Founder'],
    },
  });
  assert.equal(out.brand.name, 'MyBrand');
  assert.equal(out.brand.tagline, DEFAULT_SITE_CONTENT.brand.tagline);
  assert.equal(out.visibility.showFaq, false);
  assert.equal(out.visibility.showServices, true);
  assert.equal(out.about.name, 'Horram Tihan');
  assert.equal(out.about.avatarUrl, '/api/branding/custom-1.png');
  assert.deepEqual(out.about.bioLines, ['Builder', 'Founder']);
});

test('sanitizeSiteContent rejects unsafe avatarUrl and enforces array caps', () => {
  const manyFaqs = Array.from({ length: 30 }, (_, i) => ({
    id: `q-${i}`,
    question: `Question ${i}?`,
    answer: `Answer ${i}.`,
  }));
  const manyBios = Array.from({ length: 20 }, (_, i) => `Line ${i}`);

  const out = sanitizeSiteContent({
    about: { avatarUrl: 'javascript:evil()', bioLines: manyBios },
    faq: { items: manyFaqs },
  });
  assert.equal(out.about.avatarUrl, DEFAULT_SITE_CONTENT.about.avatarUrl);
  assert.equal(out.faq.items.length, MAX_FAQ_ITEMS);
  assert.equal(out.about.bioLines.length, MAX_BIO_LINES);
});

test('sanitizeSiteContent allows empty arrays when admin intentionally clears FAQs or bio lines', () => {
  const out = sanitizeSiteContent({
    about: { avatarUrl: '', bioLines: [] },
    faq: { items: [] },
  });
  assert.equal(out.about.avatarUrl, '');
  assert.deepEqual(out.about.bioLines, []);
  assert.deepEqual(out.faq.items, []);
});
