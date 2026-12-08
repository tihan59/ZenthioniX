import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidCyberServiceRecord,
  slugifyServiceId,
  validateCyberServiceInput,
} from './serviceHelpers';

test('validateCyberServiceInput accepts clean service payload and trims fields', () => {
  const res = validateCyberServiceInput({
    title: '  Cloud Firewall Setup  ',
    scope: '  Infrastructure  ',
    turnaround: '  1–2 days  ',
    description: '  Hardened Cloudflare WAF and reverse-proxy rules tailored to your stack.  ',
    accentColor: 'violet',
    iconKey: 'server',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.title, 'Cloud Firewall Setup');
    assert.equal(res.value.scope, 'Infrastructure');
    assert.equal(res.value.turnaround, '1–2 days');
    assert.equal(res.value.accentColor, 'violet');
    assert.equal(res.value.iconKey, 'server');
  }
});

test('validateCyberServiceInput rejects short fields and unknown icon/accent values', () => {
  assert.equal(validateCyberServiceInput({ title: 'A' }).ok, false);
  assert.equal(
    validateCyberServiceInput({
      title: 'Valid Title',
      scope: 'Web',
      turnaround: '2 days',
      description: 'short',
    }).ok,
    false,
  );
  assert.equal(
    validateCyberServiceInput({
      title: 'Valid Title',
      scope: 'Web',
      turnaround: '2 days',
      description: 'Long enough valid description text.',
      accentColor: 'neon-pink',
    }).ok,
    false,
  );
  assert.equal(
    validateCyberServiceInput({
      title: 'Valid Title',
      scope: 'Web',
      turnaround: '2 days',
      description: 'Long enough valid description text.',
      iconKey: 'rocket',
    }).ok,
    false,
  );
});

test('slugifyServiceId avoids duplicates and reserved custom id', () => {
  assert.equal(slugifyServiceId('Web Audit & VAPT!', []), 'web-audit-vapt');
  assert.equal(slugifyServiceId('Web Audit', ['web-audit']), 'web-audit-2');
  assert.equal(slugifyServiceId('Web Audit', ['web-audit', 'web-audit-2']), 'web-audit-3');
  assert.equal(slugifyServiceId('Custom', []), 'custom-2');
  assert.equal(slugifyServiceId('!!!', []), 'service');
});

test('isValidCyberServiceRecord validates stored record shape', () => {
  assert.equal(
    isValidCyberServiceRecord({
      id: 'audit',
      title: 'Audit',
      scope: 'Web',
      turnaround: '2 days',
      description: 'Authorized web audit.',
      accentColor: 'cyan',
      iconKey: 'shield',
    }),
    true,
  );
  assert.equal(isValidCyberServiceRecord({ id: '', title: 'Missing' }), false);
  assert.equal(isValidCyberServiceRecord(null), false);
});
