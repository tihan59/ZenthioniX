import { useEffect, useState } from 'react';
import { CheckCircle2, Share, Smartphone, X } from 'lucide-react';
import type { SiteLanguage } from '../types';
import { getUiText } from '../utils/i18n';

interface PWAInstallButtonProps {
  canInstallPrompt: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  language: SiteLanguage;
  onInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  variant?: 'header' | 'menu' | 'footer';
}

export function PWAInstallButton({
  canInstallPrompt,
  isInstalled,
  isIOS,
  language,
  onInstall,
  variant = 'header',
}: PWAInstallButtonProps) {
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const t = getUiText(language);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showIOSGuide]);

  const handleClick = async () => {
    if (isInstalled) return;
    if (canInstallPrompt) {
      const outcome = await onInstall();
      if (outcome === 'unavailable' && isIOS) {
        setShowIOSGuide(true);
      }
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    setShowIOSGuide(true);
  };

  if (variant === 'footer') {
    if (isInstalled) {
      return (
        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.nav.installed}</span>
        </span>
      );
    }
    return (
      <>
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex items-center gap-1.5 transition-colors hover:text-slate-900 cursor-pointer dark:hover:text-slate-200"
        >
          <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.footer.installPwa}</span>
        </button>
        {showIOSGuide && (
          <IOSInstallModal
            language={language}
            isIOS={isIOS}
            onClose={() => setShowIOSGuide(false)}
          />
        )}
      </>
    );
  }

  if (variant === 'menu') {
    if (isInstalled) {
      return (
        <div className="flex min-h-[44px] items-center justify-between rounded-lg border border-emerald-500/25 bg-emerald-50/70 px-3 text-sm font-medium text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-300">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{t.nav.installed}</span>
          </span>
        </div>
      );
    }
    return (
      <>
        <button
          type="button"
          onClick={() => void handleClick()}
          className="flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-cyan-700 hover:bg-slate-100 cursor-pointer dark:text-cyan-300 dark:hover:bg-slate-800/70"
        >
          <Smartphone className="h-4 w-4" aria-hidden="true" />
          <span>{t.nav.installApp}</span>
        </button>
        {showIOSGuide && (
          <IOSInstallModal
            language={language}
            isIOS={isIOS}
            onClose={() => setShowIOSGuide(false)}
          />
        )}
      </>
    );
  }

  // Header variant — show cleanly when installable or on iOS, or compact Installed indicator
  if (isInstalled) {
    return (
      <span
        data-testid="pwa-installed-badge"
        title={t.nav.installed}
        className="hidden xl:inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
      >
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t.nav.installed}</span>
      </span>
    );
  }

  if (!canInstallPrompt && !isIOS) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={() => void handleClick()}
        aria-label={t.nav.installApp}
        title={t.nav.installApp}
        className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-800 transition-colors hover:bg-cyan-100 whitespace-nowrap shrink-0 cursor-pointer dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200 dark:hover:bg-cyan-400/20"
      >
        <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t.nav.installApp}</span>
      </button>
      {showIOSGuide && (
        <IOSInstallModal
          language={language}
          isIOS={isIOS}
          onClose={() => setShowIOSGuide(false)}
        />
      )}
    </>
  );
}

function IOSInstallModal({
  language,
  isIOS,
  onClose,
}: {
  language: SiteLanguage;
  isIOS: boolean;
  onClose: () => void;
}) {
  const t = getUiText(language);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 dark:bg-[#04060d]/82"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-400/20 dark:bg-[#0d1225]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-50 text-cyan-700 dark:border-cyan-400/30 dark:bg-cyan-400/12 dark:text-cyan-300">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2
              id="pwa-guide-title"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
            >
              {isIOS ? t.pwa.iosInstallTitle : t.nav.installApp}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 cursor-pointer dark:border-slate-400/20 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isIOS ? (
          <ol className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-600 font-mono text-xs font-bold text-white dark:bg-cyan-400 dark:text-[#070913]">
                1
              </span>
              <span className="inline-flex flex-wrap items-center gap-1">
                {t.pwa.iosInstallStep1}
                <Share className="inline h-3.5 w-3.5 text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-600 font-mono text-xs font-bold text-white dark:bg-cyan-400 dark:text-[#070913]">
                2
              </span>
              <span>{t.pwa.iosInstallStep2}</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-600 font-mono text-xs font-bold text-white dark:bg-cyan-400 dark:text-[#070913]">
                3
              </span>
              <span>{t.pwa.iosInstallStep3}</span>
            </li>
          </ol>
        ) : (
          <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {language === 'bn'
              ? 'আপনার ব্রাউজার মেনু থেকে "Install App" বা "Add to Home screen" নির্বাচন করে ZenthioniX ইনস্টল করতে পারবেন।'
              : 'Use your browser menu ("Install App" or "Add to Home screen") to launch ZenthioniX in standalone app mode with offline caching.'}
          </p>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg bg-cyan-600 px-4 text-xs font-semibold text-white hover:bg-cyan-700 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
          >
            {t.pwa.gotIt}
          </button>
        </div>
      </div>
    </div>
  );
}
