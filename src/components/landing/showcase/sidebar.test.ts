import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type Row, rowWidth } from './cells.ts';
import { worldAt } from './engine.ts';
import { FRAMES, HOUR_FACES } from './glyphs.ts';
import { composeRoom, ROOM_COLS, ROOM_ROWS } from './room.ts';
import { livingCards } from './scenes/living-cards.ts';
import { composeSidebar, SIDEBAR_COLS } from './sidebar.ts';

const text = (row: Row) => row.map((s) => s.text).join('');

function sidebarAt(t: number, selection?: string) {
  const w = worldAt(livingCards, t);
  return composeSidebar(w, { height: ROOM_ROWS - 1, selection: selection ?? w.selection, tick: Math.floor(t / 100) });
}

test('the room holds 180 by 52 cells on every tick of the loop', () => {
  for (let t = 0; t < livingCards.durationMs; t += 100) {
    const w = worldAt(livingCards, t);
    const { rows } = composeRoom(w, { t, selection: w.selection });
    assert.equal(rows.length, ROOM_ROWS, `t=${t}`);
    rows.forEach((row, i) => assert.equal(rowWidth(row), ROOM_COLS, `t=${t} row ${i}: ${text(row)}`));
  }
});

test('the sidebar holds 54 cells whichever card is selected', () => {
  for (const id of ['atlas', 'scout', 'docs', 'notes']) {
    for (let t = 0; t < livingCards.durationMs; t += 500) {
      const { rows } = sidebarAt(t, id);
      assert.equal(rows.length, ROOM_ROWS - 1);
      rows.forEach((row, i) => assert.equal(rowWidth(row), SIDEBAR_COLS, `${id} t=${t} row ${i}: ${text(row)}`));
    }
  }
});

test('the key frame shows every living-card behaviour at once', () => {
  const { rows, hits } = sidebarAt(livingCards.keyFrameMs);
  const lines = rows.map(text);
  const card = (id: string) => {
    const { top, height } = hits.find((h) => h.id === id)!;
    return lines.slice(top, top + height);
  };
  const docs = card('docs');
  assert.ok(docs.every((l) => l.startsWith('▌') && l.endsWith('▐')), 'docs is the selected card');
  assert.ok(FRAMES.compacting.includes([...docs[0]][1]), 'docs is compacting');
  assert.match(docs.join('\n'), /cache expires in 1m/);
  assert.match(card('atlas').join('\n'), /11\.8%/);
  assert.ok(card('scout').some((l) => l.includes(HOUR_FACES[0] + '  5m')), 'scout holds its cache');
  assert.match(card('notes').join('\n'), /◉ cache expired · .*~\$1\.40 to re-warm/);
  assert.ok(lines.includes(' ─── Claude · w ──── Codex ──── Antigravity ──── Pi ─ '), 'one rail tab per provider');
});

test('each clickable card owns its own rows', () => {
  const { rows, hits } = sidebarAt(livingCards.keyFrameMs);
  assert.deepEqual(hits.map((h) => h.id), ['atlas', 'scout', 'docs', 'notes']);
  hits.forEach((h, i) => {
    assert.match(text(rows[h.top]), new RegExp(` ${h.id} · `));
    if (i) assert.ok(hits[i - 1].top + hits[i - 1].height <= h.top);
  });
});

test('every figure, glyph, meter and bar explains itself on hover', () => {
  const figure = /[\u{e000}-\u{f8ff}\u{f0000}-\u{fffff}\u{2800}-\u{28ff}▁▃▄▅▆▇◉⇡⇣]/u;
  for (const t of [2000, 8000, livingCards.keyFrameMs, 15000]) {
    for (const row of sidebarAt(t).rows) {
      for (const s of row) {
        const drawn = s.pixel && s.pixel.kind !== 'block';
        if (figure.test(s.text) || drawn) assert.ok(s.title, `t=${t} untitled ${JSON.stringify(s.text)} in: ${text(row)}`);
      }
    }
  }
});
