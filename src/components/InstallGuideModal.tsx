import { useEffect } from 'react';
import { ShieldCheck, X } from 'lucide-react';

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    num: '01',
    title: 'Download the official APK directly',
    body: 'Tap Download APK on any app card. Your mobile browser downloads the signed .apk package straight from ZenthioniX with no external redirects or installer wrappers.',
  },
  {
    num: '02',
    title: 'Allow “Install unknown apps” if prompted',
    body: 'Android blocks sideloaded apps by default for safety. When prompted, tap Settings and toggle on “Allow from this source” for your browser (Chrome, Firefox, or Samsung Internet), then press Back.',
  },
  {
    num: '03',
    title: 'Tap Install to complete setup',
    body: 'Open the downloaded file from your notification shade or the Files → Downloads folder, review permissions, and tap Install. You can disable “Allow from this source” again afterward.',
  },
  {
    num: '04',
    title: 'Updating to newer versions',
    body: 'Every ZenthioniX release is signed with our consistent studio key. Download a newer version and tap Update to upgrade cleanly while keeping your saved app data intact.',
  },
];

export function InstallGuideModal({ open, onClose }: InstallGuideModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/68 p-4 md:backdrop-blur-[2px] sm:p-6 dark:bg-[#04060d]/86"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-guide-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-[600px] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-8 dark:border-slate-400/20 dark:bg-[#0d1225]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close installation guide"
          className="absolute right-5 top-5 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:border-slate-300/35 dark:hover:text-white"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2.5 text-cyan-700 dark:text-cyan-300">
          <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold tracking-wide">Official ZenthioniX Builds</span>
        </div>

        <h2
          id="install-guide-title"
          className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50"
        >
          How to install an APK on Android
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          All packages listed here are compiled and published directly by ZenthioniX. You can verify
          every release using the SHA-256 checksum inside its details panel.
        </p>

        <ol className="mt-6 space-y-5 border-t border-slate-200 pt-6 dark:border-slate-400/12">
          {STEPS.map((step) => (
            <li key={step.num} className="flex items-start gap-4">
              <span className="font-mono text-sm font-semibold tabular-nums text-cyan-700 pt-0.5 dark:text-cyan-300">
                {step.num}.
              </span>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {step.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {step.body}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-7 flex justify-end border-t border-slate-200 pt-5 dark:border-slate-400/12">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-cyan-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-cyan-700 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
