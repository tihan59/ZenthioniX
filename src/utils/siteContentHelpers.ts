import { DEFAULT_AVATAR_URL, DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';
import type {
  AccentColor,
  FaqItem,
  InstallStepItem,
  LegalPolicySection,
  SiteAnnouncement,
  SiteContentSettings,
} from '../types';

export const MAX_FAQ_ITEMS = 20;
export const MAX_BIO_LINES = 10;
export const MAX_INSTALL_STEPS = 12;
export const MAX_LEGAL_SECTIONS = 15;

const SAFE_BRANDING_PATH_RE = /^\/api\/branding\/[a-zA-Z0-9._-]{1,120}$/;
const SAFE_LOCAL_ASSET_RE = /^\/assets\/[a-zA-Z0-9._/-]{1,160}$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

export function isSafeAvatarUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 300) return false;
  if (trimmed.includes('..') || trimmed.includes('\\')) return false;
  if (SAFE_BRANDING_PATH_RE.test(trimmed) || SAFE_LOCAL_ASSET_RE.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function cleanText(raw: unknown, fallback: string, maxLen: number, allowEmpty = false): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, maxLen);
  if (!trimmed && !allowEmpty) return fallback;
  return trimmed;
}

function cleanBool(raw: unknown, fallback: boolean): boolean {
  return typeof raw === 'boolean' ? raw : fallback;
}

function cleanId(raw: unknown, prefix: string, index: number): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (SAFE_ID_RE.test(trimmed)) return trimmed;
  }
  return `${prefix}-${index + 1}`;
}

function asObj(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

function sanitizeFaqItems(raw: unknown, fallback: FaqItem[]): FaqItem[] {
  if (!Array.isArray(raw)) return fallback.map((i) => ({ ...i }));
  const result: FaqItem[] = [];
  for (let i = 0; i < raw.length && result.length < MAX_FAQ_ITEMS; i++) {
    const item = asObj(raw[i]);
    const question = typeof item.question === 'string' ? item.question.trim().slice(0, 180) : '';
    const answer = typeof item.answer === 'string' ? item.answer.trim().slice(0, 1200) : '';
    if (!question || !answer) continue;
    result.push({
      id: cleanId(item.id, 'faq', result.length),
      question,
      answer,
    });
  }
  return result;
}

function sanitizeInstallSteps(raw: unknown, fallback: InstallStepItem[]): InstallStepItem[] {
  if (!Array.isArray(raw)) return fallback.map((i) => ({ ...i }));
  const result: InstallStepItem[] = [];
  for (let i = 0; i < raw.length && result.length < MAX_INSTALL_STEPS; i++) {
    const item = asObj(raw[i]);
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 140) : '';
    const body = typeof item.body === 'string' ? item.body.trim().slice(0, 800) : '';
    if (!title || !body) continue;
    result.push({
      id: cleanId(item.id, 'step', result.length),
      title,
      body,
    });
  }
  return result;
}

function sanitizeLegalSections(
  raw: unknown,
  fallback: LegalPolicySection[],
  prefix: string,
): LegalPolicySection[] {
  if (!Array.isArray(raw)) return fallback.map((i) => ({ ...i }));
  const result: LegalPolicySection[] = [];
  for (let i = 0; i < raw.length && result.length < MAX_LEGAL_SECTIONS; i++) {
    const item = asObj(raw[i]);
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 140) : '';
    const body = typeof item.body === 'string' ? item.body.trim().slice(0, 1600) : '';
    if (!title || !body) continue;
    result.push({
      id: cleanId(item.id, prefix, result.length),
      title,
      body,
    });
  }
  return result;
}

function sanitizeBioLines(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  const lines: string[] = [];
  for (let i = 0; i < raw.length && lines.length < MAX_BIO_LINES; i++) {
    if (typeof raw[i] !== 'string') continue;
    const text = raw[i].trim().slice(0, 120);
    if (text) lines.push(text);
  }
  return lines;
}

function isSafeAnnouncementHref(raw: unknown): string {
  if (typeof raw !== 'string') return '#security-tools';
  const trimmed = raw.trim().slice(0, 240);
  if (!trimmed) return '';
  if (trimmed.startsWith('#') && /^#[a-zA-Z0-9_-]{1,64}$/.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('..')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '#security-tools';
  }
  return '#security-tools';
}

function sanitizeAnnouncement(
  raw: unknown,
  fallback?: SiteAnnouncement,
): SiteAnnouncement {
  const base: SiteAnnouncement = fallback ?? {
    enabled: false,
    text: 'New builds and verified gear drop weekly — verify every APK SHA-256 checksum inside App Details or Security Tools.',
    ctaLabel: 'Open Tools',
    ctaHref: '#security-tools',
    accentColor: 'cyan',
  };
  const obj = asObj(raw);
  const accent: AccentColor =
    obj.accentColor === 'violet' || obj.accentColor === 'orange'
      ? obj.accentColor
      : obj.accentColor === 'cyan'
        ? 'cyan'
        : base.accentColor;
  return {
    enabled: cleanBool(obj.enabled, base.enabled),
    text: cleanText(obj.text, base.text, 180),
    ctaLabel: cleanText(obj.ctaLabel, base.ctaLabel, 32, true),
    ctaHref: obj.ctaHref !== undefined ? isSafeAnnouncementHref(obj.ctaHref) : base.ctaHref,
    accentColor: accent,
  };
}

