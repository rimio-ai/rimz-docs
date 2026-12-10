import { cells, seg, type Row } from './cells.ts';
import { composeClaudePane } from './claude-pane.ts';
import { brand } from './palette.ts';
import { composeSidebar, SIDEBAR_COLS, type CardHit } from './sidebar.ts';
import type { Pane, World } from './world.ts';

// The whole room as one grid of cells, laid out like a RimZ room in tmux:
// row 0 is the border status line (pane-border-status top), the sidebar holds
// the left 54 columns, and the selected card's tab fills the rest.

export const ROOM_COLS = 180;
export const ROOM_ROWS = 52;
/** The replica's one clock: RimZ's sidebar repaints every 100 ms. */
export const TICK_MS = 100;

// tmux pane-border-style and pane-active-border-style in a RimZ room.
const BORDER = '#414868';
const ACTIVE = '#7aa2f7';

export function composeRoom(world: World, { t, selection }: { t: number; selection: string }): { rows: Row[]; hits: CardHit[] } {
  const tick = Math.floor(t / TICK_MS);
  const height = ROOM_ROWS - 1;
  const sidebar = composeSidebar(world, { height, selection, tick });
  const panes = world.tabs[selection];
  const work = ROOM_COLS - SIDEBAR_COLS - 1;
  const widths = panes.length === 1 ? [work] : [Math.floor((work - 1) / 2), Math.ceil((work - 1) / 2)];
  // The first pane holds focus, so the borders beside it take the active colour.
  const bodies = panes.map((p, i) => composeClaudePane(p.claude, widths[i], height, { tick, active: i === 0 }));
  const status: Row = [
    line(SIDEBAR_COLS, BORDER, { left: true, right: true }),
    ...panes.flatMap((p, i) => [line(1, ACTIVE, { left: true, right: true, down: true }), ...title(p, widths[i], i === 0)]),
  ];
  const rows = sidebar.rows.map((side, r) => [
    ...side,
    ...bodies.flatMap((body, i) => [line(1, ACTIVE, { up: true, down: true }), ...body[r]]),
  ]);
  return { rows: [status, ...rows], hits: sidebar.hits.map((h) => ({ ...h, top: h.top + 1 })) };
}

function line(cells: number, fg: string, arms: { left?: boolean; right?: boolean; up?: boolean; down?: boolean }) {
  const glyph = arms.up ? '┃' : arms.down ? '┳' : '━';
  return seg(glyph.repeat(cells), { fg, pixel: { kind: 'box', ...arms } });
}

/** A pane's border status: two rules, then ` title ` in the agent's colour. */
function title(pane: Pane, width: number, active: boolean): Row {
  const fg = active ? ACTIVE : BORDER;
  const text = ' ' + pane.title + ' ';
  return [line(2, fg, { left: true, right: true }), seg(text, { fg: brand[pane.kind] }), line(width - 2 - cells(text), fg, { left: true, right: true })];
}
