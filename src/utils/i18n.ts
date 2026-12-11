import type { SiteLanguage } from '../types';

export const LANGUAGE_STORAGE_KEY = 'zenthionix-lang-v1';

export function readStoredLanguage(): SiteLanguage {
  try {
    const val = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return val === 'bn' ? 'bn' : 'en';
  } catch {
    return 'en';
  }
}

export function saveStoredLanguage(lang: SiteLanguage): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

export const UI_TRANSLATIONS = {
  en: {
    nav: {
      apps: 'Apps',
      tools: 'Security Tools',
      services: 'Services',
      guides: 'Guides',
      shop: 'Shop',
      faq: 'FAQ',
      requestApp: 'Request App',
      trackOrder: 'Track Order',
      installApp: 'Install App',
      installed: 'Installed',
      admin: 'Admin',
      adminConsole: 'Admin Console',
      openMenu: 'Open navigation menu',
      closeMenu: 'Close navigation menu',
    },
    hero: {
      viewChangelog: 'Release notes',
      howToInstall: 'How to install',
      requestCustomApp: 'Request custom app / feature',
      recentUpdates: "What's New",
      updatedBadge: 'Recently updated',
    },
    catalog: {
      searchPlaceholder: 'Search apps, packages, or upload an icon/screenshot...',
      allCategories: 'All',
      savedFilter: 'Saved',
      emptySaved: 'No saved apps yet. Tap the heart icon on any app card to bookmark it.',
      downloadApk: 'Download APK',
      detailsAndQr: 'Details & QR',
      qrTitle: 'Scan on Phone to Download APK',
      qrSubtitle: 'Point your Android camera to download directly on your phone.',
      copyLink: 'Copy link',
      linkCopied: 'Link copied',
    },
    tools: {
      eyebrow: 'Free Client-Side Security Utilities',
      heading: 'Security Tools',
      subtitle:
        'Check password strength, verify downloaded APK SHA-256 files privately in your browser, and inspect suspicious links before tapping.',
      tabApk: 'APK SHA-256 Verifier',
      tabPassword: 'Password Checker',
      tabUrl: 'URL Inspector',
    },
    shop: {
      backToApps: 'Back to Apps',
      trackOrderBtn: 'Track Order',
      savedBtn: 'Saved Gear',
      cartBtn: 'Cart',
      addToCart: 'Add to Cart',
      orderNow: 'Order Now',
      promoCodePlaceholder: 'Promo code (e.g. LAUNCH10)',
      applyPromo: 'Apply',
      removePromo: 'Remove',
      variantsLabel: 'Option / Variant',
      stockRemaining: 'left in stock',
      inStock: 'In stock',
      outOfStock: 'Out of stock',
      galleryPhotos: 'Product Photos',
      trackTitle: 'Track Your Shop Order',
      trackSubtitle: 'Enter your order reference code (e.g. SHP-A1B2) to check its live delivery stage.',
      trackInputPlaceholder: 'Enter reference code (SHP-XXXX)',
      trackSearchBtn: 'Check Status',
    },
    requestApp: {
      title: 'Request an App or Feature',
      subtitle:
        'Need a custom Android utility, game tool, or new feature in an existing ZenthioniX app? Send your idea directly to our studio.',
      submit: 'Submit App Request',
    },
    footer: {
      privacy: 'Privacy',
      security: 'Security',
      trackOrder: 'Track Order',
      requestApp: 'Request App',
      installPwa: 'Install App',
    },
    pwa: {
      offlineNotice: 'You are currently offline — cached pages and saved tools remain available.',
      iosInstallTitle: 'Install ZenthioniX on iPhone / iPad',
      iosInstallStep1: 'Tap the Share icon at the bottom of Safari.',
      iosInstallStep2: 'Scroll down and tap "Add to Home Screen".',
      iosInstallStep3: 'Tap "Add" to launch ZenthioniX like a native app.',
      gotIt: 'Got it',
    },
  },
  bn: {
    nav: {
      apps: 'অ্যাপস',
      tools: 'সিকিউরিটি টুলস',
      services: 'সার্ভিস',
      guides: 'গাইড',
      shop: 'শপ',
      faq: 'প্রশ্নোত্তর',
      requestApp: 'অ্যাপ রিকোয়েস্ট',
      trackOrder: 'অর্ডার ট্র্যাক',
      installApp: 'অ্যাপ ইনস্টল',
      installed: 'ইনস্টলড',
      admin: 'অ্যাডমিন',
      adminConsole: 'অ্যাডমিন প্যানেল',
      openMenu: 'নেভিগেশন মেনু খুলুন',
      closeMenu: 'মেনু বন্ধ করুন',
    },
    hero: {
      viewChangelog: 'রিলিজ নোটস',
      howToInstall: 'ইনস্টল গাইড',
      requestCustomApp: 'কাস্টম অ্যাপ / ফিচার রিকোয়েস্ট',
      recentUpdates: 'নতুন আপডেট',
      updatedBadge: 'সদ্য আপডেট হয়েছে',
    },
    catalog: {
      searchPlaceholder: 'অ্যাপ, প্যাকেজ বা স্ক্রিনশট দিয়ে খুঁজুন...',
      allCategories: 'সবগুলো',
      savedFilter: 'সেভড',
      emptySaved: 'এখনো কোনো অ্যাপ সেভ করা হয়নি। কার্ডের হার্ট আইকনে ট্যাপ করে সেভ করুন।',
      downloadApk: 'APK ডাউনলোড',
      detailsAndQr: 'বিস্তারিত ও QR',
      qrTitle: 'ফোনে সরাসরি APK ডাউনলোড করতে স্ক্যান করুন',
      qrSubtitle: 'আপনার ফোনের ক্যামেরা দিয়ে স্ক্যান করলে সরাসরি ডাউনলোড শুরু হবে।',
      copyLink: 'লিংক কপি',
      linkCopied: 'লিংক কপি হয়েছে',
    },
    tools: {
      eyebrow: 'ফ্রি ও প্রাইভেট সিকিউরিটি টুলস',
      heading: 'সিকিউরিটি টুলস',
      subtitle:
        'আপনার ব্রাউজারেই পাসওয়ার্ডের শক্তি, APK ফাইলের SHA-256 চেকসাম এবং সন্দেহজনক লিংক যাচাই করুন।',
      tabApk: 'APK SHA-256 যাচাই',
      tabPassword: 'পাসওয়ার্ড চেকার',
      tabUrl: 'লিংক সেফটি চেকার',
    },
    shop: {
      backToApps: 'অ্যাপস-এ ফিরুন',
      trackOrderBtn: 'অর্ডার ট্র্যাক',
      savedBtn: 'সেভড আইটেম',
      cartBtn: 'কার্ট',
      addToCart: 'কার্টে যোগ করুন',
      orderNow: 'এখনই অর্ডার করুন',
      promoCodePlaceholder: 'প্রোমো কোড (যেমন LAUNCH10)',
      applyPromo: 'প্রয়োগ করুন',
      removePromo: 'মুছুন',
      variantsLabel: 'সাইজ / ভ্যারিয়েন্ট',
      stockRemaining: 'টি স্টকে আছে',
      inStock: 'স্টকে আছে',
      outOfStock: 'স্টক শেষ',
      galleryPhotos: 'প্রোডাক্ট ছবি',
      trackTitle: 'আপনার অর্ডার ট্র্যাক করুন',
      trackSubtitle: 'লাইভ ডেলিভারি অবস্থা দেখতে আপনার অর্ডার রেফারেন্স কোড লিখুন (যেমন SHP-A1B2)।',
      trackInputPlaceholder: 'রেফারেন্স কোড লিখুন (SHP-XXXX)',
      trackSearchBtn: 'স্ট্যাটাস দেখুন',
    },
    requestApp: {
      title: 'কাস্টম অ্যাপ বা ফিচার রিকোয়েস্ট',
      subtitle:
        'নতুন কোনো অ্যান্ড্রয়েড অ্যাপ বা বিদ্যমান অ্যাপে নতুন ফিচার প্রয়োজন? আপনার আইডিয়াটি সরাসরি আমাদের পাঠান।',
      submit: 'রিকোয়েস্ট পাঠান',
    },
    footer: {
      privacy: 'প্রাইভেসি',
      security: 'সিকিউরিটি',
      trackOrder: 'অর্ডার ট্র্যাক',
      requestApp: 'অ্যাপ রিকোয়েস্ট',
      installPwa: 'অ্যাপ ইনস্টল',
    },
    pwa: {
      offlineNotice: 'আপনি এখন অফলাইনে আছেন — সেভ করা পেজ ও সিকিউরিটি টুলস চালু আছে।',
      iosInstallTitle: 'iPhone / iPad-এ ZenthioniX ইনস্টল করুন',
      iosInstallStep1: 'Safari-এর নিচের Share আইকনে ট্যাপ করুন।',
      iosInstallStep2: 'নিচে স্ক্রল করে "Add to Home Screen" বেছে নিন।',
      iosInstallStep3: 'উপরে "Add"-এ ট্যাপ করলেই অ্যাপটি হোম স্ক্রিনে যুক্ত হবে।',
      gotIt: 'বুঝেছি',
    },
  },
} as const;

export function getUiText(lang: SiteLanguage) {
  return UI_TRANSLATIONS[lang] ?? UI_TRANSLATIONS.en;
}
