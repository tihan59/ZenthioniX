import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bell, CheckCheck, Globe, Menu, Moon, Search, Sun, User, X } from 'lucide-react';
import type { CustomerUser, SiteLanguage, SiteVisibilitySettings } from '../types';
import { DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';
import { getUiText } from '../utils/i18n';
import type { ResolvedTheme } from '../utils/theme';
import { PWAInstallButton } from './PWAInstallButton';

export interface HeaderNotificationItem {
  id: string;
  title: string;
  subtitle: string;
  dateLabel: string;
  kind: 'release' | 'announcement';
  appId?: string;
}

const SEEN_NOTIF_STORAGE_KEY = 'zenthionix_seen_notif_v1';

interface HeaderProps {
  currentRoute: 'store' | 'shop' | 'admin';
  resolvedTheme: ResolvedTheme;
  isSystemTheme: boolean;
  language?: SiteLanguage;
  brandName?: string;
  visibility?: SiteVisibilitySettings;
  customerUser?: CustomerUser | null;
  notifications?: readonly HeaderNotificationItem[];
  pwa?: {
    canInstallPrompt: boolean;
    isInstalled: boolean;
    isIOS: boolean;
    onInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  };
  onToggleTheme: () => void;
  onToggleLanguage?: () => void;
  onNavigate: (route: 'store' | 'shop' | 'admin') => void;
  onJumpToSection: (sectionId: string) => void;
  onOpenInstallGuide: () => void;
  onOpenAppRequest?: () => void;
  onOpenTrackOrder?: () => void;
  onOpenAccount?: () => void;
  onSelectNotification?: (item: HeaderNotificationItem) => void;
  onFocusSearch: () => void;
}

export function BrandMark() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1.5"
        y="1.5"
        width="21"
        height="21"
        rx="6"
        fill="#0E1429"
        stroke="rgba(34,211,238,0.48)"
        strokeWidth="1.5"
      />
      <path
        d="M7 7.5H17L7.5 16.5H17"
        stroke="#F8FAFC"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="17" cy="7.5" r="1.5" fill="#22D3EE" />
      <circle cx="7.5" cy="16.5" r="1.5" fill="#F97316" />
    </svg>
  );
}

