import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, FileText, Search, ShieldCheck, X } from 'lucide-react';
import type { SiteContentSettings, SiteLanguage } from '../types';
import { DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';
import { filterFaqItems } from '../utils/faqHelpers';
import { getUiText } from '../utils/i18n';

interface FaqSectionProps {
  faqContent?: SiteContentSettings['faq'];
  language?: SiteLanguage;
  onOpenLegal: (tab: 'privacy' | 'security') => void;
  onOpenInstallGuide: () => void;
}

export function FaqSection({
  faqContent = DEFAULT_SITE_CONTENT.faq,
  language = 'en',
  onOpenLegal,
  onOpenInstallGuide,
}: FaqSectionProps) {
  const items = faqContent.items;
  const [searchQuery, setSearchQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);

  const t = getUiText(language).faq;
  const filteredItems = useMemo(
    () => filterFaqItems(items, searchQuery),
    [items, searchQuery],
  );
  const hasQuery = searchQuery.trim().length > 0;

  useEffect(() => {
    if (filteredItems.length === 0) {
      if (openId !== null) setOpenId(null);
      return;
    }
    if (openId === null || !filteredItems.some((item) => item.id === openId)) {
      setOpenId(filteredItems[0].id);
    }
  }, [filteredItems, openId]);

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="scroll-mt-20 border-t border-slate-200 bg-white transition-colors duration-200 [content-visibility:auto] [contain-intrinsic-size:auto_520px] dark:border-slate-400/12 dark:bg-[#080c1a]"
    >
      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 sm:py-20">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left column header */}
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold tracking-wide text-cyan-700 dark:font-medium dark:text-cyan-300/90">
              {faqContent.eyebrow}
            </p>
            <h2
              id="faq-heading"
              className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50"
            >
              {faqContent.heading}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {faqContent.subtitle}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500/50 hover:text-cyan-700 cursor-pointer dark:border-slate-400/18 dark:bg-[#0d1225] dark:text-slate-200 dark:hover:border-cyan-400/45 dark:hover:text-cyan-300"
              >
                <FileText className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                <span>Privacy Policy</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('security')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500/50 hover:text-cyan-700 cursor-pointer dark:border-slate-400/18 dark:bg-[#0d1225] dark:text-slate-200 dark:hover:border-cyan-400/45 dark:hover:text-cyan-300"
              >
                <ShieldCheck
                  className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300"
                  aria-hidden="true"
                />
                <span>Security &amp; Terms</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenInstallGuide}
              className="mt-4 text-xs font-medium text-cyan-700 underline-offset-4 hover:text-cyan-800 hover:underline cursor-pointer dark:text-cyan-300 dark:hover:text-cyan-200"
            >
              Open step-by-step APK install guide →
            </button>
          </div>

          {/* Right column keyword filter + accordion */}
          <div className="space-y-3 lg:col-span-8">
            {items.length > 0 && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    data-testid="faq-search-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.searchPlaceholder}
                    aria-label={t.searchLabel}
                    className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#0d1225] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
                  />
                  {hasQuery && (
                    <button
                      type="button"
                      data-testid="faq-search-clear"
                      onClick={() => setSearchQuery('')}
                      aria-label={t.clearSearch}
                      className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer dark:hover:bg-slate-400/15 dark:hover:text-slate-200"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {hasQuery && (
                  <p
                    role="status"
                    aria-live="polite"
                    className="shrink-0 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400"
                  >
                    {language === 'bn'
                      ? `${items.length} ${t.ofCount} ${filteredItems.length}টি ${t.showingCount}`
                      : `${t.showingCount} ${filteredItems.length} ${t.ofCount} ${items.length}`}
                  </p>
                )}
              </div>
            )}

            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-slate-50/70 dark:divide-slate-400/12 dark:border-slate-400/14 dark:bg-[#0d1225]">
              {items.length === 0 ? (
                <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No questions added yet.
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="px-6 py-10 text-center">
                  <p className="text-sm text-slate-600 dark:text-slate-300">{t.noMatches}</p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="mt-3 inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-cyan-700 transition-colors hover:border-cyan-500/50 hover:text-cyan-800 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-cyan-300 dark:hover:border-cyan-400/45"
                  >
                    {t.resetSearch}
                  </button>
                </div>
              ) : (
                filteredItems.map((item) => {
                  const isOpen = openId === item.id;
                  return (
                    <div key={item.id} data-testid={`faq-item-${item.id}`}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={`faq-panel-${item.id}`}
                        onClick={() => setOpenId((prev) => (prev === item.id ? null : item.id))}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 transition-colors hover:text-cyan-700 sm:px-6 sm:py-5 cursor-pointer dark:text-slate-100 dark:hover:text-cyan-300"
                      >
                        <span>{item.question}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
                            isOpen ? 'rotate-180 text-cyan-600 dark:text-cyan-300' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <div
                          id={`faq-panel-${item.id}`}
                          className="px-5 pb-5 text-sm leading-relaxed text-slate-600 sm:px-6 dark:text-slate-300"
                        >
                          {item.answer}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
