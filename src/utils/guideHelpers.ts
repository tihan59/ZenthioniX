import {
  SAFETY_GUIDE_CATEGORIES,
  type AccentColor,
  type GuideLanguage,
  type SafetyGuide,
  type SafetyGuideCategory,
} from '../types';

export const ALLOWED_GUIDE_CATEGORIES: readonly SafetyGuideCategory[] = SAFETY_GUIDE_CATEGORIES;
export const ALLOWED_GUIDE_ACCENTS: readonly AccentColor[] = ['cyan', 'violet', 'orange'] as const;
export const ALLOWED_GUIDE_LANGUAGES: readonly GuideLanguage[] = ['bn', 'en'] as const;

export const MAX_SAFETY_GUIDES = 40;
export const MAX_GUIDE_STEPS = 12;
export const GUIDE_TITLE_MAX = 160;
export const GUIDE_READ_TIME_MAX = 32;
export const GUIDE_SUMMARY_MAX = 480;
export const GUIDE_STEP_MAX = 400;
export const GUIDE_PRO_TIP_MAX = 360;

const CATEGORY_SET = new Set<string>(ALLOWED_GUIDE_CATEGORIES);
const ACCENT_SET = new Set<string>(ALLOWED_GUIDE_ACCENTS);
const LANGUAGE_SET = new Set<string>(ALLOWED_GUIDE_LANGUAGES);
const DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const BENGALI_CHAR_RE = /[\u0980-\u09FF]/;

export interface SafetyGuideInput {
  language: GuideLanguage;
  title: string;
  category: SafetyGuideCategory;
  readTime: string;
  updatedDate: string;
  summary: string;
  steps: string[];
  proTip: string;
  accentColor: AccentColor;
  published: boolean;
}

export type GuideValidationResult =
  | { ok: true; value: SafetyGuideInput }
  | { ok: false; error: string };

export function resolveGuideLanguage(
  rawLanguage: unknown,
  fallbackText = '',
): GuideLanguage {
  if (typeof rawLanguage === 'string' && LANGUAGE_SET.has(rawLanguage.trim())) {
    return rawLanguage.trim() as GuideLanguage;
  }
  return BENGALI_CHAR_RE.test(fallbackText) ? 'bn' : 'en';
}

export function parseStepsInput(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, '').trim())
    .filter((line) => line.length > 0)
    .slice(0, MAX_GUIDE_STEPS);
}

export function formatStepsForInput(steps: readonly string[]): string {
  return steps.join('\n');
}

export function normalizeGuideSteps(rawSteps: unknown): string[] {
  if (typeof rawSteps === 'string') {
    return parseStepsInput(rawSteps);
  }
  if (!Array.isArray(rawSteps)) return [];
  const cleaned: string[] = [];
  for (const item of rawSteps) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed.length > 0) {
      cleaned.push(trimmed.slice(0, GUIDE_STEP_MAX));
    }
    if (cleaned.length >= MAX_GUIDE_STEPS) break;
  }
  return cleaned;
}

export function validateSafetyGuideInput(raw: unknown): GuideValidationResult {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';
  const language = resolveGuideLanguage(obj.language, `${title} ${summary}`);
  const rawCategory = typeof obj.category === 'string' ? obj.category.trim() : 'Mobile Security';
  const defaultReadTime = language === 'bn' ? '৪ মিনিট পড়ুন' : '4 min read';
  const readTime =
    typeof obj.readTime === 'string' && obj.readTime.trim()
      ? obj.readTime.trim()
      : defaultReadTime;
  const rawDate =
    typeof obj.updatedDate === 'string' && obj.updatedDate.trim()
      ? obj.updatedDate.trim()
      : new Date().toISOString().slice(0, 10);
  const steps = normalizeGuideSteps(obj.steps);
  const proTip = typeof obj.proTip === 'string' ? obj.proTip.trim() : '';
  const rawAccent = typeof obj.accentColor === 'string' ? obj.accentColor.trim() : 'cyan';
  const published = typeof obj.published === 'boolean' ? obj.published : true;

  if (
    typeof obj.language === 'string' &&
    obj.language.trim() !== '' &&
    !LANGUAGE_SET.has(obj.language.trim())
  ) {
    return { ok: false, error: 'Please choose a valid guide language (বাংলা or English).' };
  }
  if (title.length < 4 || title.length > GUIDE_TITLE_MAX) {
    return { ok: false, error: `Guide title must be between 4 and ${GUIDE_TITLE_MAX} characters.` };
  }
  if (!CATEGORY_SET.has(rawCategory)) {
    return { ok: false, error: 'Please choose a valid guide category.' };
  }
  if (readTime.length < 2 || readTime.length > GUIDE_READ_TIME_MAX) {
    return {
      ok: false,
      error: `Read time must be between 2 and ${GUIDE_READ_TIME_MAX} characters.`,
    };
  }
  if (!DATE_RE.test(rawDate)) {
    return { ok: false, error: 'Updated date must follow YYYY-MM-DD format.' };
  }
  if (summary.length < 12 || summary.length > GUIDE_SUMMARY_MAX) {
    return { ok: false, error: `Summary must be between 12 and ${GUIDE_SUMMARY_MAX} characters.` };
  }
  if (steps.length < 1 || steps.length > MAX_GUIDE_STEPS) {
    return { ok: false, error: `Provide between 1 and ${MAX_GUIDE_STEPS} checklist steps.` };
  }
  for (let i = 0; i < steps.length; i += 1) {
    if (steps[i].length < 4 || steps[i].length > GUIDE_STEP_MAX) {
      return {
        ok: false,
        error: `Step ${i + 1} must be between 4 and ${GUIDE_STEP_MAX} characters.`,
      };
    }
  }
  if (proTip.length > GUIDE_PRO_TIP_MAX) {
    return { ok: false, error: `Pro tip must be ${GUIDE_PRO_TIP_MAX} characters or fewer.` };
  }
  if (!ACCENT_SET.has(rawAccent)) {
    return { ok: false, error: 'Invalid accent color.' };
  }

  return {
    ok: true,
    value: {
      language,
      title,
      category: rawCategory as SafetyGuideCategory,
      readTime,
      updatedDate: rawDate,
      summary,
      steps,
      proTip,
      accentColor: rawAccent as AccentColor,
      published,
    },
  };
}

