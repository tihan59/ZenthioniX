import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARD_PERSPECTIVE_PX,
  NEUTRAL_TILT_STATE,
  NEUTRAL_TILT_TRANSFORM,
  buildCardSheenBackground,
  buildCardTiltTransform,
  computeTiltState,
} from './cardTilt.ts';

const rect = { left: 100, top: 200, width: 320, height: 240 };

test('computeTiltState returns neutral tilt when cursor is dead center', () => {
  const s = computeTiltState({
    pointerX: 260,
    pointerY: 320,
    rect,
    maxTiltDeg: 8,
    hoverScale: 1.02,
  });
  assert.equal(s.rotateX, 0);
  assert.equal(s.rotateY, 0);
  assert.equal(s.scale, 1.02);
  assert.equal(s.sheenX, 50);
  assert.equal(s.sheenY, 50);
});

test('computeTiltState tilts toward cursor in corners and clamps out-of-bounds pointers', () => {
  const topRight = computeTiltState({
    pointerX: 999,
    pointerY: -50,
    rect,
    maxTiltDeg: 8,
    hoverScale: 1.025,
  });
  assert.equal(topRight.rotateX, 8);
  assert.equal(topRight.rotateY, 8);
  assert.equal(topRight.sheenX, 100);
  assert.equal(topRight.sheenY, 0);

  const bottomLeft = computeTiltState({
    pointerX: 0,
    pointerY: 999,
    rect,
    maxTiltDeg: 8,
  });
  assert.equal(bottomLeft.rotateX, -8);
  assert.equal(bottomLeft.rotateY, -8);
  assert.equal(bottomLeft.sheenX, 0);
  assert.equal(bottomLeft.sheenY, 100);
});

test('computeTiltState guards zero-sized boxes safely', () => {
  const s = computeTiltState({
    pointerX: 50,
    pointerY: 50,
    rect: { left: 0, top: 0, width: 0, height: 0 },
  });
  assert.deepEqual(s, NEUTRAL_TILT_STATE);
});

test('buildCardTiltTransform produces valid CSS perspective + rotate + scale3d string', () => {
  const t = buildCardTiltTransform({
    rotateX: 4.5,
    rotateY: -3.25,
    scale: 1.022,
    sheenX: 25,
    sheenY: 75,
  });
  assert.equal(
    t,
    `perspective(${CARD_PERSPECTIVE_PX}px) rotateX(4.5deg) rotateY(-3.25deg) scale3d(1.022, 1.022, 1)`,
  );
  assert.equal(
    NEUTRAL_TILT_TRANSFORM,
    `perspective(${CARD_PERSPECTIVE_PX}px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)`,
  );
  assert.match(buildCardSheenBackground(30, 40, true), /30% 40%/);
});
