import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileArchive, ImagePlus, Images, Trash2, Upload, X } from 'lucide-react';
import {
  APP_CATEGORIES,
  type AccentColor,
  type AppCategory,
  type AppRelease,
} from '../types';
import {
  ANDROID_PERMISSION_CATALOG,
  buildApkDownloadFilename,
  formatFileSize,
  isSafeHttpsUrl,
  isValidApkFilename,
  normalizeVersion,
  sanitizeAppPermissions,
  slugifyAppName,
  validateAppForm,
} from '../utils/apkHelpers';
import { isSafeScreenshotUrl, MAX_SCREENSHOTS, MAX_SCREENSHOT_BYTES } from '../utils/reviewHelpers';
import {
  appendArchivedVersion,
  createVersionSnapshotFromApp,
  shouldArchivePreviousRelease,
} from '../utils/versionHistoryHelpers';
import { uploadAppWithProgress } from '../lib/api';
import {
  getFirebaseIdToken,
  saveAppVersionEntryToFirestore,
  syncAppToFirestore,
} from '../lib/firebase';
import { AppIcon } from './AppIcon';

interface AdminAppFormProps {
  mode: 'create' | 'edit';
  initialApp?: AppRelease | null;
  authToken: string;
  cloudConnected?: boolean;
  onSuccess: (saved: AppRelease, isUpdate: boolean) => void;
  onCancel?: () => void;
}

const ACCENTS: Array<{ id: AccentColor; label: string; dotClass: string }> = [
  { id: 'cyan', label: 'Cyan', dotClass: 'bg-cyan-400' },
  { id: 'violet', label: 'Violet', dotClass: 'bg-violet-400' },
  { id: 'orange', label: 'Orange', dotClass: 'bg-orange-400' },
];

