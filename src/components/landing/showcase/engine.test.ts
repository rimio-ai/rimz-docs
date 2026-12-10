import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type Scene, worldAt } from './engine.ts';

type W = { v: number; log: string[] };

const scene: Scene<W> = {
  id: 'probe',
  label: 'probe',
  caption: '',
  summary: '',
  durationMs: 1000,
  keyFrameMs: 500,
  initial: { v: 0, log: [] },
  beats: [
    { at: 400, apply: (w) => void (w.v = -1) },
    { at: 200, apply: (w) => void (w.v = 999) },
    { at: 100, apply: (w) => void w.log.push('a') },
  ],
  tweens: [
    { from: 200, to: 600, a: 10, b: 50, set: (w, v) => void (w.v = v) },
    { from: 700, to: 800, a: 1, b: 2, set: (w, v) => void (w.v = v) },
  ],
};

test('worldAt leaves the initial world untouched and repeats itself', () => {
  assert.deepEqual(worldAt(scene, 0), { v: 0, log: [] });
  assert.deepEqual(worldAt(scene, 150), { v: 0, log: ['a'] });
  assert.deepEqual(worldAt(scene, 150), worldAt(scene, 150));
  assert.deepEqual(scene.initial, { v: 0, log: [] });
});

test('a tween eases linearly and holds its end value', () => {
  assert.equal(worldAt(scene, 300).v, 20);
  assert.equal(worldAt(scene, 750).v, 1.5);
  assert.equal(worldAt(scene, 950).v, 2);
});

test('the later start wins, and a tween beats a beat that starts with it', () => {
  assert.equal(worldAt(scene, 200).v, 10);
  assert.equal(worldAt(scene, 500).v, -1);
});
