import { useState } from 'react';
import { ChevronDown, FileText, ShieldCheck } from 'lucide-react';

interface FaqSectionProps {
  onOpenLegal: (tab: 'privacy' | 'security') => void;
  onOpenInstallGuide: () => void;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'safe-apk',
    question: 'Are ZenthioniX APK downloads safe and official?',
    answer:
      'Yes. Every package is hosted and served directly by ZenthioniX Studio with zero third-party mirrors, redirect ads, or modified wrappers. Each app page also lists its package ID, exact file size, and SHA-256 checksum.',
  },
  {
    id: 'verify-sha256',
    question: 'How can I verify an APK before installing it?',
    answer:
      'Open any app detail popup, copy the SHA-256 package checksum, and compare it against your downloaded .apk file using any checksum utility (or sha256sum on desktop/Termux). If both strings match, the file is completely untouched.',
  },
  {
    id: 'unknown-sources',
    question: 'Why does Android ask to allow "Unknown apps"?',
    answer:
      'Android displays this standard security prompt for any app installed outside the Play Store. You only need to grant permission once to your browser or file manager, install the APK, and you can toggle the permission back off afterward.',
  },
  {
    id: 'cyber-services',
    question: 'How do Cybersecurity Service requests work?',
    answer:
      'Submit a request from the Services section with your preferred contact method (WhatsApp, Email, or Facebook). Your request goes strictly to our private ZenthioniX inbox — we only work on systems you own or have written authorization to test, and we respond as soon as possible.',
  },
  {
    id: 'reviews-moderation',
    question: 'Do my app reviews appear publicly right away?',
    answer:
      'Submitted comments and star ratings go directly to the ZenthioniX admin inbox first to prevent spam. Once approved by the admin, your name, rating, and comment appear on the app page — your email address is never shown publicly.',
  },
  {
    id: 'updates',
    question: 'How do I update an installed ZenthioniX app?',
    answer:
      'Visit the store whenever a new version is published, download the latest APK for that app, and open it on your Android device. Android upgrades the app cleanly in place while keeping your local data intact.',
  },
];

export function FaqSection({ onOpenLegal, onOpenInstallGuide }: FaqSectionProps) {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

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
              Trust &amp; Help
            </p>
            <h2
              id="faq-heading"
              className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50"
            >
              Frequently Asked Questions
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Quick answers about official APK installation, checksum verification, reviews, and
              private cybersecurity engagements.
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

          {/* Right column accordion */}
          <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-slate-50/70 lg:col-span-8 dark:divide-slate-400/12 dark:border-slate-400/14 dark:bg-[#0d1225]">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openId === item.id;
              return (
                <div key={item.id}>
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
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
