import { type FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, PackageSearch, Search, Truck, X } from 'lucide-react';
import type { OrderTrackingStatus, SiteLanguage } from '../types';
import { trackShopOrder } from '../lib/api';
import { lookupOrderTrackingInFirestore } from '../lib/firebase';
import { getUiText } from '../utils/i18n';
import { getOrderStageInfo } from '../utils/shopHelpers';

interface OrderTrackingModalProps {
  open: boolean;
  language: SiteLanguage;
  initialRefCode?: string;
  cloudConnected: boolean;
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
  cloudConnected,
  onClose,
}: OrderTrackingModalProps) {
  const [refInput, setRefInput] = useState(initialRefCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OrderTrackingStatus | null>(null);

  const t = getUiText(language).shop;

  useEffect(() => {
    if (initialRefCode) {
      setRefInput(initialRefCode);
    }
  }, [initialRefCode]);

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
    const cleaned = refInput.trim().toUpperCase();
    if (!cleaned) {
      setError('Please enter your order reference code (e.g. SHP-A1B2).');
      return;
    }

    setError(null);
    setResult(null);
    setLoading(true);

    try {
      let found: OrderTrackingStatus | null = null;
      try {
        found = await trackShopOrder(cleaned);
      } catch (srvErr) {
        if (!cloudConnected) {
          throw srvErr;
        }
      }

      if (!found && cloudConnected) {
        found = await lookupOrderTrackingInFirestore(cleaned);
      }

      if (!found) {
        setError('No order found with that reference code. Check the code from your order receipt.');
      } else {
        setResult(found);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check order status right now.');
    } finally {
      setLoading(false);
    }
  };

  const stageInfo = result ? getOrderStageInfo(result.status) : null;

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
              </div>
              <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {stageInfo.label}
              </span>
            </div>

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

            {result.trackingNote && (
              <div className="rounded-lg border border-cyan-500/25 bg-cyan-50/70 px-3.5 py-2.5 text-xs text-slate-800 dark:border-cyan-400/25 dark:bg-cyan-400/10 dark:text-cyan-100">
                <p className="font-semibold text-cyan-800 dark:text-cyan-300">Courier / Status Note</p>
                <p className="mt-0.5 leading-relaxed">{result.trackingNote}</p>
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
