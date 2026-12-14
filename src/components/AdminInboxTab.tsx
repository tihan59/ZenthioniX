import { useState } from 'react';
import {
  Bug,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  Globe,
  Inbox,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Star,
  Trash2,
  Truck,
  Wallet,
} from 'lucide-react';
import { deleteAdminInquiry, updateAdminInquiry } from '../lib/api';
import {
  deleteInquiryInFirestore,
  getFirebaseIdToken,
  updateInquiryInFirestore,
} from '../lib/firebase';
import { buildInquiriesCsv } from '../utils/exportHelpers';
import type { InquiryStatus, ServiceInquiry } from '../types';

interface AdminInboxTabProps {
  authToken: string;
  cloudConnected?: boolean;
  inquiries: ServiceInquiry[];
  loading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onUpdated: (next: ServiceInquiry) => void;
  onDeleted: (id: string) => void;
  onReviewsMutated?: () => Promise<void>;
  onLogActivity?: (action: string, targetType: string, targetId: string, summary: string) => void;
  onNotify: (msg: string) => void;
}

const STATUS_LABEL: Record<InquiryStatus, string> = {
  new: 'New',
  in_progress: 'In Progress',
  replied: 'Replied',
  closed: 'Closed',
};

const STATUS_TEXT_CLASS: Record<InquiryStatus, string> = {
  new: 'text-cyan-700 dark:text-cyan-300',
  in_progress: 'text-violet-700 dark:text-violet-300',
  replied: 'text-emerald-700 dark:text-emerald-300',
  closed: 'text-slate-500 dark:text-slate-400',
};

const METHOD_LABEL: Record<ServiceInquiry['contactMethod'], string> = {
  whatsapp: 'WhatsApp',
  email: 'Email',
  facebook: 'Facebook',
  none: 'Not provided',
};

type InboxKindKey =
  | 'service'
  | 'app_review'
  | 'shop_order'
  | 'shop_review'
  | 'app_request'
  | 'bug_report'
  | 'return_request';

function getInquiryKind(item: ServiceInquiry): InboxKindKey {
  if (item.kind === 'app_review') return 'app_review';
  if (item.kind === 'shop_order') return 'shop_order';
  if (item.kind === 'shop_review') return 'shop_review';
  if (item.kind === 'app_request') return 'app_request';
  if (item.kind === 'bug_report') return 'bug_report';
  if (item.kind === 'return_request') return 'return_request';
  return 'service';
}

