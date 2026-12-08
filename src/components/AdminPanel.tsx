import { useEffect, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Download,
  Inbox,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Pencil,
  Plus,
  Save,
  Shield,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppRelease,
  AuthStatus,
  CyberService,
  ServiceInquiry,
  SiteContactSettings,
  SiteContentSettings,
} from '../types';
import {
  deleteAppRelease,
  fetchAdminApps,
  fetchAdminInquiries,
  fetchAuthStatus,
  getApkDownloadUrl,
  loginAdmin,
  logoutAdmin,
  setupInitialAdmin,
  updateSiteSettings,
} from '../lib/api';
import { formatDownloads, formatFileSize, formatReleaseDate } from '../utils/apkHelpers';
import { AppIcon } from './AppIcon';
import { AdminAppForm } from './AdminAppForm';
import { AdminInboxTab } from './AdminInboxTab';
import { AdminServicesTab } from './AdminServicesTab';
import { AdminSiteContentTab } from './AdminSiteContentTab';

interface AdminPanelProps {
  authToken: string | null;
  adminUsername: string | null;
  contactSettings: SiteContactSettings;
  onContactSaved: (next: SiteContactSettings) => void;
  services: CyberService[];
  onServicesChanged: (next: CyberService[]) => void;
  siteContent: SiteContentSettings;
  onSiteContentSaved: (next: SiteContentSettings) => void;
  onAuthChange: (session: { token: string; username: string } | null) => void;
  onCatalogMutated: () => Promise<void>;
  onEdit3DStage?: () => void;
  onNotify: (msg: string) => void;
}

