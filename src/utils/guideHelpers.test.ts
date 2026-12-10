import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_SAFETY_GUIDES } from '../data/safetyGuides';
import {
  filterSafetyGuides,
  formatStepsForInput,
  isValidSafetyGuideRecord,
  parseStepsInput,
  resolveGuideLanguage,
  slugifyGuideId,
  validateSafetyGuideInput,
} from './guideHelpers';

test('starter safety guides cover both bn and en languages and pass validation', () => {
  assert.equal(STARTER_SAFETY_GUIDES.length, 8);
  const bnGuides = filterSafetyGuides(STARTER_SAFETY_GUIDES, 'All', false, 'bn');
  const enGuides = filterSafetyGuides(STARTER_SAFETY_GUIDES, 'All', false, 'en');
  assert.equal(bnGuides.length, 4);
  assert.equal(enGuides.length, 4);

  for (const guide of STARTER_SAFETY_GUIDES) {
    assert.equal(isValidSafetyGuideRecord(guide), true, `Starter guide "${guide.id}" should be valid`);
    assert.equal(guide.published, true);
    const check = validateSafetyGuideInput(guide);
    assert.equal(check.ok, true, `Starter guide "${guide.id}" validation failed`);
  }
});

test('validateSafetyGuideInput accepts Bengali and English payloads and rejects invalid ones', () => {
  const bnOk = validateSafetyGuideInput({
    language: 'bn',
    title: 'হোয়াটসঅ্যাপ অ্যাকাউন্ট ২-ধাপের পিন দিয়ে নিরাপদ রাখবেন যেভাবে',
    category: 'Account Defense',
    readTime: '৩ মিনিট পড়ুন',
    updatedDate: '2026-04-02',
    summary: 'হোয়াটসঅ্যাপের সেটিংসে গিয়ে ২-ধাপের ভেরিফিকেশন পিন চালু করলে কেউ সিম দিয়ে অ্যাকাউন্ট নিতে পারবে না।',
    steps: [
      'হোয়াটসঅ্যাপ Settings → Account → Two-step verification অপশনে যান।',
      'একটি ৬ সংখ্যার গোপন পিন সেট করুন এবং রিকভারি ইমেইল যুক্ত করুন।',
    ],
    proTip: 'আপনার পিন কখনোই কারো সাথে শেয়ার করবেন না।',
    accentColor: 'cyan',
    published: true,
  });
  assert.equal(bnOk.ok, true);
  if (bnOk.ok) {
    assert.equal(bnOk.value.language, 'bn');
    assert.equal(bnOk.value.steps.length, 2);
  }

  const badTitle = validateSafetyGuideInput({
    language: 'bn',
    title: 'হাই',
    category: 'Account Defense',
    readTime: '৩ মিনিট',
    updatedDate: '2026-04-02',
    summary: 'পর্যাপ্ত বড় একটি সারাংশ টেক্সট দেওয়া হলো।',
    steps: ['প্রথম ধাপটি এখানে লেখা হলো'],
    proTip: '',
    accentColor: 'cyan',
    published: true,
  });
  assert.equal(badTitle.ok, false);

  const badSteps = validateSafetyGuideInput({
    language: 'en',
    title: 'Valid Title Here',
    category: 'APK Safety',
    readTime: '3 min',
    updatedDate: '2026-04-02',
    summary: 'A valid summary string that passes length check.',
    steps: [],
    proTip: '',
    accentColor: 'violet',
    published: true,
  });
  assert.equal(badSteps.ok, false);
});

test('parseStepsInput strips leading numbering and bullets cleanly', () => {
  const parsed = parseStepsInput('1. প্রথম নিরাপত্তা ধাপ\n- Second step item\n• তৃতীয় ধাপ\n\n');
  assert.deepEqual(parsed, ['প্রথম নিরাপত্তা ধাপ', 'Second step item', 'তৃতীয় ধাপ']);
  assert.equal(formatStepsForInput(parsed), 'প্রথম নিরাপত্তা ধাপ\nSecond step item\nতৃতীয় ধাপ');
});

test('slugifyGuideId creates unique ASCII URL-safe slugs for English and Bengali titles', () => {
  assert.equal(
    slugifyGuideId('How to Check Android Spyware!', []),
    'how-to-check-android-spyware',
  );
  assert.equal(
    slugifyGuideId('Android Spyware Check', ['android-spyware-check']),
    'android-spyware-check-2',
  );
  assert.equal(
    slugifyGuideId('অ্যান্ড্রয়েড ফোনে স্পাইওয়্যার চেক করার নিয়ম', [], 'bn'),
    'bn-safety-guide',
  );
  assert.equal(
    slugifyGuideId('নতুন নিরাপত্তা গাইড', ['bn-safety-guide'], 'bn'),
    'bn-safety-guide-2',
  );
});

test('filterSafetyGuides respects published state, language, category, and sortOrder', () => {
  const sample = [
    ...STARTER_SAFETY_GUIDES,
    {
      ...STARTER_SAFETY_GUIDES[0],
      id: 'draft-guide-bn',
      language: 'bn' as const,
      title: 'খসড়া বাংলা নিরাপত্তা গাইড',
      category: 'APK Safety' as const,
      published: false,
      sortOrder: 99,
    },
  ];

  assert.equal(filterSafetyGuides(sample, 'All', false, 'all').length, 8);
  assert.equal(filterSafetyGuides(sample, 'All', false, 'bn').length, 4);
  assert.equal(filterSafetyGuides(sample, 'All', true, 'bn').length, 5);
  assert.equal(filterSafetyGuides(sample, 'APK Safety', false, 'bn').length, 1);
  assert.equal(filterSafetyGuides(sample, 'APK Safety', true, 'bn').length, 2);
  assert.equal(resolveGuideLanguage(undefined, 'বাংলা নিরাপত্তা গাইড'), 'bn');
  assert.equal(resolveGuideLanguage(undefined, 'English guide title'), 'en');
});
