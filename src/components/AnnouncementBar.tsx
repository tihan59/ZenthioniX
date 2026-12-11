import { useState } from 'react';
import { ArrowRight, Megaphone, X } from 'lucide-react';
import type { AccentColor, SiteAnnouncement } from '../types';

interface AnnouncementBarProps {
  announcement?: SiteAnnouncement;
  onJumpToSection: (sectionId: string) => void;
  onNavigate: (route: 'store' | 'shop' | 'admin') => void;
}

const DISMISS_STORAGE_KEY = 'zenthionix_dismissed_announcement_v1';

const ACCENT_CLASSES: Record<
  AccentColor,
  { wrap: string; icon: string; cta: string }
> = {
  cyan: {
    wrap: 'border-cyan-500/25 bg-cyan-50/90 text-slate-900 dark:border-cyan-400/22 dark:bg-[#0d182d] dark:text-slate-100',
    icon: 'text-cyan-700 dark:text-cyan-300',
    cta: 'text-cyan-800 hover:text-cyan-950 dark:text-cyan-300 dark:hover:text-cyan-200',
  },
  violet: {
    wrap: 'border-violet-500/25 bg-violet-50/90 text-slate-900 dark:border-violet-400/22 dark:bg-[#14102b] dark:text-slate-100',
    icon: 'text-violet-700 dark:text-violet-300',
    cta: 'text-violet-800 hover:text-violet-950 dark:text-violet-300 dark:hover:text-violet-200',
  },
  orange: {
    wrap: 'border-orange-500/25 bg-orange-50/90 text-slate-900 dark:border-orange-400/22 dark:bg-[#1f1312] dark:text-slate-100',
    icon: 'text-orange-700 dark:text-orange-300',
    cta: 'text-orange-800 hover:text-orange-950 dark:text-orange-300 dark:hover:text-orange-200',
  },
};

function readDismissedKey(): string {
  try {
    return sessionStorage.getItem(DISMISS_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function AnnouncementBar({
  announcement,
  onJumpToSection,
  onNavigate,
}: AnnouncementBarProps) {
  const [dismissedText, setDismissedText] = useState<string>(readDismissedKey);

  if (!announcement || !announcement.enabled || !announcement.text.trim()) {
    return null;
  }

  const normalizedKey = announcement.text.trim();
  if (dismissedText === normalizedKey) {
    return null;
  }

  const accent = ACCENT_CLASSES[announcement.accentColor] || ACCENT_CLASSES.cyan;
  const href = (announcement.ctaHref || '').trim();
  const hasCta = Boolean(announcement.ctaLabel.trim() && href);
  const isExternal = /^https:\/\//i.test(href);

  const handleDismiss = () => {
    setDismissedText(normalizedKey);
    try {
      sessionStorage.setItem(DISMISS_STORAGE_KEY, normalizedKey);
    } catch {
      // ignore storage errors
    }
  };

  const handleInternalAction = () => {
    if (href === '/shop' || href === '#shop') {
      onNavigate('shop');
      return;
    }
    if (href === '/admin') {
      onNavigate('admin');
      return;
    }
    const sectionId = href.replace(/^#/, '');
    if (sectionId) {
      onJumpToSection(sectionId);
    }
  };

  return (
    <div
      data-testid="announcement-bar"
      className={`relative z-40 border-b px-4 py-1.5 text-xs ${accent.wrap}`}
    >
      <div className="mx-auto flex min-h-[26px] max-w-[1280px] items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center justify-center gap-2 text-center">
          <Megaphone className={`h-3.5 w-3.5 shrink-0 ${accent.icon}`} aria-hidden="true" />
          <p className="truncate font-medium">{announcement.text}</p>
          {hasCta && (
            isExternal ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex shrink-0 items-center gap-1 font-semibold underline underline-offset-4 ${accent.cta}`}
              >
                <span>{announcement.ctaLabel}</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </a>
            ) : (
              <button
                type="button"
                onClick={handleInternalAction}
                className={`inline-flex shrink-0 items-center gap-1 font-semibold underline underline-offset-4 cursor-pointer ${accent.cta}`}
              >
                <span>{announcement.ctaLabel}</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            )
          )}
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss announcement"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-500 transition-colors hover:bg-slate-900/5 hover:text-slate-900 cursor-pointer dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