export function AdminPanel({
  authToken,
  adminUsername,
  contactSettings,
  onContactSaved,
  services,
  onServicesChanged,
  siteContent,
  onSiteContentSaved,
  onAuthChange,
  onCatalogMutated,
  onEdit3DStage,
  onNotify,
}: AdminPanelProps) {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  // Login / one-time first-run claim form state (username + password only)
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<
    'manage' | 'upload' | 'services' | 'content' | 'inbox' | 'contact'
  >('manage');
  const [apps, setApps] = useState<AppRelease[]>([]);
  const [appsLoading, setAppsLoading] = useState(false);
  const [appsError, setAppsError] = useState<string | null>(null);
  const [editingApp, setEditingApp] = useState<AppRelease | null>(null);
  const [confirmDeleteApp, setConfirmDeleteApp] = useState<AppRelease | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Customer service inquiries inbox state
  const [inquiries, setInquiries] = useState<ServiceInquiry[]>([]);
  const [inquiriesLoading, setInquiriesLoading] = useState(false);
  const [inquiriesError, setInquiriesError] = useState<string | null>(null);

  // Footer contact & social settings state
  const [fbUrlInput, setFbUrlInput] = useState(contactSettings.facebookUrl);
  const [waNumberInput, setWaNumberInput] = useState(contactSettings.whatsappNumber);
  const [supportEmailInput, setSupportEmailInput] = useState(contactSettings.email);
  const [savingContact, setSavingContact] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  useEffect(() => {
    setFbUrlInput(contactSettings.facebookUrl);
    setWaNumberInput(contactSettings.whatsappNumber);
    setSupportEmailInput(contactSettings.email);
  }, [contactSettings]);

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setContactError(null);
    setSavingContact(true);
    try {
      const saved = await updateSiteSettings(
        {
          facebookUrl: fbUrlInput.trim(),
          whatsappNumber: waNumberInput.trim(),
          email: supportEmailInput.trim(),
        },
        authToken,
      );
      onContactSaved(saved);
      onNotify('Footer contact links updated.');
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Unable to save contact links.');
    } finally {
      setSavingContact(false);
    }
  };

  const loadStatus = async (token: string | null) => {
    setStatusLoading(true);
    try {
      const s = await fetchAuthStatus(token);
      setStatus(s);
      if (!s.authenticated && token) {
        onAuthChange(null);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to reach auth server.');
    } finally {
      setStatusLoading(false);
    }
  };

  const loadAdminCatalog = async (token: string) => {
    setAppsLoading(true);
    setAppsError(null);
    try {
      const list = await fetchAdminApps(token);
      setApps(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load apps.';
      setAppsError(msg);
      if (msg.toLowerCase().includes('authentication required')) {
        onAuthChange(null);
      }
    } finally {
      setAppsLoading(false);
    }
  };

  const loadAdminInquiries = async (token: string) => {
    setInquiriesLoading(true);
    setInquiriesError(null);
    try {
      const data = await fetchAdminInquiries(token);
      setInquiries(data.inquiries);
    } catch (err) {
      setInquiriesError(err instanceof Error ? err.message : 'Failed to load inbox.');
    } finally {
      setInquiriesLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus(authToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (authToken) {
      void loadAdminCatalog(authToken);
      void loadAdminInquiries(authToken);
    } else {
      setApps([]);
      setInquiries([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  const handleFirstRunSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const cleanedUser = usernameInput.trim();
    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(cleanedUser)) {
      setAuthError(
        'Username must be 3–32 characters (letters, numbers, dots, hyphens, or underscores).',
      );
      return;
    }
    if (passwordInput.length < 8) {
      setAuthError('Choose a password with at least 8 characters.');
      return;
    }
    if (passwordInput !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await setupInitialAdmin(cleanedUser, passwordInput);
      setPasswordInput('');
      setConfirmPassword('');
      onAuthChange({ token: res.token, username: res.username });
      setStatus((prev) =>
        prev
          ? {
              ...prev,
              configured: true,
              needsSetup: false,
              authenticated: true,
              username: res.username,
              authProvider: 'server',
            }
          : prev,
      );
      onNotify('Admin account created and locked. Welcome to ZenthioniX Console.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to complete admin setup.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!usernameInput.trim() || !passwordInput) {
      setAuthError('Enter both your admin username and password.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await loginAdmin(usernameInput.trim(), passwordInput);
      setPasswordInput('');
      onAuthChange({ token: res.token, username: res.username });
      onNotify(`Signed in as @${res.username}.`);
    } catch (serverErr) {
      setAuthError(
        serverErr instanceof Error ? serverErr.message : 'Invalid admin username or password.',
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await logoutAdmin(authToken);
    onAuthChange(null);
    setUsernameInput('');
    setPasswordInput('');
    setEditingApp(null);
    setConfirmDeleteApp(null);
    setActiveTab('manage');
    void loadStatus(null);
    onNotify('Signed out of Admin Console.');
  };

  const handleFormSuccess = async (saved: AppRelease, isUpdate: boolean) => {
    if (authToken) {
      await loadAdminCatalog(authToken);
    }
    await onCatalogMutated();
    setEditingApp(null);
    setActiveTab('manage');
    onNotify(
      isUpdate
        ? `Updated ${saved.name} (${saved.version}).`
        : `Published ${saved.name} (${saved.version}) — ready for direct download.`,
    );
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteApp || !authToken) return;
    setDeleting(true);
    try {
      await deleteAppRelease(confirmDeleteApp.id, authToken);
      await loadAdminCatalog(authToken);
      await onCatalogMutated();
      onNotify(`Deleted ${confirmDeleteApp.name}.`);
      setConfirmDeleteApp(null);
    } catch (err) {
      setAppsError(err instanceof Error ? err.message : 'Failed to delete app.');
    } finally {
      setDeleting(false);
    }
  };

  // Loading auth state
  if (statusLoading && !authToken) {
    return (
      <main className="mx-auto flex min-h-[calc(100vh-140px)] max-w-[1280px] items-center justify-center px-5 py-16">
        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
          <Loader2
            className="h-4 w-4 animate-spin text-cyan-600 dark:text-cyan-300"
            aria-hidden="true"
          />
          <span>Verifying admin session…</span>
        </div>
      </main>
    );
  }

  // ---------------- UNAUTHENTICATED LOGIN / FIRST-RUN SETUP ----------------
  if (!authToken) {
    const needsSetup = Boolean(status?.needsSetup);

    return (
      <main className="mx-auto flex min-h-[calc(100vh-140px)] max-w-[1280px] items-center justify-center px-5 py-14 sm:px-8">
        <div className="w-full max-w-[440px] rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9 dark:border-slate-400/18 dark:bg-[#0d1225] dark:shadow-none">
          <div className="flex items-center gap-2.5 text-cyan-700 dark:text-cyan-300">
            {needsSetup ? (
              <KeyRound className="h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <Shield className="h-5 w-5 shrink-0" aria-hidden="true" />
            )}
            <span className="text-xs font-semibold tracking-wide">
              {needsSetup ? 'One-Time Admin Setup' : 'Restricted Studio Access'}
            </span>
          </div>

          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {needsSetup ? 'Claim ZenthioniX Admin' : 'Admin Login'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {needsSetup
              ? 'Choose your private admin username and password once to lock this console. Public sign-up is disabled automatically once claimed.'
              : 'Sign in with your administrator username and password to upload, update, or remove Android APK releases. Public registration is disabled.'}
          </p>

          {authError && (
            <div
              role="alert"
              className="mt-5 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2.5 text-xs leading-relaxed text-orange-800 dark:border-orange-400/38 dark:bg-orange-500/10 dark:text-orange-200"
            >
              {authError}
            </div>
          )}

          <form
            onSubmit={needsSetup ? handleFirstRunSetup : handlePasswordLogin}
            noValidate
            className="mt-6 space-y-4"
          >
            <div>
              <label
                htmlFor="admin-username"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Username
              </label>
              <input
                id="admin-username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={32}
                required
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder={needsSetup ? 'e.g. zenthionix' : 'Enter admin username'}
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {needsSetup ? 'Create Password (min. 8 characters)' : 'Password'}
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••••••"
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
              />
            </div>

            {needsSetup && (
              <div>
                <label
                  htmlFor="admin-password-confirm"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Confirm Password
                </label>
                <input
                  id="admin-password-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cyan-700 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
            >
              {authSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {authSubmitting
                  ? needsSetup
                    ? 'Securing account…'
                    : 'Signing in…'
                  : needsSetup
                    ? 'Set Admin Password & Enter'
                    : 'Sign In to Admin Panel'}
              </span>
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            Session tokens stay strictly in memory and clear when you close the tab.
          </p>
        </div>
      </main>
    );
  }

  // ---------------- AUTHENTICATED ADMIN DASHBOARD ----------------
  const publishedCount = apps.filter((a) => a.published).length;
  const draftCount = apps.length - publishedCount;
  const totalDownloads = apps.reduce((sum, a) => sum + (a.downloads || 0), 0);
  const totalBytes = apps.reduce((sum, a) => sum + (a.fileSizeBytes || 0), 0);

  return (
    <main className="mx-auto max-w-[1280px] px-5 py-10 sm:px-8 sm:py-12">
      {/* Top Admin Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between dark:border-slate-400/12">
        <div>
          <p className="text-xs font-semibold text-cyan-700 dark:font-medium dark:text-cyan-300">
            {siteContent.brand.name} Control Console · @{adminUsername}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Studio &amp; Site Management
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex max-w-full flex-wrap items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-400/14 dark:bg-[#0d1225]">
            <button
              type="button"
              onClick={() => setActiveTab('manage')}
              className={`min-h-[36px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'manage'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Apps ({apps.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'upload'
                  ? 'bg-cyan-600 text-white dark:bg-cyan-400 dark:text-[#070913]'
                  : 'text-cyan-700 hover:bg-cyan-500/10 dark:text-cyan-300 dark:hover:bg-cyan-400/10'
              }`}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload APK</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('services')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'services'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Shield className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
              <span>Services ({services.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('content')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'content'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300"
                aria-hidden="true"
              />
              <span>Site Content</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('inbox')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'inbox'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Inbox className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
              <span>
                Inbox
                {inquiries.filter((i) => i.status === 'new').length > 0
                  ? ` (${inquiries.filter((i) => i.status === 'new').length})`
                  : inquiries.length > 0
                    ? ` (${inquiries.length})`
                    : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('contact')}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'contact'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a2240] dark:text-white dark:shadow-none'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Contact</span>
            </button>
          </div>

          {onEdit3DStage && (
            <button
              type="button"
              onClick={onEdit3DStage}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-cyan-600/35 bg-cyan-50 px-3.5 py-2 text-xs font-medium text-cyan-800 transition-colors hover:bg-cyan-100 whitespace-nowrap cursor-pointer dark:border-cyan-400/35 dark:bg-cyan-400/12 dark:text-cyan-200 dark:hover:bg-cyan-400/22"
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit 3D</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-orange-400 hover:text-orange-700 whitespace-nowrap cursor-pointer dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-200 dark:hover:border-orange-400/45 dark:hover:text-orange-200"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {/* 4-Column Tabular KPI Row */}
      <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-400/12 dark:bg-[#0d1225] dark:shadow-none">
          <dt className="text-xs text-slate-500 dark:text-slate-400">Published Apps</dt>
          <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {publishedCount}
          </dd>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('inbox')}
          className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-xs transition-colors hover:border-cyan-500/50 sm:p-5 cursor-pointer dark:border-slate-400/12 dark:bg-[#0d1225] dark:shadow-none dark:hover:border-cyan-400/40"
        >
          <dt className="text-xs text-slate-500 dark:text-slate-400">
            New Inbox Requests {draftCount > 0 ? `· ${draftCount} draft` : ''}
          </dt>
          <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-orange-600 dark:text-orange-300">
            {inquiries.filter((i) => i.status === 'new').length}
          </dd>
        </button>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-400/12 dark:bg-[#0d1225] dark:shadow-none">
          <dt className="text-xs text-slate-500 dark:text-slate-400">Total APK Downloads</dt>
          <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-cyan-700 dark:text-cyan-300">
            {formatDownloads(totalDownloads)}
          </dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-400/12 dark:bg-[#0d1225] dark:shadow-none">
          <dt className="text-xs text-slate-500 dark:text-slate-400">Catalog Volume</dt>
          <dd className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {formatFileSize(totalBytes)}
          </dd>
        </div>
      </dl>

      {/* Compact Launch Readiness Strip (only when sample stubs remain or env password unset) */}
      {(() => {
        const sampleCount = apps.filter((a) => a.isSampleBuild).length;
        const missingShots = apps.filter((a) => (a.screenshots?.length ?? 0) === 0).length;
        const envPasswordReady = Boolean(status?.envManaged);
        if (sampleCount === 0 && envPasswordReady && missingShots === 0) return null;
        return (
          <div className="mt-5 rounded-xl border border-cyan-500/28 bg-cyan-50/60 px-4 py-3.5 text-xs text-slate-700 sm:px-5 dark:border-cyan-400/22 dark:bg-cyan-400/6 dark:text-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Pre-Launch Checklist
              </p>
              <span className="font-mono text-[11px] text-cyan-700 dark:text-cyan-300">
                Admin only
              </span>
            </div>
            <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              <li className="flex items-center gap-2">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    sampleCount === 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {sampleCount === 0
                    ? 'All APKs are custom signed builds'
                    : `Replace ${sampleCount} sample APK${sampleCount === 1 ? '' : 's'} with real builds`}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    missingShots === 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {missingShots === 0
                    ? 'Every app has screenshots'
                    : `Add screenshots (${missingShots} app${missingShots === 1 ? '' : 's'} pending)`}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    envPasswordReady
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {envPasswordReady
                    ? 'ADMIN_PASSWORD managed in Secrets'
                    : 'Set ADMIN_PASSWORD in Settings → Secrets'}
                </span>
              </li>
            </ul>
          </div>
        );
      })()}

      {appsError && (
        <div
          role="alert"
          className="mt-6 rounded-lg border border-orange-300 bg-orange-50 px-4 py-3 text-sm text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
        >
          {appsError}
        </div>
      )}

      {/* Upload New App Tab */}
      {activeTab === 'upload' ? (
        <section
          aria-label="Upload new Android app"
          className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
        >
          <div className="mb-6">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
              Upload New App / APK
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Uploaded packages are served directly with{' '}
              <span className="font-mono text-xs text-slate-800 dark:text-slate-300">
                application/vnd.android.package-archive
              </span>{' '}
              and automatically indexed for semantic search.
            </p>
          </div>
          <AdminAppForm
            mode="create"
            authToken={authToken}
            onSuccess={handleFormSuccess}
            onCancel={() => setActiveTab('manage')}
          />
        </section>
      ) : activeTab === 'services' ? (
        <AdminServicesTab
          authToken={authToken}
          services={services}
          onServicesChanged={onServicesChanged}
          onNotify={onNotify}
        />
      ) : activeTab === 'content' ? (
        <AdminSiteContentTab
          authToken={authToken}
          content={siteContent}
          onContentSaved={onSiteContentSaved}
          onOpenServicesTab={() => setActiveTab('services')}
          onNotify={onNotify}
        />
      ) : activeTab === 'inbox' ? (
        <AdminInboxTab
          authToken={authToken}
          inquiries={inquiries}
          loading={inquiriesLoading}
          error={inquiriesError}
          onRefresh={() => loadAdminInquiries(authToken)}
          onUpdated={(updated) =>
            setInquiries((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
          }
          onDeleted={(id) => setInquiries((prev) => prev.filter((item) => item.id !== id))}
          onNotify={onNotify}
        />
      ) : activeTab === 'contact' ? (
        /* Contact & Social Links Settings Tab */
        <section
          aria-label="Footer contact and social links"
          className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none"
        >
          <div className="mb-6">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
              Footer Contact &amp; Social Links
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Add your official ZenthioniX Facebook page, WhatsApp number, and email shown with
              icons at the bottom of the store.
            </p>
          </div>

          <form onSubmit={handleSaveContact} className="max-w-xl space-y-5">
            {contactError && (
              <p
                role="alert"
                className="rounded-lg border border-orange-300 bg-orange-50 px-4 py-3 text-xs text-orange-800 dark:border-orange-400/35 dark:bg-orange-500/10 dark:text-orange-200"
              >
                {contactError}
              </p>
            )}

            <div>
              <label
                htmlFor="contact-facebook"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Facebook Page URL
              </label>
              <input
                id="contact-facebook"
                type="url"
                maxLength={240}
                value={fbUrlInput}
                onChange={(e) => setFbUrlInput(e.target.value)}
                placeholder="https://www.facebook.com/ZenthioniX"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
              />
            </div>

            <div>
              <label
                htmlFor="contact-whatsapp"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                WhatsApp Number (include country code)
              </label>
              <input
                id="contact-whatsapp"
                type="tel"
                maxLength={32}
                value={waNumberInput}
                onChange={(e) => setWaNumberInput(e.target.value)}
                placeholder="+880 17XX-XXXXXX"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Visitors clicking the WhatsApp icon open a direct chat via wa.me.
              </p>
            </div>

            <div>
              <label
                htmlFor="contact-email"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Contact Email
              </label>
              <input
                id="contact-email"
                type="email"
                maxLength={160}
                value={supportEmailInput}
                onChange={(e) => setSupportEmailInput(e.target.value)}
                placeholder="zenthionixhelp@gmail.com"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none dark:border-slate-400/18 dark:bg-[#090d1c] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400/60 dark:focus:bg-[#090d1c]"
              />
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={savingContact}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-cyan-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-cyan-700 disabled:opacity-60 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
              >
                {savingContact ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{savingContact ? 'Saving…' : 'Save Contact Links'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('manage')}
                className="min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-950 cursor-pointer dark:border-slate-400/18 dark:bg-transparent dark:text-slate-300 dark:hover:text-white"
              >
                Back to apps
              </button>
            </div>
          </form>
        </section>
      ) : (
        /* Manage Existing Apps Table */
        <section aria-label="Manage uploaded apps" className="mt-8">
          {appsLoading ? (
            <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-sm text-slate-600 shadow-xs dark:border-slate-400/12 dark:bg-[#0d1225] dark:text-slate-400 dark:shadow-none">
              <Loader2
                className="mr-2.5 h-4 w-4 animate-spin text-cyan-600 dark:text-cyan-300"
                aria-hidden="true"
              />
              Loading studio catalog…
            </div>
          ) : apps.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white py-16 text-center shadow-xs dark:border-slate-400/12 dark:bg-[#0d1225] dark:shadow-none">
              <p className="text-sm text-slate-600 dark:text-slate-300">No apps uploaded yet.</p>
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-700 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Upload your first APK</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-400/12 dark:bg-transparent dark:text-slate-400">
                    <th className="px-5 py-3.5">Application</th>
                    <th className="px-4 py-3.5">Version</th>
                    <th className="px-4 py-3.5">Size</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Released</th>
                    <th className="px-4 py-3.5 text-right">Downloads</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-slate-400/10">
                  {apps.map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/25"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3.5">
                          <AppIcon
                            name={item.name}
                            iconUrl={item.iconUrl}
                            accentColor={item.accentColor}
                            cropScale={item.iconCropScale}
                            sizeClass="h-11 w-11"
                            radiusClass="rounded-[11px]"
                            textSizeClass="text-sm"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.name}
                            </p>
                            <p className="truncate font-mono text-[11px] text-slate-500">
                              {item.packageId}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 font-mono text-xs tabular-nums text-cyan-700 dark:text-cyan-300">
                        {item.version}
                      </td>
                      <td className="px-4 py-4 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {item.fileSizeLabel}
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600 dark:text-slate-300">
                        {item.category}
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-500 whitespace-nowrap dark:text-slate-400">
                        {formatReleaseDate(item.releaseDate)}
                      </td>
                      <td className="px-4 py-4 text-right font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
                        {formatDownloads(item.downloads)}
                      </td>
                      <td className="px-4 py-4 text-xs whitespace-nowrap">
                        <span
                          className={
                            item.published
                              ? 'font-medium text-cyan-700 dark:font-normal dark:text-cyan-300'
                              : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {item.published ? 'Published' : 'Draft'}
                        </span>
                        <span className="text-slate-400 dark:text-slate-600"> · </span>
                        <span className="text-slate-500">
                          {item.hasCustomApk ? 'APK' : 'Sample'}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <a
                            href={getApkDownloadUrl(item.id)}
                            download={item.downloadFileName}
                            aria-label={`Download ${item.name} APK`}
                            title="Test direct APK download"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-cyan-500/50 hover:text-cyan-700 dark:border-slate-400/16 dark:bg-[#131932] dark:text-slate-300 dark:hover:border-cyan-400/40 dark:hover:text-cyan-200"
                          >
                            <Download className="h-4 w-4" aria-hidden="true" />
                          </a>
                          <button
                            type="button"
                            onClick={() => setEditingApp(item)}
                            aria-label={`Edit ${item.name}`}
                            title="Edit details or replace APK"
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 transition-colors hover:border-cyan-500/50 hover:text-slate-950 cursor-pointer dark:border-slate-400/16 dark:bg-[#131932] dark:text-slate-200 dark:hover:border-cyan-400/40 dark:hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteApp(item)}
                            aria-label={`Delete ${item.name}`}
                            title="Delete app release"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 transition-colors hover:border-orange-400 hover:text-orange-700 cursor-pointer dark:border-slate-400/16 dark:bg-[#131932] dark:text-slate-400 dark:hover:border-orange-400/50 dark:hover:text-orange-300"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Edit / Replace APK Modal */}
      {editingApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 md:backdrop-blur-[2px] sm:p-6 dark:bg-[#04060d]/82"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-app-title"
          onClick={() => setEditingApp(null)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-[740px] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-8 dark:border-slate-400/20 dark:bg-[#0d1225]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setEditingApp(null)}
              aria-label="Close edit dialog"
              className="absolute right-5 top-5 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer dark:border-slate-400/18 dark:bg-[#131932] dark:text-slate-300 dark:hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <h2
              id="edit-app-title"
              className="mb-1 pr-12 font-display text-2xl font-bold text-slate-900 dark:text-slate-50"
            >
              Edit {editingApp.name}
            </h2>
            <p className="mb-6 text-xs text-slate-600 dark:text-slate-400">
              Update metadata, bump the version string, or attach a new .apk binary to replace the
              existing release.
            </p>
            <AdminAppForm
              mode="edit"
              initialApp={editingApp}
              authToken={authToken}
              onSuccess={handleFormSuccess}
              onCancel={() => setEditingApp(null)}
            />
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (never uses window.confirm) */}
      {confirmDeleteApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 md:backdrop-blur-[2px] dark:bg-[#04060d]/82"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-app-title"
          onClick={() => !deleting && setConfirmDeleteApp(null)}
        >
          <div
            className="w-full max-w-[420px] rounded-2xl border border-orange-300 bg-white p-6 shadow-2xl dark:border-orange-400/28 dark:bg-[#0d1225]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="delete-app-title"
              className="font-display text-xl font-bold text-slate-900 dark:text-slate-50"
            >
              Delete {confirmDeleteApp.name}?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              This permanently removes{' '}
              <span className="font-semibold text-slate-900 dark:font-normal dark:text-slate-200">
                {confirmDeleteApp.name}
              </span>{' '}
              ({confirmDeleteApp.version}) and its uploaded APK binary from the ZenthioniX store.
              This action cannot be undone.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteApp(null)}
                disabled={deleting}
                className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-200 bg-slate-50 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950 cursor-pointer dark:border-slate-400/20 dark:bg-[#131932] dark:text-slate-200 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer dark:bg-orange-500 dark:text-[#070913] dark:hover:bg-orange-400"
              >
                {deleting ? 'Deleting…' : `Delete ${confirmDeleteApp.name}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
