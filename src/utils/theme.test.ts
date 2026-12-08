import test from 'node:test';
import assert from 'node:assert/strict';
import {
  nextThemePreference,
  parseThemePreference,
  resolveTheme,
} from './theme';

test('parseThemePreference accepts valid values and defaults invalid values to system', () => {
  assert.equal(parseThemePreference('light'), 'light');
  assert.equal(parseThemePreference('dark'), 'dark');
  assert.equal(parseThemePreference('system'), 'system');
  assert.equal(parseThemePreference(null), 'system');
  assert.equal(parseThemePreference(undefined), 'system');
  assert.equal(parseThemePreference(''), 'system');
  assert.equal(parseThemePreference('sepia'), 'system');
});

test('resolveTheme follows OS/mobile preference when set to system', () => {
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
});

test('resolveTheme respects explicit light and dark overrides regardless of OS setting', () => {
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('light', false), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('dark', true), 'dark');
});

test('nextThemePreference stores explicit override when opposing OS, and resets to system when matching OS', () => {
  // OS is light: clicking toggle switches to explicit dark override
  assert.equal(nextThemePreference('light', false), 'dark');
  // OS is light & currently dark: clicking toggle returns to light -> resumes 'system'
  assert.equal(nextThemePreference('dark', false), 'system');

  // OS is dark: clicking toggle switches to explicit light override
  assert.equal(nextThemePreference('dark', true), 'light');
  // OS is dark & currently light: clicking toggle returns to dark -> resumes 'system'
  assert.equal(nextThemePreference('light', true), 'system');
});
