// Terminal cells: every row the room draws is a list of segments whose cell
// counts sum to the row's width, so right-pinned figures are placed by
// counting cells, never by CSS layout.

import type { Kind } from './palette.ts';
import type { BudgetSpec, MeterSpec } from './pixel.tsx';

export type Pixel =
  | { kind: 'meter'; spec: MeterSpec }
  | { kind: 'budget'; spec: BudgetSpec }
  | { kind: 'logo'; provider: Kind; halfRow: boolean }
  /** A block element (▌ ▐ ▎ 🮇 ▁ █) as a solid bar: `x` and `w` in eighths of a cell, `h` in eighths of the row from its foot (all of it when absent). */
  | { kind: 'block'; x: number; w: number; h?: number }
  /** Heavy box-drawing arms (━ ┃ ┳): horizontal ones run through every cell of the segment. */
  | { kind: 'box'; left?: boolean; right?: boolean; up?: boolean; down?: boolean };

export type Segment = {
  text: string;
  fg?: string;
  bg?: string;
  bold?: boolean;
  italic?: boolean;
  dim?: boolean;
  /** Hover text: what the glyph or figure means, in plain words. */
  title?: string;
  /** Drawn over the segment's blank cells. */
  pixel?: Pixel;
};

export type Row = Segment[];

type Style = Omit<Segment, 'text'>;

const ZERO_WIDTH = /[\u{300}-\u{36f}\u{fe0e}\u{fe0f}\u{200d}]/u;

/** Cells a string occupies: one per code point, except combining marks and variation selectors. */
export function cells(text: string): number {
  let n = 0;
  for (const ch of text) if (!ZERO_WIDTH.test(ch)) n += 1;
  return n;
}

export const seg = (text: string, style: Style = {}): Segment => ({ text, ...style });

export const blank = (n: number): Segment => ({ text: ' '.repeat(Math.max(0, n)) });

export function rowWidth(row: Row): number {
  return row.reduce((n, s) => n + cells(s.text), 0);
}

/** Cut a row to `width` cells, dropping whole cells from the right. */
export function clip(row: Row, width: number): Row {
  const out: Row = [];
  let left = width;
  for (const s of row) {
    if (left <= 0) break;
    const n = cells(s.text);
    if (n <= left) {
      out.push(s);
      left -= n;
      continue;
    }
    let text = '';
    let used = 0;
    for (const ch of s.text) {
      const w = ZERO_WIDTH.test(ch) ? 0 : 1;
      if (used + w > left) break;
      text += ch;
      used += w;
    }
    out.push({ ...s, text });
    left = 0;
  }
  return out;
}

/**
 * `left` and `right` in `width` cells with blanks between. `left` yields
 * when they collide, keeping one blank before a non-empty `right`
 * (sidebar_pane/render/layout.rs::pin_right).
 */
export function pin(left: Row, right: Row, width: number): Row {
  const r = rowWidth(right);
  const l = clip(left, Math.max(0, width - r - (r > 0 ? 1 : 0)));
  return [...l, blank(width - rowWidth(l) - r), ...right];
}

/** Greedy word wrap to `width` cells; a word longer than the line is cut. */
export function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const indent = para.length - para.trimStart().length;
    let line = para.slice(0, indent);
    for (const word of para.slice(indent).split(' ')) {
      const next = line.trim() ? line + ' ' + word : line + word;
      if (cells(next) <= width) {
        line = next;
        continue;
      }
      if (line.trim()) out.push(line);
      line = word;
      while (cells(line) > width) {
        out.push([...line].slice(0, width).join(''));
        line = [...line].slice(width).join('');
      }
    }
    out.push(line);
  }
  return out;
}

/** Pad or cut a row to exactly `width` cells. */
export function fit(row: Row, width: number): Row {
  const out = clip(row, width);
  const w = rowWidth(out);
  return w < width ? [...out, blank(width - w)] : out;
}

/** theme/fmt.rs::reset_countdown: {D}d{HH}h from a day, else {H}h{MM}m. */
export function countdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  if (s >= 86400) return Math.floor(s / 86400) + 'd' + String(Math.floor((s % 86400) / 3600)).padStart(2, '0') + 'h';
  return Math.floor(s / 3600) + 'h' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + 'm';
}
