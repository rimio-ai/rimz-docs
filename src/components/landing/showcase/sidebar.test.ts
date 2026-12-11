import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type Row, rowWidth } from './cells.ts';
import { worldAt } from './engine.ts';
import { FRAMES, G, HOUR_FACES } from './glyphs.ts';
import { brand, tone, type Kind } from './palette.ts';
import { composePane } from './pane.ts';
import { composeRoom, ROOM_COLS, ROOM_ROWS, windowRects } from './room.ts';
import { limits } from './scenes/limits.ts';
import { livingCards } from './scenes/living-cards.ts';
import { mixedCrew } from './scenes/mixed-crew.ts';
import { stats } from './scenes/stats.ts';
import { teams } from './scenes/teams.ts';
import { workflows } from './scenes/workflows.ts';
import { composeSidebar, SIDEBAR_COLS } from './sidebar.ts';
import type { World } from './world.ts';

const text = (row: Row) => row.map((s) => s.text).join('');

const SCENES = [teams, mixedCrew, livingCards, workflows, limits, stats];

test('every pane a scene shows as it plays opens on history, not an empty top', () => {
  for (const scene of SCENES) {
    const times = [scene.keyFrameMs, ...Array.from({ length: scene.durationMs / 500 + 1 }, (_, i) => i * 500)];
    for (const t of times) {
      const w = worldAt(scene, t);
      const { panes, rects } = windowRects(w, w.selection);
      for (const r of rects.filter((r) => r.h > 1)) {
        const rows = composePane(panes[r.id], r.w, r.h, { tick: 0, active: false }).map(text);
        const top = rows.findIndex((row) => row.trim());
        assert.ok(top <= 8, `${scene.id} t=${t} ${r.id}: ${top} empty rows on top`);
      }
    }
  }
});

function sidebarAt(t: number, selection?: string, scene = livingCards) {
  const w = worldAt(scene, t);
  return composeSidebar(w, { height: ROOM_ROWS - 1, selection: selection ?? w.selection, tick: Math.floor(t / 100) });
}

/** The tablet and phone rooms: the selected pane beside the sidebar, then under it. */
const NARROW = [
  { cols: 107, rows: ROOM_ROWS },
  { cols: SIDEBAR_COLS, rows: ROOM_ROWS * 2 },
];

test('the room holds its size on every tick of every scene, whichever card is selected', () => {
  for (const scene of SCENES) {
    const ids = scene.initial.groups.flatMap((g) => g.cards.map((c) => c.id));
    for (let t = 0; t <= scene.durationMs; t += 100) {
      const w = worldAt(scene, t);
      const sizes = [{ cols: ROOM_COLS, rows: ROOM_ROWS }, ...(t % 500 ? [] : NARROW)];
      for (const selection of t % 1000 ? [w.selection] : ids) {
        for (const size of sizes) {
          const { rows } = composeRoom(w, { t, selection, size });
          const at = `${scene.id} ${size.cols}x${size.rows} ${selection} t=${t}`;
          assert.equal(rows.length, size.rows, at);
          rows.forEach((row, i) => assert.equal(rowWidth(row), size.cols, `${at} row ${i}: ${text(row)}`));
        }
      }
    }
  }
});

test('no pane text touches the room’s right edge: its last column stays clear, like a terminal’s padding', () => {
  for (const scene of SCENES) {
    for (let t = 0; t <= scene.durationMs; t += 1000) {
      const w = worldAt(scene, t);
      for (const size of [{ cols: ROOM_COLS, rows: ROOM_ROWS }, ...NARROW]) {
        composeRoom(w, { t, selection: w.selection, size }).rows.forEach((row, i) => {
          // A phone stacks the sidebar, full width, over the panes.
          if (size.cols === SIDEBAR_COLS && i < ROOM_ROWS) return;
          const last = cellAt(row, size.cols - 1);
          assert.ok(!last.text.trim() || last.pixel?.kind === 'box', `${scene.id} ${size.cols}x${size.rows} t=${t} row ${i}: ${text(row)}`);
        });
      }
    }
  }
});

