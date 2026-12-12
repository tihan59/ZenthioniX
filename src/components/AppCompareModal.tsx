import { useEffect } from 'react';
import { Download, ExternalLink, Scale, Trash2, X } from 'lucide-react';
import type { AppRelease, SiteLanguage } from '../types';
import {
  formatDownloads,
  formatReleaseDate,
  sanitizeAppPermissions,
} from '../utils/apkHelpers';
import { getUiText } from '../utils/i18n';
import { AppIcon } from './AppIcon';

interface AppCompareModalProps {
  open: boolean;
  apps: AppRelease[];
  language?: SiteLanguage;
  onClose: () => void;
  onDownload: (app: AppRelease) => void;
  onOpenDetails: (app: AppRelease) => void;
  onRemoveApp: (appId: string) => void;
  onClearAll: () => void;
}

export function AppCompareModal({
  open,
  apps,
  language = 'en',
  onClose,
  onDownload,
  onOpenDetails,
  onRemoveApp,
  onClearAll,
}: AppCompareModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const ui = getUiText(language).catalog;

  const rows: {
    key: string;
    label: string;
    render: (app: AppRelease) => React.ReactNode;
  }[] = [
    {
      key: 'category',
      label: language === 'bn' ? 'ক্যাটাগরি' : 'Category',
      render: (app) => (
        <span className="font-medium text-slate-800 dark:text-slate-100">{app.category}</span>
      ),
    },
    {
      key: 'version',
      label: language === 'bn' ? 'ভার্সন' : 'Version',
      render: (app) => (
        <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-300">
          {app.version}
        </span>
      ),
    },
    {
      key: 'size',
      label: language === 'bn' ? 'APK সাইজ' : 'APK Size',
      render: (app) => (
        <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
          {app.fileSizeLabel}
        </span>
      ),
    },
    {
      key: 'os',
      label: language === 'bn' ? 'ন্যূনতম Android' : 'Min Android OS',
      render: (app) => <span>{app.minAndroid}</span>,
    },
    {
      key: 'downloads',
      label: language === 'bn' ? 'ডাউনলোড' : 'Downloads',
      render: (app) => (
        <span className="font-mono tabular-nums">{formatDownloads(app.downloads)}</span>
      ),
    },
    {
      key: 'releaseDate',
      label: language === 'bn' ? 'রিলিজ তারিখ' : 'Released',
      render: (app) => (
        <span className="font-mono tabular-nums">{formatReleaseDate(app.releaseDate)}</span>
      ),
    },
    {
      key: 'packageId',
      label: language === 'bn' ? 'প্যাকেজ আইডি' : 'Package ID',
      render: (app) => (
        <span className="break-all font-mono text-[11px] text-slate-500 dark:text-slate-400">
          {app.packageId}
        </span>
      ),
    },
    {
      key: 'permissions',
      label: language === 'bn' ? 'পারমিশন' : 'Permissions',
      render: (app) => {
        const perms = sanitizeAppPermissions(app.permissions ?? []);
        if (perms.length === 0) {
          return (
            <span className="text-emerald-700 dark:text-emerald-300">
              {language === 'bn' ? 'কোনো বিশেষ পারমিশন নেই (0)' : 'Zero special (0)'}
            </span>
          );
        }
        return (
          <div className="space-y-1">
            <p className="font-mono font-semibold text-slate-800 dark:text-slate-200">
              {perms.length} declared
            </p>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {perms.slice(0, 4).join(', ')}
              {perms.length > 4 ? ` +${perms.length - 4}` : ''}
            </p>
          </div>
        );
      },
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 md:backdrop-blur-[2px] dark:bg-[#04060d]/86"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-compare-title"
      onClick={onClose}
    >
      <div
        data-testid="app-compare-modal"
        className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-400/20 dark:bg-[#0d1225]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6 dark:border-slate-400/14">
          <div className="flex items-center gap-2.5">
            <Scale className="h-5 w-5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
            <div>
              <h2
                id="app-compare-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-slate-50"
              >
                {ui.compareTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {apps.length} / 3 {language === 'bn' ? 'টি অ্যাপ নির্বাচিত' : 'apps selected'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {apps.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-300"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{ui.compareClear}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close app comparison"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 cursor-pointer dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-5 sm:p-6">
          {apps.length < 2 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-600 dark:border-slate-400/16 dark:bg-[#090d1c] dark:text-slate-300">
              {language === 'bn'
                ? 'পাশাপাশি তুলনা দেখতে অন্তত ২টি অ্যাপ বাছাই করুন।'
                : 'Select at least 2 apps from the catalog to compare their specs side by side.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-400/14">
                    <th className="w-36 pb-4 pr-3 font-medium text-slate-500 dark:text-slate-400">
                      {language === 'bn' ? 'বৈশিষ্ট্য' : 'Spec'}
                    </th>
                    {apps.map((app) => (
                      <th key={app.id} className="min-w-[170px] pb-4 px-3 align-top">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <AppIcon
                              name={app.name}
                              iconUrl={app.iconUrl}
                              accentColor={app.accentColor}
                              cropScale={app.iconCropScale}
                              sizeClass="h-10 w-10"
                              radiusClass="rounded-xl"
                              textSizeClass="text-sm"
                            />
                            <span className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
                              {app.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveApp(app.id)}
                            aria-label={`Remove ${app.name} from comparison`}
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-400/12">
                  {rows.map((row) => (
                    <tr key={row.key}>
                      <th className="py-3 pr-3 font-medium text-slate-500 align-top dark:text-slate-400">
                        {row.label}
                      </th>
                      {apps.map((app) => (
                        <td
                          key={`${row.key}-${app.id}`}
                          className="py-3 px-3 align-top text-slate-700 dark:text-slate-200"
                        >
                          {row.render(app)}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <th className="py-4 pr-3 font-medium text-slate-500 align-top dark:text-slate-400">
                      {language === 'bn' ? 'অ্যাকশন' : 'Actions'}
                    </th>
                    {apps.map((app) => (
                      <td key={`act-${app.id}`} className="py-4 px-3 align-top">
                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={() => onDownload(app)}
                            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white hover:bg-cyan-700 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{ui.downloadApk}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenDetails(app);
                            }}
                            className="inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200"
                          >
                            <span>{language === 'bn' ? 'বিস্তারিত' : 'Details'}</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
