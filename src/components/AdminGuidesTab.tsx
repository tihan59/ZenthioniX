import { useState } from 'react';
import {
  BookOpen,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { AccentColor, GuideLanguage, SafetyGuide, SafetyGuideCategory } from '../types';
import {
  createAdminGuide,
  deleteAdminGuide,
  updateAdminGuide,
} from '../lib/api';
import {
  getFirebaseIdToken,
  removeGuideFromFirestore,
  syncGuideToFirestore,
} from '../lib/firebase';
import {
  ALLOWED_GUIDE_CATEGORIES,
  GUIDE_PRO_TIP_MAX,
  GUIDE_READ_TIME_MAX,
  GUIDE_SUMMARY_MAX,
  GUIDE_TITLE_MAX,
  MAX_SAFETY_GUIDES,
  formatStepsForInput,
  parseStepsInput,
  resolveGuideLanguage,
  slugifyGuideId,
  validateSafetyGuideInput,
} from '../utils/guideHelpers';

interface AdminGuidesTabProps {
  authToken: string;
  cloudConnected?: boolean;
  guides: SafetyGuide[];
  onGuidesChanged: (next: SafetyGuide[]) => void;
  onNotify: (msg: string) => void;
}

const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; dotClass: string }> = [
  { id: 'cyan', label: 'Cyan', dotClass: 'bg-cyan-500' },
  { id: 'violet', label: 'Violet', dotClass: 'bg-violet-500' },
  { id: 'orange', label: 'Orange', dotClass: 'bg-orange-500' },
];

const ACCENT_LABEL_CLASS: Record<AccentColor, string> = {
  cyan: 'text-cyan-700 dark:text-cyan-300',
  violet: 'text-violet-700 dark:text-violet-300',
  orange: 'text-orange-700 dark:text-orange-300',
};