test('below desktop width the work area keeps the selected pane’s column at desktop heights, beside the sidebar and then under it', () => {
  const ACTIVE = '#7aa2f7';
  const t = 5_000;
  const w = worldAt(teams, t);
  const wide = composeRoom(w, { t, selection: 'coder' });
  const { panes } = windowRects(w, 'coder');
  // Each column here meets the room's right edge, which keeps its last cell clear.
  const paneText = (id: string, cols: number) => composePane(panes[id], cols - 1, 25, { tick: 50, active: id === 'coder' }).map((row) => text(row) + ' ');

  const sidebar = composeSidebar(w, { height: ROOM_ROWS - 1, selection: 'coder', tick: 50 }).rows.map(text);

  const tablet = composeRoom(w, { t, selection: 'coder', size: NARROW[0] });
  assert.deepEqual(tablet.hits, wide.hits, 'the cards and tabs keep their cells');
  assert.match(text(tablet.rows[0]), /coder/);
  assert.doesNotMatch(text(tablet.rows[0]), /planner/, 'the planner’s column is not shown');
  const width = 107 - SIDEBAR_COLS - 1;
  const beside = [...paneText('coder', width), '', ...paneText('reviewer', width)];
  for (let r = 1; r < ROOM_ROWS; r++) {
    assert.ok(text(tablet.rows[r]).startsWith(sidebar[r - 1]), `row ${r} starts with the sidebar`);
    if (r === 26) assert.match(text(tablet.rows[r]), /forge · reviewer/, 'the reviewer keeps its seat under the coder');
    else assert.ok(text(tablet.rows[r]).endsWith(beside[r - 1]), `row ${r} ends with the column`);
  }
  assert.equal(cellAt(tablet.rows[10], SIDEBAR_COLS).fg, ACTIVE);

  const phone = composeRoom(w, { t, selection: 'coder', size: NARROW[1] });
  assert.deepEqual(phone.hits, wide.hits);
  assert.deepEqual(phone.rows.slice(1, ROOM_ROWS).map(text), sidebar);
  assert.match(text(phone.rows[ROOM_ROWS]), /^━━ forge · coder/, 'the column’s title rides the border under the sidebar');
  assert.equal(cellAt(phone.rows[ROOM_ROWS], 0).fg, ACTIVE);
  const under = phone.rows.slice(ROOM_ROWS + 1).map(text);
  assert.deepEqual(under.slice(0, 25), paneText('coder', SIDEBAR_COLS));
  assert.match(under[25], /forge · reviewer/);
  assert.deepEqual(under.slice(26), paneText('reviewer', SIDEBAR_COLS));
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

test('a native compaction joins the stats row once a fresh reading lands; a cache’s last minute counts in seconds', () => {
  const card = (w: World, id: string) => {
    const { rows, hits } = composeSidebar(w, { height: ROOM_ROWS - 1, selection: w.selection, tick: 0 });
    const { top, height } = hits.cards.find((h) => h.id === id)!;
    return rows.slice(top, top + height).map(text);
  };
  assert.ok(!card(worldAt(livingCards, 12_000), 'atlas').some((l) => l.includes('↻')), 'compacted and unmeasured: no stats row');
  assert.ok(card(worldAt(livingCards, 14_500), 'atlas').some((l) => l.includes('% · ↻ 1')), 'the first reading after it');
  const w = worldAt(livingCards, 9_000);
  const docs = w.groups.flatMap((g) => g.cards).find((c) => c.id === 'docs')!;
  docs.cache!.ageSec = docs.cache!.ttlSec - 41.5;
  assert.ok(card(w, 'docs').some((l) => l.includes(G.timer + ' cache expires in 42s')));
});

test('? for help floats RimZ’s key and glyph legend bottom-right over the cards, just above the dashboard', () => {
  const w = worldAt(livingCards, livingCards.keyFrameMs);
  const opts = { height: ROOM_ROWS - 1, selection: w.selection, tick: 0 };
  const closed = composeSidebar(w, opts);
  const shut = closed.rows.map(text);
  const { left, top: at, width } = closed.hits.help;
  assert.equal([...shut[at]].slice(left, left + width).join(''), '? for help', 'the hit sits on the footer');
  const open = composeSidebar(w, { ...opts, help: true });
  const lines = open.rows.map(text);
  const top = lines.findIndex((l) => l.includes('╭ help '));
  assert.deepEqual(open.hits.legend, { top, left: SIDEBAR_COLS - 45, width: 45, height: 28 }, 'the legend hit covers the box');
  const box = lines.slice(top, top + 28).map((l) => [...l].slice(SIDEBAR_COLS - 45).join(''));
  assert.match(box[0], /^╭ help ─{37}╮$/);
  assert.match(box[1], /^│ keys {38}│$/);
  assert.match(box[2], /^│ {3}\/ {4}search {9}. Esc {3}clear {7}│$/u);
  assert.match(box[3], /^│ . j\/k {2}cards\/entries {2}. J\/K {3}worktrees {3}│$/u);
  assert.match(box[17], /^│ filter {36}│$/);
  assert.match(box[21], /^│ . fz {3}sleeping {7}. fn {4}needs you {3}│$/u);
  assert.match(box[24], /^│ . alt p sidebar {27}│$/u);
  assert.match(box[26], /^│ ⚠ notices {3}rimz doctor {19}│$/);
  assert.match(box[27], /^╰─{12} any key to close ─{13}╯$/);
  assert.equal(lines[top + 29], RAIL_CLAUDE, 'the provider rail opens right under it');
  lines.forEach((l, i) => {
    if (i < top || i >= top + 28) assert.equal(l, shut[i], `row ${i} is untouched`);
    else assert.equal([...l].slice(0, SIDEBAR_COLS - 45).join(''), [...shut[i]].slice(0, SIDEBAR_COLS - 45).join(''), `row ${i} keeps the cards on its left`);
  });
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
  for (const [scene, t] of SCENES.flatMap((s) => [2000, 8000, s.keyFrameMs, 15000].map((t) => [s, t] as const))) {
    for (const row of sidebarAt(t, undefined, scene).rows) {
      for (const s of row) {
        const drawn = s.pixel && s.pixel.kind !== 'block';
        if (figure.test(s.text) || drawn) assert.ok(s.title, `t=${t} untitled ${JSON.stringify(s.text)} in: ${text(row)}`);
      }
    }
  }
});

test('every card and provider tab on screen has a keyboard button named in plain words', () => {
  for (const scene of SCENES) {
    for (const t of [0, scene.keyFrameMs, scene.durationMs]) {
      const w = worldAt(scene, t);
      const { rows, hits } = composeSidebar(w, { height: ROOM_ROWS - 1, selection: w.selection, tick: 0 });
      const lines = rows.map(text);
      for (const c of w.groups.flatMap((g) => g.cards)) {
        if (!lines.some((l) => l.includes(' ' + c.handle + ' · ' + c.model + ' · '))) continue;
        const hit = hits.cards.find((h) => h.id === c.id);
        assert.ok(hit, `${scene.id} t=${t}: ${c.id} has no button`);
        assert.ok(hit.label.startsWith(c.handle + ', ' + c.model + ', '), hit.label);
      }
      const tabs = w.providers.filter((p) => p.block && lines.some((l) => l.includes(' ' + p.label + ' ')));
      assert.deepEqual(hits.tabs.map((h) => h.label).sort(), tabs.map((p) => p.label + ' usage').sort(), `${scene.id} t=${t}`);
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
  assert.ok(lines.some((l) => /^▎  forge ● ● ● ◉ Review 1s ○ ○ +14m🮇$/.test(l)), 'pipeline on Review');
  const band = lines.findIndex((l) => l.includes(G.subagents + ' subagents (2)'));
  assert.ok(band > 0 && lines[band].startsWith('▌'), 'the selected reviewer carries the band');
  assert.match(lines[band + 1], / explorer · trace rounding call sites +\$0\.\d\d▐$/);
  assert.match(lines[band + 3], / general · run the full gate +\$0\.\d\d▐$/);
  assert.ok(lines.includes(RAIL_CLAUDE), 'a Claude seat leads with Claude');
  const room = roomAt(teams.keyFrameMs).map(text);
  assert.match(room[0], /┳━━ forge · planner \(@tidy-heron\) ━+┳━━ forge · coder \(@bold-quill\) ━+$/);
  assert.match(room[26], /┣━━ forge · reviewer \(@calm-ridge\) ━+$/);
});

test('each stage flip to another seat lands as a STAGE notice in its pane, and the seats message each other', () => {
  const userLines = (w: World, id: string) => {
    const p = w.windows[0].panes[id];
    return p.kind === 'shell' || p.kind === 'stats' ? [] : p.lines.filter((l) => l.kind === 'user').map((l) => l.text);
  };
  const flips: string[] = [];
  let before = worldAt(teams, 0);
  for (let t = 100; t <= teams.durationMs; t += 100) {
    const w = worldAt(teams, t);
    const [from, to] = [before.groups[0].pipeline!, w.groups[0].pipeline!];
    if (to.stage !== from.stage) {
      const head = from.stages[from.stage] + ' -> ' + to.stages[to.stage];
      flips.push(head);
      const landed = userLines(w, to.owner).slice(userLines(before, to.owner).length);
      if (to.owner === from.owner) assert.deepEqual(landed, [], head + ': a seat flipping to its own stage wakes nobody');
      else assert.ok(landed.some((l) => l.startsWith('Type: STAGE\nFrom: @rimz\nContent:\n') && l.includes(' flipped the stage ' + head + '. ')), head);
    }
    before = w;
  }
  assert.deepEqual(flips, ['Plan -> Implement', 'Implement -> Review', 'Review -> Submit']);
  const end = worldAt(teams, teams.durationMs);
  assert.ok(userLines(end, 'planner').some((l) => l.startsWith('Type: AGENT_MESSAGE\nFrom: @coder, wants a reply\n')), 'the coder asks the planner');
  assert.ok(userLines(end, 'coder').some((l) => l.startsWith('Type: AGENT_MESSAGE\nFrom: @planner\n')), 'the planner answers');

  const coder = linesAt(4_000);
  assert.equal(coder.w.selection, 'coder');
  assert.ok(coder.lines.includes(RAIL_CODEX), 'the selected agent\'s provider leads the rail');
  assert.ok(coder.lines.some((l) => l.includes('ChatGPT Pro 200 · v0.175.0')));
  assert.ok(coder.lines.some((l) => l.includes('forge ● ● ◉ Implement 1s ○ ○ ○')));
  assert.match(roomAt(4_000).map(text).join('\n'), /› Type: STAGE +┃?\n.*From: @rimz/);
  assert.equal(linesAt(10_400).w.selection, 'reviewer');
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
      ['antigravity', rail, '─ Antigravity ─'],
      ['pi', rail, '─ Pi ─'],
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
const crewAt = (t: number, provider?: Kind) => {
  const w = worldAt(mixedCrew, t);
  const { rows, hits } = composeSidebar(w, { height: ROOM_ROWS - 1, selection: w.selection, tick: 0, provider });
  return { w, rows, lines: rows.map(text), hits, room: composeRoom(w, { t, selection: w.selection }).rows.map(text) };
};

test('the Mixed crew key frame shows all four native panes at once, tiled 2×2', () => {
  const { room } = crewAt(mixedCrew.keyFrameMs);
  const area = room.map((l) => [...l].slice(SIDEBAR_COLS).join(''));
  const left = area.map((l) => [...l].slice(0, 64).join(''));
  const right = area.map((l) => [...l].slice(64).join(''));
  assert.match(area[0], /┳━━ claude \(@keen-otter\) ━+┳━━ codex \(@brisk-lark\) ━+$/);
  assert.match(area[26], /┣━━ pi \(@quiet-fern\) ━+╋━━ antigravity \(@pale-comet\) ━+$/);
  const top = (side: string[]) => side.slice(1, 26).join('\n');
  const bottom = (side: string[]) => side.slice(27).join('\n');
  assert.match(top(left), /⏵⏵ auto mode on/, 'Claude Code, top left');
  assert.match(bottom(left), /↑38k ↓4\.6k R318k CH89\.1% \$0\.430 15\.3%\/400k \(auto\)  gpt-6\.2-sol/, "Pi's footer, bottom left");
  assert.match(top(right), /GPT-6-Astra xhigh · Working · \+94 -7/, 'Codex, top right');
  assert.match(bottom(right), /Antigravity CLI 1\.5\.28/, 'Antigravity, bottom right');
  assert.match(bottom(right), /auto · rimz-reviewer-3f8c21a9d04e \(Gemini 4 Neon · xhigh\)/);
});

test('each selection beat leads the rail with its agent’s provider and shows that block', () => {
  const expect: [number, string, RegExp][] = [
    [0, 'planner', /Claude Max · v2\.1\.341/],
    [3_000, 'research', /OpenAI API Key · v1\.9\.0/],
    [6_800, 'coder', /ChatGPT Pro 200 · v0\.175\.0/],
    [8_000, 'reviewer', /Google AI Ultra · v1\.5\.28/],
    [11_000, 'planner', /Claude Max · v2\.1\.341/],
  ];
  for (const [t, id, header] of expect) {
    const { w, lines } = crewAt(t);
    assert.equal(w.selection, id, `t=${t}`);
    assert.ok(lines.some((l) => header.test(l)), `t=${t}: ${header}`);
  }
  const reviewer = crewAt(8_000).lines;
  assert.ok(reviewer.includes(' ─── Antigravity ──── Claude · w ──── Codex ──── Pi ─ '));
  assert.ok(reviewer.some((l) => /^ +5h .*2h12m $/.test(l)) && reviewer.some((l) => /^ +7d .*5d01h $/.test(l)), 'Gemini 5h and 7d windows');
});

test('Pi on an API key drains a dollar budget, with no windows or credits', () => {
  const { rows, lines } = crewAt(3_000);
  const api = lines.findIndex((l) => /^ +api .* \$312 $/.test(l));
  assert.ok(api > 0, 'the api row shows $312 left');
  assert.ok(rows[api].some((s) => s.title === 'API budget: $312 of $500 left this month'));
  assert.ok(!lines.some((l) => /^ +(5h|7d) /.test(l)), 'no subscription windows');
  assert.ok(!lines.some((l) => l.includes('OpenAI API Key') && l.includes(G.autoCredit)), 'no reset credits');
});

test('every provider tab shows its block when picked', () => {
  const headers: [Kind, RegExp][] = [
    ['claude', /Claude Max · v2\.1\.341/],
    ['codex', /ChatGPT Pro 200 · v0\.175\.0/],
    ['antigravity', /Google AI Ultra · v1\.5\.28/],
    ['pi', /OpenAI API Key · v1\.9\.0/],
  ];
  assert.deepEqual(crewAt(1_000).hits.tabs.map((h) => h.kind), ['claude', 'codex', 'antigravity', 'pi']);
  for (const [kind, header] of headers) assert.ok(crewAt(1_000, kind).lines.some((l) => header.test(l)), kind);
});

test('the planner’s question turns its card to ? and the cockpit counts it, until it is answered', () => {
  const card = (t: number) => {
    const { lines, hits } = crewAt(t);
    const { top, height } = hits.cards.find((h) => h.id === 'planner')!;
    return { card: lines.slice(top, top + height), cockpit: lines.find((l) => l.includes(G.ask))! };
  };
  const before = card(10_900);
  assert.ok(!before.card[0].includes(G.ask));
  assert.ok(before.cockpit.includes(G.ask + ' 0'));
  const asking = card(11_000);
  assert.ok(asking.card[0].startsWith('▌' + G.ask + ' planner · '), 'the ? head');
  assert.match(asking.card[1], /^▌  Stream rows, or buffer each page\? \+1 +▐$/);
  assert.ok(asking.cockpit.includes(G.ask + ' 1'));
  const answered = card(14_000);
  assert.ok(!answered.card[0].includes(G.ask));
  assert.match(answered.card[1], /ship streaming CSV export for the ledger/);
  assert.ok(answered.cockpit.includes(G.ask + ' 0'));
});

test('the four CLIs message each other through RimZ', () => {
  const at = (t: number) => crewAt(t).room.join('\n');
  assert.ok(crewAt(400).lines.some((l) => l.includes(G.due + ' 1')), 'queued for research');
  assert.match(at(800), /┃ Type: AGENT_MESSAGE .*\n.*┃ From: @planner, wants a reply/);
  assert.match(at(6_000), /❯ Type: AGENT_MESSAGE.*\n.*From: @research/);
  assert.match(at(6_800), /› Type: AGENT_MESSAGE.*\n.*From: @planner/);
  assert.match(at(16_000), /From: @reviewer/);
});

test('a Codex diff line wider than a phone’s pane wraps by character under its gutter, as Codex does', () => {
  const w = worldAt(teams, teams.durationMs);
  const coder = w.windows.flatMap((win) => Object.values(win.panes)).find((p) => 'lines' in p && p.lines.some((l) => 'diff' in l && l.diff))!;
  const lines = composePane(coder, 53, 300, { tick: 0, active: false }).map(text);
  const at = lines.findIndex((l) => l.startsWith('    19 +'));
  const context = lines.findIndex((l) => l.startsWith('    18 '));
  // diff_render.rs::render_wrapped_diff_line: the sign on the first row only, then the gutter's width plus two in blanks.
  assert.equal(lines[at], '    19 +  return sum(lines.map((l) => round(l.cents *');
  assert.equal(lines[at + 1], '         rate)));'.padEnd(53));
  assert.equal(lines[context], '    18  export function taxFor(lines: Line[], rate: n');
  assert.equal(lines[context + 1].trimEnd(), '        umber) {');
});

const flowAt = (t: number) => {
  const w = worldAt(workflows, t);
  const { rows, hits } = composeRoom(w, { t, selection: w.selection });
  const room = rows.map(text);
  const { rects } = windowRects(w, 'steward');
  const term = rects.find((r) => r.id === 'term')!;
  const shell = room.slice(term.y, term.y + term.h).map((l) => [...l].slice(SIDEBAR_COLS + term.x, SIDEBAR_COLS + term.x + term.w).join(''));
  const sidebar = room.map((l) => [...l].slice(0, SIDEBAR_COLS).join(''));
  const card = (id: string) => {
    const { top, height } = hits.cards.find((h) => h.id === id)!;
    return sidebar.slice(top, top + height);
  };
  return { w, room, shell, sidebar, card };
};

test('the Workflows key frame: run strips, a waiting and booking steward, and a sleeping watcher', () => {
  const { sidebar, card } = flowAt(workflows.keyFrameMs);
  assert.ok(sidebar.some((l) => /^ {3}ship ◉ coder 1h28m +1h56m $/.test(l)), 'the ship strip leaves its state to the coder card');
  assert.ok(sidebar.some((l) => l.includes(' merge-lane ' + G.ciPassing + ' #91 ') && l.endsWith(G.prQueue + ' main ')), 'an open PR in the merge queue');
  assert.ok(sidebar.some((l) => /^ {3}land ◉ merge queue watching 39m +41m $/.test(l)));
  const steward = card('steward');
  assert.ok(FRAMES.delegating.includes([...steward[0]][1]), 'a workflow report owed keeps the steward delegating');
  assert.match(steward[1], /^▌  wakes when workflow ship ends +▐$/);
  assert.match(steward[4], new RegExp('^▌  ' + G.waits + ' waits \\(1\\) · ' + G.booked + ' booked \\(2\\) +1 running▐$'));
  assert.ok(steward[5].includes(G.signal + ' workflow · ship') && steward[5].endsWith(HOUR_FACES[7] + '  1h▐'));
  assert.match(steward[6], /^▌ {4}⣾ bumper · deps bump +<1m▐$/);
  assert.deepEqual(steward.slice(7).map((l) => l.trim()), ['▌    ' + G.booked + ' writer · changelog                            ▐', '▌      once at 2026-12-11 07:00                      ▐'].map((l) => l.trim()));
  const watcher = card('watcher');
  assert.ok(watcher[0].startsWith('▎' + G.sleeping + ' watcher · '), 'the moon head');
  assert.match(watcher[1], /wakes in 29m/);
  assert.ok(watcher.some((l) => l.includes(G.timer + ' timer · in 29m')) && watcher.some((l) => l.includes(G.signal + ' signal · pr.merged')));
  assert.ok(sidebar.some((l) => l.includes(G.sleeping + ' 1')), 'the cockpit counts one sleeper');
  assert.ok(card('bumper')[0].includes(' bumper · Haiku 4.5 · '), 'the booked launch has its own card');
});

test('the check-in wakes the watcher, which opens in the stack and sleeps again on a fresh one', () => {
  const before = flowAt(5_500);
  assert.match(before.card('watcher')[1], /wakes in 1m/);
  assert.match(before.room[50], /┣━━ watcher \(@amber-heron\) ━+┫/);
  assert.match(before.room[51], /┃› Ask Codex to do anything +┃/, 'the collapsed watcher keeps its cursor row, the composer');
  const woken = flowAt(6_000);
  assert.ok(FRAMES.working.includes([...woken.card('watcher')[0]][1]));
  assert.ok(!woken.card('watcher').some((l) => l.includes(' timer · ')), 'the fired timer is consumed');
  assert.match(woken.room[0], /┳━━ steward \(@still-brook\) ━+┳━━ bash /);
  assert.match(woken.room[1], /┃❯ +┃/, 'the collapsed steward keeps its prompt row');
  assert.match(woken.room[2], /┣━━ watcher \(@amber-heron\) ━+┫/);
  assert.match(woken.room.join('\n'), /› Type: WAIT .*\n.*From: @rimz.*\n.*Content:.*\n.*waited 30m \[watch-quiet-fern\]/);
  const asleep = flowAt(7_400).card('watcher');
  assert.ok(asleep[0].includes(G.sleeping + ' watcher'));
  assert.match(asleep[1], /wakes in 30m/);
});

test('the booking fires at 02:00, and the run\'s report wakes the steward when ship ends', () => {
  const before = flowAt(7_900).card('steward');
  assert.ok(before[4].startsWith('▌  ' + G.waits + ' 1 · ' + G.booked + ' 2 ') && before[4].endsWith('once at 2026-12-11 02:00▐'), 'the long title yields to the next booking');
  assert.ok(!flowAt(7_900).w.groups[0].cards.some((c) => c.id === 'bumper'));
  assert.ok(flowAt(13_900).sidebar.some((l) => l.includes('ship ◉ coder')));
  const ended = flowAt(14_000);
  assert.ok(!ended.sidebar.some((l) => l.includes('ship ◉')), 'a run that ends drops its strip');
  const steward = ended.card('steward');
  assert.ok(FRAMES.working.includes([...steward[0]][1]));
  assert.ok(steward[4].startsWith('▌  ' + G.booked + ' booked (2) ') && !steward.some((l) => l.includes(' workflow · ')));
  assert.match(ended.room.join('\n'), /❯ Type: WORKFLOW_REPORT.*\n.*From: @rimz.*\n.*Content:.*\n.*workflow run wf_[0-9a-f]{32} \(ship\)/);
});

test('the shell pane prints rimz workflow show and rimz loop list in their own columns', () => {
  const { shell } = flowAt(workflows.keyFrameMs);
  const width = shell[0].length;
  const step = shell.find((l) => l.includes('coder  @swift-otter'))!;
  assert.deepEqual([step.indexOf('3'), step.indexOf('▸'), step.indexOf('agent'), step.indexOf('coder')], [4, 6, 9, 19], 'index, glyph, kind and subject at columns 5, 7, 10 and 20');
  assert.ok(step.endsWith(' 1h12m '), 'the duration ends a cell short of the right edge');
  assert.equal(shell[shell.indexOf(step) + 1].indexOf('running · mid-turn since 01:43'), 19);
  assert.ok(shell.includes('ship · running 1h40m'.padEnd(width)));
  const at = shell.findIndex((l) => l.startsWith('$ rimz loop list'));
  assert.deepEqual(
    shell.slice(at + 1, at + 14).map((l) => l.trimEnd()),
    [
      '~/code/harbor · room open · 4 tasks · next: bump in 2m',
      '',
      'ROUTINE',
      '  NAME  RUNS               NEXT    ACTION         LAST',
      '  lint  cron `30 * * * *`  in 32m  run make lint  ✓ 28m ago',
      '',
      'WAITING' + ' '.repeat(width - 27) + 'one-offs, fire once',
      '  NAME   WAITING FOR                           THEN',
      '  bump   once at 2026-12-11 02:00 · deps bump  launch bumper',
      '  notes  once at 2026-12-11 07:00 · changelog  launch writer',
      '',
      'WAKE-UPS  1 wait · all healthy · rimz loop list --all',
      '$',
    ],
  );
  const typing = flowAt(6_500).shell;
  assert.equal(typing.findLastIndex((l) => l.trim() !== ''), typing.findIndex((l) => l.startsWith('$ rimz loop list')), 'no prompt while the command runs');
});

const limitsAt = (t: number) => {
  const w = worldAt(limits, t);
  const room = composeRoom(w, { t, selection: w.selection }).rows.map(text);
  const { rects } = windowRects(w, 'coder');
  const pane = (id: string) => {
    const r = rects.find((x) => x.id === id)!;
    return room.slice(r.y, r.y + r.h).map((l) => [...l].slice(SIDEBAR_COLS + r.x, SIDEBAR_COLS + r.x + r.w).join(''));
  };
  const { rows, hits } = composeSidebar(w, { height: ROOM_ROWS - 1, selection: w.selection, tick: 0 });
  const sidebar = rows.map(text);
  const card = (id: string) => {
    const { top, height } = hits.cards.find((h) => h.id === id)!;
    return sidebar.slice(top, top + height);
  };
  const bar = (label: string) => {
    const row = rows.find((r) => r.some((s) => s.text === label.padEnd(3)))!;
    const drawn = row.find((s) => s.pixel?.kind === 'budget')!.pixel!;
    return { text: text(row), spec: drawn.kind === 'budget' ? drawn.spec : undefined! };
  };
  return { w, coder: pane('coder'), shell: pane('shell'), sidebar, card, bar, tabs: hits.tabs };
};

test('Limits: the 5h runs dry, the coder parks, a credit refills the windows, and RimZ types continue after the deadline', () => {
  const first = (from: number, pred: (s: ReturnType<typeof limitsAt>) => boolean) => {
    for (let t = from; t <= limits.durationMs; t += 100) if (pred(limitsAt(t))) return t;
    assert.fail('never');
  };
  const paused = (s: ReturnType<typeof limitsAt>) => s.card('coder')[0].includes(G.paused + ' coder · ');
  const start = limitsAt(0);
  assert.equal(start.bar('5h').spec.remaining, 6);
  assert.ok(start.bar('5h').text.includes(G.reset + '  0h15m'), start.bar('5h').text);
  assert.ok(start.sidebar.some((l) => l.includes(G.autoCredit + ' 2 · 18h')), 'two credits, the nearest out within a day of the 5h reset');

  const dry = first(0, (s) => s.bar('5h').spec.remaining === 0);
  const parked = first(0, paused);
  const redeemed = first(0, (s) => s.sidebar.some((l) => l.includes(G.autoCredit + ' 1 · 6d')));
  const typed = first(0, (s) => s.coder.some((l) => l.startsWith('❯ continue ')));
  const resumed = first(parked, (s) => !paused(s));
  assert.ok(0 < dry && dry <= parked && parked < redeemed && redeemed < typed && typed <= resumed, [dry, parked, redeemed, typed, resumed].join(' '));

  const park = limitsAt(parked);
  assert.match(park.card('coder')[1], /^▌  You've hit your usage limit +▐$/);
  assert.ok(park.sidebar.some((l) => l.includes(G.paused + ' 1')), 'the cockpit counts the parked agent');
  assert.ok(park.coder.some((l) => l.includes("You've hit your usage limit")));

  const refill = limitsAt(redeemed);
  assert.deepEqual(refill.coder, limitsAt(redeemed - 100).coder, 'the redeem types nothing into the pane');
  assert.equal(refill.bar('5h').spec.remaining, 100);
  assert.ok(refill.bar('5h').text.includes(G.reset), 'the refilled 5h keeps its countdown');
  assert.equal(refill.bar('7d').spec.remaining, 100);
  assert.deepEqual(refill.bar('7d').spec.ticks?.map((t) => t.remaining), [42], 'the Fable cap is not refilled');

  const waiting = limitsAt(typed - 100);
  assert.ok(paused(waiting), 'parked until RimZ types');
  assert.ok(!waiting.bar('5h').text.includes(G.reset), 'past its reset, the 5h reads full with no countdown until it starts again');
  const prompt = limitsAt(typed).coder;
  assert.ok(!prompt.some((l) => l.includes('Type: ')), 'a bare continue, no envelope');
});

test('Limits: the scene steps the dashboard through every provider while W: and M: hold', () => {
  const views = [8_500, 9_500, 12_500, 15_500, 18_500].map(limitsAt);
  assert.deepEqual(views.map((v) => v.tabs.find((h) => h.shown)?.kind), ['claude', 'codex', 'antigravity', 'pi', 'claude']);
  const shows = (i: number, s: string) => assert.ok(views[i].sidebar.some((l) => l.includes(s)), s);
  shows(0, 'Claude Max');
  shows(1, 'ChatGPT Pro 200');
  shows(2, 'Google AI Ultra');
  shows(3, 'OpenAI API Key');
  shows(3, '$312');
  shows(4, 'Claude Max');
  const windows = (i: number) => views[i].sidebar.filter((l) => /^ +(5h|7d) /.test(l)).map((l) => l.trim().slice(0, 2));
  assert.deepEqual(windows(1), ['7d'], 'Codex Pro draws its 7d window alone');
  assert.deepEqual(windows(2), ['5h', '7d']);
  const totals = views.map((v) => v.sidebar.filter((l) => /^ +[WM]: /.test(l)));
  totals.forEach((t) => assert.deepEqual(t, totals[0]));
  assert.equal(totals[0].length, 2);
  // The scene's click holds like a visitor's (render/mod.rs::dashboard_pick): a pick on another provider's agent ends it.
  const onPi = worldAt(limits, 15_500);
  const shownFor = (selection: string) => composeSidebar(onPi, { height: ROOM_ROWS - 1, selection, tick: 0 }).hits.tabs.find((h) => h.shown)?.kind;
  assert.equal(shownFor('steward'), 'pi');
  assert.equal(shownFor('tester'), 'codex');
});

test('Limits: the shell shows the redeem in rimz stats --assists and every login in rimz accounts', () => {
  const lines = limitsAt(limits.keyFrameMs).shell.map((l) => l.trimEnd());
  const assists = lines.indexOf('$ rimz stats --assists -n 1');
  assert.equal(lines[assists + 1], 'assists (all retained) — Auto-compact: 1 · Auto-redeem: 1 (1 reset)', 'run before the continue, which it cannot count yet');
  // A Claude credit that dies within a day of the spent window's reset is spent at level gain (auto_redeem.rs::redeem_verdict).
  assert.ok(lines[assists + 2].startsWith('2026-12-10 14:18 ↻ claude@work credit — doomed credit → budget reset ✓ · request '), lines[assists + 2]);
  assert.ok(lines.slice(assists + 2, assists + 4).join(' ').includes(' · 2 credits · expiry 2026-12-11 09:00 · natural reset 2026-12-10 14:27 · '));
  assert.ok(lines.includes('… 1 older assist; rimz stats --assists -n 0 for all'));
  const accounts = lines.lastIndexOf('$ rimz accounts');
  assert.ok(accounts > assists);
  assert.deepEqual(lines.slice(accounts + 1), [
    'Claude · v2.1.341 · $1,765.71 spent in 7d (shared by default, work)',
    '   NAME     LABEL  PLAN        5h LEFT       7d LEFT              Fable LEFT          EXTRA LEFT  RESET CREDITS  AGENTS',
    '○  default         Claude Pro  100% · ready   71% · 2d08h · 0.4x  –                   off         -              -',
    '●  work     w      Claude Max  100% · ready  100% · 3d03h · 0.0x  42% · 3d03h · 1.1x  off         1 · exp 6d05h  2',
    '',
    'Codex · v0.175.0 · $485.20 spent in 7d',
    '   NAME     PLAN             5h LEFT   7d LEFT             EXTRA LEFT  RESET CREDITS     AGENTS',
    '   default  ChatGPT Pro 200  no limit  71% · 4d06h · 0.7x  off         3 · 1 exp 23d04h  1',
    '',
    'Antigravity · v1.5.28 · $188.51 spent in 7d',
    '   NAME     PLAN             5h LEFT             7d LEFT             AGENTS',
    '   default  Google AI Ultra  74% · 2h12m · 0.5x  66% · 5d01h · 1.2x  -',
    '',
    'Pi · v1.9.0 · $79.88 spent in 7d',
    '   NAME     PLAN            EXTRA LEFT    AGENTS',
    '   default  OpenAI API Key  $188.00 used  -',
    '',
    '● next launch from here (this room)   ○ new rooms',
    '$',
  ]);
});

test('Limits: a shell line wider than its pane wraps onto the next row, as tmux reflows it', () => {
  const w = worldAt(limits, limits.keyFrameMs);
  const rows = composePane(windowRects(w, 'shell').panes.shell, 50, 200, { tick: 0, active: false }).map(text);
  const at = rows.findIndex((l) => l.startsWith('Claude · v2.1.341 · '));
  assert.equal(rows[at] + rows[at + 1].trimEnd(), 'Claude · v2.1.341 · $1,765.71 spent in 7d (shared by default, work)');
});

const statsAt = (t: number) => {
  const w = worldAt(stats, t);
  const { rows } = composeRoom(w, { t, selection: w.selection });
  const [r] = windowRects(w, 'dashboard').rects;
  const left = SIDEBAR_COLS + r.x;
  const pane = rows.slice(r.y, r.y + r.h);
  const lines = pane.map((l) => [...text(l)].slice(left, left + r.w).join(''));
  const sidebar = rows.map((l) => [...text(l)].slice(0, SIDEBAR_COLS).join(''));
  /** Each cell's foreground in pane row `i`. */
  const tones = (i: number) => pane[i].flatMap((s) => [...s.text].map(() => s.fg)).slice(left, left + r.w);
  return { rows, lines, sidebar, tones, line: (re: RegExp) => lines.findIndex((l) => re.test(l)) };
};

test('Stats: the dashboard tab holds rimz stats in the source’s order, a 113-column frame centred in the pane', () => {
  const { rows, lines, sidebar, line } = statsAt(stats.keyFrameMs);
  assert.match(text(rows[0]), /┳━━ rimz ━+$/);
  assert.equal(rows[0].find((s) => s.text === ' rimz ')?.fg, tone.muted, 'a pane with no RimZ title shows its command, muted');
  assert.ok(lines.every((l) => !l.slice(0, 5).trim() && !l.slice(5 + 113).trim()), 'five columns either side, and the right edge’s clear cell');
  const order = [
    /The control room for your coding agents/,
    /^ +Token activity/,
    /Less · ░ ▒ ▓ █ More +\d+ active days since Dec 15 2025 · streak \d+ days · busiest /,
    /Today \$412 +· +\[ 7 days \$2,519 \] +· +30 days \$10,413 +· +52 weeks \$[\d,]+/,
    /Spend per day · last 7 days/,
    /^ +Models +HIT +TOK\/S +TOKENS/,
    /^ +Teams \$[\d,]+ +AGENT-TIME +Providers +HIT +SESSIONS/,
    /^ +Agents \$[\d,]+ · no owner \$[\d,]+ +Subagents \$[\d,]+/,
    /^ +Assists {2}2 kinds · rimz stats --assists +←\/→ range · t\/w\/m\/y jump · r reload/,
  ].map(line);
  assert.ok(order.every((at, i) => at >= 0 && (!i || at > order[i - 1])), order.join(' '));
  assert.ok(lines[order[0] - 6].includes('██████╗ ██╗███╗   ███╗  ███████╗'), 'the wordmark heads the frame');
  assert.equal(order[order.length - 1], lines.findLastIndex((l) => l.trim()), 'the key hint closes the frame');
  assert.ok(sidebar.some((l) => /^ +W: .*\b448\b.* \$2,519\.30 $/.test(l)) && sidebar.some((l) => /^ +M: .*\b1870\b.* \$10,412\.80 $/.test(l)), 'the rail agrees with W: and M:');
  const cards = sidebar.filter((l) => / (planner|coder|reviewer|steward) · /.test(l));
  assert.equal(cards.length, 4);
  assert.ok(cards.every((l) => !Object.values(FRAMES).join('').includes([...l][1])), 'every card rests');
});

test('Stats: the range steps Today → 52 weeks on its beats, redrawing the chart and tables while the frame holds still', () => {
  const views: [number, RegExp, RegExp, string][] = [
    [4_900, /\[ Today \$412 \]/, /Spend per hour · today +today \$412 so far · ~\$\d+ by midnight · █ yesterday \$\d+/, '23'],
    [5_000, /\[ 7 days \$2,519 \]/, /Spend per day · last 7 days +↑\d+% vs prior 7 days/, 'today'],
    [9_000, /\[ 30 days \$10,413 \]/, /Spend per day · last 30 days +↑\d+% vs prior 30 days/, 'today'],
    [13_000, /\[ 52 weeks \$[\d,]+ \]/, /Spend per week · last 52 weeks/, 'now'],
  ];
  const frames = views.map(([t]) => statsAt(t));
  const models = (s: ReturnType<typeof statsAt>) => s.lines.slice(s.line(/^ +Models /) + 1, s.line(/^ +Teams /) - 1);
  views.forEach(([t, rail, title, last], i) => {
    const s = frames[i];
    assert.ok(s.line(rail) >= 0 && s.line(title) >= 0, `t=${t}`);
    assert.ok(s.lines[s.line(/\$0 └─/)].trimEnd().endsWith(' ' + last), `t=${t}: the axis ends on ${last}`);
    assert.deepEqual(models(s).map((l) => l.match(/█ (.+?) {2,}/)![1]).sort(), ['Astra 6', 'Fable 5.2', 'Neon 4', 'Opus 5.5', 'Other', 'Sol 6.2']);
    for (const provider of ['Claude', 'Codex', 'Antigravity', 'Pi']) assert.ok(s.lines.some((l) => l.includes('█ ' + provider + ' ')), `t=${t} ${provider}`);
    for (const head of [/^ +Models /, /^ +Teams /, /^ +Agents /, /^ +Assists /]) assert.equal(s.line(head), frames[0].line(head), `t=${t}: ${head} stays put`);
  });
  assert.equal(new Set(frames.map((s) => models(s).join('\n'))).size, 4, 'each range has its own figures');
  assert.ok(frames[3].lines.some((l) => /^ +Teams \$[\d,]+ · roles since Sep 01 /.test(l)), 'the year reaches back before roles were recorded');
});

test('Stats: today’s hour bars rise one every 80 ms on a fixed axis', () => {
  const risen = (t: number) => {
    const s = statsAt(t);
    const floor = s.line(/\$0 └─/) - 1;
    const bars = Object.values(brand).concat(tone.alarm);
    return { gutter: s.lines.slice(s.line(/Spend per hour/) + 1, floor + 1).map((l) => l.slice(0, 13)), runs: s.tones(floor).map((fg) => (bars.includes(fg!) ? '█' : ' ')).join('').trim().split(/ +/).filter(Boolean).length };
  };
  const rising = [0, 400, 1_200, 4_900].map(risen);
  assert.deepEqual(rising.map((r) => r.runs), [0, 5, 15, 15]);
  assert.ok(rising.every((r) => r.gutter.join() === rising[0].gutter.join()), 'the ticks hold while the bars rise');
});

test('Stats: rimz stats reflows to a tablet’s and a phone’s pane, its paired tables stacked', () => {
  const t = 6_000;
  const w = worldAt(stats, t);
  for (const size of NARROW) {
    const lines = composeRoom(w, { t, selection: w.selection, size }).rows.map(text);
    const row = (re: RegExp) => lines.findIndex((l) => re.test(l));
    assert.ok(row(/Spend per day · last 7 days/) > 0, `${size.cols}x${size.rows}: the chart shows`);
    for (const [left, right] of [[/Teams \$/, /Providers /], [/Agents \$/, /Subagents \$/]]) {
      if (row(right) < 0) continue;
      assert.ok(row(right) > row(left), `${size.cols}x${size.rows}: ${right} sits under ${left}`);
    }
  }
});

test('Limits and Stats agree: each provider’s 7d spend in rimz accounts is its row in the 7-day Providers table, and they sum to W:', () => {
  const providers = statsAt(5_000).lines;
  const accounts = limitsAt(limits.keyFrameMs).shell;
  let week = 0;
  for (const provider of ['Claude', 'Codex', 'Antigravity', 'Pi']) {
    const shown = providers.map((l) => l.match(new RegExp('█ ' + provider + ' +(\\$[\\d,]+)'))?.[1]).find(Boolean);
    const spent = Number(accounts.find((l) => l.startsWith(provider + ' · '))!.match(/ \$([\d,.]+) spent in 7d/)![1].replace(/,/g, ''));
    assert.equal('$' + Math.round(spent).toLocaleString('en-US'), shown, provider);
    week += spent;
  }
  assert.equal(week.toFixed(2), '2519.30');
});
