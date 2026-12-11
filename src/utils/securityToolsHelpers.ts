import type { AppRelease } from '../types';

export interface PasswordStrengthResult {
  score: number; // 0..4
  tier: 'empty' | 'weak' | 'fair' | 'strong' | 'excellent';
  entropyBits: number;
  poolSize: number;
  crackEstimate: string;
  checks: {
    minLength12: boolean;
    hasLower: boolean;
    hasUpper: boolean;
    hasDigit: boolean;
    hasSymbol: boolean;
    noCommonPattern: boolean;
  };
  suggestions: string[];
}

const COMMON_WEAK_PATTERNS = [
  '123456',
  'password',
  'qwerty',
  'admin123',
  'letmein',
  'welcome',
  'iloveyou',
  '000000',
  '111111',
  'zenthionix',
];

export function analyzePasswordStrength(password: string): PasswordStrengthResult {
  if (!password) {
    return {
      score: 0,
      tier: 'empty',
      entropyBits: 0,
      poolSize: 0,
      crackEstimate: '—',
      checks: {
        minLength12: false,
        hasLower: false,
        hasUpper: false,
        hasDigit: false,
        hasSymbol: false,
        noCommonPattern: true,
      },
      suggestions: ['Enter a passphrase or password above to evaluate entropy locally.'],
    };
  }

  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSymbol = /[^a-zA-Z0-9]/.test(password);
  const minLength12 = password.length >= 12;

  const lower = password.toLowerCase();
  const hasSequentialRepeat = /(.)\1{3,}/.test(password);
  const hasCommonWord = COMMON_WEAK_PATTERNS.some((p) => lower.includes(p));
  const noCommonPattern = !hasSequentialRepeat && !hasCommonWord;

  let poolSize = 0;
  if (hasLower) poolSize += 26;
  if (hasUpper) poolSize += 26;
  if (hasDigit) poolSize += 10;
  if (hasSymbol) poolSize += 32;
  if (poolSize === 0) poolSize = 1;

  // Penalize repeated characters or common dictionary substrings
  let entropyBits = Math.round(password.length * Math.log2(poolSize));
  if (!noCommonPattern) {
    entropyBits = Math.min(entropyBits, 32);
  }

  let score = 1;
  if (entropyBits >= 72 && minLength12 && noCommonPattern) {
    score = 4;
  } else if (entropyBits >= 56 && password.length >= 10 && noCommonPattern) {
    score = 3;
  } else if (entropyBits >= 38 && password.length >= 8) {
    score = 2;
  }

  const tier: PasswordStrengthResult['tier'] =
    score === 4 ? 'excellent' : score === 3 ? 'strong' : score === 2 ? 'fair' : 'weak';

  let crackEstimate = 'Instant';
  if (entropyBits >= 80) crackEstimate = 'Centuries+ (offline brute-force)';
  else if (entropyBits >= 64) crackEstimate = 'Decades (offline GPU array)';
  else if (entropyBits >= 50) crackEstimate = 'Months to years';
  else if (entropyBits >= 36) crackEstimate = 'Hours to days';

  const suggestions: string[] = [];
  if (!minLength12) suggestions.push('Use at least 12–16 characters (or 4+ random words).');
  if (!hasUpper || !hasLower) suggestions.push('Mix uppercase and lowercase letters.');
  if (!hasDigit) suggestions.push('Include numbers that are not birth years or sequences.');
  if (!hasSymbol) suggestions.push('Add symbols such as ! @ # $ % _ to expand character space.');
  if (!noCommonPattern) suggestions.push('Avoid repeated characters or common words like "password" or "123456".');
  if (suggestions.length === 0) suggestions.push('Strong length and high character entropy.');

  return {
    score,
    tier,
    entropyBits,
    poolSize,
    crackEstimate,
    checks: {
      minLength12,
      hasLower,
      hasUpper,
      hasDigit,
      hasSymbol,
      noCommonPattern,
    },
    suggestions,
  };
}

export interface UrlSafetyReport {
  valid: boolean;
  riskLevel: 'safe' | 'caution' | 'danger' | 'invalid';
  normalizedUrl: string;
  hostname: string;
  protocol: string;
  findings: Array<{ severity: 'ok' | 'warn' | 'danger'; message: string }>;
}

const RISKY_TLDS = new Set([
  'zip',
  'mov',
  'tk',
  'ml',
  'ga',
  'cf',
  'gq',
  'xyz',
  'top',
  'click',
  'work',
]);

