import { memo } from 'react';
import { cells, type Pixel, type Row, type Segment } from './cells.ts';
import { tone } from './palette.ts';
import { PixelBudget, PixelLogo, PixelMeter } from './pixel.tsx';

/** Rows of terminal cells. Each segment is exactly its cell count wide, so a glyph the font lacks cannot shift the rest of its row. */
export function CellGrid({ rows }: { rows: Row[] }) {
  return (
    <div className="cg">
      {rows.map((row, i) => (
        <CellRow key={i} row={row} />
      ))}
    </div>
  );
}

/**
 * Cells are keyed by their start column, so a cell that moves along its row is
 * a new node rather than a shifted one: simulation updates cause no layout shift.
 */
const CellRow = memo(
  function CellRow({ row }: { row: Row }) {
    const at = starts(row.map((s) => s.text));
    return <div className="cg-r">{row.map((s, i) => (s.text ? <Cell key={at[i]} s={s} /> : null))}</div>;
  },
  (a, b) => a.row.length === b.row.length && a.row.every((s, i) => sameSegment(s, b.row[i])),
);

function sameSegment(a: Segment, b: Segment) {
  return (
    a.text === b.text &&
    a.fg === b.fg &&
    a.bg === b.bg &&
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.dim === b.dim &&
    a.title === b.title &&
    JSON.stringify(a.pixel) === JSON.stringify(b.pixel)
  );
}

function Cell({ s }: { s: Segment }) {
  const style: React.CSSProperties = { width: 'calc(var(--cw) * ' + cells(s.text) + ')' };
  // SGR dim: the ink at two thirds over whatever is behind it.
  if (s.dim) style.color = 'color-mix(in srgb, ' + (s.fg ?? tone.fg) + ' 66%, transparent)';
  else if (s.fg) style.color = s.fg;
  if (s.bg) style.background = s.bg;
  let className = 'cg-s';
  if (s.bold) className += ' b';
  if (s.italic) className += ' i';
  return (
    <span className={className} style={style} title={s.title}>
      {s.pixel ? <PixelPart p={s.pixel} /> : glyphs(s.text)}
    </span>
  );
}

// Symbols past the mono font's own ranges (arrows, dingbats, Nerd Font icons)
// may come from a fallback font with another advance, so each gets one cell.
const FOREIGN = /[\u{2190}-\u{24ff}\u{25a0}-\u{27ff}\u{2900}-\u{10ffff}]/u;

/** Each part's start column. */
function starts(parts: string[]): number[] {
  const at = [0];
  for (const part of parts) at.push(at[at.length - 1] + cells(part));
  return at;
}

function glyphs(text: string): React.ReactNode {
  if (!FOREIGN.test(text)) return text;
  const chars = [...text];
  const at = starts(chars);
  return chars.map((ch, i) =>
    FOREIGN.test(ch) ? (
      <span key={at[i]} className="g">
        {ch}
      </span>
    ) : (
      ch
    ),
  );
}

function PixelPart({ p }: { p: Pixel }) {
  switch (p.kind) {
    case 'meter':
      return <PixelMeter spec={p.spec} />;
    case 'budget':
      return <PixelBudget spec={p.spec} />;
    case 'logo':
      return (
        <span className={'px-logo-box' + (p.halfRow ? ' half' : '')}>
          <PixelLogo kind={p.provider} />
        </span>
      );
    case 'block': {
      // A gradient paints a partial block: moving its box counts as a layout shift, and clipping it seams the rows.
      const empty = ((8 - (p.h ?? 8)) / 8) * 100;
      const background = empty ? 'linear-gradient(transparent ' + empty + '%, currentColor 0)' : undefined;
      return <span className="px-block" style={{ left: (p.x / 8) * 100 + '%', width: (p.w / 8) * 100 + '%', background }} />;
    }
    case 'box':
      return <BoxLines {...p} />;
  }
}

/** Heavy box-drawing lines at 8×16 units per cell, joined edge to edge across cells and rows. */
function BoxLines({ left, right, up, down }: Extract<Pixel, { kind: 'box' }>) {
  return (
    <svg className="px-box" viewBox="0 0 8 16" preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden="true">
      {(left || right) && <rect x={left ? 0 : 3} y={7} width={left && right ? 8 : 5} height={2} fill="currentColor" />}
      {up && <rect x={3} y={0} width={2} height={9} fill="currentColor" />}
      {down && <rect x={3} y={7} width={2} height={9} fill="currentColor" />}
    </svg>
  );
}