export function slugifyGuideId(
  title: string,
  existingIds: Iterable<string>,
  language?: GuideLanguage,
): string {
  const taken = new Set(existingIds);
  const resolvedLang = language ?? (BENGALI_CHAR_RE.test(title) ? 'bn' : 'en');
  const asciiPart = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  const base =
    asciiPart && resolvedLang === 'bn'
      ? `${asciiPart}-bn`
      : asciiPart || (resolvedLang === 'bn' ? 'bn-safety-guide' : 'safety-guide');

  if (!taken.has(base)) {
    return base;
  }

  let n = 2;
  while (taken.has(`${base}-${n}`)) {
    n += 1;
  }
  return `${base}-${n}`;
}

export function isValidSafetyGuideRecord(item: unknown): item is SafetyGuide {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  const hasValidLanguage =
    r.language === undefined ||
    (typeof r.language === 'string' && LANGUAGE_SET.has(r.language));

  return (
    hasValidLanguage &&
    typeof r.id === 'string' &&
    r.id.length > 0 &&
    typeof r.title === 'string' &&
    r.title.trim().length >= 4 &&
    typeof r.category === 'string' &&
    CATEGORY_SET.has(r.category) &&
    typeof r.readTime === 'string' &&
    r.readTime.trim().length >= 2 &&
    typeof r.updatedDate === 'string' &&
    DATE_RE.test(r.updatedDate) &&
    typeof r.summary === 'string' &&
    r.summary.trim().length >= 12 &&
    Array.isArray(r.steps) &&
    r.steps.length >= 1 &&
    r.steps.every((s) => typeof s === 'string' && s.trim().length >= 4) &&
    typeof r.proTip === 'string' &&
    typeof r.accentColor === 'string' &&
    ACCENT_SET.has(r.accentColor) &&
    typeof r.published === 'boolean'
  );
}

export function sanitizeSafetyGuide(raw: SafetyGuide): SafetyGuide {
  const validCat: SafetyGuideCategory = CATEGORY_SET.has(raw.category)
    ? raw.category
    : 'Mobile Security';
  const validAccent: AccentColor = ACCENT_SET.has(raw.accentColor) ? raw.accentColor : 'cyan';
  const language = resolveGuideLanguage(raw.language, `${raw.title} ${raw.summary}`);
  const cleanSteps = normalizeGuideSteps(raw.steps).filter((s) => s.length >= 4);
  return {
    id: raw.id.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120) || 'safety-guide',
    language,
    title: raw.title.trim().slice(0, GUIDE_TITLE_MAX) || 'Cyber Safety Guide',
    category: validCat,
    readTime: (raw.readTime || (language === 'bn' ? '৪ মিনিট পড়ুন' : '4 min read'))
      .trim()
      .slice(0, GUIDE_READ_TIME_MAX),
    updatedDate: DATE_RE.test(raw.updatedDate)
      ? raw.updatedDate
      : new Date().toISOString().slice(0, 10),
    summary: raw.summary.trim().slice(0, GUIDE_SUMMARY_MAX),
    steps: cleanSteps.length > 0 ? cleanSteps : ['Review your security settings regularly.'],
    proTip: (raw.proTip || '').trim().slice(0, GUIDE_PRO_TIP_MAX),
    accentColor: validAccent,
    published: Boolean(raw.published),
    sortOrder: typeof raw.sortOrder === 'number' ? raw.sortOrder : 0,
  };
}

export function filterSafetyGuides(
  guides: readonly SafetyGuide[],
  category: string = 'All',
  includeDrafts = false,
  language: GuideLanguage | 'all' = 'all',
): SafetyGuide[] {
  return guides
    .filter((g) => (includeDrafts ? true : g.published))
    .filter((g) => {
      if (language === 'all') return true;
      return resolveGuideLanguage(g.language, `${g.title} ${g.summary}`) === language;
    })
    .filter((g) => (category === 'All' ? true : g.category === category))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}
