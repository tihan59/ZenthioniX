export const DEFAULT_SITE_URL = 'https://zenthionix.onrender.com';

const VERIFICATION_TOKEN_RE = /^[A-Za-z0-9_-]{8,128}$/;
const META_CONTENT_RE = /content\s*=\s*["']([A-Za-z0-9_-]{8,128})["']/i;

/**
 * Normalizes APP_URL into a canonical origin (no trailing slash).
 * Rejects non-HTTP(S) schemes or malformed values and falls back safely.
 */
export function normalizeSiteUrl(rawUrl?: string | null, fallback = DEFAULT_SITE_URL): string {
  const candidate = (rawUrl ?? '').trim();
  if (!candidate) return fallback.replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallback.replace(/\/+$/, '');
    }
    return parsed.origin.replace(/\/+$/, '');
  } catch {
    return fallback.replace(/\/+$/, '');
  }
}

/**
 * Accepts either a raw Google Search Console verification token or a full
 * `<meta name="google-site-verification" content="..." />` snippet pasted into an env var.
 * Returns null if the token is empty or contains unsafe characters.
 */
export function sanitizeGoogleVerificationToken(raw?: string | null): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;

  if (VERIFICATION_TOKEN_RE.test(trimmed)) {
    return trimmed;
  }

  const metaMatch = trimmed.match(META_CONTENT_RE);
  if (metaMatch && VERIFICATION_TOKEN_RE.test(metaMatch[1])) {
    return metaMatch[1];
  }

  return null;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildRobotsTxt(siteUrl: string): string {
  const origin = normalizeSiteUrl(siteUrl);
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /api/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

export interface SitemapEntry {
  path: string;
  changefreq?: 'daily' | 'weekly' | 'monthly';
  priority?: string;
  lastmod?: string;
}

export function buildSitemapXml(siteUrl: string, entries?: SitemapEntry[], lastmodDate?: string): string {
  const origin = normalizeSiteUrl(siteUrl);
  const fallbackDate = lastmodDate || new Date().toISOString().slice(0, 10);
  const safeEntries: SitemapEntry[] =
    entries && entries.length > 0
      ? entries
      : [{ path: '/', changefreq: 'weekly', priority: '1.0', lastmod: fallbackDate }];

  const urls = safeEntries
    .map((entry) => {
      const normalizedPath = entry.path.startsWith('/') ? entry.path : `/${entry.path}`;
      const loc = escapeXml(`${origin}${normalizedPath}`);
      const lastmod = escapeXml((entry.lastmod || fallbackDate).slice(0, 10));
      const changefreq = entry.changefreq || 'weekly';
      const priority = entry.priority || '0.8';
      return [
        '  <url>',
        `    <loc>${loc}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>${changefreq}</changefreq>`,
        `    <priority>${priority}</priority>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    '</urlset>',
    '',
  ].join('\n');
}

/**
 * Updates canonical/og:url tags when a custom APP_URL is configured and
 * injects Google Search Console verification tag when GOOGLE_SITE_VERIFICATION is set.
 */
export function injectSeoMetaIntoHtml(
  html: string,
  options: { siteUrl?: string | null; googleVerification?: string | null }
): string {
  const origin = normalizeSiteUrl(options.siteUrl);
  let output = html;

  if (origin !== DEFAULT_SITE_URL) {
    output = output.split(DEFAULT_SITE_URL).join(origin);
  }

  const token = sanitizeGoogleVerificationToken(options.googleVerification);
  if (token && !output.includes('name="google-site-verification"')) {
    const tag = `    <meta name="google-site-verification" content="${token}" />\n  </head>`;
    output = output.replace('  </head>', tag);
  }

  return output;
}
