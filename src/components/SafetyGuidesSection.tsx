import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckSquare,
  Copy,
  RotateCcw,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import type { AccentColor, GuideLanguage, SafetyGuide, SafetyGuideCategory } from '../types';
import {
  ALLOWED_GUIDE_CATEGORIES,
  filterSafetyGuides,
  resolveGuideLanguage,
} from '../utils/guideHelpers';

interface SafetyGuidesSectionProps {
  guides: SafetyGuide[];
  initialGuideId?: string | null;
  preferredLanguage?: GuideLanguage;
  onRequestHelp: () => void;
  onNotify: (msg: string) => void;
}

const ACCENT_LABEL_CLASS: Record<AccentColor, string> = {
  cyan: 'text-cyan-700 dark:text-cyan-300',
  violet: 'text-violet-700 dark:text-violet-300',
  orange: 'text-orange-700 dark:text-orange-300',
};

const CATEGORY_LABELS: Record<GuideLanguage, Record<SafetyGuideCategory, string>> = {
  bn: {
    'Mobile Security': 'মোবাইল নিরাপত্তা',
    'APK Safety': 'APK নিরাপত্তা',
    'Scam Defense': 'প্রতারণা প্রতিরোধ',
    'Account Defense': 'অ্যাকাউন্ট সুরক্ষা',
  },
  en: {
    'Mobile Security': 'Mobile Security',
    'APK Safety': 'APK Safety',
    'Scam Defense': 'Scam Defense',
    'Account Defense': 'Account Defense',
  },
};

const UI_COPY = {
  bn: {
    eyebrow: 'ফ্রি নিরাপত্তা নির্দেশিকা',
    heading: 'সাইবার নিরাপত্তা ও টেক গাইড',
    subtitle:
      'অ্যান্ড্রয়েড ফোন সুরক্ষিত রাখা, APK ফাইল যাচাই করা, মোবাইল ব্যাংকিং প্রতারণা চেনা এবং জরুরি অ্যাকাউন্ট রক্ষার সহজ ধাপে ধাপে চেকলিস্ট।',
    allLabel: (count: number) => `সব গাইড (${count})`,
    stepsLabel: (count: number) => `${count} ধাপ`,
    readChecklist: 'বিস্তারিত পড়ুন',
    share: 'শেয়ার',
    copied: 'কপি হয়েছে',
    copyShareLink: 'শেয়ার লিংক কপি',
    linkCopied: 'লিংক কপি হয়েছে',
    copyChecklist: 'চেকলিস্ট কপি',
    checklistCopied: 'চেকলিস্ট কপি হয়েছে',
    checklistHeading: 'ধাপে ধাপে করণীয়',
    progressLabel: (done: number, total: number) => `${done}/${total} সম্পন্ন`,
    resetChecklist: 'রিসেট',
    practicalTip: 'গুরুত্বপূর্ণ টিপস',
    needHelp: 'সরাসরি সাহায্য দরকার? সার্ভিস নিন',
    close: 'বন্ধ করুন',
    updatedPrefix: 'আপডেট',
    emptyPublished: 'এই ভাষায় এখনো কোনো গাইড প্রকাশ করা হয়নি',
    emptyCategory: (catName: string) => `"${catName}" বিষয়ে কোনো গাইড পাওয়া যায়নি`,
    emptyHint: 'সব চেকলিস্ট দেখতে "সব গাইড" বা পাশ থেকে অন্য ভাষা নির্বাচন করুন।',
    showAll: 'সব গাইড দেখুন',
    switchLangHint: 'অন্য ভাষা দেখতে চাইলে:',
    switchOtherBtn: 'English Guides দেখুন',
    copiedToast: (title: string) => `"${title}"-এর শেয়ার লিংক কপি হয়েছে।`,
  },
  en: {
    eyebrow: 'Free Knowledge Base',
    heading: 'Cyber Safety & Tech Guides',
    subtitle:
      'Practical, step-by-step checklists to protect your Android phone, verify APK files, spot mobile banking scams, and secure your daily accounts.',
    allLabel: (count: number) => `All Guides (${count})`,
    stepsLabel: (count: number) => `${count} ${count === 1 ? 'step' : 'steps'}`,
    readChecklist: 'Read checklist',
    share: 'Share',
    copied: 'Copied',
    copyShareLink: 'Copy Share Link',
    linkCopied: 'Link Copied',
    copyChecklist: 'Copy Checklist',
    checklistCopied: 'Checklist Copied',
    checklistHeading: 'Step-by-Step Checklist',
    progressLabel: (done: number, total: number) => `${done}/${total} completed`,
    resetChecklist: 'Reset',
    practicalTip: 'Practical Tip',
    needHelp: 'Need direct help? Request Service',
    close: 'Close',
    updatedPrefix: 'Updated',
    emptyPublished: 'No safety guides published in English yet',
    emptyCategory: (catName: string) => `No guides in "${catName}"`,
    emptyHint: 'Try switching back to All Guides or switch language above.',
    showAll: 'Show all guides',
    switchLangHint: 'Switch language:',
    switchOtherBtn: 'বাংলা গাইড দেখুন',
    copiedToast: (title: string) => `Share link copied for "${title}".`,
  },
} as const;

