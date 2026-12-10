import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type Row, rowWidth } from './cells.ts';
import { worldAt } from './engine.ts';
import { FRAMES, G, HOUR_FACES } from './glyphs.ts';
import { brand } from './palette.ts';
import { composeRoom, ROOM_COLS, ROOM_ROWS } from './room.ts';
import { livingCards } from './scenes/living-cards.ts';
import { teams } from './scenes/teams.ts';
import { composeSidebar, SIDEBAR_COLS } from './sidebar.ts';

const text = (row: Row) => row.map((s) => s.text).join('');

const SCENES = [teams, livingCards];

function sidebarAt(t: number, selection?: string, scene = livingCards) {
  const w = worldAt(scene, t);
  return composeSidebar(w, { height: ROOM_ROWS - 1, selection: selection ?? w.selection, tick: Math.floor(t / 100) });
}

test('the room holds 180 by 52 cells on every tick of every scene, whichever card is selected', () => {
  for (const scene of SCENES) {
    const ids = scene.initial.groups.flatMap((g) => g.cards.map((c) => c.id));
    for (let t = 0; t <= scene.durationMs; t += 100) {
      const w = worldAt(scene, t);
      for (const selection of t % 1000 ? [w.selection] : ids) {
        const { rows } = composeRoom(w, { t, selection });
        assert.equal(rows.length, ROOM_ROWS, `${scene.id} t=${t}`);
        rows.forEach((row, i) => assert.equal(rowWidth(row), ROOM_COLS, `${scene.id} ${selection} t=${t} row ${i}: ${text(row)}`));
      }
    }
  }
});

