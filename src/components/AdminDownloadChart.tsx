import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Loader2, RefreshCw, TrendingUp } from 'lucide-react';
import type { AppRelease, DailyDownloadRecord, DownloadRangeDays } from '../types';
import { formatDownloads } from '../utils/apkHelpers';
import {
  buildDownloadChartSeries,
  summarizeDownloadStats,
  type DownloadChartPoint,
} from '../utils/downloadStatsHelpers';

interface AdminDownloadChartProps {
  records: DailyDownloadRecord[];
  apps: AppRelease[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

const RANGE_OPTIONS: { days: DownloadRangeDays; label: string }[] = [
  { days: 7, label: '7D' },
  { days: 14, label: '14D' },
  { days: 30, label: '30D' },
  { days: 90, label: '90D' },
];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: DownloadChartPoint }>;
  mode: 'daily' | 'cumulative';
}

function ChartTooltipContent({ active, payload, mode }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-400/25 dark:bg-[#090d1c] dark:text-slate-100">
      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{pt.date}</p>
      <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
        {formatDownloads(pt.downloads)} {mode === 'cumulative' ? 'total' : 'downloads'}
      </p>
      {mode === 'cumulative' && (
        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
          +{formatDownloads(pt.dailyDownloads)} on {pt.label}
        </p>
      )}
    </div>
  );
}

