import type { SiteContentSettings } from '../types';

export const DEFAULT_AVATAR_URL = '/assets/founder-avatar.jpg';

export const DEFAULT_SITE_CONTENT: SiteContentSettings = {
  brand: {
    name: 'ZenthioniX',
    tagline: 'Official Apps & Projects by ZenthioniX',
    footerCopyright: '© 2026 ZenthioniX Studio',
    pageTitleSuffix: 'Official Android Apps & APK Store',
  },
  visibility: {
    showShowcase: true,
    showStatsStrip: true,
    showServices: true,
    showFaq: true,
    showAbout: true,
  },
  hero: {
    eyebrow: 'Official Apps & Projects by ZenthioniX',
    headline: 'Android apps, ready to install.',
    subtitle:
      'Direct signed APK releases crafted by ZenthioniX Studio. Browse official builds, match apps with semantic search, and download in a single tap.',
    releaseNotesLabel: 'Release notes',
    installGuideLabel: 'How to install',
  },
  catalog: {
    heading: 'Published Android Apps',
    subtitle:
      'One-click direct APK downloads hosted by ZenthioniX — zero external redirects or third-party wrappers.',
    installBannerTitle: 'How to install an APK',
    installBannerSubtitle: 'Official signed builds directly from ZenthioniX',
  },
  servicesSection: {
    eyebrow: 'Authorized Security & Incident Defense',
    heading: 'Cybersecurity Services',
    subtitle:
      'Need an audit, Android APK hardening, or recovery help? Submit a request below — your message goes straight to our private inbox and we will contact you as soon as possible.',
    ctaLabel: 'Request a Service',
    authNoticeTitle: 'Authorized engagements only.',
    authNoticeBody:
      'Every audit, hardening task, and recovery request stays strictly confidential inside ZenthioniX.',
    customInquiryLabel: 'Custom inquiry →',
  },
  faq: {
    eyebrow: 'Trust & Help',
    heading: 'Frequently Asked Questions',
    subtitle:
      'Quick answers about official APK installation, checksum verification, reviews, and private cybersecurity engagements.',
    items: [
      {
        id: 'safe-apk',
        question: 'Are ZenthioniX APK downloads safe and official?',
        answer:
          'Yes. Every package is hosted and served directly by ZenthioniX Studio with zero third-party mirrors, redirect ads, or modified wrappers. Each app page also lists its package ID, exact file size, and SHA-256 checksum.',
      },
      {
        id: 'verify-sha256',
        question: 'How can I verify an APK before installing it?',
        answer:
          'Open any app detail popup, copy the SHA-256 package checksum, and compare it against your downloaded .apk file using any checksum utility (or sha256sum on desktop/Termux). If both strings match, the file is completely untouched.',
      },
      {
        id: 'unknown-sources',
        question: 'Why does Android ask to allow "Unknown apps"?',
        answer:
          'Android displays this standard security prompt for any app installed outside the Play Store. You only need to grant permission once to your browser or file manager, install the APK, and you can toggle the permission back off afterward.',
      },
      {
        id: 'cyber-services',
        question: 'How do Cybersecurity Service requests work?',
        answer:
          'Submit a request from the Services section with your preferred contact method (WhatsApp, Email, or Facebook). Your request goes strictly to our private ZenthioniX inbox — we only work on systems you own or have written authorization to test, and we respond as soon as possible.',
      },
      {
        id: 'reviews-moderation',
        question: 'Do my app reviews appear publicly right away?',
        answer:
          'Submitted comments and star ratings go directly to the ZenthioniX admin inbox first to prevent spam. Once approved by the admin, your name, rating, and comment appear on the app page — your email address is never shown publicly.',
      },
      {
        id: 'updates',
        question: 'How do I update an installed ZenthioniX app?',
        answer:
          'Visit the store whenever a new version is published, download the latest APK for that app, and open it on your Android device. Android upgrades the app cleanly in place while keeping your local data intact.',
      },
    ],
  },
  about: {
    heading: 'About Me',
    name: 'Horram Jawad Tihan',
    avatarUrl: DEFAULT_AVATAR_URL,
    bioLines: ['Student', 'Owner of ZenthioniX', 'Developer of FaizoWorld'],
  },
  installGuide: {
    badge: 'Official ZenthioniX Builds',
    title: 'How to install an APK on Android',
    intro:
      'All packages listed here are compiled and published directly by ZenthioniX. You can verify every release using the SHA-256 checksum inside its details panel.',
    steps: [
      {
        id: 'step-download',
        title: 'Download the official APK directly',
        body: 'Tap Download APK on any app card. Your mobile browser downloads the signed .apk package straight from ZenthioniX with no external redirects or installer wrappers.',
      },
      {
        id: 'step-unknown-apps',
        title: 'Allow “Install unknown apps” if prompted',
        body: 'Android blocks sideloaded apps by default for safety. When prompted, tap Settings and toggle on “Allow from this source” for your browser (Chrome, Firefox, or Samsung Internet), then press Back.',
      },
      {
        id: 'step-install',
        title: 'Tap Install to complete setup',
        body: 'Open the downloaded file from your notification shade or the Files → Downloads folder, review permissions, and tap Install. You can disable “Allow from this source” again afterward.',
      },
      {
        id: 'step-update',
        title: 'Updating to newer versions',
        body: 'Every ZenthioniX release is signed with our consistent studio key. Download a newer version and tap Update to upgrade cleanly while keeping your saved app data intact.',
      },
    ],
  },
  legal: {
    effectiveLabel: 'ZenthioniX Studio · Effective 2026',
    privacySections: [
      {
        id: 'priv-minimal',
        title: '1. Minimal Data Collection',
        body: 'Browsing ZenthioniX and downloading official Android APKs requires no account and uses no third-party ad trackers. Only aggregate download counters and your optional Light/Dark theme preference (stored locally in your browser) are kept.',
      },
      {
        id: 'priv-reviews',
        title: '2. App Comments & Reviews',
        body: 'When you submit a comment or star rating on an app, your message is delivered to the private ZenthioniX admin inbox. If approved for public display, only your display name (or “Anonymous User”), optional star rating, and comment text are shown — optional email addresses are kept strictly private for direct replies.',
      },
      {
        id: 'priv-inquiries',
        title: '3. Cybersecurity Service Inquiries',
        body: 'All information shared through the Cybersecurity Services request form (name, contact handle, target URL/app, and issue description) is strictly confidential, never published publicly, and used solely to respond to and scope your authorized request.',
      },
      {
        id: 'priv-removal',
        title: '4. Data Removal Requests',
        body: 'To request deletion of a past review or inquiry, email our support address with your reference ID.',
      },
    ],
      securitySections: [
      {
        id: 'sec-apk',
        title: '1. Official Direct APK Distribution',
        body: 'Only download ZenthioniX APKs directly from this official domain. Every release includes an automatically computed SHA-256 package checksum so you can confirm file integrity before installation.',
      },
      {
        id: 'sec-authorized',
        title: '2. Authorized Security Testing Only',
        body: 'ZenthioniX provides strictly defensive and authorized security services (audits, APK hardening, malware removal, account/server recovery). We never accept requests targeting third-party systems without verifiable ownership or written authorization.',
      },
      {
        id: 'sec-disclosure',
        title: '3. Responsible Vulnerability Reporting',
        body: 'If you discover a security bug in any ZenthioniX app or on this website, please report it responsibly via our support email with clear reproduction steps before disclosing publicly.',
      },
      {
        id: 'sec-usage',
        title: '4. Software Usage',
        body: 'Apps are provided by ZenthioniX Studio for lawful personal or business use. Redistributing repackaged or tampered copies of ZenthioniX APKs is prohibited.',
      },
    ],
  },
  announcement: {
    enabled: false,
    text: 'New builds and verified gear drop weekly — verify every APK SHA-256 checksum inside App Details or Security Tools.',
    ctaLabel: 'Open Tools',
    ctaHref: '#security-tools',
    accentColor: 'cyan',
  },
};

export function cloneDefaultSiteContent(): SiteContentSettings {
  return structuredClone(DEFAULT_SITE_CONTENT);
}
