import { type FormEvent, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Box,
  Bug,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Heart,
  History,
  Info,
  Loader2,
  Lock,
  MessageSquare,
  Network,
  QrCode,
  Scale,
  Send,
  Share2,
  Shield,
  Smartphone,
  Star,
  X,
} from 'lucide-react';
import type {
  AppRelease,
  CustomerUser,
  PublicAppReview,
  SemanticMatch,
  SiteLanguage,
} from '../types';
import {
  ApiHttpError,
  fetchPublicAppReviews,
  fetchSimilarApps,
  submitAppFeedback,
  submitAppRequest,
} from '../lib/api';
import {
  fetchApprovedReviewsFromFirestore,
  submitInquiryToFirestore,
} from '../lib/firebase';
import {
  describeAndroidPermission,
  formatDownloads,
  formatReleaseDate,
  sanitizeAppPermissions,
} from '../utils/apkHelpers';
import {
  FEEDBACK_MAX_CHARS,
  FEEDBACK_MAX_EMAIL,
  FEEDBACK_MAX_NAME,
  validateAppFeedback,
} from '../utils/feedbackHelpers';
import { getUiText } from '../utils/i18n';
import { isSafeScreenshotUrl, summarizeReviewRatings } from '../utils/reviewHelpers';
import { AppIcon } from './AppIcon';

interface AppDetailModalProps {
  app: AppRelease | null;
  canControl3D: boolean;
  isSaved?: boolean;
  isComparing?: boolean;
  language?: SiteLanguage;
  customerUser?: CustomerUser | null;
  onClose: () => void;
  onDownload: (app: AppRelease) => void;
  onPreviewIn3D: (app: AppRelease) => void;
  onSelectApp: (app: AppRelease) => void;
  onOpenInstallGuide: () => void;
  onOpenVersionHistory?: (app: AppRelease) => void;
  onToggleSave?: (app: AppRelease) => void;
  onToggleCompare?: (app: AppRelease) => void;
  onNotify?: (message: string) => void;
}

