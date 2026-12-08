import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_URL,
  buildRobotsTxt,
  buildSitemapXml,
  escapeXml,
  injectSeoMetaIntoHtml,
  normalizeSiteUrl,
  sanitizeGoogleVerificationToken,
} from './seo';

test('normalizeSiteUrl strips trailing slash and rejects unsafe schemes', () => {
  assert.equal(normalizeSiteUrl('https://zenthionix.com/apps/'), 'https://zenthionix.com');
  assert.equal(normalizeSiteUrl('http://localhost:3000/'), 'http://localhost:3000');
  assert.equal(normalizeSiteUrl('javascript:alert(1)'), DEFAULT_SITE_URL);
  assert.equal(normalizeSiteUrl('not-a-url'), DEFAULT_SITE_URL);
  assert.equal(normalizeSiteUrl(''), DEFAULT_SITE_URL);
});

test('sanitizeGoogleVerificationToken accepts raw tokens and full meta tags, rejects injections', () => {
  assert.equal(sanitizeGoogleVerificationToken('abcDEF12345_-xyz'), 'abcDEF12345_-xyz');
  assert.equal(
    sanitizeGoogleVerificationToken(
      '<meta name="google-site-verification" content="Token_987654321-abc" />'
    ),
    'Token_987654321-abc'
  );
  assert.equal(sanitizeGoogleVerificationToken('"><script>alert(1)</script>'), null);
  assert.equal(sanitizeGoogleVerificationToken('short'), null);
  assert.equal(sanitizeGoogleVerificationToken(''), null);
});

test('buildRobotsTxt disallows admin and api paths and points to sitemap', () => {
  const robots = buildRobotsTxt('https://zenthionix.onrender.com/');
  assert.match(robots, /User-agent: \*/);
  assert.match(robots, /Allow: \//);
  assert.match(robots, /Disallow: \/admin/);
  assert.match(robots, /Disallow: \/api\//);
  assert.match(robots, /Sitemap: https:\/\/zenthionix\.onrender\.com\/sitemap\.xml/);
});

test('buildSitemapXml emits valid XML with escaped entries', () => {
  const xml = buildSitemapXml('https://zenthionix.onrender.com', undefined, '2026-12-08');
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<loc>https:\/\/zenthionix\.onrender\.com\/<\/loc>/);
  assert.match(xml, /<lastmod>2026-12-08<\/lastmod>/);
  assert.equal(escapeXml('a&b<c>"d"'), 'a&amp;b&lt;c&gt;&quot;d&quot;');
});

test('injectSeoMetaIntoHtml replaces canonical URL and injects verification meta safely', () => {
  const sample = [
    '<head>',
    `  <link rel="canonical" href="${DEFAULT_SITE_URL}/" />`,
    '  </head>',
  ].join('\n');

  const updated = injectSeoMetaIntoHtml(sample, {
    siteUrl: 'https://zenthionix.dev/',
    googleVerification: 'validToken_1234567890',
  });

  assert.match(updated, /href="https:\/\/zenthionix\.dev\/"/);
  assert.match(
    updated,
    /<meta name="google-site-verification" content="validToken_1234567890" \/>/
  );
  assert.ok(!updated.includes(DEFAULT_SITE_URL));
});
