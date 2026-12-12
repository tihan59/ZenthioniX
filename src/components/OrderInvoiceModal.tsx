import React, { useEffect } from 'react';
import { CheckCircle2, Clock3, Printer, ShieldCheck, X } from 'lucide-react';
import type { OrderInvoiceData, SiteLanguage } from '../types';
import { formatOrderPaymentLabel } from '../utils/shopHelpers';
import { getUiText } from '../utils/i18n';

interface OrderInvoiceModalProps {
  isOpen: boolean;
  invoice: OrderInvoiceData | null;
  language: SiteLanguage;
  onClose: () => void;
}

function formatMoney(amount: number): string {
  return `৳${Math.max(0, Math.round(amount * 100) / 100).toLocaleString('en-US')}`;
}

export const OrderInvoiceModal: React.FC<OrderInvoiceModalProps> = ({
  isOpen,
  invoice,
  language,
  onClose,
}) => {
  const ui = getUiText(language);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !invoice) return null;

  const formattedDate = (() => {
    try {
      return new Date(invoice.createdAt).toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return invoice.createdAt;
    }
  })();

  const zoneLabel =
    invoice.deliveryZone === 'outside_dhaka'
      ? ui.checkout.outsideDhaka
      : ui.checkout.insideDhaka;

  const paymentLabel = formatOrderPaymentLabel(invoice.paymentMethod, invoice.paymentVerified);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-invoice-title"
      onClick={onClose}
    >
      <div
        className="zx-print-invoice-root relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-[#232c4d] bg-white dark:bg-[#0d1224] text-slate-900 dark:text-slate-100 shadow-2xl p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="zx-no-print flex items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-200 dark:border-[#1e2644]">
          <span className="text-xs font-mono uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
            ZenthioniX Order Invoice
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-cyan-600 hover:bg-cyan-700 text-white transition-colors"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              {ui.checkout.printInvoice}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#171e38] transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-[#1e2644]">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
              <h2
                id="order-invoice-title"
                className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white"
              >
                ZenthioniX Shop Receipt
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Verified Digital & Hardware Storefront · Dhaka, Bangladesh
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-[11px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              Reference Code
            </p>
            <p className="font-mono text-base font-bold text-cyan-700 dark:text-cyan-300">
              {invoice.referenceCode}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{formattedDate}</p>
          </div>
        </div>

        {/* Customer + Delivery + Payment Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-5 border-b border-slate-200 dark:border-[#1e2644] text-sm">
          <div className="rounded-xl bg-slate-50 dark:bg-[#131932] p-4 border border-slate-200/80 dark:border-[#1e2644]">
            <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Customer & Delivery
            </p>
            <p className="font-semibold text-slate-900 dark:text-white">{invoice.customerName}</p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              {invoice.contactMethod.toUpperCase()}: {invoice.contactValue}
            </p>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              {invoice.deliveryAddress}
            </p>
            <p className="mt-1 text-xs font-medium text-cyan-700 dark:text-cyan-300">
              Zone: {zoneLabel}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#131932] p-4 border border-slate-200/80 dark:border-[#1e2644]">
            <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Payment Details
            </p>
            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
              {invoice.paymentVerified ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <Clock3 className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              )}
              <span>{paymentLabel}</span>
            </div>
            {invoice.paymentMethod !== 'cod' && (
              <div className="mt-1.5 space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                {invoice.paymentSenderNumber && (
                  <p>
                    Sender: <span className="font-mono">{invoice.paymentSenderNumber}</span>
                  </p>
                )}
                {invoice.paymentTrxId && (
                  <p>
                    TrxID: <span className="font-mono font-semibold">{invoice.paymentTrxId}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Line Items Table */}
        <div className="py-5">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1e2644] text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 font-semibold">Item</th>
                <th className="py-2 px-2 font-semibold text-center">Qty</th>
                <th className="py-2 px-2 font-semibold text-right">Unit</th>
                <th className="py-2 pl-2 font-semibold text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1a223e]">
              {invoice.items.map((item, idx) => (
                <tr key={`${item.title}-${idx}`}>
                  <td className="py-3 pr-3">
                    <p className="font-medium text-slate-900 dark:text-slate-100">{item.title}</p>
                    {item.variant && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Variant: {item.variant}
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-2 text-center font-mono text-xs">{item.quantity}</td>
                  <td className="py-3 px-2 text-right font-mono text-xs">
                    {item.unitPrice > 0 ? formatMoney(item.unitPrice) : 'Custom'}
                  </td>
                  <td className="py-3 pl-2 text-right font-mono font-semibold text-xs">
                    {item.lineTotal > 0 ? formatMoney(item.lineTotal) : 'Custom'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals Breakdown */}
        <div className="pt-4 border-t border-slate-200 dark:border-[#1e2644] space-y-2 text-sm">
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span>Subtotal</span>
            <span className="font-mono">
              {invoice.subtotal > 0 ? formatMoney(invoice.subtotal) : 'Quoted upon review'}
            </span>
          </div>
          {invoice.discountAmount > 0 && (
            <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
              <span>Promo Discount {invoice.couponCode ? `(${invoice.couponCode})` : ''}</span>
              <span className="font-mono">-{formatMoney(invoice.discountAmount)}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
            <span>Delivery Charge ({zoneLabel})</span>
            <span className="font-mono">
              {invoice.deliveryFee === 0 ? 'Free' : formatMoney(invoice.deliveryFee)}
            </span>
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-[#1e2644] text-base font-bold text-slate-900 dark:text-white">
            <span>Grand Total</span>
            <span className="font-mono text-cyan-700 dark:text-cyan-300">
              {invoice.grandTotal > 0 ? formatMoney(invoice.grandTotal) : 'Custom Quote'}
            </span>
          </div>
        </div>

        <p className="mt-6 text-xs text-center text-slate-500 dark:text-slate-400">
          Keep your reference code <span className="font-mono font-semibold">{invoice.referenceCode}</span> to check live order progress on ZenthioniX Track Order.
        </p>
      </div>
    </div>
  );
};