const GUIDE_PROGRESS_STORAGE_KEY = 'zenthionix-guide-checklist-v1';

function readGuideProgressMap(): Record<string, number[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(GUIDE_PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number[]> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (Array.isArray(val)) {
        out[key] = val.filter((n): n is number => typeof n === 'number' && n >= 0 && n < 20);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function SafetyGuidesSection({
  guides,
  initialGuideId = null,
  preferredLanguage,
  onRequestHelp,
  onNotify,
}: SafetyGuidesSectionProps) {
  const [language, setLanguage] = useState<GuideLanguage>(() => {
    if (preferredLanguage) return preferredLanguage;
    if (initialGuideId) {
      const target = guides.find((g) => g.id === initialGuideId && g.published);
      if (target) {
        return resolveGuideLanguage(target.language, `${target.title} ${target.summary}`);
      }
    }
    const hasBn = guides.some(
      (g) => g.published && resolveGuideLanguage(g.language, `${g.title} ${g.summary}`) === 'bn',
    );
    return hasBn ? 'bn' : 'en';
  });
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeGuide, setActiveGuide] = useState<SafetyGuide | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedChecklistId, setCopiedChecklistId] = useState<string | null>(null);
  const [progressByGuide, setProgressByGuide] = useState<Record<string, number[]>>(() =>
    readGuideProgressMap(),
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(GUIDE_PROGRESS_STORAGE_KEY, JSON.stringify(progressByGuide));
    } catch {
      // ignore storage errors
    }
  }, [progressByGuide]);

  const toggleGuideStep = (guideId: string, stepIndex: number) => {
    setProgressByGuide((prev) => {
      const current = prev[guideId] ?? [];
      const next = current.includes(stepIndex)
        ? current.filter((i) => i !== stepIndex)
        : [...current, stepIndex];
      return { ...prev, [guideId]: next };
    });
  };

  const resetGuideProgress = (guideId: string) => {
    setProgressByGuide((prev) => {
      const copy = { ...prev };
      delete copy[guideId];
      return copy;
    });
  };

  useEffect(() => {
    if (!preferredLanguage) return;
    setLanguage(preferredLanguage);
    setSelectedCategory('All');
  }, [preferredLanguage]);

  const publishedGuides = useMemo(
    () => filterSafetyGuides(guides, 'All', false, 'all'),
    [guides],
  );

  const guidesInLanguage = useMemo(
    () => filterSafetyGuides(guides, 'All', false, language),
    [guides, language],
  );

  const visibleGuides = useMemo(
    () => filterSafetyGuides(guides, selectedCategory, false, language),
    [guides, selectedCategory, language],
  );

  // Open a guide automatically when navigated via ?guide=<id>, matching its language
  useEffect(() => {
    if (!initialGuideId || publishedGuides.length === 0) return;
    const match = publishedGuides.find((g) => g.id === initialGuideId);
    if (match) {
      setLanguage(resolveGuideLanguage(match.language, `${match.title} ${match.summary}`));
      setActiveGuide(match);
    }
  }, [initialGuideId, publishedGuides]);

  // Keep active modal synced if guide list updates while open
  useEffect(() => {
    if (!activeGuide) return;
    const latest = publishedGuides.find((g) => g.id === activeGuide.id);
    if (!latest) {
      setActiveGuide(null);
    } else if (latest !== activeGuide) {
      setActiveGuide(latest);
    }
  }, [publishedGuides, activeGuide]);

  // Close modal on Escape
  useEffect(() => {
    if (!activeGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveGuide(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeGuide]);

  const handleLanguageChange = (nextLang: GuideLanguage) => {
    setLanguage(nextLang);
    setSelectedCategory('All');
  };

  const t = UI_COPY[language];
  const catMap = CATEGORY_LABELS[language];

  const handleCopyShareLink = async (guide: SafetyGuide) => {
    const shareUrl = `${window.location.origin}/?guide=${encodeURIComponent(guide.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(guide.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === guide.id ? null : prev)), 2500);
      onNotify(t.copiedToast(guide.title));
    } catch {
      onNotify(`Share URL: ${shareUrl}`);
    }
  };

  const handleCopyChecklist = async (guide: SafetyGuide) => {
    const formatted = [
      guide.title,
      '',
      ...guide.steps.map((s, idx) => `[ ] ${idx + 1}. ${s}`),
      ...(guide.proTip ? ['', `Tip: ${guide.proTip}`] : []),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedChecklistId(guide.id);
      window.setTimeout(
        () => setCopiedChecklistId((prev) => (prev === guide.id ? null : prev)),
        2500,
      );
      onNotify(modalCopy.checklistCopied);
    } catch {
      onNotify(modalCopy.checklistCopied);
    }
  };

  const handleNeedHelp = () => {
    setActiveGuide(null);
    onRequestHelp();
  };

  const modalLang: GuideLanguage = activeGuide
    ? resolveGuideLanguage(activeGuide.language, `${activeGuide.title} ${activeGuide.summary}`)
    : language;
  const modalCopy = UI_COPY[modalLang];
  const modalCatMap = CATEGORY_LABELS[modalLang];

  return (
    <section
      id="guides"
      aria-labelledby="guides-heading"
      className="scroll-mt-16 border-t border-slate-200 bg-[#f8fafc] transition-colors duration-200 dark:border-slate-400/12 dark:bg-[#070913]"
    >
      <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8 sm:py-20">
        {/* Section Header + Language Switcher + Topic Filter Bar */}
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-cyan-700 dark:font-medium dark:text-cyan-300/90">
                {t.eyebrow}
              </p>
              <h2
                id="guides-heading"
                className="mt-2 font-display text-2xl font-bold leading-snug tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50"
              >
                {t.heading}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                {t.subtitle}
              </p>
            </div>

            <div
              role="group"
              aria-label="Select guide language"
              className="inline-flex shrink-0 self-start rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-400/14 dark:bg-[#0d1225]"
            >
              <button
                type="button"
                onClick={() => handleLanguageChange('bn')}
                aria-pressed={language === 'bn'}
                className={`min-h-[34px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  language === 'bn'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange('en')}
                aria-pressed={language === 'en'}
                className={`min-h-[34px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  language === 'en'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                English
              </button>
            </div>
          </div>

          <div
            role="group"
            aria-label="Filter safety guides by topic"
            className="inline-flex max-w-full flex-wrap items-center gap-1 self-start rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-400/14 dark:bg-[#0d1225]"
          >
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              aria-pressed={selectedCategory === 'All'}
              className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'All'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {t.allLabel(guidesInLanguage.length)}
            </button>
            {ALLOWED_GUIDE_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  aria-pressed={active}
                  className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {catMap[cat]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Guides Grid */}
        {visibleGuides.length === 0 ? (
          <div
            data-testid="safety-guides-grid"
            className="mt-9 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
          >
            <BookOpen
              className="mx-auto h-6 w-6 text-cyan-600 dark:text-cyan-300"
              aria-hidden="true"
            />
            <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {guidesInLanguage.length === 0
                ? t.emptyPublished
                : t.emptyCategory(
                    selectedCategory in catMap
                      ? catMap[selectedCategory as SafetyGuideCategory]
                      : selectedCategory,
                  )}
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
              {t.emptyHint}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {selectedCategory !== 'All' && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory('All')}
                  className="inline-flex min-h-[40px] items-center rounded-lg border border-cyan-600/35 bg-cyan-50 px-4 py-2 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 cursor-pointer dark:border-cyan-400/40 dark:bg-cyan-400/12 dark:text-cyan-200 dark:hover:bg-cyan-400/20"
                >
                  {t.showAll}
                </button>
              )}
              {guidesInLanguage.length === 0 && publishedGuides.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleLanguageChange(language === 'bn' ? 'en' : 'bn')}
                  className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer dark:border-slate-400/25 dark:bg-[#131932] dark:text-slate-200"
                >
                  {t.switchOtherBtn}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            data-testid="safety-guides-grid"
            className="mt-9 grid grid-cols-1 gap-5 md:grid-cols-2"
          >
            {visibleGuides.map((guide, index) => (
              <article
                key={guide.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-xs transition-colors hover:border-slate-300 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none dark:hover:border-slate-300/28"
              >
                <div>
                  {/* Clean unboxed typographic metadata */}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className={`font-semibold ${ACCENT_LABEL_CLASS[guide.accentColor]}`}>
                      {catMap[guide.category]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{guide.readTime}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {t.stepsLabel(guide.steps.length)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{guide.updatedDate}</span>
                  </div>

                  <h3 className="mt-3 font-display text-lg font-semibold leading-normal tracking-tight text-slate-900 dark:text-slate-50">
                    {String(index + 1).padStart(2, '0')}. {guide.title}
                  </h3>

                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {guide.summary}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-400/10">
                  <button
                    type="button"
                    onClick={() => setActiveGuide(guide)}
                    aria-label={`Read guide: ${guide.title}`}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-500/50 hover:bg-cyan-50/60 hover:text-cyan-800 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-400/18 dark:bg-[#111730] dark:text-slate-100 dark:hover:border-cyan-400/45 dark:hover:text-cyan-200"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                    <span>{t.readChecklist}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink(guide)}
                    aria-label={`Copy share link for ${guide.title}`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
                  >
                    {copiedId === guide.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        <span>{t.copied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.share}</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Step-by-Step Guide Reader Modal */}
      {activeGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/68 p-4 md:backdrop-blur-[2px] dark:bg-[#04060d]/86"
          role="dialog"
          aria-modal="true"
          aria-labelledby="guide-reader-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveGuide(null);
          }}
        >
          <div className="relative flex max-h-[calc(100vh-2rem)] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-400/20 dark:bg-[#0d1225]">
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-6 pt-6 pb-4 sm:px-8 sm:pt-7 dark:border-slate-400/12">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className={`font-semibold ${ACCENT_LABEL_CLASS[activeGuide.accentColor]}`}>
                    {modalCatMap[activeGuide.category]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeGuide.readTime}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {modalCopy.updatedPrefix} {activeGuide.updatedDate}
                  </span>
                </div>
                <h3
                  id="guide-reader-title"
                  className="mt-2 font-display text-xl font-bold leading-normal text-slate-900 sm:text-2xl dark:text-slate-50"
                >
                  {activeGuide.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveGuide(null)}
                aria-label="Close safety guide reader"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-400/16 dark:bg-transparent dark:text-slate-400 dark:hover:border-slate-300/35 dark:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5 sm:px-8">
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {activeGuide.summary}
              </p>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold tracking-wide text-slate-800 dark:text-slate-200">
                    {modalCopy.checklistHeading}
                  </h4>
                  {(() => {
                    const checkedList = progressByGuide[activeGuide.id] ?? [];
                    const completedCount = activeGuide.steps.filter((_, i) =>
                      checkedList.includes(i),
                    ).length;
                    return (
                      <div className="flex items-center gap-2.5 text-xs">
                        <span
                          data-testid="guide-checklist-progress"
                          className="font-mono font-semibold tabular-nums text-cyan-700 dark:text-cyan-300"
                        >
                          {modalCopy.progressLabel(completedCount, activeGuide.steps.length)}
                        </span>
                        {completedCount > 0 && (
                          <button
                            type="button"
                            onClick={() => resetGuideProgress(activeGuide.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 cursor-pointer dark:text-slate-400 dark:hover:text-white"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>{modalCopy.resetChecklist}</span>
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
                {(() => {
                  const checkedList = progressByGuide[activeGuide.id] ?? [];
                  const completedCount = activeGuide.steps.filter((_, i) =>
                    checkedList.includes(i),
                  ).length;
                  const pct =
                    activeGuide.steps.length > 0
                      ? Math.round((completedCount / activeGuide.steps.length) * 100)
                      : 0;
                  return (
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#151c36]">
                      <div
                        className={`h-full rounded-full bg-cyan-600 transition-all duration-200 dark:bg-cyan-400 ${
                          pct === 0
                            ? 'w-0'
                            : pct <= 25
                              ? 'w-1/4'
                              : pct <= 50
                                ? 'w-1/2'
                                : pct <= 75
                                  ? 'w-3/4'
                                  : 'w-full'
                        }`}
                      />
                    </div>
                  );
                })()}
                <ol className="mt-3 space-y-2.5">
                  {activeGuide.steps.map((step, idx) => {
                    const isChecked = (progressByGuide[activeGuide.id] ?? []).includes(idx);
                    return (
                      <li key={`${activeGuide.id}-step-${idx}`}>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={isChecked}
                          data-testid={`guide-step-${idx}`}
                          onClick={() => toggleGuideStep(activeGuide.id, idx)}
                          className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                            isChecked
                              ? 'border-emerald-500/45 bg-emerald-50/70 dark:border-emerald-400/35 dark:bg-emerald-500/10'
                              : 'border-slate-200 bg-slate-50/75 hover:border-cyan-500/40 dark:border-slate-400/12 dark:bg-[#090d1c] dark:hover:border-cyan-400/30'
                          }`}
                        >
                          <span className="mt-0.5 shrink-0 text-cyan-600 dark:text-cyan-300">
                            {isChecked ? (
                              <CheckSquare
                                className="h-5 w-5 text-emerald-600 dark:text-emerald-300"
                                aria-hidden="true"
                              />
                            ) : (
                              <Square className="h-5 w-5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                            )}
                          </span>
                          <span className="font-mono text-xs font-semibold tabular-nums text-cyan-700 mt-0.5 shrink-0 dark:text-cyan-300">
                            {idx + 1}.
                          </span>
                          <span
                            className={`text-sm leading-relaxed ${
                              isChecked
                                ? 'text-slate-500 line-through dark:text-slate-400'
                                : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {step}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>

              {activeGuide.proTip && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-400/14 dark:bg-[#0b1022]">
                  <p className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <ShieldAlert
                      className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-300"
                      aria-hidden="true"
                    />
                    <span>{modalCopy.practicalTip}</span>
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {activeGuide.proTip}
                  </p>
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-col-reverse gap-3 border-t border-slate-200 bg-white px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8 dark:border-slate-400/12 dark:bg-[#0d1225]">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  data-testid="guide-copy-checklist"
                  onClick={() => void handleCopyChecklist(activeGuide)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 whitespace-nowrap cursor-pointer dark:border-slate-400/18 dark:bg-[#111730] dark:text-slate-200 dark:hover:text-white"
                >
                  {copiedChecklistId === activeGuide.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>{modalCopy.checklistCopied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{modalCopy.copyChecklist}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyShareLink(activeGuide)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 whitespace-nowrap cursor-pointer dark:border-slate-400/18 dark:bg-[#111730] dark:text-slate-200 dark:hover:text-white"
                >
                  {copiedId === activeGuide.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>{modalCopy.linkCopied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{modalCopy.copyShareLink}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleNeedHelp}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 whitespace-nowrap cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                >
                  <span>{modalCopy.needHelp}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActiveGuide(null)}
                className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 cursor-pointer dark:border-slate-400/18 dark:bg-transparent dark:text-slate-300 dark:hover:text-white"
              >
                {modalCopy.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
