import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bug,
  CheckCircle2,
  Loader2,
  Lock,
  Radar,
  Send,
  Server,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';
import { ApiHttpError, submitServiceInquiry } from '../lib/api';
import { submitInquiryToFirestore } from '../lib/firebase';
import type {
  AccentColor,
  CyberService,
  CyberServiceIconKey,
  InquiryContactMethod,
  InquiryUrgency,
  SiteContactSettings,
  SiteContentSettings,
} from '../types';

interface CyberServicesSectionProps {
  services: CyberService[];
  sectionCopy?: SiteContentSettings['servicesSection'];
  brandName?: string;
  contactSettings: SiteContactSettings;
  onNotify: (msg: string) => void;
}

const ACCENT_ICON_CLASS: Record<AccentColor, string> = {
  cyan: 'border-cyan-500/25 bg-cyan-50 text-cyan-700 dark:border-cyan-400/25 dark:bg-cyan-400/10 dark:text-cyan-300',
  violet:
    'border-violet-500/25 bg-violet-50 text-violet-700 dark:border-violet-400/25 dark:bg-violet-400/10 dark:text-violet-300',
  orange:
    'border-orange-500/25 bg-orange-50 text-orange-700 dark:border-orange-400/25 dark:bg-orange-400/10 dark:text-orange-300',
};

const ACCENT_META_CLASS: Record<AccentColor, string> = {
  cyan: 'text-cyan-700 dark:text-cyan-300/90',
  violet: 'text-violet-700 dark:text-violet-300/90',
  orange: 'text-orange-700 dark:text-orange-300/90',
};

function ServiceIcon({ iconKey }: { iconKey: CyberServiceIconKey }) {
  const cls = 'h-5 w-5';
  switch (iconKey) {
    case 'smartphone':
      return <Smartphone className={cls} aria-hidden="true" />;
    case 'bug':
      return <Bug className={cls} aria-hidden="true" />;
    case 'lock':
      return <Lock className={cls} aria-hidden="true" />;
    case 'server':
      return <Server className={cls} aria-hidden="true" />;
    case 'radar':
      return <Radar className={cls} aria-hidden="true" />;
    case 'shield':
    default:
      return <ShieldCheck className={cls} aria-hidden="true" />;
  }
}

