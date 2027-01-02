import test from 'node:test';
import assert from 'node:assert/strict';
import { dockScroll } from '../../frontend/js/core/scroll-direction.js';

test('dock accumulates slow movement, ignores jitter and reveals on a short reversal', () => {
  const scroll = dockScroll();
  for (let y = 1; y < 42; y++) assert.equal(scroll(y, 1000), false);
  assert.equal(scroll(42, 1000), true);
  for (const y of [41, 42, 41, 43, 42, 41, 34]) assert.equal(scroll(y, 1000), true);
  assert.equal(scroll(33, 1000), false);
  for (const y of [34, 41, 39, 46, 42, 70, 69, 108]) assert.equal(scroll(y, 1000), false);
});
test('dock handles elastic overscroll, scroll boundaries and short pages', () => {
  const scroll = dockScroll();
  assert.equal(scroll(-200, 800), false);
  assert.equal(scroll(14, 800), false);
  assert.equal(scroll(90, 800), true);
  assert.equal(scroll(871, 800), false);
  assert.equal(scroll(800, 800), false);
  assert.equal(scroll(400, 800), false);
  assert.equal(scroll(450, 800), true);
  assert.equal(scroll(0, 800), false);
  assert.equal(scroll(100, 0), false);
});
test('layout shifts, horizontal gestures and dialogs pause distance tracking; routes reset it', () => {
  const scroll = dockScroll();
  assert.equal(scroll(27, 1000), false);
  assert.equal(scroll(180, 1300, 'pause'), false);
  assert.equal(scroll(208, 1300), false);
  assert.equal(scroll(220, 1300), true);
  assert.equal(scroll(130, 1300, 'pause'), true);
  assert.equal(scroll(126, 1300), true);
  assert.equal(scroll(510, 1300, 'show'), false);
  assert.equal(scroll(540, 1300), false);
});
