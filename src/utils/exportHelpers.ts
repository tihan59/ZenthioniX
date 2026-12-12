import type { ServiceInquiry } from '../types';

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel DDE & formula evaluation)
 * by prefixing an apostrophe before values beginning with =, +, -, @, tab, or CR.
 */
export function neutralizeCsvFormula(raw: string): string {
  const cleaned = raw.replace(/\0/g, '');
  if (!cleaned) return '';
  if (FORMULA_PREFIX_RE.test(cleaned) || FORMULA_PREFIX_RE.test(cleaned.trimStart())) {
    return `'${cleaned}`;
  }
  return cleaned;
}

export function escapeCsvCell(value: unknown): string {
  const str =
    value === null || value === undefined
      ? ''
      : typeof value === 'string'
        ? value
        : typeof value === 'number' || typeof value === 'boolean'
          ? String(value)
          : JSON.stringify(value);
  const safe = neutralizeCsvFormula(str);
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildInquiriesCsv(inquiries: readonly ServiceInquiry[]): string {
  const headers = [
    'Reference',
    'Kind',
    'Status',
    'Customer Name',
    'Contact Method',
    'Contact Value',
    'Subject',
    'Target Scope',
    'Payment Method',
    'Sender Number',
    'Transaction ID',
    'Payment Verified',
    'Delivery Zone',
    'Delivery Fee',
    'Coupon Code',
    'Rating',
    'Message',
    'Admin Note',
    'Created At',
  ];

  const rows = inquiries.map((item) => [
    item.referenceCode,
    item.kind || 'service',
    item.status,
    item.name,
    item.contactMethod,
    item.contactValue,
    item.serviceTitle,
    item.targetScope,
    item.paymentMethod || '',
    item.paymentSenderNumber || '',
    item.paymentTrxId || '',
    item.paymentVerified === undefined ? '' : item.paymentVerified ? 'Yes' : 'No',
    item.deliveryZone || '',
    item.deliveryFee ?? '',
    item.couponCode || '',
    item.rating ?? '',
    item.message,
    item.adminNote,
    item.createdAt,
  ]);

  const lines = [headers, ...rows].map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
  return `\uFEFF${lines.join('\r\n')}`;
}
