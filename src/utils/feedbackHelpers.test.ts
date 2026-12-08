import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FEEDBACK_MAX_CHARS,
  FEEDBACK_MIN_CHARS,
  validateAppFeedback,
} from './feedbackHelpers';

test('accepts minimal comment-only feedback and defaults name to Anonymous User', () => {
  const res = validateAppFeedback({ comment: '  Great smooth app!  ' });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.comment, 'Great smooth app!');
    assert.equal(res.value.name, 'Anonymous User');
    assert.equal(res.value.email, '');
    assert.equal(res.value.rating, undefined);
  }
});

test('accepts full review with rating, name, and optional email', () => {
  const res = validateAppFeedback({
    comment: 'Works great on Android 14 with fast loading.',
    name: 'Rahim',
    email: 'rahim@example.com',
    rating: 5,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.rating, 5);
    assert.equal(res.value.name, 'Rahim');
    assert.equal(res.value.email, 'rahim@example.com');
  }
});

test('enforces exact minimum and maximum comment lengths', () => {
  const tooShort = validateAppFeedback({ comment: 'a'.repeat(FEEDBACK_MIN_CHARS - 1) });
  assert.equal(tooShort.ok, false);

  const exactMin = validateAppFeedback({ comment: 'a'.repeat(FEEDBACK_MIN_CHARS) });
  assert.equal(exactMin.ok, true);

  const exactMax = validateAppFeedback({ comment: 'a'.repeat(FEEDBACK_MAX_CHARS) });
  assert.equal(exactMax.ok, true);

  const tooLong = validateAppFeedback({ comment: 'a'.repeat(FEEDBACK_MAX_CHARS + 1) });
  assert.equal(tooLong.ok, false);
});

test('rejects invalid email and out-of-range or non-integer ratings', () => {
  assert.equal(validateAppFeedback({ comment: 'Nice app', email: 'not-an-email' }).ok, false);
  assert.equal(validateAppFeedback({ comment: 'Nice app', rating: 0 }).ok, false);
  assert.equal(validateAppFeedback({ comment: 'Nice app', rating: 6 }).ok, false);
  assert.equal(validateAppFeedback({ comment: 'Nice app', rating: 3.5 }).ok, false);
});