export function Header({
  currentRoute,
  resolvedTheme,
  isSystemTheme,
  language = 'en',
  brandName = DEFAULT_SITE_CONTENT.brand.name,
  visibility = DEFAULT_SITE_CONTENT.visibility,
  customerUser = null,
  notifications = [],
  pwa,
  onToggleTheme,
  onToggleLanguage,
  onNavigate,
  onJumpToSection,
  onOpenInstallGuide,
  onOpenAppRequest,
  onOpenTrackOrder,
  onOpenAccount,
  onSelectNotification,
  onFocusSearch,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [seenNotifIds, setSeenNotifIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SEEN_NOTIF_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const notifContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen]);

  const markNotifIdsSeen = (ids: readonly string[]) => {
    setSeenNotifIds((prev) => {
      const merged = Array.from(new Set([...prev, ...ids])).slice(-80);
      try {
        localStorage.setItem(SEEN_NOTIF_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore storage quota
      }
      return merged;
    });
  };

  const unreadCount = notifications.filter((n) => !seenNotifIds.includes(n.id)).length;
  const accountFirstName =
    customerUser?.displayName?.trim().split(/\s+/)[0] ||
    customerUser?.email?.split('@')[0] ||
    '';

  const handleNavClick = (action: () => void) => {
    setMobileMenuOpen(false);
    action();
  };

  const t = getUiText(language);
  const isDark = resolvedTheme === 'dark';
  const themeToggleLabel = isDark ? 'Switch to light mode' : 'Switch to dark mode';
  const themeToggleTitle = isDark
    ? `Dark mode${isSystemTheme ? ' (System)' : ''} — click for Light mode`
    : `Light mode${isSystemTheme ? ' (System)' : ''} — click for Dark mode`;

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-slate-200/90 bg-white transition-colors duration-200 md:bg-white/95 md:backdrop-blur-sm dark:border-slate-400/12 dark:bg-[#070913] md:dark:bg-[#070913]/95">
      <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-3 px-4 sm:gap-5 sm:px-8">
        {/* Zone 1: Single-line Brand wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('store');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 dark:text-slate-50"
        >
          <BrandMark />
          <span>{brandName || DEFAULT_SITE_CONTENT.brand.name}</span>
        </a>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-3.5 lg:gap-5 text-xs lg:text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          <button
            type="button"
            onClick={() => onJumpToSection('catalog')}
            className="underline-offset-8 transition-colors hover:text-slate-950 hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-white"
          >
            {t.nav.apps}
          </button>
          <button
            type="button"
            onClick={() => onJumpToSection('security-tools')}
            className="underline-offset-8 transition-colors hover:text-slate-950 hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-white"
          >
            {t.nav.tools}
          </button>
          {visibility.showServices && (
            <button
              type="button"
              onClick={() => onJumpToSection('services')}
              className="underline-offset-8 transition-colors hover:text-slate-950 hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-white"
            >
              {t.nav.services}
            </button>
          )}
          <button
            type="button"
            onClick={() => onJumpToSection('guides')}
            className="underline-offset-8 transition-colors hover:text-slate-950 hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-white"
          >
            {t.nav.guides}
          </button>
          <a
            href="/shop"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('shop');
            }}
            className={`underline-offset-8 transition-colors hover:text-slate-950 hover:underline whitespace-nowrap shrink-0 dark:hover:text-white ${
              currentRoute === 'shop' ? 'text-cyan-700 underline dark:text-cyan-300' : ''
            }`}
          >
            {t.nav.shop}
          </a>
          {visibility.showShowcase && (
            <button
              type="button"
              onClick={() => onJumpToSection('showcase')}
              className="hidden xl:inline-block underline-offset-8 transition-colors hover:text-slate-950 hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-white"
            >
              3D Stage
            </button>
          )}
          {onOpenTrackOrder && (
            <button
              type="button"
              onClick={onOpenTrackOrder}
              className="hidden lg:inline-block underline-offset-8 transition-colors hover:text-slate-950 hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-white"
            >
              {t.nav.trackOrder}
            </button>
          )}
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('admin');
            }}
            className={`underline-offset-8 transition-colors hover:text-slate-950 hover:underline whitespace-nowrap shrink-0 dark:hover:text-white ${
              currentRoute === 'admin'
                ? 'text-cyan-700 underline dark:text-cyan-300'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {t.nav.admin}
          </a>
        </nav>

        {/* Zone 3: Language toggle + PWA install + Theme switch + primary CTA */}
        <div className="flex items-center gap-2 shrink-0">
          {onToggleLanguage && (
            <button
              type="button"
              data-testid="lang-toggle-btn"
              onClick={onToggleLanguage}
              aria-label={language === 'en' ? 'Switch site language to Bangla' : 'Switch site language to English'}
              title={language === 'en' ? 'বাংলা ভাষায় দেখুন' : 'View in English'}
              className="inline-flex h-10 sm:h-[38px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-500/50 hover:bg-slate-100 hover:text-slate-950 shrink-0 cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-200 dark:hover:border-cyan-400/45 dark:hover:bg-[#171e38] dark:hover:text-white"
            >
              <Globe className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
              <span>{language === 'en' ? 'বাং' : 'EN'}</span>
            </button>
          )}

          {/* Update Notification Bell Popover */}
          <div ref={notifContainerRef} className="relative shrink-0">
            <button
              type="button"
              data-testid="header-notifications-btn"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Notifications and recent updates"
              aria-expanded={notifOpen}
              className="relative inline-flex h-10 w-10 sm:h-[38px] sm:w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:border-cyan-500/50 hover:bg-slate-100 hover:text-slate-950 cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-200 dark:hover:border-cyan-400/45 dark:hover:bg-[#171e38] dark:hover:text-white"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-cyan-600 px-1 font-mono text-[10px] font-bold text-white dark:bg-cyan-400 dark:text-[#070913]">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div
                data-testid="header-notifications-popover"
                role="region"
                aria-label={t.notifications.title}
                className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#232c4d] dark:bg-[#0d1225] z-50 overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-[#1e2644]">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {t.notifications.title}
                  </span>
                  {notifications.length > 0 && unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => markNotifIdsSeen(notifications.map((n) => n.id))}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-700 hover:underline cursor-pointer dark:text-cyan-300"
                    >
                      <CheckCheck className="h-3 w-3" aria-hidden="true" />
                      {t.notifications.markAllRead}
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    {t.notifications.empty}
                  </p>
                ) : (
                  <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-[#1a223e]">
                    {notifications.map((item) => {
                      const isUnread = !seenNotifIds.includes(item.id);
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => {
                              markNotifIdsSeen([item.id]);
                              setNotifOpen(false);
                              onSelectNotification?.(item);
                            }}
                            className="flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-[#131a34] cursor-pointer"
                          >
                            <span
                              aria-hidden="true"
                              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                                isUnread ? 'bg-cyan-600 dark:bg-cyan-400' : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {item.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                                {item.subtitle}
                              </p>
                              <p className="mt-1 font-mono text-[10px] text-slate-400">
                                {item.dateLabel}
                              </p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {onOpenAccount && (
            <button
              type="button"
              data-testid="header-account-btn"
              onClick={onOpenAccount}
              aria-label={customerUser ? `${t.account.title} (${accountFirstName})` : t.account.signIn}
              className="hidden sm:inline-flex h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500/50 hover:bg-slate-100 hover:text-slate-950 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-200 dark:hover:border-cyan-400/45 dark:hover:bg-[#171e38] dark:hover:text-white"
            >
              <User className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
              <span className="hidden lg:inline">
                {customerUser ? accountFirstName || t.account.title : t.account.signIn}
              </span>
            </button>
          )}

          {pwa && (
            <PWAInstallButton
              canInstallPrompt={pwa.canInstallPrompt}
              isInstalled={pwa.isInstalled}
              isIOS={pwa.isIOS}
              language={language}
              onInstall={pwa.onInstall}
              variant="header"
            />
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={themeToggleLabel}
            aria-pressed={isDark}
            title={themeToggleTitle}
            className="inline-flex h-10 w-10 sm:h-[38px] sm:w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:border-cyan-500/50 hover:bg-slate-100 hover:text-slate-950 shrink-0 cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-200 dark:hover:border-cyan-400/45 dark:hover:bg-[#171e38] dark:hover:text-white"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-slate-700" aria-hidden="true" />
            )}
          </button>

          {currentRoute === 'store' ? (
            <button
              type="button"
              onClick={onFocusSearch}
              className="hidden sm:inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500/50 hover:bg-slate-100 hover:text-slate-950 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-200 dark:hover:border-cyan-400/45 dark:hover:bg-[#171e38] dark:hover:text-white"
            >
              <Search className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
              <span>{language === 'bn' ? 'খুঁজুন' : 'Find APK'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('store')}
              className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500/50 hover:bg-slate-100 hover:text-slate-950 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-200 dark:hover:border-cyan-400/45 dark:hover:bg-[#171e38] dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.shop.backToApps}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? t.nav.closeMenu : t.nav.openMenu}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 md:hidden cursor-pointer dark:border-slate-400/18 dark:bg-[#11162a] dark:text-slate-200 dark:hover:bg-[#171e38]"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Compact mobile dropdown navigation */}
      {mobileMenuOpen && (
        <div className="border-b border-slate-200 bg-white px-5 py-4 shadow-lg md:hidden dark:border-slate-400/15 dark:bg-[#0b0f1e] dark:shadow-none">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {currentRoute !== 'store' && (
              <button
                type="button"
                onClick={() => handleNavClick(() => onNavigate('store'))}
                className="flex min-h-[44px] items-center gap-2 rounded-lg bg-cyan-50 px-3 text-left text-sm font-semibold text-cyan-700 hover:bg-cyan-100 dark:bg-cyan-500/12 dark:text-cyan-300 dark:hover:bg-cyan-500/20"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{t.shop.backToApps}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleNavClick(() => onJumpToSection('catalog'))}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70"
            >
              {t.nav.apps}
            </button>
            <button
              type="button"
              onClick={() => handleNavClick(() => onJumpToSection('security-tools'))}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70"
            >
              {t.nav.tools}
            </button>
            {visibility.showServices && (
              <button
                type="button"
                onClick={() => handleNavClick(() => onJumpToSection('services'))}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70"
              >
                {t.nav.services}
              </button>
            )}
            <button
              type="button"
              onClick={() => handleNavClick(() => onJumpToSection('guides'))}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70"
            >
              {t.nav.guides}
            </button>
            <a
              href="/shop"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick(() => onNavigate('shop'));
              }}
              className={`flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800/70 ${
                currentRoute === 'shop'
                  ? 'text-cyan-700 dark:text-cyan-300'
                  : 'text-slate-800 dark:text-slate-200'
              }`}
            >
              {t.nav.shop}
            </a>
            {visibility.showShowcase && (
              <button
                type="button"
                onClick={() => handleNavClick(() => onJumpToSection('showcase'))}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70"
              >
                3D Stage
              </button>
            )}
            {onOpenTrackOrder && (
              <button
                type="button"
                onClick={() => handleNavClick(onOpenTrackOrder)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70"
              >
                {t.nav.trackOrder}
              </button>
            )}
            {onOpenAppRequest && (
              <button
                type="button"
                onClick={() => handleNavClick(onOpenAppRequest)}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70"
              >
                {t.nav.requestApp}
              </button>
            )}
            <button
              type="button"
              onClick={() => handleNavClick(onFocusSearch)}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70"
            >
              Find APK
            </button>
            <button
              type="button"
              onClick={() => handleNavClick(onOpenInstallGuide)}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70"
            >
              {t.hero.howToInstall}
            </button>
            {visibility.showAbout && (
              <button
                type="button"
                onClick={() => handleNavClick(() => onJumpToSection('about'))}
                className="flex min-h-[44px] items-center rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70"
              >
                About Me
              </button>
            )}
            {pwa && (
              <PWAInstallButton
                canInstallPrompt={pwa.canInstallPrompt}
                isInstalled={pwa.isInstalled}
                isIOS={pwa.isIOS}
                language={language}
                onInstall={pwa.onInstall}
                variant="menu"
              />
            )}
            {onOpenAccount && (
              <button
                type="button"
                onClick={() => handleNavClick(onOpenAccount)}
                className="flex min-h-[44px] items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/70"
              >
                <User className="h-4 w-4 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                <span>{customerUser ? accountFirstName || t.account.title : t.account.signIn}</span>
              </button>
            )}
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick(() => onNavigate('admin'));
              }}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white"
            >
              {t.nav.adminConsole}
            </a>
            {onToggleLanguage && (
              <button
                type="button"
                onClick={() => handleNavClick(onToggleLanguage)}
                className="flex min-h-[44px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-400/15 dark:bg-[#11162a] dark:text-slate-200 dark:hover:bg-slate-800/70"
              >
                <span className="inline-flex items-center gap-2">
                  <Globe className="h-4 w-4 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                  <span>{language === 'en' ? 'বাংলা ভাষা' : 'English'}</span>
                </span>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {language === 'en' ? 'বাং' : 'EN'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleNavClick(onToggleTheme)}
              className="mt-1 flex min-h-[44px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-400/15 dark:bg-[#11162a] dark:text-slate-200 dark:hover:bg-slate-800/70"
            >
              <span className="inline-flex items-center gap-2">
                {isDark ? (
                  <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4 text-slate-700" aria-hidden="true" />
                )}
                <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {isSystemTheme ? 'Auto' : 'Manual'}
              </span>
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
