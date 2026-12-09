import * as THREE from 'three';
import type { AccentColor, AppRelease } from '../types';
import { getAppInitials } from '../utils/apkHelpers';

const ACCENT_HEX: Record<AccentColor, { main: string; soft: string; glow: string }> = {
  cyan: { main: '#22d3ee', soft: '#0891b2', glow: 'rgba(34, 211, 238, 0.28)' },
  violet: { main: '#a78bfa', soft: '#7c3aed', glow: 'rgba(139, 92, 246, 0.28)' },
  orange: { main: '#fb923c', soft: '#ea580c', glow: 'rgba(249, 115, 22, 0.28)' },
};

/**
 * Generates a tileable grayscale brushed-metal micro-relief CanvasTexture
 * used as bumpMap / roughnessMap on the smartphone titanium frame and plinth.
 */
export function createBrushedMetalTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);

    // Horizontal directional brushed streaks (deterministic LCG)
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };

    for (let y = 0; y < size; y++) {
      const v = Math.floor(110 + rand() * 38);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, size, 1);
      if (rand() > 0.72) {
        const streakX = Math.floor(rand() * size);
        const streakW = Math.floor(24 + rand() * 96);
        const sv = Math.floor(138 + rand() * 48);
        ctx.fillStyle = `rgba(${sv},${sv},${sv},0.45)`;
        ctx.fillRect(streakX, y, streakW, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 6);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft radial contact shadow disc texture for grounding the plinth on the floor.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const grad = ctx.createRadialGradient(cx, cx, size * 0.08, cx, cx, size * 0.48);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
    grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.48)');
    grad.addColorStop(0.78, 'rgba(0, 0, 0, 0.14)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle matte studio floor texture with fine architectural radial rings.
 */
export function createStudioFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#090d1b';
    ctx.fillRect(0, 0, size, size);

    const cx = size / 2;
    const grad = ctx.createRadialGradient(cx, cx, 10, cx, cx, size * 0.5);
    grad.addColorStop(0, '#131b36');
    grad.addColorStop(0.55, '#0b1022');
    grad.addColorStop(1, '#070913');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle hairline concentric calibration rings
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 1;
    for (const r of [68, 118, 174, 232]) {
      ctx.beginPath();
      ctx.arc(cx, cx, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle orthogonal cross lines
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.06)';
    ctx.beginPath();
    ctx.moveTo(cx, 24);
    ctx.lineTo(cx, size - 24);
    ctx.moveTo(24, cx);
    ctx.lineTo(size - 24, cx);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the rear matte glass texture with the crisp etched ZenthioniX mark.
 */
export function createRearGlassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#151b32');
    grad.addColorStop(0.5, '#0f1428');
    grad.addColorStop(1, '#0a0e1d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical studio grain
    ctx.fillStyle = 'rgba(255,255,255,0.014)';
    for (let i = 0; i < w; i += 4) {
      ctx.fillRect(i, 0, 1, h);
    }

    // Geometric ZenthioniX etched diamond/Z emblem in center
    ctx.save();
    ctx.translate(w / 2, h * 0.52);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-42, -32);
    ctx.lineTo(42, -32);
    ctx.lineTo(-42, 32);
    ctx.lineTo(42, 32);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-58, 0);
    ctx.lineTo(0, -58);
    ctx.lineTo(58, 0);
    ctx.lineTo(0, 58);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(148, 163, 184, 0.42)';
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ZENTHIONIX', w / 2, h * 0.64);
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.fillText('ANDROID STUDIO EDITION', w / 2, h * 0.675);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    let final = current;
    while (ctx.measureText(final + '…').width > maxWidth && final.length > 4) {
      final = final.slice(0, -1);
    }
    lines.push(words.join(' ').length > lines.join(' ').length + final.length ? `${final}…` : final);
  }
  return lines;
}

/**
 * Draws the live OLED Android storefront preview screen for the currently inspected app.
 */
