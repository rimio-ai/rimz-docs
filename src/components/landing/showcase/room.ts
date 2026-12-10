import { blank, clip, rowWidth, seg, type Row, type Segment } from './cells.ts';
import { layoutRects, parseLayout, type Rect } from './layout.ts';
import { brand, tone, type Kind } from './palette.ts';
import { composePane } from './pane.ts';
import { composeSidebar, SIDEBAR_COLS, type Hits } from './sidebar.ts';
import type { World } from './world.ts';

// The whole room as one grid of cells, laid out like a RimZ room in tmux:
// row 0 is the border status line (pane-border-status top), the sidebar holds
// the left 54 columns, and the selected agent's window fills the rest.

export const ROOM_COLS = 180;
export const ROOM_ROWS = 52;
/** The replica's one clock: RimZ's sidebar repaints every 100 ms. */
export const TICK_MS = 100;

// tmux pane-border-style and pane-active-border-style in a RimZ room.
const BORDER = '#414868';
const ACTIVE = '#7aa2f7';

type Arms = { left: boolean; right: boolean; up: boolean; down: boolean };

/** Heavy box drawing by the arms a border cell joins. */
function boxGlyph({ left, right, up, down }: Arms): string {
  const key = (left ? 'l' : '') + (right ? 'r' : '') + (up ? 'u' : '') + (down ? 'd' : '');
  const glyphs: Record<string, string> = { rd: '┏', ld: '┓', ru: '┗', lu: '┛', lrd: '┳', lru: '┻', rud: '┣', lud: '┫', lrud: '╋' };
  return glyphs[key] ?? (up || down ? '┃' : '━');
}

/** The window that holds `id`'s pane: its layout's pane rectangles, in work-area cells. */
export function windowRects(world: World, id: string): { panes: World['windows'][number]['panes']; rects: Rect[] } {
  const win = world.windows.find((w) => id in w.panes)!;
  const columns = parseLayout(win.layout);
  const open = (column: { seats: string[] }) =>
    column.seats.includes(id) ? id : (column.seats.find((s) => win.open?.includes(s)) ?? column.seats[0]);
  return { panes: win.panes, rects: layoutRects(columns, ROOM_COLS - SIDEBAR_COLS, ROOM_ROWS, open) };
}

export function composeRoom(world: World, { t, selection, provider }: { t: number; selection: string; provider?: Kind }): { rows: Row[]; hits: Hits } {
  const tick = Math.floor(t / TICK_MS);
  const sidebar = composeSidebar(world, { height: ROOM_ROWS - 1, selection, tick, provider });
  const { panes, rects } = windowRects(world, selection);
  const active = rects.find((r) => r.id === selection)!;

  // Every cell no pane covers is border: the status line, the column beside
  // the sidebar, and each pane's left edge and title row.
  const owner = (r: number, c: number): Rect | undefined =>
    rects.find((p) => c >= SIDEBAR_COLS + p.x && c < SIDEBAR_COLS + p.x + p.w && r >= p.y && r < p.y + p.h);
  const border = (r: number, c: number) =>
    r >= 0 && r < ROOM_ROWS && c >= 0 && c < ROOM_COLS && (r === 0 || (c >= SIDEBAR_COLS && !owner(r, c)));
  const onActive = (r: number, c: number) => {
    const x0 = SIDEBAR_COLS + active.x - 1;
    const x1 = SIDEBAR_COLS + active.x + active.w;
    const inside = r >= active.y - 1 && r <= active.y + active.h && c >= x0 && c <= x1;
    return inside && (r === active.y - 1 || r === active.y + active.h || c === x0 || c === x1);
  };
  const edge = (r: number, c: number): Segment => {
    const arms = { left: border(r, c - 1), right: border(r, c + 1), up: border(r - 1, c), down: border(r + 1, c) };
    const straight = !(arms.left || arms.right) || !(arms.up || arms.down);
    const drawn = straight ? (arms.up || arms.down ? { up: true, down: true } : { left: true, right: true }) : arms;
    return seg(boxGlyph(arms), { fg: onActive(r, c) ? ACTIVE : BORDER, pixel: { kind: 'box', ...drawn } });
  };

  const titles = new Map<string, Row>();
  for (const p of rects) {
    const pane = panes[p.id];
    // options.rs::pane_border_format: a pane with no RimZ title shows its command, muted.
    const label: Row =
      pane.kind === 'shell' || pane.kind === 'stats'
        ? [seg(' ' + pane.title + ' ', { fg: tone.muted })]
        : pane.team
          ? [seg(' ' + pane.team, { fg: tone.meta }), seg(' · ' + pane.title + ' ', { fg: brand[pane.kind] })]
          : [seg(' ' + pane.title + ' ', { fg: brand[pane.kind] })];
    titles.set(p.y - 1 + ':' + (SIDEBAR_COLS + p.x + 2), clip(label, p.w - 3));
  }
  const bodies = new Map(
    rects.map((p) => [p.id, p.h === 1 ? [[blank(p.w)]] : composePane(panes[p.id], p.w, p.h, { tick, active: p.id === selection })]),
  );

  const rows: Row[] = [];
  for (let r = 0; r < ROOM_ROWS; r++) {
    const row: Row = r === 0 ? [] : [...sidebar.rows[r - 1]];
    let c = r === 0 ? 0 : SIDEBAR_COLS;
    while (c < ROOM_COLS) {
      const title = titles.get(r + ':' + c);
      const p = owner(r, c);
      if (title) {
        row.push(...title);
        c += rowWidth(title);
      } else if (p) {
        row.push(...bodies.get(p.id)![r - p.y]);
        c += p.w;
      } else {
        const cell = edge(r, c);
        const last = row[row.length - 1];
        if (cell.text === '━' && last?.text.startsWith('━') && last.fg === cell.fg && last.pixel?.kind === 'box') last.text += '━';
        else row.push(cell);
        c += 1;
      }
    }
    rows.push(row);
  }
  return { rows, hits: { cards: sidebar.hits.cards.map((h) => ({ ...h, top: h.top + 1 })), tabs: sidebar.hits.tabs.map((h) => ({ ...h, top: h.top + 1 })) } };
}
