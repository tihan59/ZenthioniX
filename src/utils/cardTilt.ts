export interface CardTiltRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CardTiltState {
  rotateX: number; // degrees
  rotateY: number; // degrees
  scale: number;
  sheenX: number; // 0..100 percentage
  sheenY: number; // 0..100 percentage
}

export const NEUTRAL_TILT_STATE: CardTiltState = {
  rotateX: 0,
  rotateY: 0,
  scale: 1,
  sheenX: 50,
  sheenY: 50,
};

export const DEFAULT_MAX_TILT_DEG = 7.5;
export const DEFAULT_HOVER_SCALE = 1.022;
export const CARD_PERSPECTIVE_PX = 950;

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function roundTo(val: number, decimals = 2): number {
  const factor = 10 ** decimals;
  const rounded = Math.round(val * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Compute smooth 3D perspective tilt angles and cursor-aligned specular sheen
 * from pointer coordinates inside a card's bounding box.
 */
export function computeTiltState(params: {
  pointerX: number;
  pointerY: number;
  rect: CardTiltRect;
  maxTiltDeg?: number;
  hoverScale?: number;
}): CardTiltState {
  const {
    pointerX,
    pointerY,
    rect,
    maxTiltDeg = DEFAULT_MAX_TILT_DEG,
    hoverScale = DEFAULT_HOVER_SCALE,
  } = params;

  if (rect.width <= 0 || rect.height <= 0) {
    return { ...NEUTRAL_TILT_STATE };
  }

  const ratioX = clamp((pointerX - rect.left) / rect.width, 0, 1);
  const ratioY = clamp((pointerY - rect.top) / rect.height, 0, 1);

  // Normalized offset in [-1, 1] relative to card center
  const normX = ratioX * 2 - 1;
  const normY = ratioY * 2 - 1;

  // Natural physical tilt: pushing top edge tilts top backward (+rotateX -> look toward cursor)
  // Using -normY for rotateX and +normX for rotateY lifts the opposite corners intuitively.
  const rotateX = roundTo(-normY * maxTiltDeg, 2);
  const rotateY = roundTo(normX * maxTiltDeg, 2);

  return {
    rotateX,
    rotateY,
    scale: roundTo(clamp(hoverScale, 1, 1.08), 3),
    sheenX: roundTo(ratioX * 100, 1),
    sheenY: roundTo(ratioY * 100, 1),
  };
}

export function buildCardTiltTransform(state: CardTiltState): string {
  return `perspective(${CARD_PERSPECTIVE_PX}px) rotateX(${state.rotateX}deg) rotateY(${state.rotateY}deg) scale3d(${state.scale}, ${state.scale}, 1)`;
}

export const NEUTRAL_TILT_TRANSFORM = buildCardTiltTransform(NEUTRAL_TILT_STATE);

export function buildCardSheenBackground(sheenX: number, sheenY: number, isDark = false): string {
  const alpha = isDark ? 0.14 : 0.22;
  return `radial-gradient(circle 280px at ${sheenX}% ${sheenY}%, rgba(34, 211, 238, ${alpha}), transparent 70%)`;
}