export function inspectUrlSafety(rawInput: string): UrlSafetyReport {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      riskLevel: 'invalid',
      normalizedUrl: '',
      hostname: '',
      protocol: '',
      findings: [{ severity: 'warn', message: 'Paste a link above to inspect its structure.' }],
    };
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) {
    return {
      valid: false,
      riskLevel: 'danger',
      normalizedUrl: trimmed,
      hostname: '',
      protocol: lower.split(':')[0] + ':',
      findings: [
        {
          severity: 'danger',
          message: 'Executable script or data URI detected — never open untrusted javascript: or data: links.',
        },
      ],
    };
  }

  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      riskLevel: 'invalid',
      normalizedUrl: '',
      hostname: '',
      protocol: '',
      findings: [{ severity: 'danger', message: 'Malformed URL syntax — could not parse host or protocol.' }],
    };
  }

  const findings: UrlSafetyReport['findings'] = [];
  let riskScore = 0;

  if (parsed.protocol === 'https:') {
    findings.push({ severity: 'ok', message: 'Uses encrypted HTTPS transport.' });
  } else if (parsed.protocol === 'http:') {
    riskScore += 2;
    findings.push({ severity: 'warn', message: 'Unencrypted HTTP link — traffic can be intercepted on public Wi-Fi.' });
  } else {
    riskScore += 3;
    findings.push({ severity: 'danger', message: `Non-standard protocol (${parsed.protocol}) detected.` });
  }

  if (parsed.username || parsed.password) {
    riskScore += 3;
    findings.push({
      severity: 'danger',
      message: 'Embedded "@" userinfo credentials in URL — common phishing technique to hide the true destination host.',
    });
  }

  const host = parsed.hostname.toLowerCase();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    riskScore += 2;
    findings.push({
      severity: 'warn',
      message: 'Raw IP address host instead of a registered domain name — verify ownership carefully.',
    });
  }

  if (host.includes('xn--')) {
    riskScore += 3;
    findings.push({
      severity: 'danger',
      message: 'Punycode (xn--) internationalized domain detected — check carefully for homograph look-alike spoofing.',
    });
  }

  const labels = host.split('.').filter(Boolean);
  if (labels.length >= 5) {
    riskScore += 1;
    findings.push({
      severity: 'warn',
      message: `Deep subdomain nesting (${labels.length} labels) — check the root domain (${labels.slice(-2).join('.')}).`,
    });
  }

  const tld = labels[labels.length - 1] || '';
  if (RISKY_TLDS.has(tld)) {
    riskScore += 1;
    findings.push({
      severity: 'warn',
      message: `Uses .${tld} top-level domain, frequently abused in disposable phishing campaigns.`,
    });
  }

  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    riskScore += 1;
    findings.push({ severity: 'warn', message: `Custom port :${parsed.port} specified.` });
  }

  const fullLower = `${host}${parsed.pathname}`.toLowerCase();
  if (
    /(paypal|bkash|nagad|binance|facebook|google|microsoft|apple|zenthionix)/i.test(fullLower) &&
    !host.endsWith('zenthionix.onrender.com') &&
    !host.endsWith('paypal.com') &&
    !host.endsWith('bkash.com') &&
    !host.endsWith('google.com') &&
    !host.endsWith('facebook.com')
  ) {
    riskScore += 2;
    findings.push({
      severity: 'warn',
      message: 'Contains a popular brand keyword outside its primary official domain — verify carefully before logging in.',
    });
  }

  if (findings.length === 1 && findings[0].severity === 'ok') {
    findings.push({ severity: 'ok', message: 'No obvious structural phishing markers detected in URL syntax.' });
  }

  const riskLevel: UrlSafetyReport['riskLevel'] =
    riskScore >= 3 ? 'danger' : riskScore >= 1 ? 'caution' : 'safe';

  return {
    valid: true,
    riskLevel,
    normalizedUrl: parsed.toString(),
    hostname: host,
    protocol: parsed.protocol,
    findings,
  };
}

export function normalizeSha256Hex(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-f0-9]/g, '');
}

export function matchSha256AgainstCatalog(
  hashHex: string,
  apps: readonly AppRelease[],
): {
  app: AppRelease;
  versionLabel: string;
  isArchivedVersion: boolean;
} | null {
  const clean = normalizeSha256Hex(hashHex);
  if (clean.length < 16) return null;
  for (const app of apps) {
    if (!app.published) continue;
    if (normalizeSha256Hex(app.sha256) === clean) {
      return { app, versionLabel: app.version, isArchivedVersion: false };
    }
    for (const hist of app.versionHistory ?? []) {
      if (hist.published && normalizeSha256Hex(hist.sha256) === clean) {
        return { app, versionLabel: hist.version, isArchivedVersion: true };
      }
    }
  }
  return null;
}
