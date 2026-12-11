import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  FileText,
  HelpCircle,
  Layout,
  Loader2,
  Megaphone,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import type { AccentColor, SiteContentSettings } from '../types';
import { DEFAULT_AVATAR_URL, DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';
import { resetSiteContent, updateSiteContent, uploadAdminAvatar } from '../lib/api';
import { getFirebaseIdToken, saveSiteContentToFirestore } from '../lib/firebase';
import {
  MAX_BIO_LINES,
  MAX_FAQ_ITEMS,
  MAX_INSTALL_STEPS,
  MAX_LEGAL_SECTIONS,
  sanitizeSiteContent,
} from '../utils/siteContentHelpers';

interface AdminSiteContentTabProps {
  authToken: string;
  cloudConnected?: boolean;
  content: SiteContentSettings;
  onContentSaved: (next: SiteContentSettings) => void;
  onOpenServicesTab?: () => void;
  onNotify: (msg: string) => void;
}

type EditorSection =
  | 'brand'
  | 'hero'
  | 'services'
  | 'about'
  | 'faq'
  | 'install'
  | 'legal';

const SECTION_TABS: Array<{ id: EditorSection; label: string; icon: typeof Layout }> = [
  { id: 'brand', label: 'Brand & Sections', icon: Layout },
  { id: 'hero', label: 'Hero & Catalog', icon: Sparkles },
  { id: 'services', label: 'Services Header', icon: Shield },
  { id: 'about', label: 'About Me', icon: User },
  { id: 'faq', label: 'FAQ', icon: HelpCircle },
  { id: 'install', label: 'Install Guide', icon: BookOpen },
  { id: 'legal', label: 'Policies', icon: FileText },
];

const INPUT_CLS =
  'mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60';

const TEXTAREA_CLS =
  'mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60';

const LABEL_CLS = 'block text-xs font-medium text-slate-700 dark:text-slate-300';

function moveItem<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  const [picked] = copy.splice(index, 1);
  copy.splice(target, 0, picked);
  return copy;
}

