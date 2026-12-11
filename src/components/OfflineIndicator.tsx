import { WifiOff } from 'lucide-react';
import type { SiteLanguage } from '../types';
import { getUiText } from '../utils/i18n';

interface OfflineIndicatorProps {
  isOnline: boolean;
  language: SiteLanguage;
}

export function OfflineIndicator({ isOnline, language }: OfflineIndicatorProps) {
  if (isOnline) return null;
  const text = getUiText(language).pwa.offlineNotice;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
      className="border-b border-amber-300/70 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900 dark:border-amber-400/25 dark:bg-amber-500/12 dark:text-amber-200"
    >
      <div className="mx-auto flex max-w-[1280px] items-center justify-center gap-2">
        <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{text}</span>
      </div>
    </div>
  );
}
