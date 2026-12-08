import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRenderProfile } from './renderPerf';

test('software WebGL disables heavy GPU features and renders on-demand at 1x DPR', () => {
  const p = computeRenderProfile({
    isSoftwareGl: true,
    viewportWidth: 1440,
    isCoarsePointer: false,
    devicePixelRatio: 2,
    maxHardwareAnisotropy: 16,
  });
  assert.equal(p.tier, 'software');
  assert.equal(p.renderMode, 'on-demand');
  assert.equal(p.pixelRatio, 1);
  assert.equal(p.antialias, false);
  assert.equal(p.enableShadows, false);
  assert.equal(p.enableRectAreaLight, false);
  assert.equal(p.enableAnisotropyBrdf, false);
  assert.equal(p.enableDamping, false);
  assert.equal(p.maxTextureAnisotropy, 1);
});

test('mid-range mobile phone selects mobile-lite on-demand rendering with capped DPR and touch pan-y', () => {
  const p = computeRenderProfile({
    isSoftwareGl: false,
    viewportWidth: 390,
    isCoarsePointer: true,
    devicePixelRatio: 3,
    hardwareConcurrency: 8,
    deviceMemory: 6,
    maxHardwareAnisotropy: 16,
  });
  assert.equal(p.tier, 'mobile-lite');
  assert.equal(p.renderMode, 'on-demand');
  assert.equal(p.pixelRatio, 1.25);
  assert.equal(p.antialias, true);
  assert.equal(p.enableShadows, false);
  assert.equal(p.enableRectAreaLight, false);
  assert.equal(p.enableAnisotropyBrdf, false);
  assert.equal(p.enableDamping, true);
  assert.equal(p.maxTextureAnisotropy, 2);
  assert.equal(p.useTouchPanY, true);
});

test('low-spec budget Android phone drops to 1x DPR and disables MSAA', () => {
  const p = computeRenderProfile({
    isSoftwareGl: false,
    viewportWidth: 360,
    isCoarsePointer: true,
    devicePixelRatio: 2.5,
    hardwareConcurrency: 4,
    deviceMemory: 2,
  });
  assert.equal(p.tier, 'mobile-lite');
  assert.equal(p.pixelRatio, 1);
  assert.equal(p.antialias, false);
  assert.equal(p.renderMode, 'on-demand');
});

test('capable desktop GPU keeps full shadows, softbox light, and continuous idle loop', () => {
  const p = computeRenderProfile({
    isSoftwareGl: false,
    viewportWidth: 1440,
    isCoarsePointer: false,
    devicePixelRatio: 2,
    hardwareConcurrency: 8,
    deviceMemory: 8,
    maxHardwareAnisotropy: 16,
  });
  assert.equal(p.tier, 'desktop-full');
  assert.equal(p.renderMode, 'continuous');
  assert.equal(p.pixelRatio, 2);
  assert.equal(p.antialias, true);
  assert.equal(p.enableShadows, true);
  assert.equal(p.enableRectAreaLight, true);
  assert.equal(p.enableAnisotropyBrdf, true);
  assert.equal(p.maxTextureAnisotropy, 8);
  assert.equal(p.useTouchPanY, false);
});

test('desktop GPU respects prefers-reduced-motion by switching to on-demand rendering', () => {
  const p = computeRenderProfile({
    isSoftwareGl: false,
    viewportWidth: 1440,
    isCoarsePointer: false,
    devicePixelRatio: 1,
    reducedMotion: true,
  });
  assert.equal(p.tier, 'desktop-full');
  assert.equal(p.renderMode, 'on-demand');
  assert.equal(p.enableDamping, false);
});
