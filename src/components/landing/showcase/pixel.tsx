import { brand, tone, type Kind } from './palette.ts';

// Pixel parts of the sidebar, drawn as inline SVG over blank cells. Each sizes
// itself in cells (0.6em × 1.2308em), so it scales with the room's font size.

const CELL_W = 8;
const CELL_H = 16;

export type MeterSpec = {
  cells: number;
  /** Drawn fraction of the track, 0..1, after the log warp. */
  fill: number;
  /** Colour of an unsegmented fill; also the track when `fill` is null. */
  health: string;
  segments: [weight: number, color: string][];
  wall: boolean;
  /** No fill and no percent: the post-compaction empty track. */
  empty?: boolean;
};

/**
 * The thin context meter: sidebar_pane/pixel/meter.rs::rasterize at 8×16 px per
 * cell. A 1 px track at y=7, a 3 px fill at y=6, each later segment opening on a
 * gap of up to 2 px, and the compaction wall in the last cell.
 */
export function PixelMeter({ spec }: { spec: MeterSpec }) {
  const { cells, health, segments, wall, empty } = spec;
  const width = cells * CELL_W;
  const trackWidth = wall ? width - CELL_W : width;
  const fillPx = empty ? 0 : spillPx(spec.fill, trackWidth);
  const track = empty ? health : tone.faint;
  const runs = apportion(
    segments.filter(([w]) => w > 0),
    fillPx,
  ).filter(([w]) => w > 0);
  const rects: React.ReactNode[] = [];
  if (fillPx < trackWidth) {
    rects.push(<rect key="t" x={fillPx} y={7} width={trackWidth - fillPx} height={1} fill={track} />);
  }
  if (runs.length === 0 && fillPx > 0) {
    rects.push(<rect key="f" x={0} y={6} width={fillPx} height={3} fill={health} />);
  }
  let x = 0;
  runs.forEach(([w, color], i) => {
    const gap = i > 0 ? Math.min(2, w) : 0;
    if (w > gap) rects.push(<rect key={'s' + i} x={x + gap} y={6} width={w - gap} height={3} fill={color} />);
    x += w;
  });
  if (wall) {
    const start = width - CELL_W;
    rects.push(
      <rect key="wh" x={start} y={7} width={CELL_W / 2 + 1} height={1} fill={tone.meta} />,
      <rect key="wv" x={start + CELL_W / 2} y={3} width={1} height={9} fill={tone.meta} />,
    );
  }
  return (
    <svg
      className="px px-meter"
      viewBox={`0 0 ${width} ${CELL_H}`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      style={{ width: `calc(var(--cw) * ${cells})` }}
      aria-hidden="true"
    >
      {rects}
    </svg>
  );
}

function spillPx(fill: number, width: number) {
  const f = Math.min(1, Math.max(0, fill));
  return f > 0 && width > 0 ? Math.max(1, Math.round(f * width)) : 0;
}

/** meter.rs::apportion_pixels: largest-remainder split of `total` px by weight. */
function apportion(segments: [number, string][], total: number): [number, string][] {
  const weight = segments.reduce((s, [w]) => s + w, 0);
  if (weight === 0) return [];
  const shares = segments.map(([w], i) => {
    const scaled = w * total;
    return { i, share: Math.floor(scaled / weight), rem: scaled % weight };
  });
  let left = total - shares.reduce((s, x) => s + x.share, 0);
  for (const s of [...shares].sort((a, b) => b.rem - a.rem || a.i - b.i)) {
    if (left-- <= 0) break;
    s.share += 1;
  }
  return shares.map(({ i, share }) => [share, segments[i][1]]);
}

export type BudgetTick = { remaining: number; color: string; ceiling?: boolean };

export type BudgetSpec = {
  cells: number;
  /** Percent left, or null for an unknown reading. */
  remaining: number | null;
  fill: string;
  ticks?: BudgetTick[];
};

// pixel/meter/budget.rs: Cascadia Code's ▰ outline in font units, one cell
// 1200 wide and 2380 tall with the baseline 1900 below the top.
const UNITS_W = 1200;
const UNITS_H = 2380;
const ASCENT = 1900;
const BAR_BOTTOM = 410;
const BAR_TOP = 1010;
const LEAN = 170 / 600;
const TRACK_INSET = 75;
const TICK_BOTTOM = 50;
const TICK_TOP = 1370;
const TICK_HALF = 80;
const TICK_GAP_HALF = 233;
const CEILING_PARTS = 8;

/** Font-unit point (x, height above baseline) to SVG coordinates. */
const pt = (x: number, y: number) => `${x},${ASCENT - y}`;

/** A band of the bar between two heights, from `x0` to `x1` at the bar's lean. */
function band(x0: number, x1: number, y0: number, y1: number) {
  const l0 = (y0 - BAR_BOTTOM) * LEAN;
  const l1 = (y1 - BAR_BOTTOM) * LEAN;
  return [pt(x0 + l0, y0), pt(x1 + l0, y0), pt(x1 + l1, y1), pt(x0 + l1, y1)].join(' ');
}

/**
 * The slanted budget bar: budget.rs::rasterize as vector shapes. The remaining
 * share in its ramp tone, the spent part as a ¾-height faint strip, and ticks
 * that clear a gap through the bar beneath them.
 */
export function PixelBudget({ spec }: { spec: BudgetSpec }) {
  const { cells } = spec;
  const end = cells * UNITS_W - (BAR_TOP - BAR_BOTTOM) * LEAN;
  const known = spec.remaining !== null;
  const remaining = known ? Math.min(100, Math.max(0, spec.remaining!)) : 0;
  // budget.rs::BudgetRaster::new: unknown is all spent strip, dry is the strip in the fill.
  const fill = remaining > 0 ? spec.fill : null;
  const strip = !known ? tone.faint : remaining === 0 ? spec.fill : remaining < 100 ? tone.faint : null;
  const ticks = remaining === 0 ? [] : (spec.ticks ?? []);
  const cut = (end * remaining) / 100;
  const maskId = `bm-${cells}-${remaining}-${ticks.map((t) => t.remaining).join('-')}`;
  const tickCentre = (t: BudgetTick) => (end * t.remaining) / 100 + ((BAR_TOP - BAR_BOTTOM) * LEAN) / 2;
  const tickShape = (t: BudgetTick, half: number) => {
    const mid = tickCentre(t);
    const mY = (BAR_BOTTOM + BAR_TOP) / 2;
    const at = (y: number) => (t.ceiling ? mid : mid + (y - mY) * LEAN);
    return [
      pt(at(TICK_BOTTOM) - half, TICK_BOTTOM),
      pt(at(TICK_BOTTOM) + half, TICK_BOTTOM),
      pt(at(TICK_TOP) + half, TICK_TOP),
      pt(at(TICK_TOP) - half, TICK_TOP),
    ].join(' ');
  };
  const dashes = (t: BudgetTick) => {
    const part = (TICK_TOP - TICK_BOTTOM) / CEILING_PARTS;
    const mid = tickCentre(t);
    return [0, 3, 6].map((p) => {
      const y0 = TICK_BOTTOM + p * part;
      const y1 = Math.min(TICK_TOP, y0 + 2 * part);
      return (
        <polygon
          key={p}
          points={[pt(mid - TICK_HALF, y0), pt(mid + TICK_HALF, y0), pt(mid + TICK_HALF, y1), pt(mid - TICK_HALF, y1)].join(' ')}
          fill={t.color}
        />
      );
    });
  };
  return (
    <svg
      className="px px-budget"
      viewBox={`0 0 ${cells * UNITS_W} ${UNITS_H}`}
      preserveAspectRatio="none"
      style={{ width: `calc(var(--cw) * ${cells})` }}
      aria-hidden="true"
    >
      {ticks.length > 0 && (
        <mask id={maskId}>
          <rect width={cells * UNITS_W} height={UNITS_H} fill="#fff" />
          {ticks.map((t, i) => (
            <polygon key={i} points={tickShape(t, TICK_GAP_HALF)} fill="#000" />
          ))}
        </mask>
      )}
      <g mask={ticks.length > 0 ? `url(#${maskId})` : undefined}>
        {fill && <polygon points={band(0, cut, BAR_BOTTOM, BAR_TOP)} fill={fill} />}
        {strip && (
          <polygon
            points={band(fill ? cut : 0, end, BAR_BOTTOM + TRACK_INSET, BAR_TOP - TRACK_INSET)}
            fill={strip}
          />
        )}
      </g>
      {ticks.map((t, i) =>
        t.ceiling ? <g key={i}>{dashes(t)}</g> : <polygon key={i} points={tickShape(t, TICK_HALF)} fill={t.color} />,
      )}
    </svg>
  );
}

const CLAUDE_MARK =
  'M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z';

const CODEX_MARK =
  'M9.064 3.344a4.578 4.578 0 012.285-.312c1 .115 1.891.54 2.673 1.275.01.01.024.017.037.021a.09.09 0 00.043 0 4.55 4.55 0 013.046.275l.047.022.116.057a4.581 4.581 0 012.188 2.399c.209.51.313 1.041.315 1.595a4.24 4.24 0 01-.134 1.223.123.123 0 00.03.115c.594.607.988 1.33 1.183 2.17.289 1.425-.007 2.71-.887 3.854l-.136.166a4.548 4.548 0 01-2.201 1.388.123.123 0 00-.081.076c-.191.551-.383 1.023-.74 1.494-.9 1.187-2.222 1.846-3.711 1.838-1.187-.006-2.239-.44-3.157-1.302a.107.107 0 00-.105-.024c-.388.125-.78.143-1.204.138a4.441 4.441 0 01-1.945-.466 4.544 4.544 0 01-1.61-1.335c-.152-.202-.303-.392-.414-.617a5.81 5.81 0 01-.37-.961 4.582 4.582 0 01-.014-2.298.124.124 0 00.006-.056.085.085 0 00-.027-.048 4.467 4.467 0 01-1.034-1.651 3.896 3.896 0 01-.251-1.192 5.189 5.189 0 01.141-1.6c.337-1.112.982-1.985 1.933-2.618.212-.141.413-.251.601-.33.215-.089.43-.164.646-.227a.098.098 0 00.065-.066 4.51 4.51 0 01.829-1.615 4.535 4.535 0 011.837-1.388zm3.482 10.565a.637.637 0 000 1.272h3.636a.637.637 0 100-1.272h-3.636zM8.462 9.23a.637.637 0 00-1.106.631l1.272 2.224-1.266 2.136a.636.636 0 101.095.649l1.454-2.455a.636.636 0 00.005-.64L8.462 9.23z';

/**
 * A provider's mark (crates/rimz/logos/<kind>.svg, lobe-icons, MIT; see that
 * directory's README and LICENSE). The view box is the mark's painted bounds, so
 * `meet` fits it three rows tall or nine cells wide, centred, as
 * pixel/logo.rs::rasterize_mark and LogoBox::boxed place it. Codex keeps its
 * own gradient rather than the brand tone.
 */
export function PixelLogo({ kind }: { kind: Kind }) {
  switch (kind) {
    case 'claude':
      return (
        <svg className="px px-logo" viewBox="0 0 24 24" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <path d={CLAUDE_MARK} fill={brand.claude} />
        </svg>
      );
    case 'codex':
      return (
        <svg className="px px-logo" viewBox="2.28 2.28 19.44 19.44" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <defs>
            <linearGradient id="sc-codex-mark" gradientUnits="userSpaceOnUse" x1="12" x2="12" y1="3" y2="21">
              <stop stopColor="#B1A7FF" />
              <stop offset=".5" stopColor="#7A9DFF" />
              <stop offset="1" stopColor="#3941FF" />
            </linearGradient>
          </defs>
          <path d={CODEX_MARK} fill="url(#sc-codex-mark)" />
        </svg>
      );
    default:
      return null;
  }
}
