import { useEffect, useRef, useState } from 'react';
import { Box, ChevronRight, Download, Heart, History, Scale } from 'lucide-react';
import type { AppRelease, SiteLanguage } from '../types';
import { formatDownloads, formatReleaseDate } from '../utils/apkHelpers';
import {
  NEUTRAL_TILT_TRANSFORM,
  buildCardSheenBackground,
  buildCardTiltTransform,
  computeTiltState,
} from '../utils/cardTilt';
import { getUiText } from '../utils/i18n';
import { AppIcon } from './AppIcon';

interface AppCardProps {
  app: AppRelease;
  similarityScore?: number;
  isSelectedIn3D: boolean;
  canControl3D: boolean;
  isSaved?: boolean;
  isComparing?: boolean;
  language?: SiteLanguage;
  onDownload: (app: AppRelease) => void;
  onOpenDetails: (app: AppRelease) => void;
  onOpenVersionHistory: (app: AppRelease) => void;
  onPreviewIn3D: (app: AppRelease) => void;
  onToggleSave?: (app: AppRelease) => void;
  onToggleCompare?: (app: AppRelease) => void;
}

const ACCENT_CATEGORY_TEXT: Record<AppRelease['accentColor'], string> = {
  cyan: 'text-cyan-700 dark:text-cyan-300',
  violet: 'text-violet-700 dark:text-violet-300',
  orange: 'text-orange-700 dark:text-orange-300',
};

function isAppRecentlyUpdated(app: AppRelease): boolean {
  if ((app.versionHistory?.length ?? 0) > 0) return true;
  const parsed = Date.parse(app.releaseDate);
  if (!Number.isFinite(parsed)) return false;
  const diffDays = (Date.now() - parsed) / 86_400_000;
  return diffDays >= 0 && diffDays <= 21;
}

