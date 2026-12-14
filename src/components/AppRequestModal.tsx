import { type FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Sparkles, X } from 'lucide-react';
import type { InquiryContactMethod, InquiryUrgency, SiteLanguage } from '../types';
import { ApiHttpError, submitAppRequest } from '../lib/api';
import { submitInquiryToFirestore } from '../lib/firebase';
import { getUiText } from '../utils/i18n';

interface AppRequestModalProps {
  open: boolean;
  language: SiteLanguage;
  cloudConnected?: boolean;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

export function AppRequestModal({
  open,
  language,
  onClose,
  onNotify,
}: AppRequestModalProps) {
  const [name, setName] = useState('');
  const [contactMethod, setContactMethod] = useState<InquiryContactMethod>('whatsapp');
  const [contactValue, setContactValue] = useState('');
  const [appTitle, setAppTitle] = useState('');
  const [platformFocus, setPlatformFocus] = useState('New Android Utility App');
  const [urgency, setUrgency] = useState<InquiryUrgency>('standard');
  const [description, setDescription] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const t = getUiText(language).requestApp;

  useEffect(() => {
    if (!open) return;
    setError(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const resetAndClose = () => {
    setError(null);
    setSubmittedRef(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (honeypot.trim()) {
      setSubmittedRef('AR-OK');
      return;
    }

    const cleanName = name.trim();
    const cleanContact = contactValue.trim();
    const cleanTitle = appTitle.trim();
    const cleanDesc = description.trim();

    if (cleanName.length < 2 || cleanName.length > 80) {
      setError('Please enter your name (2–80 characters).');
      return;
    }
    if (cleanContact.length < 4 || cleanContact.length > 160) {
      setError('Please enter a valid WhatsApp number, email, or Facebook link.');
      return;
    }
    if (contactMethod === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanContact)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (contactMethod === 'whatsapp') {
      const digits = cleanContact.replace(/\D/g, '');
      if (!/^[+\d\s\-()]+$/.test(cleanContact) || digits.length < 7 || digits.length > 15) {
        setError('Please enter a valid WhatsApp number (7–15 digits).');
        return;
      }
    }
    if (cleanTitle.length < 2 || cleanTitle.length > 80) {
      setError('Please enter a short app or feature title (2–80 characters).');
      return;
    }
    if (cleanDesc.length < 10 || cleanDesc.length > 2000) {
      setError('Please describe the app or feature idea (10–2000 characters).');
      return;
    }

    setSubmitting(true);

    try {
      let refCode = '';
      let serverId = '';
      let hadServerPersist = false;
      let cloudSynced = false;
      try {
        const res = await submitAppRequest({
          name: cleanName,
          contactMethod,
          contactValue: cleanContact,
          appTitle: cleanTitle,
          platformFocus,
          urgency,
          description: cleanDesc,
          companyWebsite: honeypot,
        });
        refCode = res.referenceCode || res.inquiry?.referenceCode || '';
        serverId = res.id || res.inquiry?.id || '';
        hadServerPersist = Boolean(refCode);
        cloudSynced = Boolean(res.cloudSynced);
      } catch (srvErr) {
        if (
          srvErr instanceof ApiHttpError &&
          srvErr.status >= 400 &&
          srvErr.status < 500 &&
          srvErr.status !== 404
        ) {
          throw srvErr;
        }
        // Fallback to direct Firestore public create
      }

      const finalId = serverId || `ar_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const finalRef =
        refCode || `AR-${Math.random().toString(36).replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase().padEnd(4, 'X')}`;

      if (!cloudSynced) {
        const fsPromise = submitInquiryToFirestore({
          id: finalId,
          referenceCode: finalRef,
          kind: 'app_request',
          name: cleanName,
          contactMethod,
          contactValue: cleanContact,
          serviceId: 'app_request:custom',
          serviceTitle: `App Request — ${cleanTitle}`.slice(0, 120),
          targetScope: platformFocus,
          appName: cleanTitle,
          urgency,
          message: cleanDesc,
        });

        if (hadServerPersist) {
          await Promise.race([
            fsPromise.catch(() => undefined),
            new Promise<void>((resolve) => {
              setTimeout(resolve, 3500);
            }),
          ]);
        } else {
          await fsPromise;
        }
      }

      setSubmittedRef(finalRef);
      setName('');
      setContactValue('');
      setAppTitle('');
      setDescription('');
      onNotify?.('Custom app request sent to ZenthioniX Admin Inbox.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/68 p-4 md:backdrop-blur-[2px] sm:p-6 dark:bg-[#04060d]/86"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-request-title"
      onClick={resetAndClose}
    >
      <div
        data-testid="app-request-modal"
        className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-7 dark:border-slate-400/20 dark:bg-[#0d1225]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={resetAndClose}
          aria-label="Close app request modal"
          className="absolute right-5 top-5 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 cursor-pointer dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="pr-10">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Custom Build &amp; Feature Desk</span>
          </p>
          <h2
            id="app-request-title"
            className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-slate-50"
          >
            {t.title}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {t.subtitle}
          </p>
        </div>

        {submittedRef ? (
          <div className="mt-6 space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-50/70 p-5 text-center dark:border-emerald-400/30 dark:bg-emerald-500/10">
            <CheckCircle2
              className="mx-auto h-9 w-9 text-emerald-600 dark:text-emerald-300"
              aria-hidden="true"
            />
            <div>
              <p className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
                Request Received!
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                Reference code:{' '}
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                  {submittedRef}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={resetAndClose}
              className="min-h-[38px] rounded-lg bg-slate-900 px-5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer dark:bg-slate-100 dark:text-[#070913]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
              >
                {error}
              </p>
            )}

            <input
              type="text"
              name="companyWebsite"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="hidden"
              aria-hidden="true"
            />

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="req-app-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Your Name *
                </label>
                <input
                  id="req-app-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="req-app-title"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  App / Feature Title *
                </label>
                <input
                  id="req-app-title"
                  required
                  value={appTitle}
                  onChange={(e) => setAppTitle(e.target.value)}
                  placeholder="e.g. Offline QR Scanner APK"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="req-app-contact-method"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Preferred Contact
                </label>
                <select
                  id="req-app-contact-method"
                  value={contactMethod}
                  onChange={(e) => setContactMethod(e.target.value as InquiryContactMethod)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                  <option value="facebook">Facebook</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="req-app-contact-val"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Phone / Email / Profile *
                </label>
                <input
                  id="req-app-contact-val"
                  required
                  value={contactValue}
                  onChange={(e) => setContactValue(e.target.value)}
                  placeholder="+8801XXXXXXXXX or email"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="req-app-focus"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Request Category
                </label>
                <select
                  id="req-app-focus"
                  value={platformFocus}
                  onChange={(e) => setPlatformFocus(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                >
                  <option value="New Android Utility App">New Android Utility App</option>
                  <option value="Feature for Existing App">Feature for Existing App</option>
                  <option value="Security Tool / Script">Security Tool / Script</option>
                  <option value="Custom Project / Business App">Custom Business App</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="req-app-urgency"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Priority
                </label>
                <select
                  id="req-app-urgency"
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value as InquiryUrgency)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                >
                  <option value="standard">Standard</option>
                  <option value="urgent">Urgent / Priority</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="req-app-desc"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Idea &amp; Requirements *
              </label>
              <textarea
                id="req-app-desc"
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what the app or feature should do, target Android version, and any offline/security needs…"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={resetAndClose}
                className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:text-slate-300 dark:hover:bg-[#131932]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-violet-600 px-5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60 cursor-pointer dark:bg-violet-500 dark:hover:bg-violet-400"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{t.submit}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