test('the key frame shows every living-card behaviour at once', () => {
  const { rows, hits } = sidebarAt(livingCards.keyFrameMs);
  const lines = rows.map(text);
  const card = (id: string) => {
    const { top, height } = hits.cards.find((h) => h.id === id)!;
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

test('each visible card is clickable and owns its own rows', () => {
  const { rows, hits } = sidebarAt(livingCards.keyFrameMs);
  assert.deepEqual(hits.cards.map((h) => h.id), ['atlas', 'scout', 'docs', 'notes', 'shim']);
  hits.cards.forEach((h, i) => {
    assert.match(text(rows[h.top]), new RegExp(` ${h.id} · `));
    if (i) assert.ok(hits.cards[i - 1].top + hits.cards[i - 1].height <= h.top);
  });
});

test('every figure, glyph, meter and bar explains itself on hover', () => {
  const figure = /[\u{e000}-\u{f8ff}\u{f0000}-\u{fffff}\u{2800}-\u{28ff}▁▃▄▅▆▇◉⇡⇣]/u;
  for (const [scene, t] of [teams, livingCards].flatMap((s) => [2000, 8000, s.keyFrameMs, 15000].map((t) => [s, t] as const))) {
    for (const row of sidebarAt(t, undefined, scene).rows) {
      for (const s of row) {
        const drawn = s.pixel && s.pixel.kind !== 'block';
        if (figure.test(s.text) || drawn) assert.ok(s.title, `t=${t} untitled ${JSON.stringify(s.text)} in: ${text(row)}`);
      }
    }
  }
});

const linesAt = (t: number, provider?: 'codex') => {
  const w = worldAt(teams, t);
  const { rows, hits } = composeSidebar(w, { height: ROOM_ROWS - 1, selection: w.selection, tick: 0, provider });
  return { w, rows, lines: rows.map(text), hits };
};
const roomAt = (t: number) => {
  const w = worldAt(teams, t);
  return composeRoom(w, { t, selection: w.selection }).rows;
};
/** The segment drawing cell `col` of a row. */
const cellAt = (row: Row, col: number) => {
  let c = 0;
  return row.find((s) => (c += [...s.text].length) > col)!;
};
const RAIL_CLAUDE = ' ─── Claude · w ──── Codex ──── Antigravity ──── Pi ─ ';
const RAIL_CODEX = ' ─── Codex ──── Claude · w ──── Antigravity ──── Pi ─ ';

test('the Teams key frame: the reviewer delegates while the pipeline sits on Review', () => {
  const { lines } = linesAt(teams.keyFrameMs);
  assert.ok(lines.some((l) => /^▎  forge ● ● ● ◉ Review 0m ○ ○ +14m🮇$/.test(l)), 'pipeline on Review');
  const band = lines.findIndex((l) => l.includes(G.subagents + ' subagents (2)'));
  assert.ok(band > 0 && lines[band].startsWith('▌'), 'the selected reviewer carries the band');
  assert.match(lines[band + 1], / explorer · trace rounding call sites +\$0\.\d\d▐$/);
  assert.match(lines[band + 3], / general · run the full gate +\$0\.\d\d▐$/);
  assert.ok(lines.includes(RAIL_CLAUDE), 'a Claude seat leads with Claude');
  const room = roomAt(teams.keyFrameMs).map(text);
  assert.match(room[0], /┳━━ forge · planner \(@tidy-heron\) ━+┳━━ forge · coder \(@bold-quill\) ━+$/);
  assert.match(room[26], /┣━━ forge · reviewer \(@calm-ridge\) ━+$/);
});

test('each hand-off queues on the recipient card, then lands in its pane', () => {
  const due = G.due + ' 1';
  assert.ok(!linesAt(2_900).lines.some((l) => l.includes(due)));
  assert.ok(linesAt(3_200).lines.some((l) => l.includes(due) && l.includes('implement the checkout tax plan')), 'queued for the coder');
  assert.ok(linesAt(3_200).lines.some((l) => l.includes('forge ● ● ◉ Implement 0m ○ ○ ○')));
  assert.ok(!linesAt(3_700).lines.some((l) => l.includes(due)), 'delivered');

  const coder = linesAt(4_000);
  assert.equal(coder.w.selection, 'coder');
  assert.ok(coder.lines.includes(RAIL_CODEX), 'the selected agent\'s provider leads the rail');
  assert.ok(coder.lines.some((l) => l.includes('ChatGPT Pro 200 · v0.175.0')));
  assert.match(roomAt(4_000).map(text).join('\n'), /› Type: AGENT_MESSAGE +┃?\n.*From: @planner/);

  const reviewer = linesAt(10_600);
  assert.equal(reviewer.w.selection, 'reviewer');
  assert.ok(reviewer.lines.includes(RAIL_CLAUDE));
  assert.match(roomAt(10_600).map(text).join('\n'), /❯ Type: AGENT_MESSAGE.*\n.*From: @coder/);

  assert.ok(linesAt(16_000).lines.some((l) => l.includes(G.done + ' done (2)  $0.62')), 'both subagents done');
  assert.ok(linesAt(16_800).lines.some((l) => l.includes(due)), 'the nit queues for the coder');
  assert.match(roomAt(17_200).map(text).join('\n'), /From: @reviewer, wants a reply/);
});

test('a provider pick shows its block without reordering the rail, and each tab hit sits on its chip', () => {
  const { rows, lines, hits } = linesAt(1_000, 'codex');
  const rail = lines.indexOf(RAIL_CLAUDE);
  assert.ok(rail > 0, 'the lead stays first');
  assert.equal(cellAt(rows[rail], 21).bg, brand.codex, 'the picked tab is filled');
  assert.ok(lines.some((l) => l.includes('ChatGPT Pro 200')));
  assert.deepEqual(
    hits.tabs.map((h) => [h.kind, h.top, lines[h.top].slice(h.left, h.left + h.width)]),
    [
      ['claude', rail, '─ Claude · w ─'],
      ['codex', rail, '─ Codex ─'],
    ],
  );
});

test('the active border rings the selected pane only', () => {
  const ACTIVE = '#7aa2f7';
  const rows = roomAt(5_000);
  // The coder pane holds columns 118..179 and rows 1..25; its bottom edge is the reviewer's title row.
  assert.equal(cellAt(rows[26], 170).fg, ACTIVE);
  assert.equal(cellAt(rows[10], 117).fg, ACTIVE);
  assert.notEqual(cellAt(rows[40], 117).fg, ACTIVE, 'the reviewer edge below it is plain');
  assert.notEqual(cellAt(rows[10], 54).fg, ACTIVE, 'the planner edge is plain');
});
