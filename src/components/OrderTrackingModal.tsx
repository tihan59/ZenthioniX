import { type FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PackageSearch,
  RotateCcw,
  Search,
  Truck,
  X,
} from 'lucide-react';
import type { CustomerUser, OrderTrackingStatus, SiteLanguage } from '../types';
import {
  ApiHttpError,
  cancelShopOrder,
  submitOrderReturnRequest,
  trackShopOrder,
} from '../lib/api';
import {
  cancelMyOrderInFirestore,
  lookupOrderTrackingInFirestore,
  submitInquiryToFirestore,
} from '../lib/firebase';
import { getUiText } from '../utils/i18n';
import {
  canCustomerCancelOrder,
  canCustomerRequestReturn,
  getOrderStageInfo,
  isOrderCancelledNote,
} from '../utils/shopHelpers';

interface OrderTrackingModalProps {
  open: boolean;
  language: SiteLanguage;
  initialRefCode?: string;
  cloudConnected?: boolean;
  customerUser?: CustomerUser | null;
  onClose: () => void;
}

const TIMELINE_STEPS = [
  'Order Received',
  'Confirmed & Preparing',
  'Dispatched / Out for Delivery',
  'Delivered / Completed',
];

export function OrderTrackingModal({
  open,
  language,
  initialRefCode = '',
  customerUser = null,
  onClose,
}: OrderTrackingModalProps) {
  const [refInput, setRefInput] = useState(initialRefCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OrderTrackingStatus | null>(null);

  // Self-service Cancel state
  const [cancelPanelOpen, setCancelPanelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // Return / Warranty Request state
  const [returnPanelOpen, setReturnPanelOpen] = useState(false);
  const [returnType, setReturnType] = useState<'return' | 'warranty' | 'exchange'>('return');
  const [returnReason, setReturnReason] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);
  const [returnReceiptRef, setReturnReceiptRef] = useState<string | null>(null);

  const t = getUiText(language).shop;

  const resetActionStates = () => {
    setCancelPanelOpen(false);
    setCancelReason('');
    setCancelError(null);
    setReturnPanelOpen(false);
    setReturnReason('');
    setReturnError(null);
    setReturnReceiptRef(null);
  };

  const runLookup = async (rawCode: string) => {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) {
      setError('Please enter your order reference code (e.g. SHP-A1B2).');
      return;
    }

    setError(null);
    setResult(null);
    resetActionStates();
    setLoading(true);

    try {
      let found: OrderTrackingStatus | null = null;
      let serverErr: unknown = null;
      try {
        found = await trackShopOrder(cleaned);
      } catch (err) {
        serverErr = err;
      }

      if (!found) {
        const fsFound = await lookupOrderTrackingInFirestore(cleaned).catch(() => null);
        if (fsFound) {
          found = fsFound;
        }
      }

      if (!found) {
        if (serverErr instanceof Error && serverErr.message && !serverErr.message.includes('No order found')) {
          setError(serverErr.message);
        } else {
          setError('No order found with that reference code. Check the code from your order receipt.');
        }
      } else {
        setResult(found);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check order status right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setError(null);
    setResult(null);
    setCancelPanelOpen(false);
    setCancelReason('');
    setCancelError(null);
    setReturnPanelOpen(false);
    setReturnReason('');
    setReturnError(null);
    setReturnReceiptRef(null);
    const trimmed = initialRefCode.trim();
    if (trimmed) {
      setRefInput(trimmed);
      void runLookup(trimmed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialRefCode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    await runLookup(refInput);
  };

  const handleConfirmCancel = async () => {
    if (!result) return;
    setCancelError(null);
    setCancelling(true);
    try {
      let updatedTracking: OrderTrackingStatus | null = null;
      let serverCloudSynced = false;
      try {
        const res = await cancelShopOrder(result.referenceCode, cancelReason);
        updatedTracking = res.tracking;
        serverCloudSynced = Boolean(res.cloudSynced);
      } catch (srvErr) {
        if (
          (srvErr instanceof ApiHttpError &&
            srvErr.status >= 400 &&
            srvErr.status < 500 &&
            srvErr.status !== 404) ||
          !customerUser?.uid
        ) {
          throw srvErr;
        }
      }

      if (!updatedTracking && customerUser?.uid) {
        await cancelMyOrderInFirestore(null, result.referenceCode, cancelReason);
        updatedTracking = await lookupOrderTrackingInFirestore(result.referenceCode).catch(
          () => null,
        );
      } else if (updatedTracking && !serverCloudSynced && customerUser?.uid) {
        await cancelMyOrderInFirestore(null, result.referenceCode, cancelReason).catch(
          () => undefined,
        );
      }

      if (updatedTracking) {
        setResult(updatedTracking);
      }
      setCancelPanelOpen(false);
      setCancelReason('');
    } catch (err) {
      setCancelError(
        err instanceof Error ? err.message : 'Unable to cancel this order right now.',
      );
    } finally {
      setCancelling(false);
    }
  };

  const handleSubmitReturn = async (e: FormEvent) => {
    e.preventDefault();
    if (!result) return;
    if (returnReason.trim().length < 10) {
      setReturnError('Please describe the issue or reason (at least 10 characters).');
      return;
    }
    setReturnError(null);
    setSubmittingReturn(true);
    try {
      let refCode = '';
      let hadServerPersist = false;
      let cloudSynced = false;
      let resInquiry: Parameters<typeof submitInquiryToFirestore>[0] | null = null;

      try {
        const res = await submitOrderReturnRequest(result.referenceCode, {
          requestType: returnType,
          reason: returnReason.trim(),
          ...(customerUser?.uid ? { customerUid: customerUser.uid } : {}),
        });
        refCode = res.referenceCode;
        hadServerPersist = Boolean(refCode);
        cloudSynced = Boolean(res.cloudSynced);
        if (res.inquiry) {
          resInquiry = {
            ...res.inquiry,
            kind: res.inquiry.kind ?? 'return_request',
          };
        }
      } catch (srvErr) {
        if (
          srvErr instanceof ApiHttpError &&
          srvErr.status >= 400 &&
          srvErr.status < 500 &&
          srvErr.status !== 404
        ) {
          throw srvErr;
        }
        const prefix = returnType === 'warranty' ? 'WR' : returnType === 'exchange' ? 'EX' : 'RT';
        refCode = `${prefix}-${Math.random().toString(36).replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase().padEnd(4, 'X')}`;
        resInquiry = {
          id: `ret_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          referenceCode: refCode,
          kind: 'return_request',
          name: customerUser?.displayName || 'Customer',
          contactMethod: customerUser?.email ? 'email' : 'whatsapp',
          contactValue: customerUser?.email || result.referenceCode,
          serviceId: `return:${result.referenceCode}`,
          serviceTitle: `${returnType.toUpperCase()} Request — ${result.referenceCode}`,
          targetScope: result.itemSummary,
          urgency: 'standard',
          message: returnReason.trim(),
          ...(customerUser?.uid ? { customerUid: customerUser.uid } : {}),
        };
      }

      if (resInquiry && !cloudSynced) {
        const fsPromise = submitInquiryToFirestore(resInquiry);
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

      setReturnReceiptRef(refCode);
      setReturnPanelOpen(false);
      setReturnReason('');
    } catch (err) {
      setReturnError(
        err instanceof Error ? err.message : 'Unable to submit return or warranty request.',
      );
    } finally {
      setSubmittingReturn(false);
    }
  };

  const stageInfo = result ? getOrderStageInfo(result.status, result.trackingNote) : null;
  const isCancelled = Boolean(
    result && result.status === 'closed' && isOrderCancelledNote(result.trackingNote),
  );
  const canCancel = Boolean(result && canCustomerCancelOrder(result.status, result.trackingNote));
  const canReturn = Boolean(result && canCustomerRequestReturn(result.status, result.trackingNote));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/68 p-4 md:backdrop-blur-[2px] sm:p-6 dark:bg-[#04060d]/86"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-tracking-title"
      onClick={onClose}
    >
      <div
        data-testid="order-tracking-modal"
        className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-7 dark:border-slate-400/20 dark:bg-[#0d1225]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close order tracking modal"
          className="absolute right-5 top-5 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 cursor-pointer dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="pr-10">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
            <Truck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Live Shop Order Tracker</span>
          </p>
          <h2
            id="order-tracking-title"
            className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-slate-50"
          >
            {t.trackTitle}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {t.trackSubtitle}
          </p>
        </div>

        <form onSubmit={handleLookup} className="mt-5 flex gap-2" noValidate>
          <label htmlFor="track-order-input" className="sr-only">
            Order reference code
          </label>
          <input
            id="track-order-input"
            data-testid="track-order-input"
            type="text"
            value={refInput}
            onChange={(e) => setRefInput(e.target.value.toUpperCase())}
            placeholder={t.trackInputPlaceholder}
            className="min-h-[42px] flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 font-mono text-sm uppercase text-slate-900 placeholder:normal-case placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={loading}
            data-testid="track-order-submit"
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg bg-cyan-600 px-4 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{t.trackSearchBtn}</span>
          </button>
        </form>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
          >
            {error}
          </p>
        )}

        {result && stageInfo && (
          <div
            data-testid="track-order-result"
            className="mt-5 space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 dark:border-slate-400/16 dark:bg-[#090d1c]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-400/12">
              <div>
                <p className="font-mono text-xs font-bold text-cyan-700 dark:text-cyan-300">
                  {result.referenceCode}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {result.itemSummary}
                </p>
                {result.paymentLabel && (
                  <p className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    Payment: {result.paymentLabel}
                  </p>
                )}
              </div>
              <span
                className={`font-mono text-xs font-semibold ${
                  isCancelled
                    ? 'text-orange-700 dark:text-orange-300'
                    : 'text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {stageInfo.label}
              </span>
            </div>

            {isCancelled ? (
              <div className="flex items-start gap-2.5 rounded-lg border border-orange-300/70 bg-orange-50/80 p-3 text-xs text-orange-900 dark:border-orange-400/30 dark:bg-orange-500/10 dark:text-orange-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-orange-600 dark:text-orange-300" aria-hidden="true" />
                <div>
                  <p className="font-semibold">{stageInfo.label}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed">{stageInfo.description}</p>
                </div>
              </div>
            ) : (
              <>
                {/* 4-Stage Delivery Timeline */}
                <ol className="space-y-2.5">
                  {TIMELINE_STEPS.map((label, idx) => {
                    const reached = idx <= stageInfo.stepIndex;
                    const current = idx === stageInfo.stepIndex;
                    return (
                      <li key={label} className="flex items-center gap-2.5 text-xs">
                        <CheckCircle2
                          className={`h-4 w-4 shrink-0 ${
                            reached
                              ? 'text-emerald-600 dark:text-emerald-300'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                          aria-hidden="true"
                        />
                        <span
                          className={
                            current
                              ? 'font-semibold text-slate-900 dark:text-white'
                              : reached
                                ? 'text-slate-700 dark:text-slate-300'
                                : 'text-slate-400 dark:text-slate-500'
                          }
                        >
                          {label}
                        </span>
                      </li>
                    );
                  })}
                </ol>

                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {stageInfo.description}
                </p>
              </>
            )}

            {result.trackingNote && (
              <div className="rounded-lg border border-cyan-500/25 bg-cyan-50/70 px-3.5 py-2.5 text-xs text-slate-800 dark:border-cyan-400/25 dark:bg-cyan-400/10 dark:text-cyan-100">
                <p className="font-semibold text-cyan-800 dark:text-cyan-300">Courier / Status Note</p>
                <p className="mt-0.5 leading-relaxed">{result.trackingNote}</p>
              </div>
            )}

            {/* Self-service Cancel Order & Return/Warranty Controls */}
            {(canCancel || canReturn) && (
              <div className="space-y-3 border-t border-slate-200 pt-3 dark:border-slate-400/12">
                {!cancelPanelOpen && !returnPanelOpen && (
                  <div className="flex flex-wrap items-center gap-2">
                    {canCancel && (
                      <button
                        type="button"
                        data-testid="track-cancel-order-btn"
                        onClick={() => {
                          setCancelPanelOpen(true);
                          setCancelError(null);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3 text-xs font-semibold text-orange-800 hover:bg-orange-100 cursor-pointer dark:border-orange-400/35 dark:bg-orange-500/12 dark:text-orange-200"
                      >
                        <span>{t.cancelOrderBtn}</span>
                      </button>
                    )}
                    {canReturn && (
                      <button
                        type="button"
                        data-testid="track-return-request-btn"
                        onClick={() => {
                          setReturnPanelOpen(true);
                          setReturnError(null);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-white px-3 text-xs font-semibold text-cyan-800 hover:bg-cyan-50 cursor-pointer dark:border-cyan-400/30 dark:bg-[#11162a] dark:text-cyan-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.returnRequestBtn}</span>
                      </button>
                    )}
                  </div>
                )}

                {cancelPanelOpen && (
                  <div
                    data-testid="track-cancel-confirm-panel"
                    className="space-y-2.5 rounded-lg border border-orange-300/80 bg-orange-50/80 p-3.5 text-xs dark:border-orange-400/30 dark:bg-orange-500/10"
                  >
                    <p className="font-semibold text-orange-900 dark:text-orange-200">
                      {t.confirmCancelPrompt}
                    </p>
                    <input
                      type="text"
                      maxLength={160}
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder={t.cancelReasonPlaceholder}
                      className="min-h-[36px] w-full rounded-lg border border-orange-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-orange-400 focus:outline-none dark:border-orange-400/25 dark:bg-[#0d1225] dark:text-slate-100"
                    />
                    {cancelError && (
                      <p role="alert" className="text-[11px] text-orange-800 dark:text-orange-200">
                        {cancelError}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={cancelling}
                        data-testid="track-confirm-cancel-submit"
                        onClick={() => void handleConfirmCancel()}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-orange-600 px-3 font-semibold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
                      >
                        {cancelling && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                        <span>{t.confirmCancelAction}</span>
                      </button>
                      <button
                        type="button"
                        disabled={cancelling}
                        onClick={() => setCancelPanelOpen(false)}
                        className="min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300"
                      >
                        {t.keepOrderAction}
                      </button>
                    </div>
                  </div>
                )}

                {returnPanelOpen && (
                  <form
                    onSubmit={handleSubmitReturn}
                    data-testid="track-return-form"
                    className="space-y-2.5 rounded-lg border border-cyan-500/30 bg-white p-3.5 text-xs dark:border-cyan-400/25 dark:bg-[#0d1225]"
                  >
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {t.returnRequestBtn}
                    </p>
                    <select
                      aria-label="Request type"
                      value={returnType}
                      onChange={(e) =>
                        setReturnType(e.target.value as 'return' | 'warranty' | 'exchange')
                      }
                      className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-100"
                    >
                      <option value="return">Return Request</option>
                      <option value="warranty">Warranty Claim</option>
                      <option value="exchange">Size / Variant Exchange</option>
                    </select>
                    <textarea
                      rows={3}
                      required
                      minLength={10}
                      maxLength={1500}
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      placeholder={t.returnReasonPlaceholder}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-100"
                    />
                    {returnError && (
                      <p role="alert" className="text-[11px] text-orange-700 dark:text-orange-300">
                        {returnError}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        disabled={submittingReturn}
                        data-testid="track-return-submit"
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-cyan-600 px-3 font-semibold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913]"
                      >
                        {submittingReturn && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                        <span>{t.submitReturnBtn}</span>
                      </button>
                      <button
                        type="button"
                        disabled={submittingReturn}
                        onClick={() => setReturnPanelOpen(false)}
                        className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-3 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {returnReceiptRef && (
              <div
                data-testid="track-return-receipt"
                className="rounded-lg border border-emerald-500/35 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-200"
              >
                {language === 'bn' ? 'রিটার্ন / ওয়ারেন্টি রিকোয়েস্ট জমা হয়েছে' : 'Return / Warranty request submitted'}:{' '}
                <strong className="font-mono">{returnReceiptRef}</strong>
              </div>
            )}

            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              Last updated: {new Date(result.updatedAt).toLocaleString()}
            </p>
          </div>
        )}

        {!result && !error && !loading && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500 dark:border-slate-400/14 dark:bg-[#090d1c] dark:text-slate-400">
            <PackageSearch className="h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-300" />
            <span>
              Your reference code starts with <strong className="font-mono">SHP-</strong> and was
              displayed immediately after placing a Shop order.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
