import type { AppRelease, DailyDownloadRecord, DownloadRangeDays } from '../types';

export const DATE_KEY_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const MAX_RETAINED_STAT_DAYS = 365;

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getUtcDateKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftUtcDateKey(baseDateKey: string, deltaDays: number): string {
  if (!DATE_KEY_RE.test(baseDateKey)) {
    return getUtcDateKey();
  }
  const [y, m, d] = baseDateKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return getUtcDateKey(shifted);
}

export function formatShortDateLabel(dateKey: string): string {
  if (!DATE_KEY_RE.test(dateKey)) return dateKey;
  const [, m, d] = dateKey.split('-').map(Number);
  return `${MONTH_SHORT[m - 1] ?? 'M'} ${d}`;
}

function toSafeCount(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(100_000_000, Math.floor(num));
}

export function sanitizeDailyDownloadRecords(
  raw: unknown,
  maxDays = MAX_RETAINED_STAT_DAYS,
): DailyDownloadRecord[] {
  if (!Array.isArray(raw)) return [];
  const byDate = new Map<string, DailyDownloadRecord>();

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const date = typeof obj.date === 'string' ? obj.date.trim() : '';
    if (!DATE_KEY_RE.test(date)) continue;

    const cleanByApp: Record<string, number> = {};
    let appSum = 0;
    if (obj.byApp && typeof obj.byApp === 'object' && !Array.isArray(obj.byApp)) {
      const entries = Object.entries(obj.byApp as Record<string, unknown>).slice(0, 100);
      for (const [appId, countVal] of entries) {
        const cleanId = appId.trim().slice(0, 128);
        if (!cleanId) continue;
        const count = toSafeCount(countVal);
        if (count > 0) {
          cleanByApp[cleanId] = (cleanByApp[cleanId] || 0) + count;
          appSum += count;
        }
      }
    }

    const total = Math.max(toSafeCount(obj.total), appSum);
    const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined;

    const existing = byDate.get(date);
    if (!existing) {
      byDate.set(date, {
        date,
        total,
        byApp: cleanByApp,
        ...(updatedAt ? { updatedAt } : {}),
      });
    } else {
      const mergedByApp: Record<string, number> = { ...existing.byApp };
      for (const [appId, count] of Object.entries(cleanByApp)) {
        mergedByApp[appId] = Math.max(mergedByApp[appId] || 0, count);
      }
      const mergedAppSum = Object.values(mergedByApp).reduce((acc, n) => acc + n, 0);
      byDate.set(date, {
        date,
        total: Math.max(existing.total, total, mergedAppSum),
        byApp: mergedByApp,
        updatedAt: updatedAt || existing.updatedAt,
      });
    }
  }

  const sorted = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length <= maxDays) return sorted;
  return sorted.slice(sorted.length - maxDays);
}

export function recordDownloadInBuckets(
  records: DailyDownloadRecord[],
  appId: string,
  dateKey: string = getUtcDateKey(),
  maxDays = MAX_RETAINED_STAT_DAYS,
): DailyDownloadRecord[] {
  const safeDate = DATE_KEY_RE.test(dateKey) ? dateKey : getUtcDateKey();
  const safeAppId = appId.trim().slice(0, 128) || 'unknown';
  const nowIso = new Date().toISOString();

  const cleaned = sanitizeDailyDownloadRecords(records, maxDays);
  const nextMap = new Map<string, DailyDownloadRecord>();
  for (const item of cleaned) {
    nextMap.set(item.date, {
      date: item.date,
      total: item.total,
      byApp: { ...item.byApp },
      updatedAt: item.updatedAt,
    });
  }

  const target = nextMap.get(safeDate) ?? {
    date: safeDate,
    total: 0,
    byApp: {},
  };

  target.byApp[safeAppId] = (target.byApp[safeAppId] || 0) + 1;
  const appSum = Object.values(target.byApp).reduce((acc, n) => acc + n, 0);
  target.total = Math.max(target.total + 1, appSum);
  target.updatedAt = nowIso;
  nextMap.set(safeDate, target);

  return sanitizeDailyDownloadRecords(Array.from(nextMap.values()), maxDays);
}

export function mergeDailyStats(
  serverRecords: DailyDownloadRecord[],
  cloudRecords: DailyDownloadRecord[],
): DailyDownloadRecord[] {
  return sanitizeDailyDownloadRecords([...serverRecords, ...cloudRecords]);
}

export interface DownloadChartPoint {
  date: string;
  label: string;
  dailyDownloads: number;
  downloads: number;
}

export function buildDownloadChartSeries(params: {
  records: DailyDownloadRecord[];
  rangeDays: DownloadRangeDays;
  appId?: string;
  mode?: 'daily' | 'cumulative';
  endDateKey?: string;
}): DownloadChartPoint[] {
  const {
    records,
    rangeDays,
    appId = 'all',
    mode = 'daily',
    endDateKey = getUtcDateKey(),
  } = params;

  const lookup = new Map<string, DailyDownloadRecord>();
  for (const r of sanitizeDailyDownloadRecords(records)) {
    lookup.set(r.date, r);
  }

  const points: DownloadChartPoint[] = [];
  let running = 0;

  for (let offset = -(rangeDays - 1); offset <= 0; offset++) {
    const dateKey = shiftUtcDateKey(endDateKey, offset);
    const rec = lookup.get(dateKey);
    const daily =
      appId === 'all' ? rec?.total ?? 0 : Math.max(0, rec?.byApp?.[appId] ?? 0);
    running += daily;
    points.push({
      date: dateKey,
      label: formatShortDateLabel(dateKey),
      dailyDownloads: daily,
      downloads: mode === 'cumulative' ? running : daily,
    });
  }

  return points;
}

export interface DownloadChartSummary {
  periodTotal: number;
  dailyAvg: number;
  peakDayLabel: string;
  peakDayCount: number;
  allTimeCatalog: number;
}

export function summarizeDownloadStats(params: {
  series: DownloadChartPoint[];
  apps: AppRelease[];
  selectedAppId?: string;
}): DownloadChartSummary {
  const { series, apps, selectedAppId = 'all' } = params;

  const periodTotal = series.reduce((sum, pt) => sum + pt.dailyDownloads, 0);
  const dailyAvg = series.length > 0 ? Math.round((periodTotal / series.length) * 10) / 10 : 0;

  let peakDayCount = 0;
  let peakDayLabel = '—';
  for (const pt of series) {
    if (pt.dailyDownloads > peakDayCount) {
      peakDayCount = pt.dailyDownloads;
      peakDayLabel = pt.label;
    }
  }

  const allTimeCatalog =
    selectedAppId === 'all'
      ? apps.reduce((sum, a) => sum + Math.max(0, a.downloads || 0), 0)
      : Math.max(0, apps.find((a) => a.id === selectedAppId)?.downloads || 0);

  return {
    periodTotal,
    dailyAvg,
    peakDayLabel,
    peakDayCount,
    allTimeCatalog,
  };
}