export function drawPhoneScreenCanvas(
  canvas: HTMLCanvasElement,
  app: AppRelease | null,
  iconImage: HTMLImageElement | null,
): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const accent = ACCENT_HEX[app?.accentColor || 'cyan'];

  // Background deep obsidian indigo gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0d1328');
  bg.addColorStop(0.45, '#090d1d');
  bg.addColorStop(1, '#060812');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient halo behind app icon
  const halo = ctx.createRadialGradient(w / 2, h * 0.29, 10, w / 2, h * 0.29, w * 0.56);
  halo.addColorStop(0, accent.glow);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h * 0.62);

  // Android status bar (time + battery silhouette, clear of pinhole camera)
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('9:41', 42, 48);

  // Minimal battery glyph
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, w - 76, 32, 34, 17, 4);
  ctx.stroke();
  ctx.fillStyle = '#22d3ee';
  drawRoundedRect(ctx, w - 72, 36, 23, 9, 2);
  ctx.fill();

  // Store header line
  ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
  ctx.font = '500 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ZenthioniX Store', w / 2, 106);

  if (!app) {
    const iconSize = 188;
    const iconX = (w - iconSize) / 2;
    const iconY = 210;

    // Studio monogram squircle
    const grad = ctx.createLinearGradient(iconX, iconY, iconX + iconSize, iconY + iconSize);
    grad.addColorStop(0, '#131d3a');
    grad.addColorStop(1, '#0a0f21');
    ctx.fillStyle = grad;
    drawRoundedRect(ctx, iconX, iconY, iconSize, iconSize, 42);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Clean Z mark
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(iconX + 52, iconY + 58);
    ctx.lineTo(iconX + iconSize - 52, iconY + 58);
    ctx.lineTo(iconX + 54, iconY + iconSize - 58);
    ctx.lineTo(iconX + iconSize - 52, iconY + iconSize - 58);
    ctx.stroke();

    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(iconX + iconSize - 52, iconY + 58, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(iconX + 54, iconY + iconSize - 58, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 42px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ZenthioniX', w / 2, 476);

    ctx.fillStyle = '#22d3ee';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText('Official APK Store', w / 2, 518);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.fillRect(72, 566, w - 144, 1.5);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('New signed releases', w / 2, 624);
    ctx.fillText('coming soon.', w / 2, 658);

    ctx.fillStyle = 'rgba(17, 22, 42, 0.9)';
    drawRoundedRect(ctx, 76, 738, w - 152, 64, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText('SHA-256 Verified Builds', w / 2, 777);

    // Home gesture pill
    ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
    drawRoundedRect(ctx, w / 2 - 64, h - 24, 128, 6, 3);
    ctx.fill();
    return;
  }

  // App icon squircle frame
  const iconSize = 188;
  const iconX = (w - iconSize) / 2;
  const iconY = 162;

  ctx.save();
  drawRoundedRect(ctx, iconX, iconY, iconSize, iconSize, 42);
  ctx.clip();

  if (iconImage && iconImage.complete && iconImage.naturalWidth > 0) {
    const scale = app.iconCropScale ?? 1.04;
    const dw = iconSize * scale;
    const dh = iconSize * scale;
    ctx.drawImage(iconImage, iconX - (dw - iconSize) / 2, iconY - (dh - iconSize) / 2, dw, dh);
  } else {
    const fallbackGrad = ctx.createLinearGradient(iconX, iconY, iconX + iconSize, iconY + iconSize);
    fallbackGrad.addColorStop(0, accent.soft);
    fallbackGrad.addColorStop(1, '#11162a');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(iconX, iconY, iconSize, iconSize);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 64px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getAppInitials(app.name), w / 2, iconY + iconSize / 2 + 2);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();

  // Crisp hairline border on icon squircle
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, iconX, iconY, iconSize, iconSize, 42);
  ctx.stroke();

  // App Name
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 40px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText((app.name || 'App').slice(0, 18), w / 2, 412);

  // Clean unboxed metadata row with typographic separators
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(`${app.version}  ·  ${app.fileSizeLabel}`, w / 2, 448);

  ctx.fillStyle = accent.main;
  ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(app.category, w / 2, 480);

  // Hairline divider
  ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.fillRect(46, 514, w - 92, 1.5);

  // Description summary
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '400 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  const descLines = wrapTextLines(ctx, app.description, w - 92, 3);
  descLines.forEach((line, i) => {
    ctx.fillText(line, 46, 558 + i * 30);
  });

  // Spec sheet rows
  const specY = 678;
  ctx.fillStyle = 'rgba(17, 22, 42, 0.92)';
  drawRoundedRect(ctx, 42, specY, w - 84, 152, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const rows: Array<[string, string]> = [
    ['Package', (app.packageId || 'com.zenthionix.app').slice(0, 26)],
    ['Requires', app.minAndroid || 'Android 9.0+'],
    ['Signature', 'Verified APK'],
  ];
  rows.forEach(([label, val], idx) => {
    const ry = specY + 42 + idx * 44;
    ctx.fillStyle = '#64748b';
    ctx.font = '500 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, 64, ry);
    ctx.fillStyle = idx === 2 ? '#22d3ee' : '#e2e8f0';
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(val, w - 64, ry);
    if (idx < rows.length - 1) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.fillRect(64, ry + 15, w - 128, 1);
    }
  });

  // Mock Android direct install button inside screen
  ctx.fillStyle = '#22d3ee';
  drawRoundedRect(ctx, 42, 868, w - 84, 68, 16);
  ctx.fill();
  ctx.fillStyle = '#070913';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Install ${app.version} APK`, w / 2, 910);

  // Subtle Android home gesture pill
  ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
  drawRoundedRect(ctx, w / 2 - 64, h - 24, 128, 6, 3);
  ctx.fill();
}