export function AdminDownloadChart({
  records,
  apps,
  loading,
  error,
  onRefresh,
}: AdminDownloadChartProps) {
  const [rangeDays, setRangeDays] = useState<DownloadRangeDays>(14);
  const [selectedAppId, setSelectedAppId] = useState<string>('all');
  const [metricMode, setMetricMode] = useState<'daily' | 'cumulative'>('daily');
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncTheme = () => {
      setIsDark(document.documentElement.classList.contains('dark'));
    };
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (selectedAppId !== 'all' && !apps.some((a) => a.id === selectedAppId)) {
      setSelectedAppId('all');
    }
  }, [apps, selectedAppId]);

  const series = useMemo(
    () =>
      buildDownloadChartSeries({
        records,
        rangeDays,
        appId: selectedAppId,
        mode: metricMode,
      }),
    [records, rangeDays, selectedAppId, metricMode],
  );

  const summary = useMemo(
    () =>
      summarizeDownloadStats({
        series,
        apps,
        selectedAppId,
      }),
    [series, apps, selectedAppId],
  );

  const strokeColor = isDark ? '#22d3ee' : '#0891b2';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';
  const tickColor = isDark ? '#94a3b8' : '#64748b';
  const selectedAppName =
    selectedAppId === 'all'
      ? 'All apps'
      : apps.find((a) => a.id === selectedAppId)?.name ?? 'Selected app';

  return (
    <section
      data-testid="admin-download-chart"
      aria-label="App download statistics over time"
      className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
    >
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Download Statistics Over Time
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {selectedAppName} · Last {rangeDays} days (UTC){' '}
            {metricMode === 'cumulative' ? '· Cumulative growth' : '· Daily installs'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* App filter */}
          <label htmlFor="chart-app-filter" className="sr-only">
            Filter chart by app
          </label>
          <select
            id="chart-app-filter"
            data-testid="chart-app-filter"
            value={selectedAppId}
            onChange={(e) => setSelectedAppId(e.target.value)}
            className="min-h-[36px] max-w-[180px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 focus:border-cyan-500 focus:outline-none cursor-pointer dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-200 dark:focus:border-cyan-400/60"
          >
            <option value="all">All apps ({apps.length})</option>
            {apps.map((app) => (
              <option key={app.id} value={app.id}>
                {app.name}
              </option>
            ))}
          </select>

          {/* Timeframe selector */}
          <div
            role="group"
            aria-label="Chart date range"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-400/16 dark:bg-[#090d1c]"
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.days}
                type="button"
                data-testid={`chart-range-${opt.days}`}
                onClick={() => setRangeDays(opt.days)}
                className={`min-h-[30px] rounded-md px-2.5 font-mono text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                  rangeDays === opt.days
                    ? 'bg-white text-cyan-700 shadow-xs dark:bg-[#1a2240] dark:text-cyan-300 dark:shadow-none'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Daily vs Cumulative mode */}
          <div
            role="group"
            aria-label="Chart metric mode"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-400/16 dark:bg-[#090d1c]"
          >
            <button
              type="button"
              data-testid="chart-mode-daily"
              onClick={() => setMetricMode('daily')}
              className={`min-h-[30px] rounded-md px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
                metricMode === 'daily'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              data-testid="chart-mode-cumulative"
              onClick={() => setMetricMode('cumulative')}
              className={`min-h-[30px] rounded-md px-2.5 text-[11px] font-medium transition-colors cursor-pointer ${
                metricMode === 'cumulative'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Cumulative
            </button>
          </div>

          {/* Area vs Bar toggle */}
          <div
            role="group"
            aria-label="Chart visualization style"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-400/16 dark:bg-[#090d1c]"
          >
            <button
              type="button"
              data-testid="chart-type-area"
              aria-label="Area chart view"
              title="Area chart"
              onClick={() => setChartType('area')}
              className={`inline-flex min-h-[30px] w-8 items-center justify-center rounded-md transition-colors cursor-pointer ${
                chartType === 'area'
                  ? 'bg-white text-cyan-700 shadow-xs dark:bg-[#1a2240] dark:text-cyan-300 dark:shadow-none'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="chart-type-bar"
              aria-label="Bar chart view"
              title="Bar chart"
              onClick={() => setChartType('bar')}
              className={`inline-flex min-h-[30px] w-8 items-center justify-center rounded-md transition-colors cursor-pointer ${
                chartType === 'bar'
                  ? 'bg-white text-cyan-700 shadow-xs dark:bg-[#1a2240] dark:text-cyan-300 dark:shadow-none'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh download analytics"
            title="Refresh analytics"
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-cyan-500/45 hover:text-cyan-700 disabled:opacity-50 cursor-pointer dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:border-cyan-400/40 dark:hover:text-cyan-200"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Period Summary Metrics */}
      <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-slate-100 py-3 sm:grid-cols-4 dark:border-slate-400/10">
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">
            Period Downloads ({rangeDays}d)
          </dt>
          <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
            {formatDownloads(summary.periodTotal)}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Daily Average</dt>
          <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.dailyAvg.toFixed(1)}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">Peak Day</dt>
          <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.peakDayCount > 0
              ? `${formatDownloads(summary.peakDayCount)} (${summary.peakDayLabel})`
              : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-slate-500 dark:text-slate-400">All-Time Catalog</dt>
          <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatDownloads(summary.allTimeCatalog)}
          </dd>
        </div>
      </dl>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
        >
          {error}
        </p>
      )}

      {/* Recharts Interactive Container */}
      <div className="mt-5 h-[260px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'area' ? (
            <AreaChart data={series} margin={{ top: 10, right: 12, left: -14, bottom: 0 }}>
              <defs>
                <linearGradient id="zenthionixDownloadFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={isDark ? 0.34 : 0.25} />
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: tickColor, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: gridColor }}
                minTickGap={22}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: tickColor, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={42}
              />
              <Tooltip
                cursor={{ stroke: strokeColor, strokeWidth: 1, strokeDasharray: '3 3' }}
                content={<ChartTooltipContent mode={metricMode} />}
              />
              <Area
                type="monotone"
                dataKey="downloads"
                name="Downloads"
                stroke={strokeColor}
                strokeWidth={2.25}
                fillOpacity={1}
                fill="url(#zenthionixDownloadFill)"
                activeDot={{ r: 5, fill: strokeColor, stroke: isDark ? '#070913' : '#ffffff', strokeWidth: 2 }}
              />
            </AreaChart>
          ) : (
            <BarChart data={series} margin={{ top: 10, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: tickColor, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: gridColor }}
                minTickGap={22}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: tickColor, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={42}
              />
              <Tooltip
                cursor={{ fill: isDark ? 'rgba(34, 211, 238, 0.08)' : 'rgba(8, 145, 178, 0.07)' }}
                content={<ChartTooltipContent mode={metricMode} />}
              />
              <Bar
                dataKey="downloads"
                name="Downloads"
                fill={strokeColor}
                radius={[4, 4, 0, 0]}
                maxBarSize={36}
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>

      {summary.periodTotal === 0 && !loading && (
        <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">
          No downloads logged in this {rangeDays}-day window yet — visitor APK downloads appear here
          in real time.
        </p>
      )}
    </section>
  );
}
