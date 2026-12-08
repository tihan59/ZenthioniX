import { useEffect } from 'react';
import { FileText, ShieldCheck, X } from 'lucide-react';
import type { SiteContentSettings } from '../types';
import { DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';

interface LegalModalProps {
  activeTab: 'privacy' | 'security' | null;
  contactEmail: string;
  legalContent?: SiteContentSettings['legal'];
  onChangeTab: (tab: 'privacy' | 'security') => void;
  onClose: () => void;
}

export function LegalModal({
  activeTab,
  contactEmail,
  legalContent = DEFAULT_SITE_CONTENT.legal,
  onChangeTab,
  onClose,
}: LegalModalProps) {
  useEffect(() => {
    if (!activeTab) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, onClose]);

  if (!activeTab) return null;

  const email = contactEmail || 'zenthionixhelp@gmail.com';
  const sections =
    activeTab === 'privacy' ? legalContent.privacySections : legalContent.securitySections;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 md:backdrop-blur-xs dark:bg-[#04060e]/86"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-8 dark:border-slate-400/20 dark:bg-[#0d1225]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close legal policy modal"
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:text-slate-400 dark:hover:bg-slate-400/12 dark:hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <h2
          id="legal-modal-title"
          className="pr-10 font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-50"
        >
          {activeTab === 'privacy' ? 'Privacy Policy' : 'Security & Terms of Use'}
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {legalContent.effectiveLabel}
        </p>

        {/* Tab switcher */}
        <div
          className="mt-5 inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-400/18 dark:bg-[#090d1c]"
          role="tablist"
          aria-label="Policy documents"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'privacy'}
            onClick={() => onChangeTab('privacy')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'privacy'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Privacy Policy</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'security'}
            onClick={() => onChangeTab('security')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-3.5 text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'security'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Security &amp; Terms</span>
          </button>
        </div>

        <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {sections.length === 0 ? (
            <p className="text-slate-500 dark:text-slate-400">No policy sections published yet.</p>
          ) : (
            sections.map((section) => (
              <section key={section.id}>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {section.title}
                </h3>
                <p className="mt-1.5 whitespace-pre-line">{section.body}</p>
              </section>
            ))
          )}
        </div>

        <div className="mt-7 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-400/12">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Support &amp; security contact:{' '}
            <a
              href={`mailto:${email}`}
              className="font-medium text-cyan-700 underline-offset-4 hover:underline dark:text-cyan-300"
            >
              {email}
            </a>
          </p>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] self-end items-center rounded-lg bg-slate-900 px-5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer sm:self-auto dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