export function AdminGuidesTab({
  authToken,
  cloudConnected = false,
  guides,
  onGuidesChanged,
  onNotify,
}: AdminGuidesTabProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [listFilterLang, setListFilterLang] = useState<GuideLanguage | 'all'>('all');

  const [language, setLanguage] = useState<GuideLanguage>('bn');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<SafetyGuideCategory>('Mobile Security');
  const [readTime, setReadTime] = useState('৪ মিনিট পড়ুন');
  const [updatedDate, setUpdatedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState('');
  const [stepsText, setStepsText] = useState('');
  const [proTip, setProTip] = useState('');
  const [accentColor, setAccentColor] = useState<AccentColor>('cyan');
  const [published, setPublished] = useState(true);

  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SafetyGuide | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openCreateForm = () => {
    setEditingId(null);
    setLanguage('bn');
    setTitle('');
    setCategory('Mobile Security');
    setReadTime('৪ মিনিট পড়ুন');
    setUpdatedDate(new Date().toISOString().slice(0, 10));
    setSummary('');
    setStepsText('');
    setProTip('');
    setAccentColor('cyan');
    setPublished(true);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (guide: SafetyGuide) => {
    setEditingId(guide.id);
    setLanguage(resolveGuideLanguage(guide.language, `${guide.title} ${guide.summary}`));
    setTitle(guide.title);
    setCategory(guide.category);
    setReadTime(guide.readTime);
    setUpdatedDate(guide.updatedDate);
    setSummary(guide.summary);
    setStepsText(formatStepsForInput(guide.steps));
    setProTip(guide.proTip);
    setAccentColor(guide.accentColor);
    setPublished(guide.published);
    setFormError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setEditingId(null);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const validated = validateSafetyGuideInput({
      language,
      title,
      category,
      readTime,
      updatedDate,
      summary,
      steps: parseStepsInput(stepsText),
      proTip,
      accentColor,
      published,
    });
    if (!validated.ok) {
      setFormError(validated.error);
      return;
    }

    setSaving(true);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let savedGuide: SafetyGuide;
      let nextGuides: SafetyGuide[];
      let sortOrder = guides.length;

      if (editingId) {
        const currentIdx = guides.findIndex((g) => g.id === editingId);
        sortOrder = currentIdx >= 0 ? (guides[currentIdx].sortOrder ?? currentIdx) : guides.length;
        try {
          const res = await updateAdminGuide(editingId, validated.value, activeToken);
          savedGuide = res.guide;
          nextGuides = res.guides;
        } catch (srvErr) {
          if (!cloudConnected) throw srvErr;
          savedGuide = { id: editingId, ...validated.value, sortOrder };
          nextGuides = guides.some((g) => g.id === editingId)
            ? guides.map((g) => (g.id === editingId ? savedGuide : g))
            : [...guides, savedGuide];
        }

        if (cloudConnected) {
          await syncGuideToFirestore(savedGuide, sortOrder, true, guides);
        }
        onGuidesChanged(nextGuides);
        onNotify(`Updated guide "${savedGuide.title}".`);
      } else {
        try {
          const res = await createAdminGuide(validated.value, activeToken);
          savedGuide = res.guide;
          nextGuides = res.guides;
          sortOrder = Math.max(0, nextGuides.findIndex((g) => g.id === savedGuide.id));
        } catch (srvErr) {
          if (!cloudConnected) throw srvErr;
          const id = slugifyGuideId(
            validated.value.title,
            guides.map((g) => g.id),
            validated.value.language,
          );
          savedGuide = {
            id,
            ...validated.value,
            sortOrder: guides.length,
          };
          nextGuides = [...guides, savedGuide];
          sortOrder = nextGuides.length - 1;
        }

        if (cloudConnected) {
          await syncGuideToFirestore(savedGuide, sortOrder, false, guides);
        }
        onGuidesChanged(nextGuides);
        onNotify(
          savedGuide.published
            ? `Published guide "${savedGuide.title}".`
            : `Saved draft guide "${savedGuide.title}".`,
        );
      }
      setFormOpen(false);
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save safety guide.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublished = async (guide: SafetyGuide) => {
    setTogglingId(guide.id);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      const sortOrder = guide.sortOrder ?? Math.max(0, guides.findIndex((g) => g.id === guide.id));
      const payload = {
        language: resolveGuideLanguage(guide.language, `${guide.title} ${guide.summary}`),
        title: guide.title,
        category: guide.category,
        readTime: guide.readTime,
        updatedDate: guide.updatedDate,
        summary: guide.summary,
        steps: guide.steps,
        proTip: guide.proTip,
        accentColor: guide.accentColor,
        published: !guide.published,
      };

      let updatedGuide: SafetyGuide = { ...guide, published: !guide.published };
      let nextGuides = guides.map((g) => (g.id === guide.id ? updatedGuide : g));
      try {
        const res = await updateAdminGuide(guide.id, payload, activeToken);
        updatedGuide = res.guide;
        nextGuides = res.guides;
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
      }

      if (cloudConnected) {
        await syncGuideToFirestore(updatedGuide, sortOrder, true, guides);
      }

      onGuidesChanged(nextGuides);
      onNotify(
        updatedGuide.published
          ? `Published "${updatedGuide.title}" on the storefront.`
          : `Moved "${updatedGuide.title}" to Drafts.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update publish state.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      const remainingLocal = guides.filter((g) => g.id !== confirmDelete.id);

      let next = remainingLocal;
      try {
        next = await deleteAdminGuide(confirmDelete.id, activeToken);
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
      }

      if (cloudConnected) {
        await removeGuideFromFirestore(confirmDelete.id, remainingLocal);
      }

      onGuidesChanged(next);
      onNotify(`Removed guide "${confirmDelete.title}".`);
      setConfirmDelete(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to remove guide.');
    } finally {
      setDeleting(false);
    }
  };

  const parsedStepCount = parseStepsInput(stepsText).length;
  const canAddMore = guides.length < MAX_SAFETY_GUIDES;
  const filteredGuides =
    listFilterLang === 'all'
      ? guides
      : guides.filter(
          (g) => resolveGuideLanguage(g.language, `${g.title} ${g.summary}`) === listFilterLang,
        );

  const handleFormLanguageChange = (nextLang: GuideLanguage) => {
    setLanguage(nextLang);
    if (nextLang === 'bn' && readTime === '4 min read') {
      setReadTime('৪ মিনিট পড়ুন');
    } else if (nextLang === 'en' && readTime === '৪ মিনিট পড়ুন') {
      setReadTime('4 min read');
    }
  };

  return (
    <section
      aria-label="Manage cyber safety and tech guides"
      className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
    >
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between dark:border-slate-400/12">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
            Cyber Safety &amp; Tech Guides ({guides.length})
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Write and publish step-by-step checklists in বাংলা or English to bring organic search
            traffic and cybersecurity leads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Filter admin guides by language"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-400/16 dark:bg-[#090d1c]"
          >
            {(['all', 'bn', 'en'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setListFilterLang(opt)}
                aria-pressed={listFilterLang === opt}
                className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors cursor-pointer ${
                  listFilterLang === opt
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {opt === 'all' ? 'All' : opt === 'bn' ? 'বাংলা' : 'English'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={openCreateForm}
            disabled={!canAddMore}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Guide</span>
          </button>
        </div>
      </div>

      {/* Add / Edit Inline Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-6 rounded-xl border border-cyan-500/35 bg-slate-50 p-5 sm:p-6 dark:border-cyan-400/30 dark:bg-[#090d1c]"
        >
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
              {editingId ? 'Edit Safety Guide' : 'Create New Safety Guide'}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Close guide form"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
            >
              {formError}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Guide Language *
            </span>
            <div role="group" aria-label="Guide language" className="inline-flex gap-2">
              {(
                [
                  { id: 'bn' as const, label: 'বাংলা (Bengali)' },
                  { id: 'en' as const, label: 'English' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleFormLanguageChange(opt.id)}
                  aria-pressed={language === opt.id}
                  className={`min-h-[34px] rounded-lg border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    language === opt.id
                      ? 'border-cyan-600 bg-cyan-50 text-cyan-900 dark:border-cyan-400 dark:bg-cyan-400/15 dark:text-cyan-100'
                      : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400 dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="guide-title"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Guide Title ({language === 'bn' ? 'বাংলা শিরোনাম' : 'English'}) *
              </label>
              <input
                id="guide-title"
                type="text"
                required
                maxLength={GUIDE_TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  language === 'bn'
                    ? 'যেমন: হোয়াটসঅ্যাপ অ্যাকাউন্ট হ্যাক হওয়া থেকে বাঁচানোর নিয়ম'
                    : 'e.g. How to Check If Your WhatsApp Account Is Linked Elsewhere'
                }
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
              />
            </div>

            <div>
              <label
                htmlFor="guide-category"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Topic Category *
              </label>
              <select
                id="guide-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as SafetyGuideCategory)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:focus:border-cyan-400/60"
              >
                {ALLOWED_GUIDE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="guide-read-time"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Read Time *
              </label>
              <input
                id="guide-read-time"
                type="text"
                required
                maxLength={GUIDE_READ_TIME_MAX}
                value={readTime}
                onChange={(e) => setReadTime(e.target.value)}
                placeholder={language === 'bn' ? 'যেমন: ৪ মিনিট পড়ুন' : 'e.g. 4 min read'}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
              />
            </div>
          </div>

          <div className="mt-4">
            <label
              htmlFor="guide-summary"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Short Summary *
            </label>
            <textarea
              id="guide-summary"
              rows={2}
              required
              maxLength={GUIDE_SUMMARY_MAX}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'এই গাইডটি পড়ে পাঠক কী সমস্যার সমাধান পাবেন তা সংক্ষেপে লিখুন...'
                  : 'Briefly explain what problem this checklist solves...'
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
            />
            <p className="mt-1 text-right font-mono text-[11px] text-slate-500">
              {summary.length}/{GUIDE_SUMMARY_MAX}
            </p>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="guide-steps"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Checklist Steps (one step per line, 1–12 steps) *
              </label>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {parsedStepCount}/12 steps
              </span>
            </div>
            <textarea
              id="guide-steps"
              rows={5}
              required
              value={stepsText}
              onChange={(e) => setStepsText(e.target.value)}
              placeholder={
                language === 'bn'
                  ? 'প্রতি লাইনে একটি করে ধাপ লিখুন...\nSettings → Linked Devices চেক করুন।\nTwo-step verification পিন চালু করুন।'
                  : 'Open Settings -> Security and check Device admin apps.\nRevoke unknown Accessibility permissions.\nRun a full Play Protect scan before opening suspicious files.'
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="guide-pro-tip"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Practical Pro Tip (optional)
              </label>
              <input
                id="guide-pro-tip"
                type="text"
                maxLength={GUIDE_PRO_TIP_MAX}
                value={proTip}
                onChange={(e) => setProTip(e.target.value)}
                placeholder={
                  language === 'bn'
                    ? 'গাইডের শেষে দেখানোর জন্য গুরুত্বপূর্ণ একটি পরামর্শ...'
                    : 'One memorable takeaway shown at the bottom of the guide...'
                }
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
              />
            </div>

            <div>
              <label
                htmlFor="guide-updated-date"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Updated Date *
              </label>
              <input
                id="guide-updated-date"
                type="date"
                required
                value={updatedDate}
                onChange={(e) => setUpdatedDate(e.target.value)}
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:focus:border-cyan-400/60"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Accent Color
              </span>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Guide accent color">
                {ACCENT_OPTIONS.map((opt) => {
                  const active = accentColor === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAccentColor(opt.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-cyan-600 bg-cyan-50 text-slate-900 dark:border-cyan-400 dark:bg-cyan-400/15 dark:text-white'
                          : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400 dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300'
                      }`}
                    >
                      <span className={`h-2.5 w-2.5 rounded-full ${opt.dotClass}`} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-200">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="h-4 w-4 rounded border-slate-400 accent-cyan-600 dark:accent-cyan-400"
              />
              <span>Publish publicly on storefront</span>
            </label>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-400/12">
            <button
              type="button"
              onClick={closeForm}
              disabled={saving}
              className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{saving ? 'Saving…' : editingId ? 'Save Changes' : 'Save Guide'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Guides List */}
      {filteredGuides.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center dark:border-slate-400/20 dark:bg-[#090d1c]">
          <BookOpen
            className="mx-auto h-6 w-6 text-cyan-600 dark:text-cyan-300"
            aria-hidden="true"
          />
          <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            No safety guides found for this filter.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Click &ldquo;New Guide&rdquo; to publish helpful security checklists in বাংলা or English.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredGuides.map((guide) => {
            const gLang = resolveGuideLanguage(guide.language, `${guide.title} ${guide.summary}`);
            return (
              <article
                key={guide.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-400/14 dark:bg-[#090d1c]"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`font-semibold ${ACCENT_LABEL_CLASS[guide.accentColor]}`}>
                        {guide.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {gLang === 'bn' ? 'বাংলা' : 'EN'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{guide.readTime}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{guide.steps.length} steps</span>
                    </div>
                    <span
                      className={`font-semibold ${
                        guide.published
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {guide.published ? 'Published' : 'Draft'}
                    </span>
                  </div>

                <h3 className="mt-2 font-display text-base font-semibold leading-snug text-slate-900 dark:text-slate-50">
                  {guide.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {guide.summary}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-400/10">
                <button
                  type="button"
                  disabled={togglingId === guide.id}
                  onClick={() => void handleTogglePublished(guide)}
                  aria-label={
                    guide.published ? `Move ${guide.title} to draft` : `Publish ${guide.title}`
                  }
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500 hover:text-cyan-700 disabled:opacity-60 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-200 dark:hover:border-cyan-400/50 dark:hover:text-cyan-300"
                >
                  {guide.published ? (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{guide.published ? 'Set Draft' : 'Publish'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEditForm(guide)}
                  aria-label={`Edit guide ${guide.title}`}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500 hover:text-cyan-700 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-200 dark:hover:border-cyan-400/50 dark:hover:text-cyan-300"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(guide)}
                  aria-label={`Remove guide ${guide.title}`}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-orange-700 transition-colors hover:border-orange-400 hover:bg-orange-50 cursor-pointer dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-orange-300 dark:hover:border-orange-400/50 dark:hover:bg-orange-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/68 p-4 md:backdrop-blur-[2px] dark:bg-[#04060d]/86"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-guide-title"
          onClick={() => {
            if (!deleting) setConfirmDelete(null);
          }}
        >
          <div
            className="w-full max-w-[420px] rounded-2xl border border-orange-300 bg-white p-6 shadow-2xl dark:border-orange-400/28 dark:bg-[#0d1225]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="delete-guide-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-50"
            >
              Remove safety guide?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              &ldquo;{confirmDelete.title}&rdquo; will be permanently removed from the Safety
              Guides section.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(null)}
                className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{deleting ? 'Removing…' : 'Remove Guide'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
