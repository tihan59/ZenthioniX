import { useEffect } from 'react';
import { FileText, ShieldCheck, X } from 'lucide-react';

interface LegalModalProps {
  activeTab: 'privacy' | 'security' | null;
  contactEmail: string;
  onChangeTab: (tab: 'privacy' | 'security') => void;
  onClose: () => void;
}

export function LegalModal({
  activeTab,
  contactEmail,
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
          ZenthioniX Studio · Effective 2026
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

        {activeTab === 'privacy' ? (
          <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <section>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                1. Minimal Data Collection
              </h3>
              <p className="mt-1.5">
                Browsing ZenthioniX and downloading official Android APKs requires no account and
                uses no third-party ad trackers. Only aggregate download counters and your optional
                Light/Dark theme preference (stored locally in your browser) are kept.
              </p>
            </section>

            <section>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                2. App Comments &amp; Reviews
              </h3>
              <p className="mt-1.5">
                When you submit a comment or star rating on an app, your message is delivered to the
                private ZenthioniX admin inbox. If approved for public display, only your display
                name (or &ldquo;Anonymous User&rdquo;), optional star rating, and comment text are
                shown — optional email addresses are kept strictly private for direct replies.
              </p>
            </section>

            <section>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                3. Cybersecurity Service Inquiries
              </h3>
              <p className="mt-1.5">
                All information shared through the Cybersecurity Services request form (name,
                contact handle, target URL/app, and issue description) is strictly confidential,
                never published publicly, and used solely to respond to and scope your authorized
                request.
              </p>
            </section>

            <section>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                4. Data Removal Requests
              </h3>
              <p className="mt-1.5">
                To request deletion of a past review or inquiry, email{' '}
                <a
                  href={`mailto:${email}`}
                  className="font-medium text-cyan-700 underline-offset-4 hover:underline dark:text-cyan-300"
                >
                  {email}
                </a>{' '}
                with your reference ID.
              </p>
            </section>
          </div>
        ) : (
          <div className="mt-6 space-y-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <section>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                1. Official Direct APK Distribution
              </h3>
              <p className="mt-1.5">
                Only download ZenthioniX APKs directly from this official domain. Every release
                includes an automatically computed SHA-256 package checksum so you can confirm file
                integrity before installation.
              </p>
            </section>

            <section>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                2. Authorized Security Testing Only
              </h3>
              <p className="mt-1.5">
                ZenthioniX provides strictly defensive and authorized security services (audits,
                APK hardening, malware removal, account/server recovery). We never accept requests
                targeting third-party systems without verifiable ownership or written authorization.
              </p>
            </section>

            <section>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                3. Responsible Vulnerability Reporting
              </h3>
              <p className="mt-1.5">
                If you discover a security bug in any ZenthioniX app or on this website, please
                report it responsibly via{' '}
                <a
                  href={`mailto:${email}`}
                  className="font-medium text-cyan-700 underline-offset-4 hover:underline dark:text-cyan-300"
                >
                  {email}
                </a>{' '}
                with clear reproduction steps before disclosing publicly.
              </p>
            </section>

            <section>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                4. Software Usage
              </h3>
              <p className="mt-1.5">
                Apps are provided by ZenthioniX Studio for lawful personal or business use.
                Redistributing repackaged or tampered copies of ZenthioniX APKs is prohibited.
              </p>
            </section>
          </div>
        )}

        <div className="mt-7 flex justify-end border-t border-slate-200 pt-4 dark:border-slate-400/12">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
