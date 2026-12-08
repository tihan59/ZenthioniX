import type { CyberService } from '../types';

export const CYBER_SERVICES: CyberService[] = [
  {
    id: 'web-security-audit',
    title: 'Web Security Audit & VAPT',
    scope: 'Web & APIs',
    turnaround: '3–5 days',
    description:
      'Authorized vulnerability assessment covering OWASP Top 10 flaws, authentication checks, API access control, and a clear remediation report.',
    accentColor: 'cyan',
    iconKey: 'shield',
  },
  {
    id: 'android-app-review',
    title: 'Android App Security Review',
    scope: 'APK Hardening',
    turnaround: '2–4 days',
    description:
      'Static and dynamic security inspection for Android APKs including sensitive storage, certificate pinning, API leakage, and obfuscation review.',
    accentColor: 'violet',
    iconKey: 'smartphone',
  },
  {
    id: 'malware-site-recovery',
    title: 'Hacked Site & Malware Recovery',
    scope: 'Incident Response',
    turnaround: '24–48 hrs',
    description:
      'Clean removal of injected scripts, webshells, and backdoors from compromised websites along with vulnerability patching and backup setup.',
    accentColor: 'orange',
    iconKey: 'bug',
  },
  {
    id: 'account-protection',
    title: 'Account Recovery & Hardening',
    scope: 'Identity Safety',
    turnaround: '24 hrs',
    description:
      'Authorized recovery support for compromised business pages or accounts, 2FA/passkey setup, session cleanup, and breach exposure checks.',
    accentColor: 'cyan',
    iconKey: 'lock',
  },
  {
    id: 'server-cloud-hardening',
    title: 'Server & Cloud Hardening',
    scope: 'Infrastructure',
    turnaround: '1–3 days',
    description:
      'Linux VPS and cloud locking including SSH keys, firewall rules, reverse proxy headers, SSL/TLS hygiene, and automated security alerts.',
    accentColor: 'violet',
    iconKey: 'server',
  },
  {
    id: 'security-consultation',
    title: 'Security Consultation',
    scope: 'Advisory',
    turnaround: 'Flexible',
    description:
      'Direct 1-on-1 review of your app architecture, deployment checklist, team security habits, or custom defensive engagement scoping.',
    accentColor: 'orange',
    iconKey: 'radar',
  },
];
