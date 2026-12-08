import { useState } from 'react';
import type { AccentColor } from '../types';
import { getAppInitials, isSafeIconUrl } from '../utils/apkHelpers';

interface AppIconProps {
  name: string;
  iconUrl?: string;
  accentColor?: AccentColor;
  cropScale?: number;
  sizeClass?: string;
  radiusClass?: string;
  textSizeClass?: string;
}

const FALLBACK_GRADIENT: Record<AccentColor, string> = {
  cyan: 'from-cyan-100 via-sky-200/80 to-slate-100 text-cyan-900 border-cyan-500/30 dark:from-cyan-500/35 dark:via-sky-900/60 dark:to-[#0d1328] dark:text-cyan-200 dark:border-cyan-400/25',
  violet:
    'from-violet-100 via-indigo-200/80 to-slate-100 text-violet-900 border-violet-500/30 dark:from-violet-500/35 dark:via-indigo-900/60 dark:to-[#0d1328] dark:text-violet-200 dark:border-violet-400/25',
  orange:
    'from-orange-100 via-amber-200/80 to-slate-100 text-orange-900 border-orange-500/30 dark:from-orange-500/35 dark:via-amber-950/60 dark:to-[#0d1328] dark:text-orange-200 dark:border-orange-400/25',
};

export function AppIcon({
  name,
  iconUrl = '',
  accentColor = 'cyan',
  cropScale,
  sizeClass = 'h-16 w-16',
  radiusClass = 'rounded-[16px]',
  textSizeClass = 'text-xl',
}: AppIconProps) {
  const [failed, setFailed] = useState(false);
  const canRenderImg =
    !failed &&
    Boolean(iconUrl) &&
    (isSafeIconUrl(iconUrl) || iconUrl.startsWith('blob:'));

  if (!canRenderImg) {
    return (
      <div
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center border bg-gradient-to-br font-display font-bold tracking-tight select-none ${sizeClass} ${radiusClass} ${textSizeClass} ${FALLBACK_GRADIENT[accentColor]}`}
      >
        {getAppInitials(name)}
      </div>
    );
  }

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-slate-200 bg-slate-100 dark:border-slate-300/14 dark:bg-[#0a0e1d] ${sizeClass} ${radiusClass}`}
    >
      <img
        src={iconUrl}
        alt={`${name} app icon`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover ${cropScale && cropScale > 1.1 ? 'scale-120' : 'scale-105'}`}
      />
    </div>
  );
}
