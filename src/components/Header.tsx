import { useState } from 'react';
import { ArrowLeft, Globe, Menu, Moon, Search, Sun, X } from 'lucide-react';
import type { SiteLanguage, SiteVisibilitySettings } from '../types';
import { DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';
import { getUiText } from '../utils/i18n';
import type { ResolvedTheme } from '../utils/theme';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  currentRoute: 'store' | 'shop' | 'admin';
  resolvedTheme: ResolvedTheme;
  isSystemTheme: boolean;
  language?: SiteLanguage;
  brandName?: string;
  visibility?: SiteVisibilitySettings;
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
  pwa,
  onToggleTheme,
  onToggleLanguage,
  onNavigate,
  onJumpToSection,
  onOpenInstallGuide,
  onOpenAppRequest,
  onOpenTrackOrder,
  onFocusSearch,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500/50 hover:bg-slate-100 hover:text-slate-950 whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-400/20 dark:bg-[#11162a] dark:text-slate-200 dark:hover:border-cyan-400/45 dark:hover:bg-[#171e38] dark:hover:text-white"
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