export function CyberServicesSection({
  services,
  sectionCopy = DEFAULT_SITE_CONTENT.servicesSection,
  brandName = DEFAULT_SITE_CONTENT.brand.name,
  contactSettings,
  onNotify,
}: CyberServicesSectionProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState<string>(services[0]?.id ?? 'custom');

  // Request form state
  const [name, setName] = useState('');
  const [contactMethod, setContactMethod] = useState<InquiryContactMethod>('whatsapp');
  const [contactValue, setContactValue] = useState('');
  const [targetScope, setTargetScope] = useState('');
  const [urgency, setUrgency] = useState<InquiryUrgency>('standard');
  const [message, setMessage] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{ referenceCode: string; serviceTitle: string } | null>(
    null,
  );

  // Close modal cleanly with Escape key
  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  // Keep selectedServiceId valid if services are edited or removed
  useEffect(() => {
    if (selectedServiceId === 'custom') return;
    if (!services.some((s) => s.id === selectedServiceId)) {
      setSelectedServiceId(services[0]?.id ?? 'custom');
    }
  }, [services, selectedServiceId]);

  const openModalForService = (service?: CyberService, forceCustom = false) => {
    if (forceCustom) {
      setSelectedServiceId('custom');
    } else {
      setSelectedServiceId(service ? service.id : services[0]?.id ?? 'custom');
    }
    setError(null);
    setReceipt(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setError(null);
  };

  const resetFormFields = () => {
    setName('');
    setContactValue('');
    setTargetScope('');
    setUrgency('standard');
    setMessage('');
    setAuthorized(false);
    setHoneypot('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (contactValue.trim().length < 4) {
      setError(
        contactMethod === 'whatsapp'
          ? 'Please enter your WhatsApp number with country code.'
          : contactMethod === 'email'
            ? 'Please enter your email address.'
            : 'Please enter your Facebook profile link or name.',
      );
      return;
    }
    if (message.trim().length < 10) {
      setError('Please share a brief summary of your issue or request (at least 10 characters).');
      return;
    }
    if (!authorized) {
      setError('Please confirm that you own or have authorized permission for this request.');
      return;
    }

    setSubmitting(true);
    try {
      const chosenTitle =
        services.find((s) => s.id === selectedServiceId)?.title || 'Custom Cyber Service';

      if (honeypot.trim()) {
        setReceipt({ referenceCode: 'ZX-OK', serviceTitle: chosenTitle });
        resetFormFields();
        onNotify('Request sent — we will contact you as soon as possible.');
        return;
      }

      let refCode = '';
      let docId = '';
      let hadServerPersist = false;
      let cloudSynced = false;
      try {
        const res = await submitServiceInquiry({
          name: name.trim(),
          contactMethod,
          contactValue: contactValue.trim(),
          serviceId: selectedServiceId,
          targetScope: targetScope.trim(),
          urgency,
          message: message.trim(),
          authorized,
          companyWebsite: honeypot,
        });
        refCode = res.referenceCode;
        docId = res.id || `inq-${Date.now()}`;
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
        docId = `inq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        refCode = `ZX-${Math.floor(100000 + Math.random() * 900000)}`;
      }

      if (!cloudSynced) {
        const fsPromise = submitInquiryToFirestore({
          id: docId,
          referenceCode: refCode,
          kind: 'service',
          name: name.trim(),
          contactMethod,
          contactValue: contactValue.trim(),
          serviceId: selectedServiceId,
          serviceTitle: chosenTitle,
          targetScope: targetScope.trim(),
          urgency,
          message: message.trim(),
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

      setReceipt({ referenceCode: refCode, serviceTitle: chosenTitle });
      resetFormFields();
      onNotify(`Request ${refCode} sent — we will contact you as soon as possible.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const waDigits = contactSettings.whatsappNumber.replace(/\D/g, '');
  const waHref =
    waDigits.length >= 7 && waDigits.length <= 15 ? `https://wa.me/${waDigits}` : null;

  const contactLabel =
    contactMethod === 'whatsapp'
      ? 'WhatsApp Number *'
      : contactMethod === 'email'
        ? 'Email Address *'
        : 'Facebook Profile Link or Name *';

  const contactPlaceholder =
    contactMethod === 'whatsapp'
      ? '+880 17XX-XXXXXX'
      : contactMethod === 'email'
        ? 'you@example.com'
        : 'https://facebook.com/yourprofile';

  return (
    <section
      id="services"
      aria-labelledby="services-heading"
      className="scroll-mt-16 border-t border-slate-200 bg-slate-100/80 transition-colors duration-200 dark:border-slate-400/12 dark:bg-[#090d1b]"
    >
      <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-8 sm:py-20">
        {/* Section Header */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-cyan-700 dark:font-medium dark:text-cyan-300/90">
              {sectionCopy.eyebrow}
            </p>
            <h2
              id="services-heading"
              className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50"
            >
              {sectionCopy.heading}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {sectionCopy.subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => openModalForService()}
            className="self-start inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-cyan-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cyan-700 whitespace-nowrap shrink-0 md:self-auto cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{sectionCopy.ctaLabel}</span>
          </button>
        </div>

        {/* 3-Column Clean Service Grid or Empty State */}
        {services.length === 0 ? (
          <div
            data-testid="cyber-services-grid"
            className="mt-9 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
          >
            <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              No preset services listed right now
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
              Still need help with a security audit, app review, or custom request? Send a direct
              inquiry to our inbox.
            </p>
            <button
              type="button"
              onClick={() => openModalForService(undefined, true)}
              className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-cyan-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Send Custom Inquiry</span>
            </button>
          </div>
        ) : (
          <div
            data-testid="cyber-services-grid"
            className="mt-9 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
          >
            {services.map((service) => (
              <article
                key={service.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-xs transition-colors hover:border-slate-300 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none dark:hover:border-slate-300/28"
              >
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <div
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${ACCENT_ICON_CLASS[service.accentColor]}`}
                    >
                      <ServiceIcon iconKey={service.iconKey} />
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {service.turnaround}
                    </span>
                  </div>

                  <h3 className="mt-4 font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                    {service.title}
                  </h3>
                  <p className={`mt-1 text-xs font-medium ${ACCENT_META_CLASS[service.accentColor]}`}>
                    {service.scope}
                  </p>

                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {service.description}
                  </p>
                </div>

                <div className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-400/10">
                  <button
                    type="button"
                    onClick={() => openModalForService(service)}
                    className="inline-flex min-h-[40px] w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-cyan-500/50 hover:bg-cyan-50/60 hover:text-cyan-800 cursor-pointer dark:border-slate-400/18 dark:bg-[#111730] dark:text-slate-100 dark:hover:border-cyan-400/45 dark:hover:bg-[#111730] dark:hover:text-cyan-200"
                  >
                    <span>Request Service</span>
                    <ArrowUpRight
                      className="h-4 w-4 text-cyan-600 dark:text-cyan-300 shrink-0"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Quiet authorization & custom scope strip */}
        <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 text-xs text-slate-600 shadow-xs sm:flex-row sm:items-center sm:px-6 dark:border-slate-400/12 dark:bg-[#0b1022] dark:text-slate-400 dark:shadow-none">
          <p className="leading-relaxed">
            <span className="font-semibold text-slate-900 dark:font-medium dark:text-slate-200">
              {sectionCopy.authNoticeTitle}
            </span>{' '}
            {sectionCopy.authNoticeBody}
          </p>
          <button
            type="button"
            onClick={() => openModalForService(undefined, true)}
            className="font-semibold text-cyan-700 underline-offset-4 hover:text-cyan-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:text-cyan-300 dark:hover:text-cyan-200"
          >
            {sectionCopy.customInquiryLabel}
          </button>
        </div>
      </div>

      {/* Service Request Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/68 p-4 md:backdrop-blur-[2px] overflow-y-auto dark:bg-[#04060d]/86"
          role="dialog"
          aria-modal="true"
          aria-labelledby="service-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="relative my-auto w-full max-w-[560px] rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-7 dark:border-slate-400/20 dark:bg-[#0d1225]">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-400/12">
              <div>
                <p className="text-xs font-semibold text-cyan-700 dark:font-medium dark:text-cyan-300">
                  {brandName} Cyber Defense
                </p>
                <h3
                  id="service-modal-title"
                  className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-slate-50"
                >
                  {receipt ? 'Request Received' : 'Request a Cyber Service'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close service request dialog"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-400/16 dark:bg-transparent dark:text-slate-400 dark:hover:border-slate-300/35 dark:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {receipt ? (
              <div data-testid="inquiry-success" className="py-6 text-center">
                <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/35 bg-emerald-50 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/12 dark:text-emerald-300">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="mt-4 font-mono text-xs text-cyan-700 dark:text-cyan-300">
                  Reference ID: {receipt.referenceCode}
                </p>
                <h4 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-slate-50">
                  We will contact you as soon as possible.
                </h4>
                <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Thank you for contacting {brandName} regarding{' '}
                  <span className="font-semibold text-slate-900 dark:font-medium dark:text-white">
                    {receipt.serviceTitle}
                  </span>
                  . Your request has been delivered to our team inbox, and we will reach out through
                  your preferred contact method shortly.
                </p>

                <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="inline-flex min-h-[42px] items-center rounded-lg bg-cyan-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-cyan-700 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                  >
                    Done
                  </button>
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center rounded-lg border border-emerald-500/40 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:border-emerald-600 hover:bg-emerald-100 dark:border-emerald-400/35 dark:bg-emerald-500/10 dark:text-emerald-200 dark:hover:border-emerald-300/60 dark:hover:text-emerald-100"
                    >
                      Urgent? Message on WhatsApp
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
                {error && (
                  <p
                    role="alert"
                    className="rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-800 dark:border-orange-400/38 dark:bg-orange-500/10 dark:text-orange-200"
                  >
                    {error}
                  </p>
                )}

                {/* Hidden spam honeypot */}
                <div className="hidden" aria-hidden="true">
                  <label htmlFor="inq-company-web">Website</label>
                  <input
                    id="inq-company-web"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="inq-service"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Service *
                    </label>
                    <select
                      id="inq-service"
                      value={selectedServiceId}
                      onChange={(e) => setSelectedServiceId(e.target.value)}
                      className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
                    >
                      {services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                      <option value="custom">Custom Cyber Service</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="inq-urgency"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Priority
                    </label>
                    <select
                      id="inq-urgency"
                      value={urgency}
                      onChange={(e) => setUrgency(e.target.value as InquiryUrgency)}
                      className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
                    >
                      <option value="standard">Standard</option>
                      <option value="urgent">Urgent / Active Incident</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="inq-name"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Your Name *
                  </label>
                  <input
                    id="inq-name"
                    type="text"
                    maxLength={80}
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Arif Rahman"
                    className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="inq-method"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Contact Via
                    </label>
                    <select
                      id="inq-method"
                      value={contactMethod}
                      onChange={(e) => setContactMethod(e.target.value as InquiryContactMethod)}
                      className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
                    >
                      <option value="whatsapp">WhatsApp</option>
                      <option value="email">Email</option>
                      <option value="facebook">Facebook</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="inq-contact"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {contactLabel}
                    </label>
                    <input
                      id="inq-contact"
                      type={contactMethod === 'email' ? 'email' : 'text'}
                      maxLength={160}
                      required
                      value={contactValue}
                      onChange={(e) => setContactValue(e.target.value)}
                      placeholder={contactPlaceholder}
                      className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="inq-target"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Website / App / Account (optional)
                  </label>
                  <input
                    id="inq-target"
                    type="text"
                    maxLength={200}
                    value={targetScope}
                    onChange={(e) => setTargetScope(e.target.value)}
                    placeholder="e.g. https://yoursite.com or com.company.app"
                    className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inq-message"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Describe Your Request *
                  </label>
                  <textarea
                    id="inq-message"
                    rows={4}
                    maxLength={2000}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell us what you need help with, any symptoms or goals, and the best time to reach you…"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-600 cursor-pointer dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={authorized}
                    onChange={(e) => setAuthorized(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-400 bg-white accent-cyan-600 shrink-0 dark:border-slate-500 dark:bg-[#090d1c] dark:accent-cyan-400"
                  />
                  <span>
                    I confirm I own or have explicit permission for the website, app, or account
                    described in this request.
                  </span>
                </label>

                <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-400/12">
                  <p className="text-[11px] text-slate-500">
                    We will contact you as soon as possible.
                  </p>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={closeModal}
                      className="min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 cursor-pointer dark:border-slate-400/18 dark:bg-transparent dark:text-slate-300 dark:hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-cyan-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-cyan-700 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{submitting ? 'Sending…' : 'Send Request'}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
