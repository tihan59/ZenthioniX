import assert from 'node:assert/strict';
import test from 'node:test';
import type { FaqItem } from '../types';
import { filterFaqItems } from './faqHelpers';

const SAMPLE_ITEMS: FaqItem[] = [
  {
    id: 'apk-verify',
    question: 'How do I verify an APK SHA-256 checksum?',
    answer: 'Open Security Tools and drop your downloaded APK file into the verifier.',
  },
  {
    id: 'shop-payment',
    question: 'Which mobile payments are accepted in the Shop?',
    answer: 'You can pay with Cash on Delivery, bKash, Nagad, or Rocket TrxID.',
  },
  {
    id: 'beta-access',
    question: 'Can I join beta testing for unreleased builds?',
    answer: 'Open any app modal and switch to the Bug Report / Beta tab.',
  },
];

test('filterFaqItems returns all items when query is empty or whitespace', () => {
  assert.equal(filterFaqItems(SAMPLE_ITEMS, '').length, 3);
  assert.equal(filterFaqItems(SAMPLE_ITEMS, '   ').length, 3);
});

test('filterFaqItems matches case-insensitively across question and answer', () => {
  const byQuestion = filterFaqItems(SAMPLE_ITEMS, 'SHA-256');
  assert.deepEqual(
    byQuestion.map((i) => i.id),
    ['apk-verify'],
  );

  const byAnswer = filterFaqItems(SAMPLE_ITEMS, 'bkash');
  assert.deepEqual(
    byAnswer.map((i) => i.id),
    ['shop-payment'],
  );
});

test('filterFaqItems requires all space-separated keywords to match', () => {
  const matched = filterFaqItems(SAMPLE_ITEMS, 'mobile rocket');
  assert.deepEqual(
    matched.map((i) => i.id),
    ['shop-payment'],
  );

  const none = filterFaqItems(SAMPLE_ITEMS, 'bkash beta');
  assert.equal(none.length, 0);
});
