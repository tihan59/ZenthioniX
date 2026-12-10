import type { SafetyGuide } from '../types';

export const STARTER_SAFETY_GUIDES: SafetyGuide[] = [
  // Bengali (বাংলা) Starter Guides
  {
    id: 'android-spyware-check-bn',
    language: 'bn',
    title: 'আপনার অ্যান্ড্রয়েড ফোনে স্পাইওয়্যার বা গোপন অ্যাক্সেস আছে কিনা বুঝবেন যেভাবে',
    category: 'Mobile Security',
    readTime: '৪ মিনিট পড়ুন',
    updatedDate: '2026-04-01',
    summary:
      'মাত্র ৫ মিনিটে দেখে নিন আপনার ফোনে অজানা Device Admin অ্যাপ, Accessibility অনুমতি, ব্যাকগ্রাউন্ডে ব্যাটারি খাওয়া সন্দেহজনক অ্যাপ বা কল ফরওয়ার্ডিং চালু আছে কিনা।',
    steps: [
      'Settings → Security & privacy → More security settings → Device admin apps-এ গিয়ে আপনি অনুমতি দেননি এমন কোনো অজানা অ্যাপ চালু থাকলে সাথে সাথে বন্ধ করুন।',
      'Settings → Accessibility → Downloaded apps অপশনে গিয়ে অচেনা ক্লিনার, বুস্টার বা ভুয়া সিস্টেম আপডেটারের Accessibility অনুমতি বন্ধ করে দিন।',
      'Settings → Apps → Special app access → Install unknown apps থেকে ব্রাউজার ও মেসেজিং অ্যাপের অজানা APK ইনস্টল করার অনুমতি অফ রাখুন।',
      'Settings → Battery → Battery usage চেক করুন — স্ক্রিন বন্ধ থাকার পরও যদি নামহীন বা অচেনা কোনো অ্যাপ বেশি ব্যাটারি খরচ করে, সেটিকে আনইনস্টল করুন।',
      'ফোনের ডায়ালারে *#21# ডায়াল করে দেখুন আপনার কল, SMS বা ডেটা অন্য কোনো নাম্বারে ফরওয়ার্ড হচ্ছে কিনা (অবাঞ্ছিত ফরওয়ার্ডিং বন্ধ করতে ##002# ডায়াল করুন)।',
    ],
    proTip:
      'কোনো সন্দেহজনক অ্যাপ সরাসরি আনইনস্টল না হলে আগে সেটির Device Admin অনুমতি বন্ধ করুন, তারপর Power বাটন চেপে ধরে Safe Mode-এ গিয়ে আনইনস্টল করুন।',
    accentColor: 'cyan',
    published: true,
    sortOrder: 0,
  },
  {
    id: 'verify-apk-before-installing-bn',
    language: 'bn',
    title: 'যেকোনো APK ফাইল ইনস্টল করার আগে নিরাপদ কিনা যাচাই করার নিয়ম (SHA-256)',
    category: 'APK Safety',
    readTime: '৩ মিনিট পড়ুন',
    updatedDate: '2026-04-01',
    summary:
      'অজানা বা পরিবর্তিত (Mod/Tampered) APK ফাইল ফোনে ভয়ংকর ম্যালওয়্যার ঢোকাতে পারে। ইনস্টল করার আগে পারমিশন ও SHA-256 হ্যাশ মিলিয়ে দেখে নিন।',
    steps: [
      'সবসময় কেবল অফিসিয়াল স্টুডিও ওয়েবসাইট বা বিশ্বস্ত সোর্স থেকে APK ডাউনলোড করুন — অপরিচিত টেলিগ্রাম চ্যানেল বা পপ-আপ বিজ্ঞাপনের ফরওয়ার্ড করা ফাইল এড়িয়ে চলুন।',
      'ডাউনলোড করা ফাইলের SHA-256 চেকসাম অফিসিয়াল অ্যাপ পেজে দেওয়া SHA-256 কোডের সাথে হ্যাশ চেকার বা টার্মিনাল (sha256sum app.apk) দিয়ে মিলিয়ে দেখুন।',
      'Play Store → Profile → Play Protect → Settings-এ গিয়ে Play Protect স্ক্যানিং চালু রাখুন, যাতে সাইডলোড করা প্রতিটি APK স্বয়ংক্রিয়ভাবে স্ক্যান হয়।',
      'ইনস্টল ও প্রথমবার ওপেন করার সময় পারমিশন ভালোভাবে দেখুন: সাধারণ ক্যালকুলেটর, অডিও প্লেয়ার বা লঞ্চারের কখনোই SMS, Contacts বা Accessibility পারমিশন দরকার হয় না।',
      'অ্যাপ ইনস্টল হয়ে গেলে Settings → Apps → Special app access-এ ফিরে গিয়ে ব্রাউজার বা ফাইল ম্যানেজারের "Install unknown apps" অনুমতি আবার বন্ধ করে দিন।',
    ],
    proTip:
      'ZenthioniX-এর প্রতিটি অফিসিয়াল অ্যাপের View Details ও Version History সেকশনে আসল SHA-256 চেকসাম দেওয়া থাকে, যাতে ফাইলটি একদম অক্ষত আছে কিনা মিলিয়ে নিতে পারেন।',
    accentColor: 'violet',
    published: true,
    sortOrder: 1,
  },
  {
    id: 'spot-phishing-mobile-banking-scams-bn',
    language: 'bn',
    title: 'ভুয়া লিংক ও বিকাশ/নগদ প্রতারণার মেসেজ চেনার সহজ উপায়',
    category: 'Scam Defense',
    readTime: '৪ মিনিট পড়ুন',
    updatedDate: '2026-04-01',
    summary:
      'নকল ওয়েবসাইট লিংক, জরুরি ভয় দেখিয়ে OTP বা PIN চাওয়া কল এবং লটারি বা ক্যাশব্যাকের নামে ভুয়া মোবাইল ব্যাংকিং ফর্ম চিনে টাকা ও অ্যাকাউন্ট রক্ষা করুন।',
    steps: [
      'যেকোনো লিংকে ক্লিক করার আগে প্রথম "/" চিহ্নের ঠিক আগের মূল ডোমেইন নাম পড়ুন (যেমন login-verify-help.com কখনোই আসল সাইট নয়, লিংকের শুরুতে পরিচিত নাম লেখা থাকলেও না)।',
      'ফোন কল, মেসেজ বা চ্যাটে কখনোই ৪ বা ৬ সংখ্যার OTP, PIN কিংবা ভেরিফিকেশন কোড কাউকে বলবেন না — কোনো ব্যাংক বা MFS কাস্টমার কেয়ার কখনো OTP জানতে চায় না।',
      '"আপনার অ্যাকাউন্ট ২ ঘণ্টার মধ্যে বন্ধ হয়ে যাবে" বা পুরস্কার/লটারির SMS-এ থাকা লিংকে ঢুকবেন না; সরাসরি অফিসিয়াল অ্যাপ ওপেন করে যাচাই করুন।',
      'কেউ সাপোর্ট দেওয়ার কথা বলে AnyDesk, TeamViewer বা হোয়াটসঅ্যাপ স্ক্রিন শেয়ার চালু করতে বললে সাথে সাথে কল কেটে দিন — এর মাধ্যমে প্রতারকরা আপনার OTP দেখে নেয়।',
      'ভুল করে ভুয়া কোনো ফর্মে পাসওয়ার্ড বা পিন দিয়ে ফেললে দেরি না করে পাসওয়ার্ড/পিন পাল্টান, সব ডিভাইস থেকে লগ-আউট করুন এবং অফিসিয়াল হেল্পলাইনে যোগাযোগ করুন।',
    ],
    proTip:
      'ব্যাংক বা ইমেইলের আসল লগ-ইন পেজ একবার ব্রাউজারে বুকমার্ক করে রাখুন — SMS, ফেসবুক কমেন্ট বা স্পন্সরড অ্যাডের লিংক থেকে কখনো লগ-ইন করবেন না।',
    accentColor: 'orange',
    published: true,
    sortOrder: 2,
  },
  {
    id: 'lock-down-gmail-facebook-accounts-bn',
    language: 'bn',
    title: 'জিমেইল ও ফেসবুক অ্যাকাউন্ট হ্যাক হওয়া থেকে বাঁচানোর ৫টি জরুরি ধাপ',
    category: 'Account Defense',
    readTime: '৫ মিনিট পড়ুন',
    updatedDate: '2026-04-01',
    summary:
      'সেশন হাইজ্যাকিং, সিম সোয়াপ ও পাসওয়ার্ড ফাঁস হওয়া থেকে আপনার মূল জিমেইল এবং ফেসবুক প্রোফাইলকে পুরোপুরি সুরক্ষিত করার কার্যকর চেকলিস্ট।',
    steps: [
      'শুধু SMS OTP-র ওপর নির্ভর না করে Authenticator অ্যাপ বা Passkey-ভিত্তিক ২-ধাপের ভেরিফিকেশন (2FA) চালু করুন — এতে সিম সমস্যা হলেও অ্যাকাউন্ট নিরাপদ থাকে।',
      'আপনার মূল রিকভারি জিমেইলে কমপক্ষে ১৪ অক্ষরের একেবারে ইউনিক শক্তিশালী পাসওয়ার্ড ব্যবহার করুন, যা অন্য কোনো গেমিং সাইট বা ওয়েবসাইটে ব্যবহার করা হয়নি।',
      'Google Account → Security → Your devices এবং Facebook → Accounts Center → Where you are logged in-এ গিয়ে অচেনা কোনো ফোন বা শহর দেখলে সাথে সাথে Log out করুন।',
      'গুগল ও ফেসবুকের সাথে যুক্ত Third-party apps & websites তালিকা থেকে পুরোনো কুইজ, গেম বা অপ্রয়োজনীয় অ্যাপের অ্যাক্সেস সরিয়ে দিন।',
      'জিমেইল ও ফেসবুকের ১০টি অফলাইন 2FA ব্যাকআপ কোড কাগজে লিখে বা নিরাপদ পাসওয়ার্ড ম্যানেজারে সংরক্ষণ করুন, যাতে ফোন হারিয়ে গেলেও অ্যাকাউন্ট ফিরে পাওয়া যায়।',
    ],
    proTip:
      'সবার আগে আপনার রিকভারি জিমেইল অ্যাকাউন্ট সুরক্ষিত করুন — কারণ যার হাতে আপনার মূল ইমেইল থাকে, সে প্রায় সব অ্যাপ ও সোশ্যাল অ্যাকাউন্টের পাসওয়ার্ড রিসেট করতে পারে।',
    accentColor: 'cyan',
    published: true,
    sortOrder: 3,
  },

  // English Starter Guides
  {
    id: 'android-spyware-check',
    language: 'en',
    title: 'How to Check If Your Android Phone Has Spyware or Hidden Access',
    category: 'Mobile Security',
    readTime: '4 min read',
    updatedDate: '2026-04-01',
    summary:
      'A quick 5-minute inspection routine to spot unknown device administrators, Accessibility abuse, battery-draining background apps, and suspicious call forwarding.',
    steps: [
      'Open Settings → Security & privacy → More security settings → Device admin apps and disable any unfamiliar app you did not intentionally grant control.',
      'Check Settings → Accessibility → Downloaded apps and turn off accessibility access for unknown utilities, cleaners, or fake system updaters.',
      'Review Settings → Apps → Special app access → Install unknown apps and revoke installation permission from browsers or messaging apps.',
      'Open Settings → Battery → Battery usage and look for nameless apps or unrecognized tools staying active at the top while your screen is off.',
      'Dial *#21# on your phone keypad to verify whether calls, SMS, or data are being forwarded to an unknown number (use ##002# to clear unwanted forwarding).',
    ],
    proTip:
      'If an unknown app refuses to uninstall, revoke its Device Admin privilege first, then boot into Safe Mode (hold Power Off) and uninstall it cleanly.',
    accentColor: 'cyan',
    published: true,
    sortOrder: 4,
  },
  {
    id: 'verify-apk-before-installing',
    language: 'en',
    title: 'How to Verify an APK File Before Installing (Permissions & SHA-256)',
    category: 'APK Safety',
    readTime: '3 min read',
    updatedDate: '2026-04-01',
    summary:
      'Never install an unverified Android package blindly. Follow this checklist to match SHA-256 checksums, inspect permissions, and avoid tampered clones.',
    steps: [
      'Download APKs only from official studio pages or signed repositories — avoid forwarded ZIP/APK files from random Telegram channels or pop-up mirror ads.',
      'Compare the SHA-256 checksum listed on the app card with your downloaded file using a hash checker or terminal (sha256sum app.apk) before tapping Install.',
      'Enable Google Play Protect scanning inside Play Store → Profile → Play Protect → Settings so Android scans every sideloaded package.',
      'Read the permission prompt carefully: a simple calculator, audio player, or launcher has no reason to request SMS, Contacts, or Accessibility access.',
      'After installing, open Settings → Apps → Special app access and leave "Install unknown apps" switched off for your browser and file manager.',
    ],
    proTip:
      'Every official release on ZenthioniX publishes its full SHA-256 hash inside View Details & Version History so you can verify file integrity byte-for-byte.',
    accentColor: 'violet',
    published: true,
    sortOrder: 5,
  },
  {
    id: 'spot-phishing-mobile-banking-scams',
    language: 'en',
    title: 'Spotting Phishing Links & Fake Mobile Banking Alerts',
    category: 'Scam Defense',
    readTime: '4 min read',
    updatedDate: '2026-04-01',
    summary:
      'Recognize look-alike domains, urgent OTP social engineering tricks, and fake bKash/Nagad/banking verification forms before losing money or account control.',
    steps: [
      'Inspect the root domain right before the first "/" (for example, login-verify-help.com is NOT official, even if a brand name appears earlier in the link).',
      'Never share a 4-digit or 6-digit OTP, PIN, or verification link over phone call or chat — real support teams and banks never ask you to read out an OTP.',
      'Treat "Your account will be suspended in 2 hours" or lottery/prize messages as high-risk bait; verify directly inside the official mobile app instead of tapping SMS links.',
      'Beware of "screen-sharing support" requests via AnyDesk, TeamViewer, or WhatsApp Video — scammers use screen share to capture live OTP notifications.',
      'If you accidentally typed credentials into a fake form, immediately change that password, log out all active sessions, and notify your bank/MFS helpline.',
    ],
    proTip:
      'Bookmark your real banking and email login pages once instead of clicking links inside SMS, Facebook comments, or sponsored search ads.',
    accentColor: 'orange',
    published: true,
    sortOrder: 6,
  },
  {
    id: 'lock-down-gmail-facebook-accounts',
    language: 'en',
    title: '5 Essential Steps to Lock Down Gmail & Facebook Accounts',
    category: 'Account Defense',
    readTime: '5 min read',
    updatedDate: '2026-04-01',
    summary:
      'Harden your primary email and social accounts against session hijacking, SIM swaps, and credential reuse using hardware/authenticator 2FA and session audits.',
    steps: [
      'Switch two-factor authentication (2FA) from SMS to an Authenticator app or Passkey — SMS codes can be intercepted via SIM swap or SS7 forwarding.',
      'Give your primary recovery Gmail a unique 14+ character passphrase never used on gaming sites, forums, or third-party apps.',
      'Open Google Account → Security → Your devices (and Facebook → Accounts Center → Where you are logged in) and sign out any unfamiliar city or browser.',
      'Review Third-party apps & websites connected to Google and Facebook, and revoke access for old games, quizzes, or unused utilities.',
      'Save your 10 offline 2FA backup codes on paper or an encrypted password manager so a lost phone never locks you out permanently.',
    ],
    proTip:
      'Protect your recovery Gmail first — whoever controls your inbox can reset passwords across almost every other app and social profile you own.',
    accentColor: 'cyan',
    published: true,
    sortOrder: 7,
  },
];
