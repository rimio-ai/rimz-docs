// The sidebar's resolved TokyoNight Night tones, as RimZ derives them in
// crates/rimz/src/theme/raw.rs::RawPalette::derive_tones and
// crates/rimz/src/theme/palette.rs::Palette::resolve (OKLab blends of the
// scheme's raw colours). Checked against a live sidebar's truecolour output.
export const tone = {
  bg: '#1a1b26',
  fg: '#c0caf5',
  good: '#9ece6a',
  warn: '#e0af68',
  caution: '#faa14f',
  alarm: '#f7768e',
  accent: '#7dcfff',
  cool: '#7aa2f7',
  meta: '#bb9af7',
  body: '#9fa7cc',
  muted: '#787e9b',
  faint: '#53576d',
  rule: '#434659',
  selection: '#abc4ff',
  selectionBg: '#1d2030',
  expense: '#df5170',
  cacheExpired: '#ba7e95',
  budgetExhausted: '#764353',
  money: '#85bb65',
  clay: '#d97757',
} as const;

export type Kind = 'claude' | 'codex' | 'antigravity' | 'pi';

/** Adapter identity colours (agents/adapters/<kind>/mod.rs). */
export const brand: Record<Kind, string> = {
  claude: '#d97757',
  codex: '#2fb1d1',
  antigravity: '#4285f4',
  pi: '#27a077',
};

type Lab = [number, number, number];

const toLinear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const toSrgb = (v: number) => {
  const c = Math.min(1, Math.max(0, v));
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(s * 255);
};

function toLab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16)));
  const l = Math.cbrt(0.41222146 * r + 0.53633255 * g + 0.051445995 * b);
  const m = Math.cbrt(0.2119035 * r + 0.6806995 * g + 0.10739696 * b);
  const s = Math.cbrt(0.08830246 * r + 0.28171885 * g + 0.6299787 * b);
  return [
    0.21045426 * l + 0.7936178 * m - 0.004072047 * s,
    1.9779985 * l - 2.4285922 * m + 0.4505937 * s,
    0.025904037 * l + 0.78277177 * m - 0.80867577 * s,
  ];
}

function fromLab([L, a, b]: Lab): string {
  const l = (L + 0.39633778 * a + 0.21580376 * b) ** 3;
  const m = (L - 0.105561346 * a - 0.06385417 * b) ** 3;
  const s = (L - 0.08948418 * a - 1.2914855 * b) ** 3;
  const rgb = [
    4.0767417 * l - 3.3077116 * m + 0.23096994 * s,
    -1.268438 * l + 2.6097574 * m - 0.3413194 * s,
    -0.0041960863 * l - 0.7034186 * m + 1.7076147 * s,
  ];
  return '#' + rgb.map((c) => toSrgb(c).toString(16).padStart(2, '0')).join('');
}

/** theme/oklab.rs::blend: `amount` of the way from `from` to `to` in OKLab. */
export function blend(from: string, to: string, amount: number): string {
  const p = toLab(from);
  const q = toLab(to);
  return fromLab([0, 1, 2].map((i) => p[i] + (q[i] - p[i]) * amount) as Lab);
}

/** theme/oklab.rs::chromatic_distance: how far apart two colours' hue and chroma sit, lightness ignored. */
export function chromaticDistance(left: string, right: string): number {
  const [, a, b] = toLab(left);
  const [, c, d] = toLab(right);
  return Math.hypot(a - c, b - d);
}

/** theme/oklab.rs::lift_lightness: shift OKLab lightness, holding hue and chroma. */
export function lift(hex: string, amount: number): string {
  const [L, a, b] = toLab(hex);
  return fromLab([L + amount, a, b]);
}

const heatRamp = [tone.good, tone.warn, tone.caution, tone.alarm];

/** theme/palette.rs::ramp_tone over the health ramp: 0 is good green, 1 is alarm red. */
export function heatTone(amount: number): string {
  const scaled = Math.min(1, Math.max(0, amount)) * (heatRamp.length - 1);
  const lower = Math.min(Math.floor(scaled), heatRamp.length - 2);
  return blend(heatRamp[lower], heatRamp[lower + 1], scaled - lower);
}

/** palette.rs::interpolate_heat: where `value` sits in [start, end], mapped onto [low, high]. */
function interpolate(value: number, start: number, end: number, low: number, high: number) {
  if (end <= start) return high;
  return low + (high - low) * Math.min(1, Math.max(0, (value - start) / (end - start)));
}

// config/display.rs::ContextMeterConfig defaults: (percent, tokens) per stop.
const contextStops = [
  [50, 128_000],
  [70, 192_000],
  [80, 256_000],
  [90, 384_000],
] as const;

function axisHeat(value: number, [green, yellow, amber, red]: number[]): number {
  if (value >= red) return 1;
  if (value >= amber) return interpolate(value, amber, red, 2 / 3, 1);
  if (value >= yellow) return interpolate(value, yellow, amber, 1 / 3, 2 / 3);
  if (value >= green) return interpolate(value, green, yellow, 0, 1 / 3);
  return 0;
}

/** labels/meters.rs::severity_heat_amount: the hotter of the percent and token axes. */
export function contextHeat(pct: number, tokens: number): string {
  return heatTone(
    Math.max(
      axisHeat(Math.floor(pct), contextStops.map(([p]) => p)),
      axisHeat(tokens, contextStops.map(([, t]) => t)),
    ),
  );
}

/** palette.rs::Palette::budget_tone with the default 50 / 25 / 10 zones. */
export function budgetTone(remainingPct: number): string {
  const r = Math.min(100, Math.round(remainingPct));
  if (r < 10) return heatTone(1);
  if (r < 25) return heatTone(interpolate(r, 10, 25, 1, 2 / 3));
  if (r < 50) return heatTone(interpolate(r, 25, 50, 2 / 3, 1 / 3));
  return heatTone(interpolate(r, 50, 100, 1 / 3, 0));
}