function isReviewKind(kind: InboxKindKey): boolean {
  return kind === 'app_review' || kind === 'shop_review';
}

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getQuickReplyHref(item: ServiceInquiry): string | null {
  if (item.contactMethod === 'whatsapp') {
    const digits = item.contactValue.replace(/\D/g, '');
    if (digits.length >= 7 && digits.length <= 15) {
      const text = encodeURIComponent(
        `Hi ${item.name}, this is ZenthioniX regarding your ${item.serviceTitle} request (${item.referenceCode}).`,
      );
      return `https://wa.me/${digits}?text=${text}`;
    }
    return null;
  }
  if (item.contactMethod === 'email') {
    const subject = encodeURIComponent(
      `ZenthioniX — Re: ${item.serviceTitle} (${item.referenceCode})`,
    );
    return `mailto:${item.contactValue}?subject=${subject}`;
  }
  if (item.contactMethod === 'facebook') {
    const raw = item.contactValue.trim();
    const candidate = /^https?:\/\//i.test(raw) ? raw : '';
    if (!candidate) return null;
    try {
      const u = new URL(candidate);
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function AdminInboxTab({
  authToken,
  cloudConnected = false,
  inquiries,
  loading,
  error,
  onRefresh,
  onUpdated,
  onDeleted,
  onReviewsMutated,
  onLogActivity,
  onNotify,
}: AdminInboxTabProps) {
  const [filter, setFilter] = useState<'all' | InquiryStatus>('all');
  const [kindFilter, setKindFilter] = useState<'all' | InboxKindKey>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [trackingNoteDrafts, setTrackingNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const kindScoped =
    kindFilter === 'all'
      ? inquiries
      : inquiries.filter((item) => getInquiryKind(item) === kindFilter);

  const visible =
    filter === 'all' ? kindScoped : kindScoped.filter((item) => item.status === filter);

  const selected =
    visible.find((item) => item.id === selectedId) || visible[0] || null;

  const currentNote = selected
    ? (noteDrafts[selected.id] ?? selected.adminNote ?? '')
    : '';
  const currentTrackingNote = selected
    ? (trackingNoteDrafts[selected.id] ?? selected.trackingNote ?? '')
    : '';

  const applyPatch = async (
    item: ServiceInquiry,
    patch: {
      status?: InquiryStatus;
      adminNote?: string;
      trackingNote?: string;
      paymentVerified?: boolean;
      isPublic?: boolean;
    },
  ): Promise<ServiceInquiry> => {
    const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
    let updated: ServiceInquiry;
    try {
      updated = await updateAdminInquiry(item.id, patch, activeToken);
    } catch (srvErr) {
      if (!cloudConnected) throw srvErr;
      updated = {
        ...item,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
    }
    if (cloudConnected) {
      await updateInquiryInFirestore(item, patch);
    }
    return updated;
  };

  const handleStatusChange = async (item: ServiceInquiry, status: InquiryStatus) => {
    setSavingId(item.id);
    try {
      const updated = await applyPatch(item, { status });
      onUpdated(updated);
      onLogActivity?.('update', 'inquiry', item.referenceCode, `Marked ${item.referenceCode} as ${STATUS_LABEL[status]}`);
      onNotify(`Marked ${item.referenceCode} as ${STATUS_LABEL[status]}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveNote = async (item: ServiceInquiry) => {
    const note = noteDrafts[item.id] ?? item.adminNote ?? '';
    setSavingId(item.id);
    try {
      const updated = await applyPatch(item, { adminNote: note });
      onUpdated(updated);
      onNotify(`Saved note for ${item.referenceCode}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save note.');
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveTrackingNote = async (item: ServiceInquiry) => {
    const trackingNote = trackingNoteDrafts[item.id] ?? item.trackingNote ?? '';
    setSavingId(item.id);
    try {
      const updated = await applyPatch(item, { trackingNote });
      onUpdated(updated);
      onLogActivity?.('update', 'shop_order', item.referenceCode, `Updated tracking note on ${item.referenceCode}`);
      onNotify(`Updated public order tracking status for ${item.referenceCode}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save tracking note.');
    } finally {
      setSavingId(null);
    }
  };

  const handleTogglePaymentVerified = async (item: ServiceInquiry) => {
    const nextVerified = !item.paymentVerified;
    setSavingId(item.id);
    try {
      const updated = await applyPatch(item, { paymentVerified: nextVerified });
      onUpdated(updated);
      onLogActivity?.(
        'update',
        'shop_order',
        item.referenceCode,
        nextVerified
          ? `Verified payment TrxID for ${item.referenceCode}`
          : `Unmarked payment verification for ${item.referenceCode}`,
      );
      onNotify(
        nextVerified
          ? `Marked payment verified for ${item.referenceCode}.`
          : `Payment verification removed for ${item.referenceCode}.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update payment verification.');
    } finally {
      setSavingId(null);
    }
  };

  const handleTogglePublic = async (item: ServiceInquiry) => {
    const k = getInquiryKind(item);
    if (!isReviewKind(k)) return;
    const nextPublic = !item.isPublic;
    setSavingId(item.id);
    try {
      const updated = await applyPatch(item, { isPublic: nextPublic });
      onUpdated(updated);
      void onReviewsMutated?.();
      onLogActivity?.(
        'update',
        'review',
        item.referenceCode,
        nextPublic ? `Approved public review ${item.referenceCode}` : `Hid public review ${item.referenceCode}`,
      );
      onNotify(
        nextPublic
          ? `Approved & published review ${item.referenceCode} on ${item.appName || (k === 'shop_review' ? 'shop product' : 'app page')}.`
          : `Hid review ${item.referenceCode} from public listing.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update review visibility.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (item: ServiceInquiry) => {
    setDeletingId(item.id);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      if (cloudConnected) {
        await deleteInquiryInFirestore(
          item.id,
          getInquiryKind(item) === 'shop_order' ? item.referenceCode : undefined,
        );
        await deleteAdminInquiry(item.id, activeToken).catch(() => undefined);
      } else {
        await deleteAdminInquiry(item.id, activeToken);
      }
      onDeleted(item.id);
      if (isReviewKind(getInquiryKind(item))) {
        void onReviewsMutated?.();
      }
      setConfirmDeleteId(null);
      if (selectedId === item.id) setSelectedId(null);
      onLogActivity?.('delete', 'inquiry', item.referenceCode, `Deleted inquiry ${item.referenceCode}`);
      onNotify(`Deleted inquiry ${item.referenceCode}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to delete inquiry.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyContact = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onNotify(`Copied ${value}`);
    } catch {
      onNotify(value);
    }
  };

  const handleExportCsv = () => {
    const csv = buildInquiriesCsv(visible);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zenthionix-inquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onLogActivity?.('export', 'inbox', kindFilter, `Exported ${visible.length} inbox record(s) to CSV`);
    onNotify(`Exported ${visible.length} record(s) to CSV.`);
  };

  const kindCounts = {
    all: inquiries.length,
    service: inquiries.filter((i) => getInquiryKind(i) === 'service').length,
    shop_order: inquiries.filter((i) => getInquiryKind(i) === 'shop_order').length,
    return_request: inquiries.filter((i) => getInquiryKind(i) === 'return_request').length,
    bug_report: inquiries.filter((i) => getInquiryKind(i) === 'bug_report').length,
    shop_review: inquiries.filter((i) => getInquiryKind(i) === 'shop_review').length,
    app_review: inquiries.filter((i) => getInquiryKind(i) === 'app_review').length,
    app_request: inquiries.filter((i) => getInquiryKind(i) === 'app_request').length,
  };

  const counts = {
    all: kindScoped.length,
    new: kindScoped.filter((i) => i.status === 'new').length,
    in_progress: kindScoped.filter((i) => i.status === 'in_progress').length,
    replied: kindScoped.filter((i) => i.status === 'replied').length,
    closed: kindScoped.filter((i) => i.status === 'closed').length,
  };

  return (
    <section aria-label="Admin inbox" className="mt-8">
      {/* Toolbar: Type & Status Filters + Refresh */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div
            className="flex flex-wrap items-center gap-1"
            role="group"
            aria-label="Filter by message type"
          >
            {(
              [
                ['all', 'All'],
                ['service', 'Services'],
                ['app_request', 'App Requests'],
                ['bug_report', 'Bug Reports'],
                ['shop_order', 'Shop Orders'],
                ['return_request', 'Returns / Warranty'],
                ['shop_review', 'Shop Reviews'],
                ['app_review', 'App Reviews'],
              ] as const
            ).map(([key, label]) => {
              const active = kindFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setKindFilter(key)}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border border-violet-400 bg-violet-50 text-violet-800 dark:border-violet-400/45 dark:bg-violet-500/16 dark:text-violet-200'
                      : 'border border-slate-200 bg-white text-slate-600 hover:text-slate-950 dark:border-slate-400/14 dark:bg-[#0d1225] dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {label}{' '}
                  <span className="font-mono text-[11px] tabular-nums opacity-80">
                    ({kindCounts[key]})
                  </span>
                </button>
              );
            })}
          </div>

          <span
            aria-hidden="true"
            className="hidden h-4 w-px bg-slate-300 sm:inline-block dark:bg-slate-400/18"
          />

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter by status"
          >
            {(['all', 'new', 'in_progress', 'replied', 'closed'] as const).map((key) => {
              const active = filter === key;
              const label = key === 'all' ? 'All statuses' : STATUS_LABEL[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border border-cyan-500/60 bg-cyan-50 text-cyan-800 dark:border-cyan-400/40 dark:bg-cyan-400/14 dark:text-cyan-200'
                      : 'border border-slate-200 bg-white text-slate-600 hover:text-slate-950 dark:border-slate-400/14 dark:bg-[#0d1225] dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {label}{' '}
                  <span className="font-mono text-[11px] tabular-nums opacity-80">
                    ({counts[key]})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            disabled={visible.length === 0}
            onClick={handleExportCsv}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500/50 hover:text-slate-950 disabled:opacity-50 cursor-pointer dark:border-slate-400/18 dark:bg-[#0d1225] dark:text-slate-300 dark:hover:border-cyan-400/40 dark:hover:text-white"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500/50 hover:text-slate-950 disabled:opacity-60 cursor-pointer dark:border-slate-400/18 dark:bg-[#0d1225] dark:text-slate-300 dark:hover:border-cyan-400/40 dark:hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-orange-300 bg-orange-50 px-4 py-3 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
        >
          {error}
        </p>
      )}

      {loading && inquiries.length === 0 ? (
        <div className="mt-5 flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-600 shadow-xs dark:border-slate-400/12 dark:bg-[#0d1225] dark:text-slate-400 dark:shadow-none">
          <Loader2
            className="mr-2.5 h-4 w-4 animate-spin text-cyan-600 dark:text-cyan-300"
            aria-hidden="true"
          />
          Loading customer inbox…
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-5 rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs dark:border-slate-400/12 dark:bg-[#0d1225] dark:shadow-none">
          <Inbox className="mx-auto h-7 w-7 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
            {inquiries.length === 0
              ? 'No inbox messages yet.'
              : 'No matching messages in this filter.'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Cybersecurity service requests and app comments/reviews appear here automatically.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Message List */}
          <div className="space-y-2 lg:col-span-5">
            {visible.map((item) => {
              const isSelected = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id);
                    setConfirmDeleteId(null);
                  }}
                  className={`w-full rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-cyan-500/60 bg-cyan-50/70 dark:border-cyan-400/45 dark:bg-[#121936]'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-400/14 dark:bg-[#0d1225] dark:hover:border-slate-300/28'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.name}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {item.serviceTitle}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.message}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono">
                    <span className={`font-medium ${STATUS_TEXT_CLASS[item.status]}`}>
                      {STATUS_LABEL[item.status]}
                    </span>
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                      ·
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">{item.referenceCode}</span>
                    {getInquiryKind(item) === 'shop_order' && (
                      <>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                          ·
                        </span>
                        <span className="text-cyan-700 font-medium dark:text-cyan-300">Shop Order</span>
                      </>
                    )}
                    {getInquiryKind(item) === 'return_request' && (
                      <>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium dark:text-amber-300">
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          Return / Warranty
                        </span>
                      </>
                    )}
                    {getInquiryKind(item) === 'app_request' && (
                      <>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium dark:text-emerald-300">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          App Request
                        </span>
                      </>
                    )}
                    {getInquiryKind(item) === 'bug_report' && (
                      <>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 text-orange-700 font-medium dark:text-orange-300">
                          <Bug className="h-3 w-3" aria-hidden="true" />
                          Bug Report
                        </span>
                      </>
                    )}
                    {(getInquiryKind(item) === 'app_review' ||
                      getInquiryKind(item) === 'shop_review') && (
                      <>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                          ·
                        </span>
                        <span className="text-violet-700 dark:text-violet-300">
                          {getInquiryKind(item) === 'shop_review' ? 'Shop Review' : 'App Review'}
                        </span>
                        {item.isPublic && (
                          <span className="text-emerald-700 font-semibold dark:text-emerald-300">
                            · Public
                          </span>
                        )}
                        {typeof item.rating === 'number' && (
                          <span className="inline-flex items-center gap-0.5 text-amber-600 tabular-nums dark:text-amber-300">
                            <Star
                              className="h-3 w-3 fill-amber-400 text-amber-400"
                              aria-hidden="true"
                            />
                            {item.rating}/5
                          </span>
                        )}
                      </>
                    )}
                    {item.urgency === 'urgent' && (
                      <>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                          ·
                        </span>
                        <span className="text-orange-700 font-semibold dark:text-orange-300">
                          Urgent
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Inquiry Detail Pane */}
          {selected && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7 dark:border-slate-400/16 dark:bg-[#0d1225] dark:shadow-none">
              <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between dark:border-slate-400/12">
                <div>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {selected.referenceCode} · {formatDateTime(selected.createdAt)}
                    {getInquiryKind(selected) === 'shop_order' && (
                      <span className="ml-2 text-cyan-700 dark:text-cyan-300">
                        · Shop Order
                      </span>
                    )}
                    {getInquiryKind(selected) === 'return_request' && (
                      <span className="ml-2 text-amber-700 dark:text-amber-300">
                        · Return / Warranty Request
                      </span>
                    )}
                    {getInquiryKind(selected) === 'app_request' && (
                      <span className="ml-2 text-emerald-700 dark:text-emerald-300">
                        · App Request
                      </span>
                    )}
                    {getInquiryKind(selected) === 'bug_report' && (
                      <span className="ml-2 text-orange-700 dark:text-orange-300">
                        · Bug / Beta Report
                      </span>
                    )}
                    {getInquiryKind(selected) === 'shop_review' && (
                      <span className="ml-2 text-violet-700 dark:text-violet-300">
                        · Shop Review
                      </span>
                    )}
                    {getInquiryKind(selected) === 'app_review' && (
                      <span className="ml-2 text-violet-700 dark:text-violet-300">
                        · App Review
                      </span>
                    )}
                    {selected.urgency === 'urgent' && (
                      <span className="ml-2 text-orange-700 font-semibold dark:text-orange-300">
                        · Urgent
                      </span>
                    )}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-slate-50">
                    {selected.name}
                  </h2>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-medium text-cyan-700 dark:font-normal dark:text-cyan-300">
                    <span>{selected.serviceTitle}</span>
                    {typeof selected.rating === 'number' && (
                      <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-amber-600 dark:text-amber-300">
                        <Star
                          className="h-3.5 w-3.5 fill-amber-400 text-amber-400"
                          aria-hidden="true"
                        />
                        {selected.rating}/5
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label htmlFor="inbox-status" className="sr-only">
                    Status
                  </label>
                  <select
                    id="inbox-status"
                    value={selected.status}
                    disabled={savingId === selected.id}
                    onChange={(e) =>
                      void handleStatusChange(selected, e.target.value as InquiryStatus)
                    }
                    className="min-h-[38px] rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100 dark:focus:border-cyan-400/60"
                  >
                    <option value="new">New</option>
                    <option value="in_progress">In Progress</option>
                    <option value="replied">Replied</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              </div>

              {/* Contact Info & 1-click reply */}
              <div className="mt-5 grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 dark:border-slate-400/12 dark:bg-[#090d1c]">
                <div>
                  <p className="text-[11px] text-slate-500">
                    {selected.contactMethod === 'none'
                      ? 'Contact'
                      : `Preferred Contact (${METHOD_LABEL[selected.contactMethod]})`}
                  </p>
                  <p className="mt-1 break-all font-mono text-xs text-slate-900 dark:text-slate-100">
                    {selected.contactMethod === 'none' || !selected.contactValue
                      ? 'No contact provided'
                      : selected.contactValue}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">
                    {getInquiryKind(selected) === 'app_review'
                      ? 'App Build'
                      : getInquiryKind(selected) === 'shop_review'
                        ? 'Shop Product'
                        : getInquiryKind(selected) === 'shop_order'
                          ? 'Delivery Location & Order Summary'
                          : getInquiryKind(selected) === 'return_request'
                            ? 'Linked Order & Product'
                            : getInquiryKind(selected) === 'app_request'
                              ? 'Requested Category / Focus'
                              : getInquiryKind(selected) === 'bug_report'
                                ? 'App Build / Device Details'
                                : 'Target Website / App'}
                  </p>
                  <p className="mt-1 break-all text-xs text-slate-700 dark:text-slate-200">
                    {selected.targetScope || 'Not specified'}
                  </p>
                </div>

                {selected.contactMethod !== 'none' && selected.contactValue && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 sm:col-span-2">
                    {(() => {
                      const replyHref = getQuickReplyHref(selected);
                      if (!replyHref) return null;
                      const isMail = selected.contactMethod === 'email';
                      return (
                        <a
                          href={replyHref}
                          target={isMail ? undefined : '_blank'}
                          rel={isMail ? undefined : 'noopener noreferrer'}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                        >
                          {isMail ? (
                            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>Reply via {METHOD_LABEL[selected.contactMethod]}</span>
                        </a>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => void handleCopyContact(selected.contactValue)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-950 cursor-pointer dark:border-slate-400/18 dark:bg-[#0d1225] dark:text-slate-200 dark:hover:border-slate-300/38 dark:hover:text-white"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy contact</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Message / Review Text */}
              <div className="mt-5">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  {getInquiryKind(selected) === 'app_review' ||
                  getInquiryKind(selected) === 'shop_review'
                    ? 'Customer Review'
                    : getInquiryKind(selected) === 'shop_order'
                      ? 'Order Details (Name, Phone, Location & Items)'
                      : 'Customer Message'}
                </p>
                <p className="mt-2 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 dark:border-slate-400/10 dark:bg-[#0a0f20] dark:text-slate-200">
                  {selected.message}
                </p>
              </div>

              {/* Public Storefront Moderation (App Reviews & Shop Reviews — orders & cyber inquiries stay strictly private) */}
              {(getInquiryKind(selected) === 'app_review' ||
                getInquiryKind(selected) === 'shop_review') && (
                <div className="mt-5 flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-400/14 dark:bg-[#090d1c]">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {selected.isPublic
                        ? getInquiryKind(selected) === 'shop_review'
                          ? 'Published on Shop Product'
                          : 'Published on App Page'
                        : 'Private (Pending Approval)'}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      Only the reviewer&apos;s name, star rating, and comment appear publicly — email
                      and admin notes stay strictly private.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingId === selected.id}
                    onClick={() => void handleTogglePublic(selected)}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer ${
                      selected.isPublic
                        ? 'border border-slate-300 bg-white text-slate-700 hover:border-orange-400 hover:text-orange-700 dark:border-slate-400/25 dark:bg-[#131932] dark:text-slate-200 dark:hover:border-orange-400/45 dark:hover:text-orange-200'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-[#04120c] dark:hover:bg-emerald-400'
                    }`}
                  >
                    {selected.isPublic ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hide from Public</span>
                      </>
                    ) : (
                      <>
                        <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Approve &amp; Publish</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Payment & Delivery Verification + Public Order Tracking Note */}
              {getInquiryKind(selected) === 'shop_order' && (
                <div className="mt-5 space-y-4">
                  {(selected.paymentMethod || selected.deliveryZone) && (
                    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-400/14 dark:bg-[#090d1c]">
                      <div className="space-y-1 text-xs">
                        <p className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                          <Wallet className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                          <span>
                            Payment:{' '}
                            {selected.paymentMethod === 'cod'
                              ? 'Cash on Delivery (COD)'
                              : (selected.paymentMethod || 'cod').toUpperCase()}
                          </span>
                          {selected.deliveryZone && (
                            <span className="font-normal text-slate-500 dark:text-slate-400">
                              · {selected.deliveryZone === 'outside_dhaka' ? 'Outside Dhaka' : 'Inside Dhaka'} (
                              ৳{selected.deliveryFee ?? 0})
                            </span>
                          )}
                        </p>
                        {(selected.paymentSenderNumber || selected.paymentTrxId) && (
                          <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            Sender: {selected.paymentSenderNumber || '—'} · TrxID:{' '}
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {selected.paymentTrxId || '—'}
                            </span>
                          </p>
                        )}
                      </div>

                      {selected.paymentMethod && selected.paymentMethod !== 'cod' && (
                        <button
                          type="button"
                          disabled={savingId === selected.id}
                          onClick={() => void handleTogglePaymentVerified(selected)}
                          className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer ${
                            selected.paymentVerified
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-[#04120c]'
                              : 'border border-amber-400/60 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-500/12 dark:text-amber-200'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{selected.paymentVerified ? 'Payment Verified' : 'Verify Payment TrxID'}</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="rounded-xl border border-cyan-500/25 bg-cyan-50/60 p-4 dark:border-cyan-400/20 dark:bg-cyan-400/6">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <Truck className="h-4 w-4 text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
                      <label htmlFor="inbox-tracking-note">
                        Public Order Tracking Note (shown on Track Order for {selected.referenceCode})
                      </label>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                      Customer name, phone, and address remain strictly private. Only delivery stage and this note appear when tracked.
                    </p>
                    <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        id="inbox-tracking-note"
                        type="text"
                        maxLength={240}
                        value={currentTrackingNote}
                        onChange={(e) =>
                          setTrackingNoteDrafts((prev) => ({
                            ...prev,
                            [selected.id]: e.target.value,
                          }))
                        }
                        placeholder="e.g., Dispatched via Steadfast Courier · Parcel #STF-88412"
                        className="min-h-[38px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                      />
                      <button
                        type="button"
                        disabled={savingId === selected.id}
                        onClick={() => void handleSaveTrackingNote(selected)}
                        className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913]"
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Update Tracking</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Private Admin Note */}
              <div className="mt-5">
                <label
                  htmlFor="inbox-admin-note"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Private Admin Note
                </label>
                <textarea
                  id="inbox-admin-note"
                  rows={2}
                  maxLength={1000}
                  value={currentNote}
                  onChange={(e) =>
                    setNoteDrafts((prev) => ({ ...prev, [selected.id]: e.target.value }))
                  }
                  placeholder="Quote sent, follow-up date, or internal notes…"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
                />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={savingId === selected.id}
                    onClick={() => void handleSaveNote(selected)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-cyan-600/35 bg-cyan-50 px-3.5 text-xs font-semibold text-cyan-800 transition-colors hover:bg-cyan-100 disabled:opacity-60 cursor-pointer dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200 dark:hover:bg-cyan-400/20"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save Note</span>
                  </button>

                  {confirmDeleteId === selected.id ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-orange-700 dark:text-orange-200">
                        Delete permanently?
                      </span>
                      <button
                        type="button"
                        disabled={deletingId === selected.id}
                        onClick={() => void handleDelete(selected)}
                        className="min-h-[34px] rounded-md bg-orange-600 px-3 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer dark:bg-orange-500 dark:hover:bg-orange-400"
                      >
                        {deletingId === selected.id ? 'Deleting…' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[34px] rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700 hover:bg-slate-100 hover:text-slate-950 cursor-pointer dark:border-slate-400/20 dark:bg-transparent dark:text-slate-300 dark:hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selected.id)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600 transition-colors hover:border-orange-400 hover:text-orange-700 cursor-pointer dark:border-slate-400/16 dark:bg-transparent dark:text-slate-400 dark:hover:border-orange-400/45 dark:hover:text-orange-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