export function AdminSiteContentTab({
  authToken,
  cloudConnected = false,
  content,
  onContentSaved,
  onOpenServicesTab,
  onNotify,
}: AdminSiteContentTabProps) {
  const [draft, setDraft] = useState<SiteContentSettings>(() => structuredClone(content));
  const [section, setSection] = useState<EditorSection>('brand');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!dirty) {
      setDraft(structuredClone(content));
    }
  }, [content, dirty]);

  const patchDraft = (updater: (prev: SiteContentSettings) => SiteContentSettings) => {
    setDraft((prev) => updater(prev));
    setDirty(true);
    setError(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let saved: SiteContentSettings;
      if (cloudConnected) {
        const clean = sanitizeSiteContent(draft);
        await saveSiteContentToFirestore(clean);
        saved = await updateSiteContent(clean, activeToken).catch(() => clean);
      } else {
        saved = await updateSiteContent(draft, activeToken);
      }
      setDraft(structuredClone(saved));
      setDirty(false);
      onContentSaved(saved);
      onNotify('All website content changes published live.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save website content.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetConfirm = async () => {
    setResetting(true);
    setError(null);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let fresh: SiteContentSettings;
      if (cloudConnected) {
        fresh = structuredClone(DEFAULT_SITE_CONTENT);
        await saveSiteContentToFirestore(fresh);
        fresh = await resetSiteContent(activeToken).catch(() => fresh);
      } else {
        fresh = await resetSiteContent(activeToken);
      }
      setDraft(structuredClone(fresh));
      setDirty(false);
      setConfirmResetOpen(false);
      onContentSaved(fresh);
      onNotify('Website content reset to default ZenthioniX copy.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset website content.');
    } finally {
      setResetting(false);
    }
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Profile image must be 5 MB or smaller.');
      return;
    }
    setUploadingAvatar(true);
    setError(null);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      const res = await uploadAdminAvatar(file, activeToken);
      setDraft((prev) => ({
        ...prev,
        about: { ...prev.about, avatarUrl: res.avatarUrl },
      }));
      if (cloudConnected) {
        await saveSiteContentToFirestore(res.content);
      }
      onContentSaved(res.content);
      onNotify('Profile photo updated live.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload profile photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const visibilityItems: Array<{
    key: keyof SiteContentSettings['visibility'];
    label: string;
    hint: string;
  }> = [
    { key: 'showShowcase', label: '3D Phone Showcase (Hero)', hint: 'Full-width interactive 3D hero stage at top' },
    { key: 'showStatsStrip', label: 'Release Proof Strip', hint: '4-column totals bar below hero' },
    { key: 'showServices', label: 'Cybersecurity Services', hint: 'Service cards & private inquiry form' },
    { key: 'showFaq', label: 'FAQ Section', hint: 'Frequently asked questions accordion' },
    { key: 'showAbout', label: 'About Me Section', hint: 'Founder photo, name, and bio lines' },
  ];

  return (
    <section
      aria-label="Edit website content A to Z"
      className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-8 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
    >
      {/* Top Action Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between dark:border-slate-400/12">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
              Site Content Editor (A–Z)
            </h2>
            {dirty && (
              <span className="rounded-md border border-orange-300 bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/12 dark:text-orange-200">
                Unsaved changes
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Edit brand name, headlines, section visibility, About Me photo &amp; bio, FAQs, install
            steps, and legal policies live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            disabled={saving || resetting}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:border-orange-400 hover:text-orange-700 disabled:opacity-50 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200 dark:hover:border-orange-400/45 dark:hover:text-orange-200"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !dirty}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-cyan-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 disabled:opacity-50 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{saving ? 'Publishing…' : 'Save & Publish All'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-orange-300 bg-orange-50 px-4 py-3 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
        >
          {error}
        </div>
      )}

      {/* Sub-Section Switcher */}
      <div
        role="tablist"
        aria-label="Website content sections"
        className="mt-6 flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 pb-3 dark:border-slate-400/12"
      >
        {SECTION_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(tab.id)}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white dark:bg-cyan-400/18 dark:text-cyan-200 dark:border dark:border-cyan-400/35'
                  : 'border border-transparent bg-slate-100 text-slate-700 hover:bg-slate-200/80 dark:bg-[#090d1c] dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Section Editor Panels */}
      <div className="mt-6 space-y-6">
        {section === 'brand' && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cms-brand-name" className={LABEL_CLS}>
                  Brand / Website Name
                </label>
                <input
                  id="cms-brand-name"
                  type="text"
                  maxLength={48}
                  value={draft.brand.name}
                  onChange={(e) =>
                    patchDraft((p) => ({ ...p, brand: { ...p.brand, name: e.target.value } }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="cms-title-suffix" className={LABEL_CLS}>
                  Browser Tab Title Suffix
                </label>
                <input
                  id="cms-title-suffix"
                  type="text"
                  maxLength={90}
                  value={draft.brand.pageTitleSuffix}
                  onChange={(e) =>
                    patchDraft((p) => ({
                      ...p,
                      brand: { ...p.brand, pageTitleSuffix: e.target.value },
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="cms-tagline" className={LABEL_CLS}>
                  Footer Tagline
                </label>
                <input
                  id="cms-tagline"
                  type="text"
                  maxLength={120}
                  value={draft.brand.tagline}
                  onChange={(e) =>
                    patchDraft((p) => ({ ...p, brand: { ...p.brand, tagline: e.target.value } }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="cms-copyright" className={LABEL_CLS}>
                  Footer Copyright Line
                </label>
                <input
                  id="cms-copyright"
                  type="text"
                  maxLength={120}
                  value={draft.brand.footerCopyright}
                  onChange={(e) =>
                    patchDraft((p) => ({
                      ...p,
                      brand: { ...p.brand, footerCopyright: e.target.value },
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-400/14 dark:bg-[#090d1c]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Show / Hide Website Sections
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Toggle any major section on or off without deleting its content.
              </p>
              <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-400/10">
                {visibilityItems.map((item) => {
                  const checked = draft.visibility[item.key];
                  return (
                    <label
                      key={item.key}
                      className="flex items-center justify-between gap-4 py-3 cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.hint}
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          patchDraft((p) => ({
                            ...p,
                            visibility: { ...p.visibility, [item.key]: e.target.checked },
                          }))
                        }
                        className="h-4.5 w-4.5 accent-cyan-600 cursor-pointer"
                      />
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Top Announcement / Notice Bar Editor */}
            {(() => {
              const ann = draft.announcement ?? DEFAULT_SITE_CONTENT.announcement!;
              const ACCENTS: Array<{ id: AccentColor; label: string; dot: string }> = [
                { id: 'cyan', label: 'Cyan', dot: 'bg-cyan-500' },
                { id: 'violet', label: 'Violet', dot: 'bg-violet-500' },
                { id: 'orange', label: 'Orange', dot: 'bg-orange-500' },
              ];
              return (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-400/14 dark:bg-[#090d1c]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Megaphone className="h-4 w-4 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Top Announcement Notice Bar
                      </h3>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={ann.enabled}
                        onChange={(e) =>
                          patchDraft((p) => ({
                            ...p,
                            announcement: {
                              ...(p.announcement ?? DEFAULT_SITE_CONTENT.announcement!),
                              enabled: e.target.checked,
                            },
                          }))
                        }
                        className="h-4 w-4 accent-cyan-600 cursor-pointer"
                      />
                      <span>Enable Notice Bar</span>
                    </label>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Show a slim dismissible banner above the site header for new releases, coupons, or announcements.
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label htmlFor="cms-ann-text" className={LABEL_CLS}>
                        Announcement Message
                      </label>
                      <input
                        id="cms-ann-text"
                        type="text"
                        maxLength={180}
                        value={ann.text}
                        onChange={(e) =>
                          patchDraft((p) => ({
                            ...p,
                            announcement: {
                              ...(p.announcement ?? DEFAULT_SITE_CONTENT.announcement!),
                              text: e.target.value,
                            },
                          }))
                        }
                        placeholder="New builds and verified gear drop weekly..."
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label htmlFor="cms-ann-cta-label" className={LABEL_CLS}>
                        Button Text (optional)
                      </label>
                      <input
                        id="cms-ann-cta-label"
                        type="text"
                        maxLength={32}
                        value={ann.ctaLabel}
                        onChange={(e) =>
                          patchDraft((p) => ({
                            ...p,
                            announcement: {
                              ...(p.announcement ?? DEFAULT_SITE_CONTENT.announcement!),
                              ctaLabel: e.target.value,
                            },
                          }))
                        }
                        placeholder="e.g., Open Tools or Visit Shop"
                        className={INPUT_CLS}
                      />
                    </div>
                    <div>
                      <label htmlFor="cms-ann-cta-href" className={LABEL_CLS}>
                        Target Section or Link (#section, /shop, or https://...)
                      </label>
                      <input
                        id="cms-ann-cta-href"
                        type="text"
                        maxLength={240}
                        value={ann.ctaHref}
                        onChange={(e) =>
                          patchDraft((p) => ({
                            ...p,
                            announcement: {
                              ...(p.announcement ?? DEFAULT_SITE_CONTENT.announcement!),
                              ctaHref: e.target.value,
                            },
                          }))
                        }
                        placeholder="#security-tools or /shop"
                        className={INPUT_CLS}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-400">Bar Accent:</span>
                    {ACCENTS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          patchDraft((p) => ({
                            ...p,
                            announcement: {
                              ...(p.announcement ?? DEFAULT_SITE_CONTENT.announcement!),
                              accentColor: opt.id,
                            },
                          }))
                        }
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 cursor-pointer ${
                          ann.accentColor === opt.id
                            ? 'border-cyan-500 bg-white text-slate-900 dark:bg-[#1a2240] dark:text-white'
                            : 'border-slate-200 text-slate-600 dark:border-slate-400/18 dark:text-slate-400'
                        }`}
                      >
                        <span className={`h-2 w-2 rounded-full ${opt.dot}`} />
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </>
        )}

        {section === 'hero' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-400/14 dark:bg-[#090d1c]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Hero 3D Showcase Copy
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cms-hero-eyebrow" className={LABEL_CLS}>
                    Top Label (Eyebrow)
                  </label>
                  <input
                    id="cms-hero-eyebrow"
                    type="text"
                    maxLength={100}
                    value={draft.hero.eyebrow}
                    onChange={(e) =>
                      patchDraft((p) => ({ ...p, hero: { ...p.hero, eyebrow: e.target.value } }))
                    }
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label htmlFor="cms-hero-headline" className={LABEL_CLS}>
                    Main Headline (H1)
                  </label>
                  <input
                    id="cms-hero-headline"
                    type="text"
                    maxLength={120}
                    value={draft.hero.headline}
                    onChange={(e) =>
                      patchDraft((p) => ({ ...p, hero: { ...p.hero, headline: e.target.value } }))
                    }
                    className={INPUT_CLS}
                  />
                </div>
              </div>
              <div className="mt-4">
                <label htmlFor="cms-hero-sub" className={LABEL_CLS}>
                  Subtitle Paragraph
                </label>
                <textarea
                  id="cms-hero-sub"
                  rows={2}
                  maxLength={360}
                  value={draft.hero.subtitle}
                  onChange={(e) =>
                    patchDraft((p) => ({ ...p, hero: { ...p.hero, subtitle: e.target.value } }))
                  }
                  className={TEXTAREA_CLS}
                />
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cms-hero-notes" className={LABEL_CLS}>
                    Secondary Button Label
                  </label>
                  <input
                    id="cms-hero-notes"
                    type="text"
                    maxLength={40}
                    value={draft.hero.releaseNotesLabel}
                    onChange={(e) =>
                      patchDraft((p) => ({
                        ...p,
                        hero: { ...p.hero, releaseNotesLabel: e.target.value },
                      }))
                    }
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label htmlFor="cms-hero-install" className={LABEL_CLS}>
                    Install Link Label
                  </label>
                  <input
                    id="cms-hero-install"
                    type="text"
                    maxLength={40}
                    value={draft.hero.installGuideLabel}
                    onChange={(e) =>
                      patchDraft((p) => ({
                        ...p,
                        hero: { ...p.hero, installGuideLabel: e.target.value },
                      }))
                    }
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-400/14 dark:bg-[#090d1c]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                App Catalog Section Header
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cms-cat-heading" className={LABEL_CLS}>
                    Catalog Heading
                  </label>
                  <input
                    id="cms-cat-heading"
                    type="text"
                    maxLength={90}
                    value={draft.catalog.heading}
                    onChange={(e) =>
                      patchDraft((p) => ({
                        ...p,
                        catalog: { ...p.catalog, heading: e.target.value },
                      }))
                    }
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label htmlFor="cms-cat-banner-t" className={LABEL_CLS}>
                    Quick Install Banner Title
                  </label>
                  <input
                    id="cms-cat-banner-t"
                    type="text"
                    maxLength={80}
                    value={draft.catalog.installBannerTitle}
                    onChange={(e) =>
                      patchDraft((p) => ({
                        ...p,
                        catalog: { ...p.catalog, installBannerTitle: e.target.value },
                      }))
                    }
                    className={INPUT_CLS}
                  />
                </div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cms-cat-sub" className={LABEL_CLS}>
                    Catalog Subtitle
                  </label>
                  <input
                    id="cms-cat-sub"
                    type="text"
                    maxLength={260}
                    value={draft.catalog.subtitle}
                    onChange={(e) =>
                      patchDraft((p) => ({
                        ...p,
                        catalog: { ...p.catalog, subtitle: e.target.value },
                      }))
                    }
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label htmlFor="cms-cat-banner-s" className={LABEL_CLS}>
                    Quick Install Banner Subtitle
                  </label>
                  <input
                    id="cms-cat-banner-s"
                    type="text"
                    maxLength={140}
                    value={draft.catalog.installBannerSubtitle}
                    onChange={(e) =>
                      patchDraft((p) => ({
                        ...p,
                        catalog: { ...p.catalog, installBannerSubtitle: e.target.value },
                      }))
                    }
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {section === 'services' && (
          <div className="space-y-4">
            {onOpenServicesTab && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/25 bg-cyan-50/70 px-4 py-3 text-xs text-cyan-900 dark:border-cyan-400/25 dark:bg-cyan-400/8 dark:text-cyan-100">
                <span>Want to add, edit, or remove individual service cards?</span>
                <button
                  type="button"
                  onClick={onOpenServicesTab}
                  className="font-semibold text-cyan-700 underline underline-offset-4 hover:text-cyan-900 cursor-pointer dark:text-cyan-300"
                >
                  Open Services Cards tab →
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cms-svc-eyebrow" className={LABEL_CLS}>
                  Section Eyebrow
                </label>
                <input
                  id="cms-svc-eyebrow"
                  type="text"
                  maxLength={100}
                  value={draft.servicesSection.eyebrow}
                  onChange={(e) =>
                    patchDraft((p) => ({
                      ...p,
                      servicesSection: { ...p.servicesSection, eyebrow: e.target.value },
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="cms-svc-heading" className={LABEL_CLS}>
                  Section Heading
                </label>
                <input
                  id="cms-svc-heading"
                  type="text"
                  maxLength={90}
                  value={draft.servicesSection.heading}
                  onChange={(e) =>
                    patchDraft((p) => ({
                      ...p,
                      servicesSection: { ...p.servicesSection, heading: e.target.value },
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div>
              <label htmlFor="cms-svc-sub" className={LABEL_CLS}>
                Section Description
              </label>
              <textarea
                id="cms-svc-sub"
                rows={2}
                maxLength={360}
                value={draft.servicesSection.subtitle}
                onChange={(e) =>
                  patchDraft((p) => ({
                    ...p,
                    servicesSection: { ...p.servicesSection, subtitle: e.target.value },
                  }))
                }
                className={TEXTAREA_CLS}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="cms-svc-cta" className={LABEL_CLS}>
                  Primary CTA Button
                </label>
                <input
                  id="cms-svc-cta"
                  type="text"
                  maxLength={48}
                  value={draft.servicesSection.ctaLabel}
                  onChange={(e) =>
                    patchDraft((p) => ({
                      ...p,
                      servicesSection: { ...p.servicesSection, ctaLabel: e.target.value },
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="cms-svc-auth-t" className={LABEL_CLS}>
                  Authorization Strip Bold Title
                </label>
                <input
                  id="cms-svc-auth-t"
                  type="text"
                  maxLength={80}
                  value={draft.servicesSection.authNoticeTitle}
                  onChange={(e) =>
                    patchDraft((p) => ({
                      ...p,
                      servicesSection: { ...p.servicesSection, authNoticeTitle: e.target.value },
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="cms-svc-custom" className={LABEL_CLS}>
                  Custom Inquiry Link Text
                </label>
                <input
                  id="cms-svc-custom"
                  type="text"
                  maxLength={48}
                  value={draft.servicesSection.customInquiryLabel}
                  onChange={(e) =>
                    patchDraft((p) => ({
                      ...p,
                      servicesSection: {
                        ...p.servicesSection,
                        customInquiryLabel: e.target.value,
                      },
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div>
              <label htmlFor="cms-svc-auth-b" className={LABEL_CLS}>
                Authorization Strip Body
              </label>
              <input
                id="cms-svc-auth-b"
                type="text"
                maxLength={240}
                value={draft.servicesSection.authNoticeBody}
                onChange={(e) =>
                  patchDraft((p) => ({
                    ...p,
                    servicesSection: { ...p.servicesSection, authNoticeBody: e.target.value },
                  }))
                }
                className={INPUT_CLS}
              />
            </div>
          </div>
        )}

        {section === 'about' && (
          <div className="space-y-6">
            {/* Profile Photo Upload */}
            <div className="flex flex-col items-start gap-5 rounded-xl border border-slate-200 bg-slate-50/70 p-5 sm:flex-row sm:items-center dark:border-slate-400/14 dark:bg-[#090d1c]">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-400/20 dark:bg-[#11162a]">
                {draft.about.avatarUrl ? (
                  <img
                    src={draft.about.avatarUrl}
                    alt={draft.about.name || 'Profile photo'}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-display text-xl font-bold text-cyan-700 dark:text-cyan-300">
                    {(draft.about.name || 'ZX')
                      .split(/\s+/)
                      .map((w) => w[0] || '')
                      .join('')
                      .slice(0, 3)
                      .toUpperCase()}
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  About Me Profile Photo
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Upload a PNG, JPEG, or WebP photo (max 5 MB). Saved immediately on upload.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleAvatarFile(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{uploadingAvatar ? 'Uploading…' : 'Upload New Photo'}</span>
                  </button>
                  {draft.about.avatarUrl !== DEFAULT_AVATAR_URL && (
                    <button
                      type="button"
                      onClick={() =>
                        patchDraft((p) => ({
                          ...p,
                          about: { ...p.about, avatarUrl: DEFAULT_AVATAR_URL },
                        }))
                      }
                      className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300"
                    >
                      Use Default Photo
                    </button>
                  )}
                  {draft.about.avatarUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        patchDraft((p) => ({
                          ...p,
                          about: { ...p.about, avatarUrl: '' },
                        }))
                      }
                      className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-orange-700 hover:bg-orange-50 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-orange-300"
                    >
                      Show Initials Only
                    </button>
                  )}
                </div>
                <div className="pt-2">
                  <label htmlFor="cms-about-avatar-url" className={LABEL_CLS}>
                    Or paste permanent Profile Photo URL (https://)
                  </label>
                  <input
                    id="cms-about-avatar-url"
                    type="url"
                    maxLength={300}
                    value={/^https:\/\//i.test(draft.about.avatarUrl) ? draft.about.avatarUrl : ''}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      patchDraft((p) => ({
                        ...p,
                        about: { ...p.about, avatarUrl: val || DEFAULT_AVATAR_URL },
                      }));
                    }}
                    placeholder="https://example.com/founder-photo.jpg"
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cms-about-heading" className={LABEL_CLS}>
                  Section Heading
                </label>
                <input
                  id="cms-about-heading"
                  type="text"
                  maxLength={60}
                  value={draft.about.heading}
                  onChange={(e) =>
                    patchDraft((p) => ({ ...p, about: { ...p.about, heading: e.target.value } }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="cms-about-name" className={LABEL_CLS}>
                  Display Name
                </label>
                <input
                  id="cms-about-name"
                  type="text"
                  maxLength={80}
                  value={draft.about.name}
                  onChange={(e) =>
                    patchDraft((p) => ({ ...p, about: { ...p.about, name: e.target.value } }))
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>

            {/* Bio Lines CRUD */}
            <div>
              <div className="flex items-center justify-between">
                <span className={LABEL_CLS}>
                  Bio / Role Lines ({draft.about.bioLines.length}/{MAX_BIO_LINES})
                </span>
                <button
                  type="button"
                  disabled={draft.about.bioLines.length >= MAX_BIO_LINES}
                  onClick={() =>
                    patchDraft((p) => ({
                      ...p,
                      about: { ...p.about, bioLines: [...p.about.bioLines, 'New role or line'] },
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-cyan-600/35 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-50 cursor-pointer dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Line</span>
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {draft.about.bioLines.map((line, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={120}
                      value={line}
                      aria-label={`Bio line ${idx + 1}`}
                      onChange={(e) =>
                        patchDraft((p) => {
                          const next = [...p.about.bioLines];
                          next[idx] = e.target.value;
                          return { ...p, about: { ...p.about, bioLines: next } };
                        })
                      }
                      className="min-h-[40px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                    />
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() =>
                        patchDraft((p) => ({
                          ...p,
                          about: { ...p.about, bioLines: moveItem(p.about.bioLines, idx, -1) },
                        }))
                      }
                      aria-label={`Move bio line ${idx + 1} up`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:text-slate-900 disabled:opacity-35 cursor-pointer dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-300"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === draft.about.bioLines.length - 1}
                      onClick={() =>
                        patchDraft((p) => ({
                          ...p,
                          about: { ...p.about, bioLines: moveItem(p.about.bioLines, idx, 1) },
                        }))
                      }
                      aria-label={`Move bio line ${idx + 1} down`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:text-slate-900 disabled:opacity-35 cursor-pointer dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-300"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        patchDraft((p) => ({
                          ...p,
                          about: {
                            ...p.about,
                            bioLines: p.about.bioLines.filter((_, i) => i !== idx),
                          },
                        }))
                      }
                      aria-label={`Remove bio line ${idx + 1}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-orange-600 hover:bg-orange-50 cursor-pointer dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-orange-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {section === 'faq' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cms-faq-eyebrow" className={LABEL_CLS}>
                  Section Eyebrow
                </label>
                <input
                  id="cms-faq-eyebrow"
                  type="text"
                  maxLength={80}
                  value={draft.faq.eyebrow}
                  onChange={(e) =>
                    patchDraft((p) => ({ ...p, faq: { ...p.faq, eyebrow: e.target.value } }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="cms-faq-heading" className={LABEL_CLS}>
                  Section Heading
                </label>
                <input
                  id="cms-faq-heading"
                  type="text"
                  maxLength={90}
                  value={draft.faq.heading}
                  onChange={(e) =>
                    patchDraft((p) => ({ ...p, faq: { ...p.faq, heading: e.target.value } }))
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>
            <div>
              <label htmlFor="cms-faq-sub" className={LABEL_CLS}>
                Section Subtitle
              </label>
              <input
                id="cms-faq-sub"
                type="text"
                maxLength={280}
                value={draft.faq.subtitle}
                onChange={(e) =>
                  patchDraft((p) => ({ ...p, faq: { ...p.faq, subtitle: e.target.value } }))
                }
                className={INPUT_CLS}
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Questions &amp; Answers ({draft.faq.items.length}/{MAX_FAQ_ITEMS})
              </h3>
              <button
                type="button"
                disabled={draft.faq.items.length >= MAX_FAQ_ITEMS}
                onClick={() =>
                  patchDraft((p) => ({
                    ...p,
                    faq: {
                      ...p.faq,
                      items: [
                        ...p.faq.items,
                        {
                          id: `faq-${Date.now()}`,
                          question: 'New question?',
                          answer: 'Write the answer here.',
                        },
                      ],
                    },
                  }))
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-50 cursor-pointer dark:bg-cyan-400 dark:text-[#070913]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add FAQ</span>
              </button>
            </div>

            <div className="space-y-3">
              {draft.faq.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-400/14 dark:bg-[#090d1c]"
                >
                  <div className="flex items-center justify-between gap-2 pb-2">
                    <span className="font-mono text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                      FAQ #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          patchDraft((p) => ({
                            ...p,
                            faq: { ...p.faq, items: moveItem(p.faq.items, idx, -1) },
                          }))
                        }
                        aria-label={`Move FAQ ${idx + 1} up`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-600 disabled:opacity-35 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300"
                      >
                        <ArrowUp className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.faq.items.length - 1}
                        onClick={() =>
                          patchDraft((p) => ({
                            ...p,
                            faq: { ...p.faq, items: moveItem(p.faq.items, idx, 1) },
                          }))
                        }
                        aria-label={`Move FAQ ${idx + 1} down`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-600 disabled:opacity-35 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300"
                      >
                        <ArrowDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          patchDraft((p) => ({
                            ...p,
                            faq: { ...p.faq, items: p.faq.items.filter((_, i) => i !== idx) },
                          }))
                        }
                        aria-label={`Remove FAQ ${idx + 1}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-orange-600 hover:bg-orange-50 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-orange-300"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    maxLength={180}
                    value={item.question}
                    placeholder="Question"
                    onChange={(e) =>
                      patchDraft((p) => {
                        const next = [...p.faq.items];
                        next[idx] = { ...next[idx], question: e.target.value };
                        return { ...p, faq: { ...p.faq, items: next } };
                      })
                    }
                    className={INPUT_CLS}
                  />
                  <textarea
                    rows={2}
                    maxLength={1200}
                    value={item.answer}
                    placeholder="Answer"
                    onChange={(e) =>
                      patchDraft((p) => {
                        const next = [...p.faq.items];
                        next[idx] = { ...next[idx], answer: e.target.value };
                        return { ...p, faq: { ...p.faq, items: next } };
                      })
                    }
                    className={TEXTAREA_CLS}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'install' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cms-inst-badge" className={LABEL_CLS}>
                  Top Label
                </label>
                <input
                  id="cms-inst-badge"
                  type="text"
                  maxLength={80}
                  value={draft.installGuide.badge}
                  onChange={(e) =>
                    patchDraft((p) => ({
                      ...p,
                      installGuide: { ...p.installGuide, badge: e.target.value },
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label htmlFor="cms-inst-title" className={LABEL_CLS}>
                  Modal Title
                </label>
                <input
                  id="cms-inst-title"
                  type="text"
                  maxLength={100}
                  value={draft.installGuide.title}
                  onChange={(e) =>
                    patchDraft((p) => ({
                      ...p,
                      installGuide: { ...p.installGuide, title: e.target.value },
                    }))
                  }
                  className={INPUT_CLS}
                />
              </div>
            </div>
            <div>
              <label htmlFor="cms-inst-intro" className={LABEL_CLS}>
                Intro Paragraph
              </label>
              <textarea
                id="cms-inst-intro"
                rows={2}
                maxLength={360}
                value={draft.installGuide.intro}
                onChange={(e) =>
                  patchDraft((p) => ({
                    ...p,
                    installGuide: { ...p.installGuide, intro: e.target.value },
                  }))
                }
                className={TEXTAREA_CLS}
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Steps ({draft.installGuide.steps.length}/{MAX_INSTALL_STEPS})
              </h3>
              <button
                type="button"
                disabled={draft.installGuide.steps.length >= MAX_INSTALL_STEPS}
                onClick={() =>
                  patchDraft((p) => ({
                    ...p,
                    installGuide: {
                      ...p.installGuide,
                      steps: [
                        ...p.installGuide.steps,
                        {
                          id: `step-${Date.now()}`,
                          title: 'New installation step',
                          body: 'Describe what the user should do.',
                        },
                      ],
                    },
                  }))
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-50 cursor-pointer dark:bg-cyan-400 dark:text-[#070913]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Step</span>
              </button>
            </div>

            <div className="space-y-3">
              {draft.installGuide.steps.map((step, idx) => (
                <div
                  key={step.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-400/14 dark:bg-[#090d1c]"
                >
                  <div className="flex items-center justify-between gap-2 pb-1">
                    <span className="font-mono text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                      STEP {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          patchDraft((p) => ({
                            ...p,
                            installGuide: {
                              ...p.installGuide,
                              steps: moveItem(p.installGuide.steps, idx, -1),
                            },
                          }))
                        }
                        aria-label={`Move step ${idx + 1} up`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-600 disabled:opacity-35 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300"
                      >
                        <ArrowUp className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.installGuide.steps.length - 1}
                        onClick={() =>
                          patchDraft((p) => ({
                            ...p,
                            installGuide: {
                              ...p.installGuide,
                              steps: moveItem(p.installGuide.steps, idx, 1),
                            },
                          }))
                        }
                        aria-label={`Move step ${idx + 1} down`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-600 disabled:opacity-35 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300"
                      >
                        <ArrowDown className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          patchDraft((p) => ({
                            ...p,
                            installGuide: {
                              ...p.installGuide,
                              steps: p.installGuide.steps.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                        aria-label={`Remove step ${idx + 1}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-orange-600 hover:bg-orange-50 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-orange-300"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    maxLength={140}
                    value={step.title}
                    onChange={(e) =>
                      patchDraft((p) => {
                        const next = [...p.installGuide.steps];
                        next[idx] = { ...next[idx], title: e.target.value };
                        return { ...p, installGuide: { ...p.installGuide, steps: next } };
                      })
                    }
                    className={INPUT_CLS}
                  />
                  <textarea
                    rows={2}
                    maxLength={800}
                    value={step.body}
                    onChange={(e) =>
                      patchDraft((p) => {
                        const next = [...p.installGuide.steps];
                        next[idx] = { ...next[idx], body: e.target.value };
                        return { ...p, installGuide: { ...p.installGuide, steps: next } };
                      })
                    }
                    className={TEXTAREA_CLS}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'legal' && (
          <div className="space-y-6">
            <div>
              <label htmlFor="cms-legal-eff" className={LABEL_CLS}>
                Policy Effective Label
              </label>
              <input
                id="cms-legal-eff"
                type="text"
                maxLength={100}
                value={draft.legal.effectiveLabel}
                onChange={(e) =>
                  patchDraft((p) => ({
                    ...p,
                    legal: { ...p.legal, effectiveLabel: e.target.value },
                  }))
                }
                className={INPUT_CLS}
              />
            </div>

            {(
              [
                {
                  key: 'privacySections',
                  label: 'Privacy Policy Sections',
                  prefix: 'priv',
                },
                {
                  key: 'securitySections',
                  label: 'Security & Terms Sections',
                  prefix: 'sec',
                },
              ] as const
            ).map((group) => {
              const list = draft.legal[group.key];
              return (
                <div key={group.key} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {group.label} ({list.length}/{MAX_LEGAL_SECTIONS})
                    </h3>
                    <button
                      type="button"
                      disabled={list.length >= MAX_LEGAL_SECTIONS}
                      onClick={() =>
                        patchDraft((p) => ({
                          ...p,
                          legal: {
                            ...p.legal,
                            [group.key]: [
                              ...p.legal[group.key],
                              {
                                id: `${group.prefix}-${Date.now()}`,
                                title: `${p.legal[group.key].length + 1}. New clause`,
                                body: 'Write policy text here.',
                              },
                            ],
                          },
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-cyan-600/35 bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 disabled:opacity-50 cursor-pointer dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Clause</span>
                    </button>
                  </div>
                  {list.map((clause, idx) => (
                    <div
                      key={clause.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-400/14 dark:bg-[#090d1c]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-slate-500">
                          Clause #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            patchDraft((p) => ({
                              ...p,
                              legal: {
                                ...p.legal,
                                [group.key]: p.legal[group.key].filter((_, i) => i !== idx),
                              },
                            }))
                          }
                          aria-label={`Remove ${group.label} clause ${idx + 1}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-orange-600 hover:bg-orange-50 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-orange-300"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                      <input
                        type="text"
                        maxLength={140}
                        value={clause.title}
                        onChange={(e) =>
                          patchDraft((p) => {
                            const next = [...p.legal[group.key]];
                            next[idx] = { ...next[idx], title: e.target.value };
                            return { ...p, legal: { ...p.legal, [group.key]: next } };
                          })
                        }
                        className={INPUT_CLS}
                      />
                      <textarea
                        rows={2}
                        maxLength={1600}
                        value={clause.body}
                        onChange={(e) =>
                          patchDraft((p) => {
                            const next = [...p.legal[group.key]];
                            next[idx] = { ...next[idx], body: e.target.value };
                            return { ...p, legal: { ...p.legal, [group.key]: next } };
                          })
                        }
                        className={TEXTAREA_CLS}
                      />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Save Strip */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-400/12">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Changes take effect immediately across the public website after saving.
        </p>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving || !dirty}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-cyan-600 px-5 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 disabled:opacity-50 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{saving ? 'Publishing…' : 'Save & Publish All'}</span>
        </button>
      </div>

      {/* Confirm Reset Dialog */}
      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/68 p-4 md:backdrop-blur-[2px] dark:bg-[#04060d]/86"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-cms-title"
          onClick={() => {
            if (!resetting) setConfirmResetOpen(false);
          }}
        >
          <div
            className="w-full max-w-[420px] rounded-2xl border border-orange-300 bg-white p-6 shadow-2xl dark:border-orange-400/28 dark:bg-[#0d1225]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="reset-cms-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-50"
            >
              Reset all website copy?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              This restores default ZenthioniX text, FAQs, install guide steps, policies, section
              visibility, and default About Me photo. Your uploaded APKs, services, and inbox
              messages will not be touched.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmResetOpen(false)}
                className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleResetConfirm()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
              >
                {resetting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{resetting ? 'Resetting…' : 'Reset to Defaults'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
