// A RimZ window's tmux layout from its layout string (harness/spec.rs grammar):
// `,` splits columns left to right, `/` stacks seats in a column (one open, the
// others collapsed to a single row), `+` tiles seats in a column (all open).
// A seat may carry a `kind:` prefix; panes are keyed by the seat name alone.

export type Column = { mode: 'stack' | 'tiles'; seats: string[] };

export function parseLayout(spec: string): Column[] {
  return spec.split(',').map((column) => {
    const mode = column.includes('+') ? 'tiles' : 'stack';
    return { mode, seats: column.split(/[/+]/).map((seat) => seat.slice(seat.indexOf(':') + 1)) };
  });
}

/** A pane's content cells; its title border is the row above `y`, its left border the column before `x`. */
export type Rect = { id: string; x: number; y: number; w: number; h: number };

/** Sizes split as tmux evens them: the remainder goes to the last parts. */
function even(total: number, parts: number): number[] {
  const base = Math.floor(total / parts);
  return Array.from({ length: parts }, (_, i) => base + (i >= parts - (total % parts) ? 1 : 0));
}

/**
 * Pane rectangles in a work area `width` cells wide and `height` rows tall,
 * row 0 being the border status line and column 0 the border beside the
 * sidebar. A stack shows its `open` seat and gives every other seat one row.
 */
export function layoutRects(columns: Column[], width: number, height: number, open: (column: Column) => string): Rect[] {
  const widths = even(width - columns.length, columns.length);
  const rects: Rect[] = [];
  let x = 1;
  columns.forEach((column, c) => {
    const n = column.seats.length;
    const heights =
      column.mode === 'tiles'
        ? even(height - n, n)
        : column.seats.map((seat) => (seat === open(column) ? height - 2 * n + 1 : 1));
    let y = 1;
    column.seats.forEach((id, i) => {
      rects.push({ id, x, y, w: widths[c], h: heights[i] });
      y += heights[i] + 1;
    });
    x += widths[c] + 1;
  });
  return rects;
}
