import { type FormEvent, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  History,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { AppRelease, AppVersionEntry } from '../types';
import {
  addAdminAppVersion,
  deleteAdminAppVersion,
  fetchAppVersions,
} from '../lib/api';
import {
  deleteAppVersionFromFirestore,
  fetchAppVersionHistoryFromFirestore,
  getFirebaseIdToken,
  saveAppVersionEntryToFirestore,
} from '../lib/firebase';
import { buildApkDownloadFilename, formatReleaseDate } from '../utils/apkHelpers';
import {
  buildVersionEntryId,
  buildVersionTimeline,
  isVersionDownloadable,
  parseReleaseNoteLines,
  validateVersionEntryInput,
  type TimelineVersionItem,
} from '../utils/versionHistoryHelpers';
import { AppIcon } from './AppIcon';

interface VersionHistoryModalProps {
  app: AppRelease | null;
  isAdmin?: boolean;
  authToken?: string | null;
  cloudConnected?: boolean;
  onClose: () => void;
  onDownloadVersion: (app: AppRelease, versionEntry: TimelineVersionItem) => void;
  onHistoryChanged?: () => Promise<void> | void;
  onNotify?: (message: string) => void;
}

export function VersionHistoryModal({
  app,
  isAdmin = false,
  authToken = null,
  cloudConnected = false,
  onClose,
  onDownloadVersion,
  onHistoryChanged,
  onNotify,
}: VersionHistoryModalProps) {
  const [timeline, setTimeline] = useState<TimelineVersionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Admin inline "Add past release" form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [verInput, setVerInput] = useState('');
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [sizeInput, setSizeInput] = useState('');
  const [minAndroidInput, setMinAndroidInput] = useState('Android 9.0+');
  const [apkUrlInput, setApkUrlInput] = useState('');
  const [shaInput, setShaInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [savingVersion, setSavingVersion] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!app) {
      setTimeline([]);
      setShowAddForm(false);
      setConfirmDeleteId(null);
      setFormError(null);
      setLoadError(null);
      return;
    }

    setCopiedId(null);
    setConfirmDeleteId(null);
    setShowAddForm(false);
    setFormError(null);
    setLoadError(null);
    setMinAndroidInput(app.minAndroid || 'Android 9.0+');
    setTimeline(buildVersionTimeline(app, app.versionHistory ?? [], isAdmin));

    let cancelled = false;
    setLoading(true);

    void Promise.allSettled([
      fetchAppVersions(app.id, isAdmin ? authToken : null),
      fetchAppVersionHistoryFromFirestore(app.id, isAdmin),
    ])
      .then(([srvRes, fsRes]) => {
        if (cancelled) return;
        const collected: AppVersionEntry[] = [...(app.versionHistory ?? [])];

        if (srvRes.status === 'fulfilled') {
          for (const item of srvRes.value) {
            if (!item.isCurrent) collected.push(item);
          }
        }
        if (fsRes.status === 'fulfilled') {
          for (const item of fsRes.value) {
            collected.push(item);
          }
        }

        if (srvRes.status === 'rejected' && fsRes.status === 'rejected') {
          setLoadError('Could not load older release archive right now.');
        }

        setTimeline(buildVersionTimeline(app, collected, isAdmin));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [app, isAdmin, authToken]);

  useEffect(() => {
    if (!app) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [app, onClose]);

  if (!app) return null;

  const handleCopySha = async (entryId: string, sha256: string) => {
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(sha256);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = sha256;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedId(entryId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === entryId ? null : prev));
      }, 1800);
    }
  };

  const handleAddPastRelease = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !authToken) return;

    const checked = validateVersionEntryInput({
      version: verInput,
      releaseDate: dateInput,
      releaseNotes: notesInput,
      minAndroid: minAndroidInput,
      fileSizeLabel: sizeInput || 'Archive',
      externalApkUrl: apkUrlInput,
      sha256: shaInput,
      published: true,
    });

    if (!checked.ok) {
      setFormError(checked.error);
      return;
    }

    setFormError(null);
    setSavingVersion(true);

    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      let createdEntry: AppVersionEntry | null = null;
      let updatedTimeline: TimelineVersionItem[] | null = null;

      try {
        const res = await addAdminAppVersion(app.id, checked.value, activeToken);
        createdEntry = res.version;
        updatedTimeline = res.versions;
      } catch (srvErr) {
        if (!cloudConnected) throw srvErr;
        const now = new Date().toISOString();
        const v = checked.value;
        const entryId = buildVersionEntryId(
          v.version,
          `${v.releaseDate.replace(/-/g, '')}${Date.now().toString(36).slice(-4)}`,
        );
        const dlName = buildApkDownloadFilename(app.name, v.version);
        createdEntry = {
          id: entryId,
          appId: app.id,
          version: v.version,
          releaseDate: v.releaseDate,
          fileSizeBytes: 0,
          fileSizeLabel: v.fileSizeLabel,
          minAndroid: v.minAndroid,
          releaseNotes: v.releaseNotes,
          apkFileName: dlName,
          downloadFileName: dlName,
          ...(v.externalApkUrl ? { externalApkUrl: v.externalApkUrl } : {}),
          sha256: v.sha256 || '0'.repeat(64),
          hasCustomApk: Boolean(v.externalApkUrl),
          published: v.published,
          archivedAt: now,
          createdAt: now,
        };
      }

      if (cloudConnected && createdEntry) {
        await saveAppVersionEntryToFirestore(app.id, createdEntry);
      }

      if (updatedTimeline) {
        setTimeline(updatedTimeline);
      } else if (createdEntry) {
        const older = timeline.filter((t) => !t.isCurrent);
        setTimeline(buildVersionTimeline(app, [createdEntry, ...older], isAdmin));
      }

      setVerInput('');
      setSizeInput('');
      setApkUrlInput('');
      setShaInput('');
      setNotesInput('');
      setShowAddForm(false);
      await onHistoryChanged?.();
      onNotify?.(`Added ${checked.value.version} to ${app.name} version history.`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save past release entry.',
      );
    } finally {
      setSavingVersion(false);
    }
  };

  const handleDeleteVersion = async (versionId: string) => {
    if (!isAdmin || !authToken || versionId === 'current') return;
    setDeletingId(versionId);
    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      if (cloudConnected) {
        await deleteAppVersionFromFirestore(app.id, versionId);
        await deleteAdminAppVersion(app.id, versionId, activeToken).catch(() => undefined);
      } else {
        await deleteAdminAppVersion(app.id, versionId, activeToken);
      }
      setTimeline((prev) => prev.filter((item) => item.id !== versionId));
      setConfirmDeleteId(null);
      await onHistoryChanged?.();
      onNotify?.('Removed archived version from changelog.');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to delete version entry.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/68 p-4 md:backdrop-blur-[2px] sm:p-6 dark:bg-[#04060d]/86"
      role="dialog"
      aria-modal="true"
      aria-labelledby="version-history-title"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-400/20 dark:bg-[#0d1225]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close version history"
          className="absolute right-5 top-5 z-10 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:border-slate-300/35 dark:hover:text-white"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Modal Header */}
        <div className="flex shrink-0 flex-col gap-4 border-b border-slate-200 px-6 pb-5 pt-6 pr-16 sm:flex-row sm:items-center sm:px-8 sm:pt-7 dark:border-slate-400/12">
          <AppIcon
            name={app.name}
            iconUrl={app.iconUrl}
            accentColor={app.accentColor}
            cropScale={app.iconCropScale}
            sizeClass="h-14 w-14"
            radiusClass="rounded-[14px]"
            textSizeClass="text-lg"
          />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
              <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Version History &amp; Changelog</span>
            </p>
            <h2
              id="version-history-title"
              className="mt-0.5 truncate font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-50"
            >
              {app.name}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="truncate font-mono">{app.packageId}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {timeline.length} release{timeline.length === 1 ? '' : 's'}
              </span>
            </p>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 sm:px-8">

        {/* Admin toolbar to record an older release manually */}
        {isAdmin && authToken && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Previous builds are archived automatically whenever you bump the version or replace the APK.
            </p>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-cyan-600/35 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-800 transition-colors hover:bg-cyan-100 cursor-pointer dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200 dark:hover:bg-cyan-400/20"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showAddForm ? 'Close form' : 'Add past release'}</span>
            </button>
          </div>
        )}

        {/* Admin Inline Past Release Form */}
        {isAdmin && authToken && showAddForm && (
          <form
            onSubmit={handleAddPastRelease}
            noValidate
            className="mt-4 space-y-3.5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-400/18 dark:bg-[#090d1c]"
          >
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Archive Past APK Release
            </h3>
            {formError && (
              <p
                role="alert"
                className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
              >
                {formError}
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="hist-version"
                  className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
                >
                  Version *
                </label>
                <input
                  id="hist-version"
                  type="text"
                  maxLength={32}
                  value={verInput}
                  onChange={(e) => setVerInput(e.target.value)}
                  placeholder="e.g. v1.2.0"
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="hist-date"
                  className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
                >
                  Release Date *
                </label>
                <input
                  id="hist-date"
                  type="date"
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="hist-size"
                  className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
                >
                  APK Size Label
                </label>
                <input
                  id="hist-size"
                  type="text"
                  maxLength={24}
                  value={sizeInput}
                  onChange={(e) => setSizeInput(e.target.value)}
                  placeholder="e.g. 19.4 MB"
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="hist-android"
                  className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
                >
                  Minimum Android
                </label>
                <input
                  id="hist-android"
                  type="text"
                  maxLength={32}
                  value={minAndroidInput}
                  onChange={(e) => setMinAndroidInput(e.target.value)}
                  placeholder="Android 9.0+"
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="hist-apk-url"
                  className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
                >
                  Older APK URL (https:// optional)
                </label>
                <input
                  id="hist-apk-url"
                  type="url"
                  maxLength={500}
                  value={apkUrlInput}
                  onChange={(e) => setApkUrlInput(e.target.value)}
                  placeholder="https://github.com/.../v1.2.0.apk"
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="hist-sha"
                  className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
                >
                  SHA-256 Digest (optional)
                </label>
                <input
                  id="hist-sha"
                  type="text"
                  maxLength={64}
                  value={shaInput}
                  onChange={(e) => setShaInput(e.target.value)}
                  placeholder="64-character hex checksum"
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="hist-notes"
                className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
              >
                Release Notes * (one change per line)
              </label>
              <textarea
                id="hist-notes"
                rows={3}
                maxLength={2500}
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder={'• Improved background stability\n• Fixed Android 13 storage permission prompt'}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingVersion}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-cyan-600 px-4 text-xs font-semibold text-white hover:bg-cyan-700 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
              >
                {savingVersion && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>{savingVersion ? 'Saving…' : 'Save Past Release'}</span>
              </button>
            </div>
          </form>
        )}

        {loadError && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
          >
            {loadError}
          </p>
        )}

        {/* Chronological Timeline List */}
        <div>
          {loading && timeline.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-cyan-600 dark:text-cyan-300" />
              <span>Loading release history…</span>
            </div>
          ) : (
            <ol
              aria-label={`${app.name} release changelog timeline`}
              className="relative space-y-5 border-l border-slate-200 pl-5 dark:border-slate-400/18"
            >
              {timeline.map((entry) => {
                const noteLines = parseReleaseNoteLines(entry.releaseNotes);
                const downloadable = isVersionDownloadable(entry, entry.isCurrent);
                const shaShort = entry.sha256 ? `${entry.sha256.slice(0, 12)}…` : '';

                return (
                  <li key={entry.id} className="relative">
                    {/* Timeline Node Dot */}
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-[#0d1225] ${
                        entry.isCurrent
                          ? 'bg-cyan-600 dark:bg-cyan-400'
                          : 'bg-slate-300 dark:bg-slate-600'
                      }`}
                    />

                    <div
                      className={`rounded-xl border p-4 sm:p-5 ${
                        entry.isCurrent
                          ? 'border-cyan-500/35 bg-cyan-50/40 dark:border-cyan-400/30 dark:bg-cyan-400/5'
                          : 'border-slate-200 bg-slate-50/70 dark:border-slate-400/14 dark:bg-[#090d1c]'
                      }`}
                    >
                      {/* Entry Header Metadata */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-slate-50">
                              {entry.version}
                            </span>
                            {entry.isCurrent ? (
                              <span className="font-mono text-[11px] font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
                                · Latest Release
                              </span>
                            ) : (
                              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                · Archived Build
                              </span>
                            )}
                          </div>
                          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                            <time dateTime={entry.releaseDate}>
                              {formatReleaseDate(entry.releaseDate)}
                            </time>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {entry.fileSizeLabel}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{entry.minAndroid}</span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {downloadable ? (
                            <button
                              type="button"
                              onClick={() => onDownloadVersion(app, entry)}
                              aria-label={`Download ${app.name} ${entry.version} APK`}
                              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                entry.isCurrent
                                  ? 'bg-cyan-600 text-white hover:bg-cyan-700 dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300'
                                  : 'border border-slate-300 bg-white text-slate-800 hover:border-cyan-500/60 hover:text-cyan-800 dark:border-slate-400/22 dark:bg-[#131932] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:text-cyan-200'
                              }`}
                            >
                              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Download APK</span>
                            </button>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                              Changelog archive
                            </span>
                          )}

                          {isAdmin && authToken && !entry.isCurrent && (
                            confirmDeleteId === entry.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={deletingId === entry.id}
                                  onClick={() => void handleDeleteVersion(entry.id)}
                                  className="inline-flex min-h-[32px] items-center rounded-md bg-orange-600 px-2.5 text-[11px] font-semibold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer dark:bg-orange-500 dark:text-[#070913]"
                                >
                                  {deletingId === entry.id ? 'Removing…' : 'Remove'}
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingId === entry.id}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="min-h-[32px] rounded-md px-2 text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer dark:text-slate-400 dark:hover:text-white"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(entry.id)}
                                aria-label={`Delete ${entry.version} from changelog`}
                                title="Delete archived release"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:border-orange-400 hover:text-orange-700 cursor-pointer dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-400 dark:hover:border-orange-400/45 dark:hover:text-orange-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      {/* Release Notes */}
                      {noteLines.length > 0 ? (
                        <ul className="mt-3.5 space-y-1.5 border-t border-slate-200/80 pt-3 text-xs leading-relaxed text-slate-700 dark:border-slate-400/10 dark:text-slate-300">
                          {noteLines.map((line, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span
                                aria-hidden="true"
                                className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-cyan-600 dark:bg-cyan-400"
                              />
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-3 border-t border-slate-200/80 pt-2.5 text-xs italic text-slate-400 dark:border-slate-400/10 dark:text-slate-500">
                          No release notes provided for this build.
                        </p>
                      )}

                      {/* SHA-256 Digest */}
                      {shaShort && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono">
                            SHA-256: <span className="text-slate-700 dark:text-slate-300">{shaShort}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopySha(entry.id, entry.sha256)}
                            className="inline-flex items-center gap-1 font-medium text-cyan-700 hover:text-cyan-800 cursor-pointer dark:text-cyan-300 dark:hover:text-cyan-200"
                          >
                            {copiedId === entry.id ? (
                              <>
                                <Check className="h-3 w-3" aria-hidden="true" />
                                <span>Copied SHA-256</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                <span>Copy SHA-256</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {!loading && timeline.length <= 1 && (
            <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-600 dark:border-slate-400/14 dark:bg-[#090d1c] dark:text-slate-400">
              This is the initial release on record. Previous APK versions and release notes will
              appear chronologically here as new updates are published.
            </p>
          )}
        </div>

        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 px-6 py-4 text-xs text-slate-500 sm:px-8 dark:border-slate-400/12">
          <span>{loading ? 'Syncing release archive…' : 'All builds verified before listing.'}</span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-200 bg-slate-50 px-4 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200 dark:hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