export function AppDetailModal({
  app,
  canControl3D,
  isSaved = false,
  isComparing = false,
  language = 'en',
  customerUser = null,
  onClose,
  onDownload,
  onPreviewIn3D,
  onSelectApp,
  onOpenInstallGuide,
  onOpenVersionHistory,
  onToggleSave,
  onToggleCompare,
  onNotify,
}: AppDetailModalProps) {
  const [copiedHash, setCopiedHash] = useState(false);
  const [copiedApkLink, setCopiedApkLink] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [similar, setSimilar] = useState<SemanticMatch[] | null>(null);
  const [similarLoading, setSimilarLoading] = useState(false);
  const [similarError, setSimilarError] = useState<string | null>(null);

  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  // Public admin-approved reviews
  const [publicReviews, setPublicReviews] = useState<PublicAppReview[]>([]);
  const [reviewSummary, setReviewSummary] = useState<{
    totalCount: number;
    ratedCount: number;
    averageRating: number | null;
  }>({ totalCount: 0, ratedCount: 0, averageRating: null });
  const [reviewsLoading, setReviewsLoading] = useState(false);

  // Comment / review + bug report mode state
  const [feedbackMode, setFeedbackMode] = useState<'review' | 'bug'>('review');
  const [reportScope, setReportScope] = useState<'bug' | 'beta'>('bug');
  const [deviceModel, setDeviceModel] = useState('');
  const [androidVersion, setAndroidVersion] = useState('');
  const [reviewerName, setReviewerName] = useState('');
  const [reviewerEmail, setReviewerEmail] = useState('');
  const [rating, setRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackReceipt, setFeedbackReceipt] = useState<string | null>(null);

  const safeScreenshots = (app?.screenshots ?? []).filter(isSafeScreenshotUrl);

  useEffect(() => {
    setSimilar(null);
    setSimilarError(null);
    setCopiedHash(false);
    setCopiedShareLink(false);
    setLightboxIdx(null);
    setFeedbackMode('review');
    setReportScope('bug');
    setDeviceModel('');
    setAndroidVersion('');
    setReviewerName(customerUser?.displayName || '');
    setReviewerEmail(customerUser?.email || '');
    setRating(0);
    setComment('');
    setHoneypot('');
    setFeedbackError(null);
    setFeedbackReceipt(null);
    setPublicReviews([]);
    setReviewSummary({ totalCount: 0, ratedCount: 0, averageRating: null });

    if (!app?.id) return;
    let cancelled = false;
    setReviewsLoading(true);
    void Promise.allSettled([
      fetchPublicAppReviews(app.id),
      fetchApprovedReviewsFromFirestore(app.id),
    ])
      .then(([srvRes, fsRes]) => {
        if (cancelled) return;
        const byId = new Map<string, PublicAppReview>();
        if (srvRes.status === 'fulfilled') {
          for (const rev of srvRes.value.reviews) {
            byId.set(rev.id, rev);
          }
        }
        if (fsRes.status === 'fulfilled') {
          for (const rev of fsRes.value) {
            byId.set(rev.id, rev);
          }
        }
        const merged = Array.from(byId.values()).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt),
        );
        setPublicReviews(merged);
        setReviewSummary(summarizeReviewRatings(merged));
      })
      .finally(() => {
        if (!cancelled) setReviewsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [app?.id]);

  useEffect(() => {
    if (!app) return;
    const onKey = (e: KeyboardEvent) => {
      if (lightboxIdx !== null && safeScreenshots.length > 0) {
        if (e.key === 'Escape') {
          setLightboxIdx(null);
          return;
        }
        if (e.key === 'ArrowRight') {
          setLightboxIdx((prev) =>
            prev === null ? null : (prev + 1) % safeScreenshots.length,
          );
          return;
        }
        if (e.key === 'ArrowLeft') {
          setLightboxIdx((prev) =>
            prev === null ? null : (prev - 1 + safeScreenshots.length) % safeScreenshots.length,
          );
          return;
        }
      }
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [app, lightboxIdx, safeScreenshots.length, onClose]);

  const allUi = getUiText(language);
  const t = allUi.catalog;

  const apkTargetUrl = app
    ? app.externalApkUrl?.trim()
      ? app.externalApkUrl.trim()
      : typeof window !== 'undefined'
        ? `${window.location.origin}/api/apks/${encodeURIComponent(app.id)}/download`
        : `/api/apks/${encodeURIComponent(app.id)}/download`
    : '';

  useEffect(() => {
    if (!apkTargetUrl) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    setCopiedApkLink(false);
    void QRCode.toDataURL(apkTargetUrl, {
      width: 168,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [apkTargetUrl]);

  if (!app) return null;

  const handleCopySha = async () => {
    try {
      await navigator.clipboard.writeText(app.sha256);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      setCopiedHash(false);
    }
  };

  const handleCopyApkLink = async () => {
    if (!apkTargetUrl) return;
    try {
      await navigator.clipboard.writeText(apkTargetUrl);
      setCopiedApkLink(true);
      window.setTimeout(() => setCopiedApkLink(false), 1800);
    } catch {
      setCopiedApkLink(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (!app || typeof window === 'undefined') return;
    const url = `${window.location.origin}/?app=${encodeURIComponent(app.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareLink(true);
      window.setTimeout(() => setCopiedShareLink(false), 2000);
      onNotify?.(t.shareLinkCopied);
    } catch {
      onNotify?.(url);
    }
  };

  const handleFindSimilar = async () => {
    setSimilarLoading(true);
    setSimilarError(null);
    try {
      const res = await fetchSimilarApps(app.id);
      setSimilar(res.matches);
    } catch (err) {
      setSimilarError(err instanceof Error ? err.message : 'Unable to compute similar apps.');
    } finally {
      setSimilarLoading(false);
    }
  };

  const handleSubmitFeedback = async (e: FormEvent) => {
    e.preventDefault();
    if (feedbackMode === 'bug') {
      const desc = comment.trim();
      if (desc.length < 10) {
        setFeedbackError('Please describe the bug or beta tester request (at least 10 characters).');
        return;
      }
      setFeedbackSubmitting(true);
      setFeedbackError(null);
      try {
        if (honeypot.trim()) {
          setFeedbackReceipt('BG-OK');
          setComment('');
          onNotify?.('Report received — thank you!');
          return;
        }
        const scopeLabel =
          reportScope === 'beta' ? 'Beta Tester Program' : 'Bug Report';
        const deviceInfo = [deviceModel.trim(), androidVersion.trim()].filter(Boolean).join(' · ');
        const safeReporterName = reviewerName.trim() || 'Anonymous Tester';
        let refCode = '';
        let docId = '';
        let hadServerPersist = false;
        let cloudSynced = false;
        try {
          const res = await submitAppRequest({
            kind: 'bug_report',
            name: safeReporterName,
            contactMethod: reviewerEmail.trim() ? 'email' : 'none',
            contactValue: reviewerEmail.trim() || '',
            appTitle: app.name,
            platformFocus: deviceInfo ? `${scopeLabel} (${deviceInfo})` : scopeLabel,
            appId: app.id,
            appVersion: app.version,
            deviceModel: deviceModel.trim() || undefined,
            androidVersion: androidVersion.trim() || undefined,
            urgency: 'standard',
            description: desc,
            companyWebsite: honeypot || undefined,
          });
          refCode = res.referenceCode;
          docId = res.id || `bug-${Date.now()}`;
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
          docId = `bug-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          refCode = `BG-${Math.floor(1000 + Math.random() * 9000)}`;
        }

        if (!cloudSynced) {
          const firestorePromise = submitInquiryToFirestore({
            id: docId,
            referenceCode: refCode,
            kind: 'bug_report',
            name: safeReporterName,
            contactMethod: reviewerEmail.trim() ? 'email' : 'none',
            contactValue: reviewerEmail.trim() || '',
            serviceId: `bug:${app.id}`,
            serviceTitle: `${scopeLabel}: ${app.name}`,
            targetScope: deviceInfo ? `${app.version} · ${deviceInfo}` : `${app.version} · ${scopeLabel}`,
            appId: app.id,
            appName: app.name,
            appVersion: app.version,
            urgency: 'standard',
            message: desc,
            customerUid: customerUser?.uid,
          });

          if (hadServerPersist) {
            await Promise.race([
              firestorePromise.catch(() => undefined),
              new Promise<void>((resolve) => {
                setTimeout(resolve, 3500);
              }),
            ]);
          } else {
            await firestorePromise;
          }
        }

        setFeedbackReceipt(refCode);
        setComment('');
        setDeviceModel('');
        setAndroidVersion('');
        onNotify?.(`Bug/Beta report logged (${refCode})`);
      } catch (err) {
        setFeedbackError(
          err instanceof Error ? err.message : 'Unable to submit report. Please try again.',
        );
      } finally {
        setFeedbackSubmitting(false);
      }
      return;
    }

    const check = validateAppFeedback({
      comment,
      name: reviewerName,
      email: reviewerEmail,
      rating: rating > 0 ? rating : undefined,
    });
    if (!check.ok) {
      setFeedbackError(check.error);
      return;
    }

    setFeedbackSubmitting(true);
    setFeedbackError(null);
    try {
      if (honeypot.trim()) {
        setFeedbackReceipt('ZX-OK');
        setComment('');
        setReviewerName('');
        setReviewerEmail('');
        setRating(0);
        setHoneypot('');
        onNotify?.('Feedback received — thank you!');
        return;
      }

      let refCode = '';
      let docId = '';
      let hadServerPersist = false;
      let cloudSynced = false;
      try {
        const res = await submitAppFeedback(app.id, {
          comment: check.value.comment,
          name: reviewerName.trim() || undefined,
          email: check.value.email || undefined,
          rating: check.value.rating,
          website: honeypot || undefined,
        });
        refCode = res.referenceCode;
        docId = res.id || `rev-${Date.now()}`;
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
        docId = `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        refCode = `ZX-REV-${Math.floor(10000 + Math.random() * 90000)}`;
      }

      if (!cloudSynced) {
        const firestorePromise = submitInquiryToFirestore({
          id: docId,
          referenceCode: refCode,
          kind: 'app_review',
          name: reviewerName.trim() || 'Anonymous User',
          contactMethod: check.value.email ? 'email' : 'none',
          contactValue: check.value.email || '',
          serviceId: `app:${app.id}`,
          serviceTitle: `App Feedback: ${app.name}`,
          targetScope: `${app.name} (${app.version})`,
          appId: app.id,
          appName: app.name,
          appVersion: app.version,
          rating: check.value.rating,
          urgency: 'standard',
          message: check.value.comment,
          customerUid: customerUser?.uid,
        });

        if (hadServerPersist) {
          await Promise.race([
            firestorePromise.catch(() => undefined),
            new Promise<void>((resolve) => {
              setTimeout(resolve, 3500);
            }),
          ]);
        } else {
          await firestorePromise;
        }
      }

      setFeedbackReceipt(refCode);
      setComment('');
      setReviewerName('');
      setReviewerEmail('');
      setRating(0);
      setHoneypot('');
      onNotify?.(`Feedback received (${refCode}) — thank you!`);
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : 'Unable to send feedback. Please try again.',
      );
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const declaredPermissions = sanitizeAppPermissions(app.permissions ?? []);

  const remainingChars = FEEDBACK_MAX_CHARS - comment.length;

  const noteLines = app.releaseNotes
    .split(/\r?\n/)
    .map((line) => line.replace(/^[•\-*]\s*/, '').trim())
    .filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/68 p-4 md:backdrop-blur-[2px] sm:p-6 dark:bg-[#04060d]/86"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-detail-title"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-[680px] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-8 dark:border-slate-400/20 dark:bg-[#0d1225]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close app details"
          className="absolute right-5 top-5 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:border-slate-300/35 dark:hover:text-white"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Header summary */}
        <div className="flex flex-col gap-4 pr-12 sm:flex-row sm:items-center">
          <AppIcon
            name={app.name}
            iconUrl={app.iconUrl}
            accentColor={app.accentColor}
            cropScale={app.iconCropScale}
            sizeClass="h-20 w-20"
            radiusClass="rounded-[18px]"
            textSizeClass="text-2xl"
          />
          <div className="min-w-0">
            <h2
              id="app-detail-title"
              className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50"
            >
              {app.name}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-medium text-cyan-700 dark:text-cyan-300">
                {app.version}
              </span>
              <span aria-hidden="true">·</span>
              <span>{app.category}</span>
              <span aria-hidden="true">·</span>
              <span>Official ZenthioniX Build</span>
            </p>
            <p className="mt-1 truncate font-mono text-xs text-slate-500">{app.packageId}</p>
          </div>
        </div>

        {/* Clean 4-column specs row */}
        <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-slate-200 py-4 sm:grid-cols-4 dark:border-slate-400/12">
          <div>
            <dt className="text-xs text-slate-500">APK Size</dt>
            <dd className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {app.fileSizeLabel}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Released</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              {formatReleaseDate(app.releaseDate)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Requires</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              {app.minAndroid}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Downloads</dt>
            <dd className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {formatDownloads(app.downloads)}
            </dd>
          </div>
        </dl>

        {/* Primary download CTA + Wishlist heart */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onDownload(app)}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-cyan-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cyan-700 whitespace-nowrap cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Download {app.downloadFileName}</span>
          </button>
          {onToggleSave && (
            <button
              type="button"
              onClick={() => onToggleSave(app)}
              aria-pressed={isSaved}
              aria-label={isSaved ? `Remove ${app.name} from saved` : `Save ${app.name}`}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                isSaved
                  ? 'border-rose-400/60 bg-rose-50 text-rose-600 dark:border-rose-400/45 dark:bg-rose-500/14 dark:text-rose-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-rose-300 hover:text-rose-600 dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200 dark:hover:text-rose-300'
              }`}
            >
              <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
              <span>{isSaved ? 'Saved' : 'Save'}</span>
            </button>
          )}
          {onToggleCompare && (
            <button
              type="button"
              data-testid="app-detail-compare-btn"
              onClick={() => onToggleCompare(app)}
              aria-pressed={isComparing}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                isComparing
                  ? 'border-cyan-500/60 bg-cyan-50 text-cyan-800 dark:border-cyan-400/50 dark:bg-cyan-400/14 dark:text-cyan-200'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-cyan-400 hover:text-cyan-700 dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200 dark:hover:text-cyan-300'
              }`}
            >
              <Scale className="h-4 w-4" aria-hidden="true" />
              <span>{isComparing ? t.compareAdded : t.compareAdd}</span>
            </button>
          )}
          <button
            type="button"
            data-testid="app-detail-share-link"
            onClick={() => void handleCopyShareLink()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-500/45 hover:text-cyan-800 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200 dark:hover:text-cyan-300"
          >
            {copiedShareLink ? (
              <>
                <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>{t.shareLinkCopied}</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.shareAppLink}</span>
              </>
            )}
          </button>
          {canControl3D && (
            <button
              type="button"
              onClick={() => {
                onPreviewIn3D(app);
                onClose();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:border-cyan-500/50 hover:bg-slate-100 hover:text-slate-950 whitespace-nowrap cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200 dark:hover:border-cyan-400/40 dark:hover:text-white"
            >
              <Box className="h-4 w-4 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
              <span>Inspect in 3D</span>
            </button>
          )}
        </div>

        <p className="mt-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            Served as{' '}
            <span className="font-mono text-slate-700 dark:text-slate-400">
              application/vnd.android.package-archive
            </span>
            {app.isSampleBuild ? ' (sample stub until replaced in Admin)' : ''}
          </span>
          <span className="flex flex-wrap items-center gap-3.5 shrink-0">
            {onOpenVersionHistory && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenVersionHistory(app);
                }}
                className="inline-flex shrink-0 items-center gap-1 text-cyan-700 hover:text-cyan-800 hover:underline cursor-pointer dark:text-cyan-300/90 dark:hover:text-cyan-200"
              >
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Version history</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenInstallGuide();
              }}
              className="inline-flex shrink-0 items-center gap-1 text-cyan-700 hover:text-cyan-800 hover:underline cursor-pointer dark:text-cyan-300/90 dark:hover:text-cyan-200"
            >
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Install guide</span>
            </button>
          </span>
        </p>

        {/* Instant Mobile QR Code APK Download */}
        <div
          data-testid="app-detail-qr-box"
          className="mt-5 flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center dark:border-slate-400/14 dark:bg-[#090d1c]"
        >
          <div className="flex h-[108px] w-[108px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-1.5 dark:border-slate-400/20">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code to download ${app.name} APK`}
                className="h-full w-full object-contain"
              />
            ) : (
              <QrCode className="h-8 w-8 text-slate-400" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <QrCode className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
              <span>{t.qrTitle}</span>
            </p>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {t.qrSubtitle}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => void handleCopyApkLink()}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-cyan-500/45 hover:text-cyan-800 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200 dark:hover:text-cyan-300"
              >
                {copiedApkLink ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-300" />
                    <span>{t.linkCopied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>{t.copyLink}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* App Screenshots Gallery (shown whenever screenshots are uploaded by Admin) */}
        {safeScreenshots.length > 0 && (
          <div className="mt-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Screenshots
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                {safeScreenshots.length} image{safeScreenshots.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="mt-2.5 flex gap-3 overflow-x-auto pb-2">
              {safeScreenshots.map((url, idx) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setLightboxIdx(idx)}
                  aria-label={`Open ${app.name} screenshot ${idx + 1} full screen`}
                  className="group relative h-52 w-32 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer dark:border-slate-400/18 dark:bg-[#090d1c]"
                >
                  <img
                    src={url}
                    alt={`${app.name} screenshot ${idx + 1}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Description */}
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            About this app
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {app.description}
          </p>
        </div>

        {/* Release notes */}
        {noteLines.length > 0 && (
          <div className="mt-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                What&apos;s new in {app.version}
              </h3>
              {onOpenVersionHistory && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenVersionHistory(app);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:text-cyan-800 hover:underline cursor-pointer dark:text-cyan-300 dark:hover:text-cyan-200"
                >
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Full changelog</span>
                </button>
              )}
            </div>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
              {noteLines.map((line, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1 w-1 shrink-0 rounded-full bg-cyan-600 dark:bg-cyan-400"
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* SHA-256 verification digest */}
        <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-400/12">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              SHA-256 package checksum
            </span>
            <button
              type="button"
              onClick={handleCopySha}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:text-cyan-800 cursor-pointer dark:text-cyan-300 dark:hover:text-cyan-200"
            >
              {copiedHash ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <p className="mt-1.5 break-all font-mono text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            {app.sha256}
          </p>
        </div>

        {/* App Permissions Breakdown */}
        <div
          data-testid="app-permissions-breakdown"
          className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-400/12"
        >
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {allUi.permissions.title}
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {allUi.permissions.subtitle}
          </p>

          {declaredPermissions.length === 0 ? (
            <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-400/12 dark:bg-[#090d1c] dark:text-slate-300">
              {allUi.permissions.empty}
            </p>
          ) : (
            <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {declaredPermissions.map((perm) => {
                const info = describeAndroidPermission(perm, language);
                return (
                  <li
                    key={info.key}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-400/12 dark:bg-[#090d1c]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        <Lock className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                        {info.label}
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {info.tier}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {info.reason}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Comments, Reviews & Bug Report / Beta -> delivered directly to Admin Inbox */}
        <section
          aria-labelledby="app-feedback-heading"
          className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-400/12"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3
                id="app-feedback-heading"
                className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                <MessageSquare
                  className="h-4 w-4 text-cyan-600 dark:text-cyan-300"
                  aria-hidden="true"
                />
                <span>Comments &amp; Reviews</span>
                {reviewSummary.totalCount > 0 && (
                  <span className="font-mono text-xs font-normal tabular-nums text-slate-500 dark:text-slate-400">
                    ({reviewSummary.totalCount})
                  </span>
                )}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Reviews go to our admin inbox first and appear publicly once approved.
              </p>
            </div>
            {reviewSummary.averageRating !== null && (
              <div
                className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-300"
                aria-label={`Average rating ${reviewSummary.averageRating} out of 5`}
              >
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                <span>{reviewSummary.averageRating.toFixed(1)}</span>
                <span className="font-normal text-slate-500 dark:text-slate-400">
                  / 5 ({reviewSummary.ratedCount})
                </span>
              </div>
            )}
          </div>

          {/* Approved Public Reviews List */}
          {reviewsLoading ? (
            <div className="mt-4 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Loading approved reviews…</span>
            </div>
          ) : publicReviews.length > 0 ? (
            <ul className="mt-4 space-y-2.5" aria-label="Approved user reviews">
              {publicReviews.map((rev) => (
                <li
                  key={rev.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-400/12 dark:bg-[#090d1c]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {rev.authorName}
                      </span>
                      {rev.appVersion && (
                        <span className="font-mono text-[11px] text-slate-500">
                          {rev.appVersion}
                        </span>
                      )}
                      {typeof rev.rating === 'number' && (
                        <span
                          className="inline-flex items-center gap-0.5 text-amber-500"
                          aria-label={`${rev.rating} out of 5 stars`}
                        >
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`h-3 w-3 ${
                                n <= rev.rating!
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300 dark:text-slate-700'
                              }`}
                              aria-hidden="true"
                            />
                          ))}
                        </span>
                      )}
                    </div>
                    <time
                      dateTime={rev.createdAt}
                      className="font-mono text-[11px] tabular-nums text-slate-500"
                    >
                      {formatReleaseDate(rev.createdAt.slice(0, 10))}
                    </time>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {rev.comment}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              No public reviews yet — be the first to share feedback below.
            </p>
          )}

          {feedbackReceipt ? (
            <div
              role="status"
              className="mt-4 rounded-xl border border-cyan-500/35 bg-cyan-50 p-4 dark:border-cyan-400/30 dark:bg-cyan-400/8"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-cyan-700 dark:text-cyan-300"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Thank you! Your feedback has been sent.
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Reference ID:{' '}
                    <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-300">
                      {feedbackReceipt}
                    </span>{' '}
                    · Delivered to our admin inbox. Approved reviews appear publicly here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setFeedbackReceipt(null)}
                    className="mt-3 text-xs font-medium text-cyan-700 underline-offset-4 hover:text-cyan-800 hover:underline cursor-pointer dark:text-cyan-300 dark:hover:text-cyan-200"
                  >
                    Write another comment
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitFeedback} noValidate className="mt-4 space-y-3.5">
              {/* Hidden honeypot for automated spam bots */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="feedback-website">Website</label>
                <input
                  id="feedback-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              {/* Mode switch: Review vs Bug Report / Beta */}
              <div className="flex flex-wrap items-center gap-2 pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setFeedbackMode('review');
                    setFeedbackError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    feedbackMode === 'review'
                      ? 'bg-cyan-600 text-white dark:bg-cyan-400 dark:text-[#070913]'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-300'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Review / Comment</span>
                </button>
                <button
                  type="button"
                  data-testid="app-bug-report-tab"
                  onClick={() => {
                    setFeedbackMode('bug');
                    setFeedbackError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    feedbackMode === 'bug'
                      ? 'bg-orange-600 text-white dark:bg-orange-400 dark:text-[#070913]'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-300'
                  }`}
                >
                  <Bug className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{allUi.bugReport.tabLabel}</span>
                </button>
              </div>

              {feedbackMode === 'review' ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Rating (optional)
                  </span>
                  <div className="flex items-center gap-1" role="group" aria-label="App star rating">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = star <= rating;
                      return (
                        <button
                          key={star}
                          type="button"
                          aria-label={`Rate ${star} ${star === 1 ? 'star' : 'stars'}`}
                          aria-pressed={rating === star}
                          onClick={() => setRating((prev) => (prev === star ? 0 : star))}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-amber-500 cursor-pointer dark:text-slate-500 dark:hover:bg-slate-400/10 dark:hover:text-amber-300"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              active
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })}
                    {rating > 0 && (
                      <span className="ml-1.5 font-mono text-xs tabular-nums text-amber-600 dark:text-amber-300">
                        {rating}/5
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-orange-300/60 bg-orange-50/60 p-3.5 dark:border-orange-400/25 dark:bg-orange-950/15">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReportScope('bug')}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        reportScope === 'bug'
                          ? 'bg-orange-600 text-white'
                          : 'bg-white text-slate-700 border border-slate-200 dark:bg-[#131932] dark:text-slate-300 dark:border-slate-400/20'
                      }`}
                    >
                      {allUi.bugReport.bugOption}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportScope('beta')}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        reportScope === 'beta'
                          ? 'bg-cyan-600 text-white'
                          : 'bg-white text-slate-700 border border-slate-200 dark:bg-[#131932] dark:text-slate-300 dark:border-slate-400/20'
                      }`}
                    >
                      {allUi.bugReport.betaOption}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="relative">
                      <Smartphone
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        maxLength={60}
                        value={deviceModel}
                        onChange={(e) => setDeviceModel(e.target.value)}
                        placeholder={allUi.bugReport.devicePlaceholder}
                        className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                      />
                    </div>
                    <input
                      type="text"
                      maxLength={32}
                      value={androidVersion}
                      onChange={(e) => setAndroidVersion(e.target.value)}
                      placeholder={allUi.bugReport.androidPlaceholder}
                      className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                    />
                  </div>
                </div>
              )}

              {/* Optional Name & Email */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="feedback-name" className="sr-only">
                    Your name (optional)
                  </label>
                  <input
                    id="feedback-name"
                    type="text"
                    maxLength={FEEDBACK_MAX_NAME}
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    placeholder="Your name (optional)"
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
                  />
                </div>
                <div>
                  <label htmlFor="feedback-email" className="sr-only">
                    Email for a reply (optional)
                  </label>
                  <input
                    id="feedback-email"
                    type="email"
                    maxLength={FEEDBACK_MAX_EMAIL}
                    value={reviewerEmail}
                    onChange={(e) => setReviewerEmail(e.target.value)}
                    placeholder="Email for reply (optional)"
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
                  />
                </div>
              </div>

              {/* Character-limited Comment Textarea */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="feedback-comment"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Your comment or review
                  </label>
                  <span
                    aria-live="polite"
                    className={`font-mono text-[11px] tabular-nums ${
                      remainingChars <= 50
                        ? 'text-orange-700 dark:text-orange-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {comment.length} / {FEEDBACK_MAX_CHARS}
                  </span>
                </div>
                <textarea
                  id="feedback-comment"
                  rows={3}
                  maxLength={FEEDBACK_MAX_CHARS}
                  value={comment}
                  onChange={(e) => {
                    setComment(e.target.value.slice(0, FEEDBACK_MAX_CHARS));
                    if (feedbackError) setFeedbackError(null);
                  }}
                  placeholder={`Write your feedback, bug report, or review for ${app.name}…`}
                  className="w-full resize-y rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
                />
              </div>

              {feedbackError && (
                <p
                  role="alert"
                  className="rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
                >
                  {feedbackError}
                </p>
              )}

              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500">
                  {remainingChars} characters remaining
                </span>
                <button
                  type="submit"
                  disabled={feedbackSubmitting}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-5 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer ${
                    feedbackMode === 'bug'
                      ? 'bg-orange-600 hover:bg-orange-700 dark:bg-orange-400 dark:text-[#070913] dark:hover:bg-orange-300'
                      : 'bg-cyan-600 hover:bg-cyan-700 dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300'
                  }`}
                >
                  {feedbackSubmitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {feedbackSubmitting
                      ? 'Submitting…'
                      : feedbackMode === 'bug'
                        ? allUi.bugReport.submit
                        : 'Submit'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Semantic Similar Apps powered by Gemini Embedding 2 */}
        <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-400/12">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Similar releases
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ranked by multimodal cosine similarity across descriptions and icons.
              </p>
            </div>
            {!similar && (
              <button
                type="button"
                onClick={handleFindSimilar}
                disabled={similarLoading}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-violet-300 bg-violet-50 px-3.5 py-1.5 text-xs font-medium text-violet-800 transition-colors hover:bg-violet-100 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer dark:border-violet-400/35 dark:bg-violet-500/12 dark:text-violet-200 dark:hover:bg-violet-500/20"
              >
                {similarLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Network className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{similarLoading ? 'Matching…' : 'Find similar'}</span>
              </button>
            )}
          </div>

          {similarError && (
            <p className="mt-3 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-800 dark:border-orange-400/30 dark:bg-orange-500/10 dark:text-orange-200">
              {similarError}
            </p>
          )}

          {similar && similar.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {similar.map((m) => (
                <button
                  key={m.appId}
                  type="button"
                  onClick={() => onSelectApp(m.app)}
                  className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-left transition-colors hover:border-violet-400 hover:bg-white cursor-pointer dark:border-slate-400/14 dark:bg-[#121831] dark:hover:border-violet-400/40"
                >
                  <AppIcon
                    name={m.app.name}
                    iconUrl={m.app.iconUrl}
                    accentColor={m.app.accentColor}
                    cropScale={m.app.iconCropScale}
                    sizeClass="h-10 w-10"
                    radiusClass="rounded-[10px]"
                    textSizeClass="text-xs"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {m.app.name}
                    </p>
                    <p className="truncate font-mono text-[11px] tabular-nums text-violet-700 dark:text-violet-300">
                      {Math.round(m.score * 100)}% match
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Screenshot Lightbox */}
      {lightboxIdx !== null && safeScreenshots[lightboxIdx] && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/94 p-4 md:backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`${app.name} screenshot viewer`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxIdx(null);
          }}
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label="Close screenshot viewer"
            className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          {safeScreenshots.length > 1 && (
            <button
              type="button"
              onClick={() =>
                setLightboxIdx(
                  (lightboxIdx - 1 + safeScreenshots.length) % safeScreenshots.length,
                )
              }
              aria-label="Previous screenshot"
              className="absolute left-4 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <figure className="flex max-h-[86vh] max-w-[90vw] flex-col items-center">
            <img
              src={safeScreenshots[lightboxIdx]}
              alt={`${app.name} screenshot ${lightboxIdx + 1}`}
              className="max-h-[80vh] max-w-full rounded-xl border border-white/15 object-contain shadow-2xl"
            />
            <figcaption className="mt-3 font-mono text-xs tabular-nums text-slate-300">
              {lightboxIdx + 1} / {safeScreenshots.length}
            </figcaption>
          </figure>

          {safeScreenshots.length > 1 && (
            <button
              type="button"
              onClick={() => setLightboxIdx((lightboxIdx + 1) % safeScreenshots.length)}
              aria-label="Next screenshot"
              className="absolute right-4 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