export function AppCard({
  app,
  similarityScore,
  isSelectedIn3D,
  canControl3D,
  isSaved = false,
  isComparing = false,
  language = 'en',
  onDownload,
  onOpenDetails,
  onOpenVersionHistory,
  onPreviewIn3D,
  onToggleSave,
  onToggleCompare,
}: AppCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [isTilting, setIsTilting] = useState(false);

  const t = getUiText(language).catalog;
  const recentlyUpdated = isAppRecentlyUpdated(app);
  const matchPct =
    typeof similarityScore === 'number' ? Math.max(0, Math.round(similarityScore * 100)) : null;

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const applyTiltFromPointer = (clientX: number, clientY: number) => {
    const el = cardRef.current;
    if (!el || prefersReducedMotion()) return;

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }

    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      const target = cardRef.current;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const tilt = computeTiltState({
        pointerX: clientX,
        pointerY: clientY,
        rect,
      });
      target.style.transform = buildCardTiltTransform(tilt);

      const sheenEl = sheenRef.current;
      if (sheenEl) {
        const isDark = document.documentElement.classList.contains('dark');
        sheenEl.style.background = buildCardSheenBackground(tilt.sheenX, tilt.sheenY, isDark);
        sheenEl.style.opacity = '1';
      }
    });
  };

  const resetTilt = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsTilting(false);
    const target = cardRef.current;
    if (target) {
      target.style.transform = prefersReducedMotion() ? '' : NEUTRAL_TILT_TRANSFORM;
    }
    if (sheenRef.current) {
      sheenRef.current.style.opacity = '0';
    }
  };

  return (
    <article
      ref={cardRef}
      data-testid={`app-card-${app.id}`}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
        setIsTilting(true);
        applyTiltFromPointer(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
        applyTiltFromPointer(e.clientX, e.clientY);
      }}
      onPointerLeave={resetTilt}
      onPointerCancel={resetTilt}
      style={{
        transform: NEUTRAL_TILT_TRANSFORM,
        transformStyle: 'preserve-3d',
      }}
      className={`group relative flex flex-col justify-between rounded-xl border p-5 sm:p-6 bg-white shadow-xs transition-[transform,border-color,background-color,box-shadow] ${
        isTilting
          ? 'duration-[75ms] ease-out will-change-transform'
          : 'duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]'
      } md:hover:shadow-[0_20px_38px_-16px_rgba(15,23,42,0.22)] dark:bg-[#0e1326] dark:shadow-none dark:md:hover:bg-[#10162c] dark:md:hover:shadow-[0_22px_40px_-16px_rgba(2,6,23,0.92)] ${
        isSelectedIn3D
          ? 'border-cyan-500/60 hover:border-cyan-600 dark:border-cyan-400/40 dark:hover:border-cyan-400/60'
          : 'border-slate-200 hover:border-cyan-500/45 dark:border-slate-400/14 dark:hover:border-cyan-400/32'
      }`}
    >
      {/* Dynamic cursor-reactive specular sheen (mouse hover only, zero click interception) */}
      <div
        ref={sheenRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-200"
      />

      <div className="relative z-10">
        {/* Top Row: Icon + Title + Unboxed Version & Size Metadata */}
        <div className="flex items-start gap-4">
          <div className="shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.16,1,0.3,1)] motion-safe:group-hover:scale-[1.06] motion-safe:group-hover:-translate-y-0.5">
            <AppIcon
              name={app.name}
              iconUrl={app.iconUrl}
              accentColor={app.accentColor}
              cropScale={app.iconCropScale}
              sizeClass="h-16 w-16 sm:h-[70px] sm:w-[70px]"
              radiusClass="rounded-[16px]"
            />
          </div>

          <div className="min-w-0 flex-1 pt-0.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="truncate font-display text-lg font-semibold tracking-tight text-slate-900 sm:text-[1.2rem] dark:text-slate-50">
                <button
                  type="button"
                  onClick={() => onOpenDetails(app)}
                  className="text-left transition-colors hover:text-cyan-700 cursor-pointer dark:hover:text-cyan-300"
                >
                  {app.name}
                </button>
              </h3>
              <button
                type="button"
                onClick={() => onOpenVersionHistory(app)}
                title="View version history & changelog"
                aria-label={`Open ${app.name} version ${app.version} changelog`}
                className="shrink-0 font-mono text-xs font-medium tabular-nums text-cyan-700 hover:underline cursor-pointer dark:text-cyan-300"
              >
                {app.version}
              </button>
            </div>

            {/* Zero-pill quiet metadata line */}
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className={`font-medium ${ACCENT_CATEGORY_TEXT[app.accentColor]}`}>
                {app.category}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {app.fileSizeLabel}
              </span>
            </p>

            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
              <span>{formatReleaseDate(app.releaseDate)}</span>
              {recentlyUpdated && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-emerald-700 dark:text-emerald-300">
                    Updated
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatDownloads(app.downloads)} installs</span>
              {matchPct !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-violet-700 dark:text-violet-300">
                    {matchPct}% match
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Concise Description */}
        <p className="mt-4 line-clamp-3 text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
          {app.description}
        </p>
      </div>

      {/* Footer Actions */}
      <div className="relative z-10 mt-6 border-t border-slate-100 pt-4 dark:border-slate-400/10">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onDownload(app)}
            aria-label={`Download ${app.name} APK`}
            className="inline-flex min-h-[42px] min-w-[128px] flex-1 items-center justify-center gap-2 rounded-lg bg-cyan-600 px-3.5 py-2 text-sm font-semibold text-white transition-all duration-150 hover:bg-cyan-700 active:scale-[0.98] whitespace-nowrap cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.downloadApk}</span>
          </button>

          {onToggleSave && (
            <button
              type="button"
              data-testid={`save-app-${app.id}`}
              onClick={() => onToggleSave(app)}
              aria-pressed={isSaved}
              aria-label={isSaved ? `Remove ${app.name} from saved` : `Save ${app.name}`}
              title={isSaved ? 'Saved' : 'Save app'}
              className={`inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                isSaved
                  ? 'border-rose-400/60 bg-rose-50 text-rose-600 dark:border-rose-400/45 dark:bg-rose-500/14 dark:text-rose-300'
                  : 'border-slate-200 bg-slate-50 text-slate-500 hover:border-rose-300 hover:text-rose-600 dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:border-rose-400/40 dark:hover:text-rose-300'
              }`}
            >
              <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} aria-hidden="true" />
            </button>
          )}

          {onToggleCompare && (
            <button
              type="button"
              data-testid={`compare-app-${app.id}`}
              onClick={() => onToggleCompare(app)}
              aria-pressed={isComparing}
              aria-label={isComparing ? `Remove ${app.name} from compare` : `Compare ${app.name}`}
              title={isComparing ? t.compareAdded : t.compareAdd}
              className={`inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                isComparing
                  ? 'border-cyan-500/65 bg-cyan-50 text-cyan-700 dark:border-cyan-400/50 dark:bg-cyan-400/14 dark:text-cyan-200'
                  : 'border-slate-200 bg-slate-50 text-slate-500 hover:border-cyan-400 hover:text-cyan-700 dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:border-cyan-400/40 dark:hover:text-cyan-300'
              }`}
            >
              <Scale className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {canControl3D && (
            <button
              type="button"
              onClick={() => onPreviewIn3D(app)}
              aria-label={`Preview ${app.name} in 3D`}
              title="Preview on 3D phone (Admin)"
              className={`inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                isSelectedIn3D
                  ? 'border-cyan-500/60 bg-cyan-50 text-cyan-700 dark:border-cyan-400/50 dark:bg-cyan-400/12 dark:text-cyan-200'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:border-slate-300/35 dark:hover:text-white'
              }`}
            >
              <Box className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenVersionHistory(app)}
            aria-label={`View ${app.name} version history`}
            title="Version history & changelog"
            className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-cyan-500/50 hover:bg-slate-100 hover:text-cyan-700 cursor-pointer dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:border-cyan-400/40 dark:hover:text-cyan-200"
          >
            <History className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onOpenDetails(app)}
            aria-label={`View ${app.name} details`}
            title="Release notes & details"
            className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:border-slate-300/35 dark:hover:text-white"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