/**
 * Deeply validates and sanitizes partial or full SiteContentSettings payloads
 * against safe length caps, boolean checks, and URL allowlists.
 */
export function sanitizeSiteContent(
  raw: unknown,
  base: SiteContentSettings = DEFAULT_SITE_CONTENT,
): SiteContentSettings {
  const root = asObj(raw);
  const brand = asObj(root.brand);
  const visibility = asObj(root.visibility);
  const hero = asObj(root.hero);
  const catalog = asObj(root.catalog);
  const servicesSection = asObj(root.servicesSection);
  const faq = asObj(root.faq);
  const about = asObj(root.about);
  const installGuide = asObj(root.installGuide);
  const legal = asObj(root.legal);

  const rawAvatar = about.avatarUrl;
  let avatarUrl = base.about.avatarUrl;
  if (rawAvatar === '') {
    avatarUrl = '';
  } else if (isSafeAvatarUrl(rawAvatar)) {
    avatarUrl = rawAvatar.trim();
  } else if (rawAvatar !== undefined && !isSafeAvatarUrl(avatarUrl)) {
    avatarUrl = DEFAULT_AVATAR_URL;
  }

  return {
    brand: {
      name: cleanText(brand.name, base.brand.name, 48),
      tagline: cleanText(brand.tagline, base.brand.tagline, 120),
      footerCopyright: cleanText(brand.footerCopyright, base.brand.footerCopyright, 120),
      pageTitleSuffix: cleanText(brand.pageTitleSuffix, base.brand.pageTitleSuffix, 90),
    },
    visibility: {
      showShowcase: cleanBool(visibility.showShowcase, base.visibility.showShowcase),
      showStatsStrip: cleanBool(visibility.showStatsStrip, base.visibility.showStatsStrip),
      showServices: cleanBool(visibility.showServices, base.visibility.showServices),
      showFaq: cleanBool(visibility.showFaq, base.visibility.showFaq),
      showAbout: cleanBool(visibility.showAbout, base.visibility.showAbout),
    },
    hero: {
      eyebrow: cleanText(hero.eyebrow, base.hero.eyebrow, 100),
      headline: cleanText(hero.headline, base.hero.headline, 120),
      subtitle: cleanText(hero.subtitle, base.hero.subtitle, 360),
      releaseNotesLabel: cleanText(hero.releaseNotesLabel, base.hero.releaseNotesLabel, 40),
      installGuideLabel: cleanText(hero.installGuideLabel, base.hero.installGuideLabel, 40),
    },
    catalog: {
      heading: cleanText(catalog.heading, base.catalog.heading, 90),
      subtitle: cleanText(catalog.subtitle, base.catalog.subtitle, 260),
      installBannerTitle: cleanText(catalog.installBannerTitle, base.catalog.installBannerTitle, 80),
      installBannerSubtitle: cleanText(
        catalog.installBannerSubtitle,
        base.catalog.installBannerSubtitle,
        140,
      ),
    },
    servicesSection: {
      eyebrow: cleanText(servicesSection.eyebrow, base.servicesSection.eyebrow, 100),
      heading: cleanText(servicesSection.heading, base.servicesSection.heading, 90),
      subtitle: cleanText(servicesSection.subtitle, base.servicesSection.subtitle, 360),
      ctaLabel: cleanText(servicesSection.ctaLabel, base.servicesSection.ctaLabel, 48),
      authNoticeTitle: cleanText(
        servicesSection.authNoticeTitle,
        base.servicesSection.authNoticeTitle,
        80,
      ),
      authNoticeBody: cleanText(
        servicesSection.authNoticeBody,
        base.servicesSection.authNoticeBody,
        240,
      ),
      customInquiryLabel: cleanText(
        servicesSection.customInquiryLabel,
        base.servicesSection.customInquiryLabel,
        48,
      ),
    },
    faq: {
      eyebrow: cleanText(faq.eyebrow, base.faq.eyebrow, 80),
      heading: cleanText(faq.heading, base.faq.heading, 90),
      subtitle: cleanText(faq.subtitle, base.faq.subtitle, 280),
      items: sanitizeFaqItems(faq.items, base.faq.items),
    },
    about: {
      heading: cleanText(about.heading, base.about.heading, 60),
      name: cleanText(about.name, base.about.name, 80),
      avatarUrl,
      bioLines: sanitizeBioLines(about.bioLines, base.about.bioLines),
    },
    installGuide: {
      badge: cleanText(installGuide.badge, base.installGuide.badge, 80),
      title: cleanText(installGuide.title, base.installGuide.title, 100),
      intro: cleanText(installGuide.intro, base.installGuide.intro, 360),
      steps: sanitizeInstallSteps(installGuide.steps, base.installGuide.steps),
    },
    legal: {
      effectiveLabel: cleanText(legal.effectiveLabel, base.legal.effectiveLabel, 100),
      privacySections: sanitizeLegalSections(
        legal.privacySections,
        base.legal.privacySections,
        'priv',
      ),
      securitySections: sanitizeLegalSections(
        legal.securitySections,
        base.legal.securitySections,
        'sec',
      ),
    },
    announcement: sanitizeAnnouncement(root.announcement, base.announcement),
  };
}
