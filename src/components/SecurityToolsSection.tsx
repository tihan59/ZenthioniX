import { type ChangeEvent, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileCheck2,
  GlobeLock,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { AppRelease, SiteLanguage } from '../types';
import { getUiText } from '../utils/i18n';
import {
  analyzePasswordStrength,
  inspectUrlSafety,
  matchSha256AgainstCatalog,
  normalizeSha256Hex,
} from '../utils/securityToolsHelpers';

interface SecurityToolsSectionProps {
  apps: readonly AppRelease[];
  language: SiteLanguage;
  onOpenAppDetails?: (app: AppRelease) => void;
}

type ToolTab = 'apk' | 'password' | 'url';

async function computeFileSha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function SecurityToolsSection({
  apps,
  language,
  onOpenAppDetails,
}: SecurityToolsSectionProps) {
  const [activeTab, setActiveTab] = useState<ToolTab>('apk');
  const t = getUiText(language).tools;

  // APK SHA-256 Verifier state
  const [shaInput, setShaInput] = useState('');
  const [hashingFile, setHashingFile] = useState(false);
  const [hashedFileName, setHashedFileName] = useState<string | null>(null);
  const [hashError, setHashError] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  // Password Strength Checker state
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // URL Safety Inspector state
  const [urlInput, setUrlInput] = useState('');

  const cleanSha = useMemo(() => normalizeSha256Hex(shaInput), [shaInput]);
  const shaMatch = useMemo(
    () => (cleanSha.length >= 16 ? matchSha256AgainstCatalog(cleanSha, apps) : null),
    [cleanSha, apps],
  );

  const passwordResult = useMemo(
    () => analyzePasswordStrength(passwordInput),
    [passwordInput],
  );

  const urlReport = useMemo(() => inspectUrlSafety(urlInput), [urlInput]);

  const sampleApps = useMemo(
    () => apps.filter((a) => a.published && a.sha256).slice(0, 2),
    [apps],
  );

  const handlePickApkFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setHashError(null);
    setHashedFileName(file.name);
    if (file.size > 400 * 1024 * 1024) {
      setHashError('File exceeds 400 MB browser hashing limit.');
      return;
    }

    setHashingFile(true);
    try {
      const hex = await computeFileSha256Hex(file);
      setShaInput(hex);
    } catch {
      setHashError('Unable to compute SHA-256 in this browser.');
    } finally {
      setHashingFile(false);
    }
  };

  const handleCopyComputedSha = async () => {
    if (!cleanSha) return;
    try {
      await navigator.clipboard?.writeText(cleanSha);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const passwordTierTone =
    passwordResult.tier === 'excellent'
      ? 'text-emerald-700 dark:text-emerald-300'
      : passwordResult.tier === 'strong'
        ? 'text-cyan-700 dark:text-cyan-300'
        : passwordResult.tier === 'fair'
          ? 'text-amber-700 dark:text-amber-300'
          : 'text-orange-700 dark:text-orange-300';

  return (
    <section
      id="security-tools"
      data-testid="security-tools-section"
      aria-labelledby="security-tools-heading"
      className="mx-auto max-w-[1280px] border-t border-slate-200 px-5 py-14 sm:px-8 sm:py-16 dark:border-slate-400/10"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
            {t.eyebrow}
          </p>
          <h2
            id="security-tools-heading"
            className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50"
          >
            {t.heading}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {t.subtitle}
          </p>
        </div>

        <div
          role="tablist"
          aria-label={t.heading}
          className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-400/14 dark:bg-[#0d1225]"
        >
          <button
            type="button"
            role="tab"
            id="tab-tool-apk"
            aria-selected={activeTab === 'apk'}
            aria-controls="panel-tool-apk"
            data-testid="tool-tab-apk"
            onClick={() => setActiveTab('apk')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'apk'
                ? 'bg-white text-cyan-700 shadow-xs dark:bg-[#171f3b] dark:text-cyan-300 dark:shadow-none'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.tabApk}</span>
          </button>
          <button
            type="button"
            role="tab"
            id="tab-tool-password"
            aria-selected={activeTab === 'password'}
            aria-controls="panel-tool-password"
            data-testid="tool-tab-password"
            onClick={() => setActiveTab('password')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'password'
                ? 'bg-white text-cyan-700 shadow-xs dark:bg-[#171f3b] dark:text-cyan-300 dark:shadow-none'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.tabPassword}</span>
          </button>
          <button
            type="button"
            role="tab"
            id="tab-tool-url"
            aria-selected={activeTab === 'url'}
            aria-controls="panel-tool-url"
            data-testid="tool-tab-url"
            onClick={() => setActiveTab('url')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'url'
                ? 'bg-white text-cyan-700 shadow-xs dark:bg-[#171f3b] dark:text-cyan-300 dark:shadow-none'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            <GlobeLock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.tabUrl}</span>
          </button>
        </div>
      </div>

      {/* Tool Panel Card */}
      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7 dark:border-slate-400/14 dark:bg-[#0d1225] dark:shadow-none">
        {activeTab === 'apk' && (
          <div
            role="tabpanel"
            id="panel-tool-apk"
            aria-labelledby="tab-tool-apk"
            data-testid="tool-panel-apk"
            className="grid grid-cols-1 gap-6 lg:grid-cols-12"
          >
            <div className="space-y-4 lg:col-span-7">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {language === 'bn'
                    ? 'APK ফাইলের SHA-256 আসল কি না যাচাই করুন'
                    : 'Verify APK File Integrity Locally'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {language === 'bn'
                    ? 'আপনার ডিভাইসে ডাউনলোড করা APK ফাইল নির্বাচন করুন বা SHA-256 হ্যাশ পেস্ট করুন — ফাইল কখনোই সার্ভারে আপলোড হয় না।'
                    : 'Select a downloaded APK on your device or paste a SHA-256 checksum. Files are hashed locally via WebCrypto and never uploaded.'}
                </p>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition-colors hover:border-cyan-500/60 hover:bg-cyan-50/40 dark:border-slate-400/24 dark:bg-[#090d1c] dark:hover:border-cyan-400/45 dark:hover:bg-cyan-400/5">
                <Upload className="h-5 w-5 text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {hashingFile
                    ? 'Computing SHA-256 checksum…'
                    : hashedFileName
                      ? `Hashed: ${hashedFileName}`
                      : language === 'bn'
                        ? 'APK বা যেকোনো ফাইল বেছে নিন'
                        : 'Select .apk file to compute SHA-256'}
                </span>
                <input
                  type="file"
                  accept=".apk,application/vnd.android.package-archive,*/*"
                  onChange={(e) => void handlePickApkFile(e)}
                  className="hidden"
                />
              </label>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="tool-sha-input"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    SHA-256 Checksum (64-hex)
                  </label>
                  {cleanSha && (
                    <button
                      type="button"
                      onClick={() => void handleCopyComputedSha()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-700 hover:underline cursor-pointer dark:text-cyan-300"
                    >
                      {copiedHash ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedHash ? 'Copied' : 'Copy digest'}</span>
                    </button>
                  )}
                </div>
                <input
                  id="tool-sha-input"
                  data-testid="tool-sha-input"
                  type="text"
                  value={shaInput}
                  onChange={(e) => {
                    setHashedFileName(null);
                    setShaInput(e.target.value);
                  }}
                  placeholder="Paste SHA-256 hex digest to match against catalog releases…"
                  className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                />
              </div>

              {sampleApps.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Test with release checksum:</span>
                  {sampleApps.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => {
                        setHashedFileName(null);
                        setShaInput(sample.sha256);
                      }}
                      className="font-medium text-cyan-700 underline underline-offset-4 hover:text-cyan-800 cursor-pointer dark:text-cyan-300 dark:hover:text-cyan-200"
                    >
                      {sample.name} ({sample.version})
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 lg:col-span-5 dark:border-slate-400/14 dark:bg-[#090d1c]">
              {hashError ? (
                <div className="flex items-start gap-2.5 text-xs text-orange-700 dark:text-orange-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p>{hashError}</p>
                </div>
              ) : shaMatch ? (
                <div data-testid="tool-sha-match" className="space-y-3">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="font-display text-sm font-bold">
                      Verified Official Release
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Matches <strong className="text-slate-900 dark:text-white">{shaMatch.app.name}</strong>{' '}
                    ({shaMatch.versionLabel})
                    {shaMatch.isArchivedVersion ? ' [Archived build]' : ' [Latest build]'}.
                  </p>
                  <p className="break-all rounded-lg border border-emerald-500/20 bg-white px-3 py-2 font-mono text-[11px] text-slate-700 dark:bg-[#0d1225] dark:text-slate-300">
                    {cleanSha}
                  </p>
                  {onOpenAppDetails && (
                    <button
                      type="button"
                      onClick={() => onOpenAppDetails(shaMatch.app)}
                      className="inline-flex min-h-[36px] items-center rounded-lg bg-cyan-600 px-3.5 text-xs font-semibold text-white hover:bg-cyan-700 cursor-pointer dark:bg-cyan-400 dark:text-[#070913] dark:hover:bg-cyan-300"
                    >
                      Open {shaMatch.app.name} Details
                    </button>
                  )}
                </div>
              ) : cleanSha.length >= 16 ? (
                <div data-testid="tool-sha-mismatch" className="space-y-2.5">
                  <div className="flex items-center gap-2 text-orange-700 dark:text-orange-300">
                    <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="font-display text-sm font-bold">
                      No Catalog Match Found
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    This digest does not match any published ZenthioniX release or archived build.
                    Avoid installing unverified mirror APKs.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 text-xs text-slate-500 dark:text-slate-400">
                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                    How verification works
                  </p>
                  <p className="leading-relaxed">
                    Every release in our store publishes a cryptographic SHA-256 fingerprint. Checking
                    your downloaded file confirms zero tampering occurred in transit.
                  </p>
                </div>
              )}

              <p className="mt-4 border-t border-slate-200 pt-3 font-mono text-[11px] text-slate-500 dark:border-slate-400/12 dark:text-slate-400">
                100% client-side WebCrypto verification
              </p>
            </div>
          </div>
        )}

        {activeTab === 'password' && (
          <div
            role="tabpanel"
            id="panel-tool-password"
            aria-labelledby="tab-tool-password"
            data-testid="tool-panel-password"
            className="grid grid-cols-1 gap-6 lg:grid-cols-12"
          >
            <div className="space-y-4 lg:col-span-6">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {language === 'bn'
                    ? 'পাসওয়ার্ড শক্তি ও এনট্রপি পরীক্ষক'
                    : 'Password Strength & Entropy Analyzer'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {language === 'bn'
                    ? 'আপনার পাসওয়ার্ড ব্রাউজারেই পরীক্ষা করুন — কোনো ডেটা সার্ভারে পাঠানো হয় না।'
                    : 'Evaluated deterministically in memory — nothing is transmitted or stored.'}
                </p>
              </div>

              <div className="relative">
                <label htmlFor="tool-password-input" className="sr-only">
                  Enter password to test strength
                </label>
                <input
                  id="tool-password-input"
                  data-testid="tool-password-input"
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Type or paste a test passphrase…"
                  autoComplete="off"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-slate-50 pl-3.5 pr-11 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password text' : 'Show password text'}
                  className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:text-slate-900 cursor-pointer dark:text-slate-400 dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-400/14 dark:bg-[#090d1c]">
                <div className="flex items-center justify-between text-xs">
                  <span className={`font-semibold uppercase tracking-wide ${passwordTierTone}`}>
                    {passwordResult.tier === 'empty' ? 'Waiting for input' : passwordResult.tier}
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {passwordResult.entropyBits} bits · {passwordResult.crackEstimate}
                  </span>
                </div>
                <progress
                  className="zx-rating-bar w-full"
                  value={Math.min(100, passwordResult.score * 25)}
                  max={100}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-400/14 dark:bg-[#090d1c]">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Criteria Checklist
                </p>
                <ul className="mt-2.5 space-y-1.5 text-xs">
                  {[
                    { ok: passwordResult.checks.minLength12, label: '12+ characters' },
                    { ok: passwordResult.checks.hasLower, label: 'Lowercase letters' },
                    { ok: passwordResult.checks.hasUpper, label: 'Uppercase letters' },
                    { ok: passwordResult.checks.hasDigit, label: 'Numbers included' },
                    { ok: passwordResult.checks.hasSymbol, label: 'Symbols (!@#$…)' },
                    { ok: passwordResult.checks.noCommonPattern, label: 'No common patterns' },
                  ].map((item) => (
                    <li
                      key={item.label}
                      className={`flex items-center gap-2 ${
                        item.ok
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-400/14 dark:bg-[#090d1c]">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Recommendations
                </p>
                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {passwordResult.suggestions.map((tip, idx) => (
                    <li key={idx}>• {tip}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'url' && (
          <div
            role="tabpanel"
            id="panel-tool-url"
            aria-labelledby="tab-tool-url"
            data-testid="tool-panel-url"
            className="grid grid-cols-1 gap-6 lg:grid-cols-12"
          >
            <div className="space-y-4 lg:col-span-6">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {language === 'bn'
                    ? 'সন্দেহজনক লিংক / URL সেফটি যাচাই'
                    : 'Suspicious Link & Phishing URL Inspector'}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {language === 'bn'
                    ? 'অজানা লিংক খোলার আগে ডোমেইন, Punycode, IP হোস্ট এবং প্রোটোকল পরীক্ষা করে নিন।'
                    : 'Inspects protocol encryption, Punycode spoofing, embedded @ credentials, and risky TLDs without opening the page.'}
                </p>
              </div>

              <div>
                <label htmlFor="tool-url-input" className="sr-only">
                  Paste URL to inspect
                </label>
                <input
                  id="tool-url-input"
                  data-testid="tool-url-input"
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/login"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-400/20 dark:bg-[#090d1c] dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>Examples:</span>
                <button
                  type="button"
                  onClick={() => setUrlInput('https://zenthionix.onrender.com')}
                  className="font-medium text-cyan-700 underline underline-offset-4 cursor-pointer dark:text-cyan-300"
                >
                  Official URL
                </button>
                <button
                  type="button"
                  onClick={() => setUrlInput('http://bkash-verify.xn--login-check.xyz:8080/auth')}
                  className="font-medium text-orange-700 underline underline-offset-4 cursor-pointer dark:text-orange-300"
                >
                  Phishing Pattern
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 lg:col-span-6 dark:border-slate-400/14 dark:bg-[#090d1c]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-400/12">
                <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                  {urlReport.hostname || 'No host parsed yet'}
                </span>
                <span
                  data-testid="tool-url-risk"
                  className={`font-mono text-xs font-bold uppercase ${
                    urlReport.riskLevel === 'safe'
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : urlReport.riskLevel === 'caution'
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-orange-700 dark:text-orange-300'
                  }`}
                >
                  {urlReport.riskLevel}
                </span>
              </div>

              <ul className="mt-3 space-y-2 text-xs leading-relaxed">
                {urlReport.findings.map((finding, i) => (
                  <li
                    key={i}
                    className={`flex items-start gap-2 ${
                      finding.severity === 'ok'
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : finding.severity === 'warn'
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-orange-700 dark:text-orange-300'
                    }`}
                  >
                    {finding.severity === 'ok' ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{finding.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