export function AdminAppForm({
  mode,
  initialApp,
  authToken,
  cloudConnected = false,
  onSuccess,
  onCancel,
}: AdminAppFormProps) {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [name, setName] = useState(initialApp?.name ?? '');
  const [version, setVersion] = useState(initialApp?.version ?? 'v1.0.0');
  const [category, setCategory] = useState<AppCategory>(
    initialApp?.category ?? 'Utilities & Security',
  );
  const [releaseDate, setReleaseDate] = useState(initialApp?.releaseDate ?? todayIso);
  const [packageId, setPackageId] = useState(initialApp?.packageId ?? '');
  const [minAndroid, setMinAndroid] = useState(initialApp?.minAndroid ?? 'Android 9.0+');
  const [accentColor, setAccentColor] = useState<AccentColor>(initialApp?.accentColor ?? 'cyan');
  const [description, setDescription] = useState(initialApp?.description ?? '');
  const [releaseNotes, setReleaseNotes] = useState(initialApp?.releaseNotes ?? '');
  const [featured, setFeatured] = useState(initialApp?.featured ?? false);
  const [published, setPublished] = useState(initialApp?.published ?? true);
  const [permissions, setPermissions] = useState<string[]>(() =>
    sanitizeAppPermissions(initialApp?.permissions ?? []),
  );
  const [customPermInput, setCustomPermInput] = useState('');

  const [iconFile, setIconFile] = useState<File | null>(null);
  const [iconUrlInput, setIconUrlInput] = useState(() =>
    initialApp?.iconUrl && isSafeHttpsUrl(initialApp.iconUrl, 300) ? initialApp.iconUrl : '',
  );
  const [clearIcon, setClearIcon] = useState(false);
  const [iconPreviewUrl, setIconPreviewUrl] = useState<string>('');
  const [existingScreenshots, setExistingScreenshots] = useState<string[]>(
    () => initialApp?.screenshots ?? [],
  );
  const [screenshotUrlsText, setScreenshotUrlsText] = useState('');
  const [newScreenshots, setNewScreenshots] = useState<Array<{ file: File; previewUrl: string }>>(
    [],
  );
  const [apkFile, setApkFile] = useState<File | null>(null);
  const [externalApkUrl, setExternalApkUrl] = useState(initialApp?.externalApkUrl ?? '');
  const [fileSizeLabelInput, setFileSizeLabelInput] = useState(
    initialApp?.fileSizeLabel && initialApp.fileSizeLabel !== '0.0 MB'
      ? initialApp.fileSizeLabel
      : '',
  );

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const apkInputRef = useRef<HTMLInputElement | null>(null);
  const iconInputRef = useRef<HTMLInputElement | null>(null);
  const screenshotsInputRef = useRef<HTMLInputElement | null>(null);
  const newScreenshotsRef = useRef(newScreenshots);
  newScreenshotsRef.current = newScreenshots;

  useEffect(() => {
    if (!iconFile) {
      setIconPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(iconFile);
    setIconPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [iconFile]);

  useEffect(() => {
    return () => {
      for (const item of newScreenshotsRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const handleIconSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        icon: 'Icon must be a PNG, JPEG, or WebP image.',
      }));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        icon: 'Icon file must be 5 MB or smaller.',
      }));
      return;
    }
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.icon;
      return next;
    });
    setClearIcon(false);
    setIconFile(file);
  };

  const handleScreenshotsSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0) return;

    const currentTotal = existingScreenshots.length + newScreenshots.length;
    const remaining = Math.max(0, MAX_SCREENSHOTS - currentTotal);
    if (remaining === 0) {
      setFieldErrors((prev) => ({
        ...prev,
        screenshots: `Maximum ${MAX_SCREENSHOTS} screenshots allowed per app.`,
      }));
      return;
    }

    const added: Array<{ file: File; previewUrl: string }> = [];
    for (const file of picked.slice(0, remaining)) {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
        setFieldErrors((prev) => ({
          ...prev,
          screenshots: 'Screenshots must be PNG, JPEG, or WebP images.',
        }));
        for (const a of added) URL.revokeObjectURL(a.previewUrl);
        return;
      }
      if (file.size > MAX_SCREENSHOT_BYTES) {
        setFieldErrors((prev) => ({
          ...prev,
          screenshots: 'Each screenshot must be 5 MB or smaller.',
        }));
        for (const a of added) URL.revokeObjectURL(a.previewUrl);
        return;
      }
      added.push({ file, previewUrl: URL.createObjectURL(file) });
    }

    setFieldErrors((prev) => {
      const next = { ...prev };
      if (picked.length > remaining) {
        next.screenshots = `Added ${remaining} screenshot(s). Max ${MAX_SCREENSHOTS} per app.`;
      } else {
        delete next.screenshots;
      }
      return next;
    });
    setNewScreenshots((prev) => [...prev, ...added]);
  };

  const handleRemoveExistingScreenshot = (url: string) => {
    setExistingScreenshots((prev) => prev.filter((item) => item !== url));
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.screenshots;
      return next;
    });
  };

  const handleRemoveNewScreenshot = (index: number) => {
    setNewScreenshots((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, idx) => idx !== index);
    });
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.screenshots;
      return next;
    });
  };

  const handleApkSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) return;
    if (!isValidApkFilename(file.name)) {
      setApkFile(null);
      setFieldErrors((prev) => ({
        ...prev,
        apk: 'Invalid file type. Only .apk Android packages are allowed.',
      }));
      return;
    }
    if (file.size > 250 * 1024 * 1024) {
      setApkFile(null);
      setFieldErrors((prev) => ({
        ...prev,
        apk: 'APK exceeds the 250 MB upload limit.',
      }));
      return;
    }
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.apk;
      return next;
    });
    setApkFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmedIconUrl = iconUrlInput.trim();
    const trimmedExternalApk = externalApkUrl.trim();
    const parsedShotUrls = screenshotUrlsText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const validation = validateAppForm({
      name,
      version,
      category,
      description,
      releaseDate,
      packageId: packageId.trim() || undefined,
      requireApk: mode === 'create',
      apkFilename: apkFile?.name ?? null,
      externalApkUrl: trimmedExternalApk || undefined,
    });

    const mergedErrors = { ...validation.errors };
    if (trimmedIconUrl && !isSafeHttpsUrl(trimmedIconUrl, 300)) {
      mergedErrors.icon = 'Icon URL must be a valid https:// image link (max 300 characters).';
    }
    if (parsedShotUrls.some((u) => !isSafeHttpsUrl(u, 300))) {
      mergedErrors.screenshots = 'Every pasted screenshot URL must start with https://.';
    }

    if (Object.keys(mergedErrors).length > 0) {
      setFieldErrors(mergedErrors);
      return;
    }

    setFieldErrors({});
    setUploading(true);
    setProgress(4);

    try {
      const activeToken = (cloudConnected ? await getFirebaseIdToken() : null) || authToken;
      const formData = new FormData();
      formData.append('name', name.trim());
      formData.append('version', version.trim());
      formData.append('category', category);
      formData.append('releaseDate', releaseDate.trim());
      if (packageId.trim()) formData.append('packageId', packageId.trim());
      formData.append('minAndroid', minAndroid.trim() || 'Android 9.0+');
      formData.append('accentColor', accentColor);
      formData.append('description', description.trim());
      formData.append('releaseNotes', releaseNotes.trim());
      formData.append('featured', String(featured));
      formData.append('published', String(published));
      formData.append('permissions', JSON.stringify(permissions));
      if (mode === 'edit' || trimmedExternalApk) {
        formData.append('externalApkUrl', trimmedExternalApk);
      }
      if (fileSizeLabelInput.trim()) formData.append('fileSizeLabelInput', fileSizeLabelInput.trim());
      if (clearIcon) formData.append('clearIcon', 'true');
      if (iconFile) {
        formData.append('icon', iconFile);
      } else if (trimmedIconUrl && !clearIcon) {
        formData.append('iconUrlInput', trimmedIconUrl);
      }

      const combinedKeepShots = Array.from(
        new Set([...existingScreenshots, ...parsedShotUrls].filter(isSafeScreenshotUrl)),
      ).slice(0, MAX_SCREENSHOTS);

      if (mode === 'edit') {
        formData.append('keepScreenshots', JSON.stringify(existingScreenshots));
      }
      if (parsedShotUrls.length > 0) {
        formData.append('screenshotUrlsInput', JSON.stringify(parsedShotUrls));
      }
      for (const shot of newScreenshots) {
        formData.append('screenshots', shot.file);
      }
      if (apkFile) formData.append('apk', apkFile);

      const url =
        mode === 'edit' && initialApp
          ? `/api/apps/${encodeURIComponent(initialApp.id)}`
          : '/api/apps';

      let saved: AppRelease;
      try {
        saved = await uploadAppWithProgress(
          mode === 'edit' ? 'PUT' : 'POST',
          url,
          formData,
          activeToken,
          (pct) => setProgress(pct),
        );
      } catch (srvErr) {
        const canDirectCloudSave =
          cloudConnected && !apkFile && !iconFile && newScreenshots.length === 0;
        if (!canDirectCloudSave) {
          throw srvErr;
        }
        const now = new Date().toISOString();
        const slug = slugifyAppName(name);
        const normVer = normalizeVersion(version);
        const dlName = buildApkDownloadFilename(name, normVer);
        const id = initialApp?.id || `${slug}-${Date.now()}`;
        saved = {
          id,
          name: name.trim(),
          slug,
          packageId: packageId.trim() || initialApp?.packageId || `com.zenthionix.${slug.replace(/-/g, '')}`,
          version: normVer,
          fileSizeBytes: initialApp?.fileSizeBytes ?? 0,
          fileSizeLabel:
            fileSizeLabelInput.trim() ||
            initialApp?.fileSizeLabel ||
            (trimmedExternalApk ? 'External APK' : '0.0 MB'),
          category,
          releaseDate: releaseDate.trim(),
          minAndroid: minAndroid.trim() || 'Android 9.0+',
          description: description.trim(),
          releaseNotes: releaseNotes.trim(),
          iconUrl: clearIcon ? '' : trimmedIconUrl || initialApp?.iconUrl || '',
          screenshots: combinedKeepShots,
          accentColor,
          apkFileName: initialApp?.apkFileName || dlName,
          downloadFileName: dlName,
          externalApkUrl: trimmedExternalApk,
          sha256: initialApp?.sha256 || '0'.repeat(64),
          downloads: initialApp?.downloads ?? 0,
          featured,
          published,
          ...(permissions.length > 0 ? { permissions } : {}),
          ...(initialApp?.versionHistory ? { versionHistory: initialApp.versionHistory } : {}),
          hasCustomApk: Boolean(trimmedExternalApk || (initialApp?.fileSizeBytes ? initialApp.hasCustomApk : false)),
          createdAt: initialApp?.createdAt || now,
          updatedAt: now,
        };
        if (
          mode === 'edit' &&
          initialApp &&
          shouldArchivePreviousRelease(initialApp, saved)
        ) {
          const snapshot = createVersionSnapshotFromApp(initialApp, now);
          const { nextHistory } = appendArchivedVersion(initialApp.versionHistory, snapshot);
          saved.versionHistory = nextHistory;
        }
        setProgress(100);
      }

      if (cloudConnected) {
        await syncAppToFirestore(saved, mode === 'edit');
        if (
          mode === 'edit' &&
          initialApp &&
          shouldArchivePreviousRelease(initialApp, saved)
        ) {
          const snapshot =
            saved.versionHistory?.[0] ?? createVersionSnapshotFromApp(initialApp);
          await saveAppVersionEntryToFirestore(saved.id, snapshot).catch(() => undefined);
        }
      }
      onSuccess(saved, mode === 'edit');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save app release.');
      setProgress(0);
    } finally {
      setUploading(false);
    }
  };

  const previewIconUrl = clearIcon
    ? ''
    : iconPreviewUrl ||
      (iconUrlInput.trim() && isSafeHttpsUrl(iconUrlInput.trim(), 300)
        ? iconUrlInput.trim()
        : '') ||
      initialApp?.iconUrl ||
      '';
  const computedDownloadName = buildApkDownloadFilename(name || 'MyApp', version || 'v1.0.0');

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {submitError && (
        <div
          role="alert"
          className="rounded-lg border border-orange-300 bg-orange-50 px-4 py-3 text-sm text-orange-800 dark:border-orange-400/40 dark:bg-orange-500/10 dark:text-orange-200"
        >
          {submitError}
        </div>
      )}

      {/* Icon Preview + Upload & Accent */}
      <div className="flex flex-col gap-5 border-b border-slate-200 pb-6 sm:flex-row sm:items-center dark:border-slate-400/12">
        <AppIcon
          name={name || 'ZX'}
          iconUrl={previewIconUrl}
          accentColor={accentColor}
          sizeClass="h-20 w-20"
          radiusClass="rounded-[18px]"
          textSizeClass="text-2xl"
        />

        <div className="flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={iconInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleIconSelect}
              className="hidden"
              aria-label="Upload app icon image"
            />
            <button
              type="button"
              onClick={() => iconInputRef.current?.click()}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500/50 hover:bg-slate-100 hover:text-slate-950 cursor-pointer dark:border-slate-400/22 dark:bg-[#131932] dark:text-slate-200 dark:hover:border-cyan-400/45 dark:hover:text-white"
            >
              <ImagePlus
                className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300"
                aria-hidden="true"
              />
              <span>{previewIconUrl ? 'Replace Icon' : 'Upload Icon'}</span>
            </button>
            {previewIconUrl && (
              <button
                type="button"
                onClick={() => {
                  setIconFile(null);
                  setClearIcon(true);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-slate-500 hover:text-orange-700 cursor-pointer dark:text-slate-400 dark:hover:text-orange-300"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Use gradient badge</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span>PNG, JPEG, or WebP up to 5 MB. Falls back to gradient badge.</span>
            <div className="flex items-center gap-2" role="group" aria-label="Fallback accent color">
              <span className="text-slate-500">Accent:</span>
              {ACCENTS.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setAccentColor(acc.id)}
                  aria-label={`${acc.label} accent`}
                  aria-pressed={accentColor === acc.id}
                  className={`h-4 w-4 rounded-full ${acc.dotClass} cursor-pointer ${
                    accentColor === acc.id
                      ? 'ring-2 ring-slate-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-[#0d1225]'
                      : 'opacity-50 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="app-icon-url" className="sr-only">
              Permanent Icon URL (optional https://)
            </label>
            <input
              id="app-icon-url"
              type="url"
              maxLength={300}
              value={iconUrlInput}
              onChange={(e) => {
                setIconUrlInput(e.target.value);
                setClearIcon(false);
              }}
              placeholder="Or paste permanent https:// icon image URL (survives server restarts)"
              className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
            />
          </div>
          {fieldErrors.icon && (
            <p className="text-xs text-orange-700 dark:text-orange-300">{fieldErrors.icon}</p>
          )}
        </div>
      </div>

      {/* Primary metadata fields */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="app-name"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            App Name <span className="text-orange-600 dark:text-orange-400">*</span>
          </label>
          <input
            id="app-name"
            type="text"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. FaizoWorld"
            className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
          />
          {fieldErrors.name && (
            <p className="mt-1 text-xs text-orange-700 dark:text-orange-300">{fieldErrors.name}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="app-version"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Version <span className="text-orange-600 dark:text-orange-400">*</span>
          </label>
          <input
            id="app-version"
            type="text"
            maxLength={32}
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="e.g. v1.0.0"
            className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
          />
          {fieldErrors.version && (
            <p className="mt-1 text-xs text-orange-700 dark:text-orange-300">
              {fieldErrors.version}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="app-category"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Category <span className="text-orange-600 dark:text-orange-400">*</span>
          </label>
          <select
            id="app-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as AppCategory)}
            className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
          >
            {APP_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          {fieldErrors.category && (
            <p className="mt-1 text-xs text-orange-700 dark:text-orange-300">
              {fieldErrors.category}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="app-date"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Release Date <span className="text-orange-600 dark:text-orange-400">*</span>
          </label>
          <input
            id="app-date"
            type="date"
            value={releaseDate}
            onChange={(e) => setReleaseDate(e.target.value)}
            className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
          />
          {fieldErrors.releaseDate && (
            <p className="mt-1 text-xs text-orange-700 dark:text-orange-300">
              {fieldErrors.releaseDate}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="app-package"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Android Package ID <span className="text-slate-500">(optional)</span>
          </label>
          <input
            id="app-package"
            type="text"
            maxLength={120}
            value={packageId}
            onChange={(e) => setPackageId(e.target.value)}
            placeholder="com.zenthionix.myapp"
            className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
          />
          {fieldErrors.packageId && (
            <p className="mt-1 text-xs text-orange-700 dark:text-orange-300">
              {fieldErrors.packageId}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="app-android"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Minimum Android Version
          </label>
          <input
            id="app-android"
            type="text"
            maxLength={32}
            value={minAndroid}
            onChange={(e) => setMinAndroid(e.target.value)}
            placeholder="Android 9.0+"
            className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
          />
        </div>
      </div>

      {/* Description & Release Notes */}
      <div>
        <div className="flex items-center justify-between">
          <label
            htmlFor="app-description"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Short Description <span className="text-orange-600 dark:text-orange-400">*</span>
          </label>
          <span className="font-mono text-[11px] tabular-nums text-slate-500">
            {description.length}/600
          </span>
        </div>
        <textarea
          id="app-description"
          rows={3}
          maxLength={600}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Concise summary displayed on the storefront card and indexed by semantic search."
          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
        />
        {fieldErrors.description && (
          <p className="mt-1 text-xs text-orange-700 dark:text-orange-300">
            {fieldErrors.description}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="app-notes"
          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
        >
          Release Notes <span className="text-slate-500">(one change per line)</span>
        </label>
        <textarea
          id="app-notes"
          rows={4}
          maxLength={2500}
          value={releaseNotes}
          onChange={(e) => setReleaseNotes(e.target.value)}
          placeholder={'• Performance improvements\n• Offline sync support\n• Bug fixes'}
          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
        />
      </div>

      {/* App Screenshots Upload Gallery */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            App Screenshots{' '}
            <span className="text-slate-500">
              (optional — up to {MAX_SCREENSHOTS} images, PNG/JPEG/WebP, max 5 MB each)
            </span>
          </span>
          <span className="font-mono text-[11px] tabular-nums text-slate-500">
            {existingScreenshots.length + newScreenshots.length}/{MAX_SCREENSHOTS}
          </span>
        </div>

        <input
          ref={screenshotsInputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          onChange={handleScreenshotsSelect}
          className="hidden"
          aria-label="Upload app screenshots"
        />

        <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-400/18 dark:bg-[#090d1c]">
          {existingScreenshots.length + newScreenshots.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
              {existingScreenshots.map((url, idx) => (
                <div
                  key={url}
                  className="group relative aspect-[9/16] overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-400/20 dark:bg-[#0d1225]"
                >
                  <img
                    src={url}
                    alt={`App screenshot ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveExistingScreenshot(url)}
                    aria-label={`Remove screenshot ${idx + 1}`}
                    className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/80 text-white transition-colors hover:bg-orange-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
              {newScreenshots.map((item, idx) => (
                <div
                  key={item.previewUrl}
                  className="group relative aspect-[9/16] overflow-hidden rounded-lg border border-cyan-500/50 bg-white dark:border-cyan-400/45 dark:bg-[#0d1225]"
                >
                  <img
                    src={item.previewUrl}
                    alt={`New screenshot ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveNewScreenshot(idx)}
                    aria-label={`Remove pending screenshot ${idx + 1}`}
                    className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/80 text-white transition-colors hover:bg-orange-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No screenshots attached yet. Adding 2–4 real app screens helps visitors trust and preview
              your release before downloading.
            </p>
          )}

          {existingScreenshots.length + newScreenshots.length < MAX_SCREENSHOTS && (
            <div className={existingScreenshots.length + newScreenshots.length > 0 ? 'mt-3' : 'mt-2.5'}>
              <button
                type="button"
                onClick={() => screenshotsInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500/50 hover:text-slate-950 cursor-pointer dark:border-slate-400/22 dark:bg-[#131932] dark:text-slate-200 dark:hover:border-cyan-400/45 dark:hover:text-white"
              >
                <Images
                  className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300"
                  aria-hidden="true"
                />
                <span>Add Screenshots</span>
              </button>
            </div>
          )}
        </div>
        {fieldErrors.screenshots && (
          <p className="mt-1.5 text-xs text-orange-700 dark:text-orange-300">
            {fieldErrors.screenshots}
          </p>
        )}

        <div className="mt-3">
          <label
            htmlFor="app-screenshot-urls"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
          >
            Or paste permanent https:// screenshot links (one per line — never lost on Render)
          </label>
          <textarea
            id="app-screenshot-urls"
            rows={2}
            value={screenshotUrlsText}
            onChange={(e) => setScreenshotUrlsText(e.target.value)}
            placeholder={'https://example.com/screen-1.png\nhttps://example.com/screen-2.png'}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 p-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
          />
        </div>
      </div>

      {/* APK Binary Upload Zone */}
      <div>
        <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
          {mode === 'create' ? (
            <>
              Android Package (.apk) <span className="text-orange-600 dark:text-orange-400">*</span>
            </>
          ) : (
            <>
              Replace / Update APK File{' '}
              <span className="text-slate-500">(optional — leave empty to keep current build)</span>
            </>
          )}
        </span>

        <input
          ref={apkInputRef}
          type="file"
          accept=".apk,application/vnd.android.package-archive"
          onChange={handleApkSelect}
          className="hidden"
          aria-label="Select Android APK file"
        />

        <div className="mt-1.5 flex flex-col items-start justify-between gap-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 sm:flex-row sm:items-center dark:border-slate-400/28 dark:bg-[#090d1c]">
          <div className="flex items-start gap-3 min-w-0">
            <FileArchive
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                apkFile ? 'text-cyan-600 dark:text-cyan-300' : 'text-slate-400 dark:text-slate-500'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              {apkFile ? (
                <>
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {apkFile.name}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-cyan-700 dark:text-cyan-300">
                    <span>Auto-detected: {formatFileSize(apkFile.size)}</span>
                    <span className="text-slate-400 dark:text-slate-500">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Saves as {computedDownloadName}
                    </span>
                  </p>
                </>
              ) : mode === 'edit' && initialApp ? (
                <>
                  <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                    Current: {initialApp.downloadFileName}
                  </p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {initialApp.fileSizeLabel} ·{' '}
                    {initialApp.hasCustomApk ? 'Uploaded APK binary' : 'Sample stub package'}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Choose a signed .apk file to upload
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Strictly validates .apk extension · auto-calculates MB size &amp; SHA-256 · max
                    250 MB
                  </p>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => apkInputRef.current?.click()}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg border border-cyan-600/35 bg-cyan-50 px-4 py-2 text-xs font-semibold text-cyan-800 transition-colors hover:bg-cyan-100 whitespace-nowrap cursor-pointer dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200 dark:hover:bg-cyan-400/20"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{apkFile ? 'Change .apk' : 'Select .apk'}</span>
          </button>
        </div>
        {fieldErrors.apk && (
          <p className="mt-1.5 text-xs text-orange-700 dark:text-orange-300">{fieldErrors.apk}</p>
        )}

        {/* Permanent External APK URL + Display Size (survives Render restarts) */}
        <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-3 dark:border-slate-400/14 dark:bg-[#090d1c]">
          <div className="sm:col-span-2">
            <label
              htmlFor="app-external-apk-url"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Permanent External APK Link (https:// — Recommended for Render)
            </label>
            <input
              id="app-external-apk-url"
              type="url"
              maxLength={500}
              value={externalApkUrl}
              onChange={(e) => setExternalApkUrl(e.target.value)}
              placeholder="https://github.com/user/repo/releases/download/v1.0/app.apk"
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
            />
            {fieldErrors.externalApkUrl && (
              <p className="mt-1 text-xs text-orange-700 dark:text-orange-300">
                {fieldErrors.externalApkUrl}
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="app-size-label"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              File Size Label (optional)
            </label>
            <input
              id="app-size-label"
              type="text"
              maxLength={24}
              value={fileSizeLabelInput}
              onChange={(e) => setFileSizeLabelInput(e.target.value)}
              placeholder="e.g. 24.5 MB"
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60"
            />
          </div>
          <p className="sm:col-span-3 text-[11px] text-slate-500 dark:text-slate-400">
            Host your .apk on GitHub Releases, Cloudflare R2, or any direct https:// link so
            downloads never disappear after Render restarts.
          </p>
        </div>
      </div>

      {/* Declared Android Permissions */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-400/16 dark:bg-[#090d1c]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Declared Android Permissions ({permissions.length}/16)
            </span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Displayed in plain language inside the app detail modal for user transparency.
            </p>
          </div>
          {permissions.length > 0 && (
            <button
              type="button"
              onClick={() => setPermissions([])}
              className="text-[11px] font-medium text-slate-500 hover:text-orange-600 dark:hover:text-orange-300 cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ANDROID_PERMISSION_CATALOG.map((item) => {
            const active = permissions.includes(item.key);
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setPermissions((prev) =>
                    prev.includes(item.key)
                      ? prev.filter((p) => p !== item.key)
                      : sanitizeAppPermissions([...prev, item.key]),
                  )
                }
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-mono transition-colors cursor-pointer ${
                  active
                    ? 'border-cyan-600 bg-cyan-600 text-white dark:border-cyan-400 dark:bg-cyan-400 dark:text-[#070913] font-semibold'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-cyan-500/45 dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-300'
                }`}
              >
                <span>{item.key}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={customPermInput}
            onChange={(e) => setCustomPermInput(e.target.value)}
            placeholder="Custom manifest permission (e.g. ACCESS_NETWORK_STATE)"
            className="min-h-[36px] flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#0d1225] dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => {
              if (!customPermInput.trim()) return;
              setPermissions((prev) => sanitizeAppPermissions([...prev, customPermInput]));
              setCustomPermInput('');
            }}
            className="min-h-[36px] shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:border-cyan-500/50 hover:text-cyan-700 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200"
          >
            Add
          </button>
        </div>
      </div>

      {/* Visibility toggles */}
      <div className="flex flex-wrap items-center gap-6 pt-1">
        <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer dark:text-slate-200">
          <input
            type="checkbox"
            checked={published}
            onChange={(e) => setPublished(e.target.checked)}
            className="h-4 w-4 rounded border-slate-400 bg-white accent-cyan-600 dark:border-slate-500 dark:bg-[#090d1c] dark:accent-cyan-400"
          />
          <span>Published on storefront</span>
        </label>
        <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer dark:text-slate-200">
          <input
            type="checkbox"
            checked={featured}
            onChange={(e) => setFeatured(e.target.checked)}
            className="h-4 w-4 rounded border-slate-400 bg-white accent-cyan-600 dark:border-slate-500 dark:bg-[#090d1c] dark:accent-cyan-400"
          />
          <span>Feature in 3D showcase</span>
        </label>
      </div>

      {/* Real-time Upload Progress Bar */}
      {(uploading || progress > 0) && (
        <div
          className="rounded-lg border border-cyan-500/30 bg-cyan-50/70 p-3.5 dark:border-cyan-400/25 dark:bg-[#090d1c]"
          aria-live="polite"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
              {progress === 100 && (
                <CheckCircle2
                  className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-300"
                  aria-hidden="true"
                />
              )}
              <span>
                {progress === 100 ? 'Upload complete — indexing package…' : 'Uploading APK package…'}
              </span>
            </span>
            <span className="font-mono font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
              {progress}%
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-cyan-600 transition-all duration-150 dark:bg-cyan-400"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Submit actions */}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-5 dark:border-slate-400/12">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={uploading}
            className="inline-flex min-h-[42px] items-center rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950 disabled:opacity-50 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200 dark:hover:text-white"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={uploading}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-cyan-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>
            {uploading
              ? 'Uploading…'
              : mode === 'edit'
                ? 'Save Changes'
                : 'Publish App & APK'}
          </span>
        </button>
      </div>
    </form>
  );
}
