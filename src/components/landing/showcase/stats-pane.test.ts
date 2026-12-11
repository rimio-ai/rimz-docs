import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cells, type Row } from './cells.ts';
import { worldAt } from './engine.ts';
import { stats } from './scenes/stats.ts';
import { statsFrame, type StatsPane } from './stats-pane.ts';

const text = (row: Row) => row.map((s) => s.text).join('');

test('every range of the stats dashboard fits its pane whole, from 46 columns to the 113 cap', () => {
  // The page gives the pane 53 columns at 390 px, 49 at 768 and 65 at 1024, its last column kept clear.
  const frames = [2_000, 6_000, 10_000, 14_000].map((t) => worldAt(stats, t).windows[0].panes.dashboard as StatsPane);
  assert.deepEqual(
    frames.map((p) => p.range),
    [0, 1, 2, 3],
  );
  for (let width = 46; width <= 113; width++) {
    for (const height of [24, 51, 100]) {
      for (const pane of frames) {
        const rows = statsFrame(pane, width, height).map(text);
        for (const row of rows) assert.ok(cells(row.trimEnd()) <= width, `range ${pane.range} at ${width}x${height} cuts: ${JSON.stringify(row.trimEnd())}`);
        const title = rows.find((row) => row.startsWith('Spend per'))!.split(/ {2,}/)[0];
        assert.match(title, /^Spend per (hour|day|week)( · (today|last \d+ (days|weeks)))?$/, `range ${pane.range} at ${width}x${height}`);
      }
    }
  }
});

test('a narrow dashboard keeps the year heatmap while its rows allow', () => {
  // dashboard.rs::LADDER drops it only after the plot shrinks and the wordmark folds to one line.
  const pane = worldAt(stats, 6_000).windows[0].panes.dashboard as StatsPane;
  for (const [width, height] of [[49, 52], [53, 52], [65, 51]]) {
    assert.ok(statsFrame(pane, width, height).map(text).some((row) => row.includes('Token activity')), `${width}x${height}`);
  }
});
