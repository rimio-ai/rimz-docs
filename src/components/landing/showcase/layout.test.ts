import assert from 'node:assert/strict';
import { test } from 'node:test';

import { layoutRects, parseLayout } from './layout.ts';
import { windowRects } from './room.ts';
import type { World } from './world.ts';

test('commas split columns, + tiles a column and / stacks one; kind prefixes drop', () => {
  assert.deepEqual(parseLayout('planner,coder+reviewer'), [
    { mode: 'stack', seats: ['planner'] },
    { mode: 'tiles', seats: ['coder', 'reviewer'] },
  ]);
  assert.deepEqual(parseLayout('claude:planner/pi:research,codex:coder'), [
    { mode: 'stack', seats: ['planner', 'research'] },
    { mode: 'stack', seats: ['coder'] },
  ]);
});

test('a stack gives its open seat the column and one row to each other seat, as the live forge window does', () => {
  // The live window: 159 cells including the left border, 62 rows including the status line.
  const columns = parseLayout('coder/scout,reviewer');
  assert.deepEqual(layoutRects(columns, 159, 62, (c) => (c.seats.includes('scout') ? 'coder' : c.seats[0])), [
    { id: 'coder', x: 1, y: 1, w: 78, h: 59 },
    { id: 'scout', x: 1, y: 61, w: 78, h: 1 },
    { id: 'reviewer', x: 80, y: 1, w: 79, h: 61 },
  ]);
  assert.deepEqual(
    layoutRects(columns, 159, 62, (c) => (c.seats.includes('scout') ? 'scout' : c.seats[0])).slice(0, 2),
    [
      { id: 'coder', x: 1, y: 1, w: 78, h: 1 },
      { id: 'scout', x: 1, y: 3, w: 78, h: 59 },
    ],
  );
});

test('tiles split a column evenly: a 2×2 room is four 62×25 panes', () => {
  const rects = layoutRects(parseLayout('a+b,c+d'), 126, 52, () => '');
  assert.deepEqual(
    rects.map(({ x, y, w, h }) => [x, y, w, h]),
    [
      [1, 1, 62, 25],
      [1, 27, 62, 25],
      [64, 1, 62, 25],
      [64, 27, 62, 25],
    ],
  );
});

test('selecting a stacked seat opens it; selecting elsewhere leaves the stack on its open seat', () => {
  const pane = { title: '', kind: 'claude' as const, lines: [] };
  const world = { windows: [{ layout: 'planner/coder,reviewer', open: ['planner'], panes: { planner: pane, coder: pane, reviewer: pane } }] } as unknown as World;
  const heights = (id: string) => Object.fromEntries(windowRects(world, id).rects.map((r) => [r.id, r.h]));
  assert.deepEqual(heights('coder'), { planner: 1, coder: 49, reviewer: 51 });
  assert.deepEqual(heights('reviewer'), { planner: 49, coder: 1, reviewer: 51 });
});
