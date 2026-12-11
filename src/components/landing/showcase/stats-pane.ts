import { blank, cells, clip, fit, rowWidth, seg, wrap, type Row, type Segment } from './cells.ts';
import { blend, brand, chromaticDistance, tone, type Kind } from './palette.ts';

// The held `rimz stats` dashboard, the pane of a room's dashboard tab
// (cli/stats/dashboard.rs::Dashboard::frame): the wordmark, the token heatmap,
// the range rail, the spend chart stacked by model, Models, Teams beside
// Providers, Agents beside Subagents, Assists and the key hint, fitted to the
// pane by the source's height ladder.

export type StatsModel = {
  name: string;
  kind: Kind;
  /** Tokens per dollar, counting input, output and cache reads (json.rs::stats_json). */
  tokensPerUsd: number;
  /** Cache-hit percent and timed tokens per second, per range. */
  hit: number[];
  rate: number[];
};

/** A team, agent or subagent profile: dollars per range, and a team's agent-time in seconds. */
export type StatsRole = { name: string; usd: number[]; sec?: number[] };

export type Stats = {
  /** Today, in days since the epoch. */
  today: number;
  models: StatsModel[];
  /** Dollars per model, in `models` order, for each of the last 364 days; the last is today so far. */
  days: number[][];
  /** Dollars per model for each hour of yesterday, then of today. */
  hours: number[][];
  /** Today's spend by midnight (dashboard.rs::Dashboard::forecast). */
  forecast: number;
  /** Sessions per provider, per range. */
  sessions: Record<Kind, number[]>;
  teams: StatsRole[];
  agents: StatsRole[];
  subagents: StatsRole[];
  /** The day roles were first recorded: earlier spend has no owner. */
  rolesSince: number;
  /** The assists the log retains, as `Category: count`: all from today, so every range counts them. */
  assists: string[];
};

export type StatsPane = {
  kind: 'stats';
  title: string;
  /** Today, 7 days, 30 days or 52 weeks: an index into the rail. */
  range: number;
  /** Today's hour bars drawn so far, while they rise. */
  shown?: number;
  stats: Stats;
};

const TABS = ['Today', '7 days', '30 days', '52 weeks'];
/** Each range's days, Today to 52 weeks. */
export const SPANS = [1, 7, 30, 364];
const MAX_WIDTH = 113;
const GUTTER = 8;
const PAIR_MIN_WIDTH = 100;
const PAIR_GAP = 3;
const BLOCKS = '▁▂▃▄▅▆▇█';
const RAMP = '·░▒▓█';
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const WORDMARK = [
  '██████╗ ██╗███╗   ███╗  ███████╗',
  '██╔══██╗██║████╗ ████║  ╚══███╔╝',
  '██████╔╝██║██╔████╔██║    ███╔╝',
  '██╔══██╗██║██║╚██╔╝██║   ███╔╝',
  '██║  ██║██║██║ ╚═╝ ██║  ███████╗',
  '╚═╝  ╚═╝╚═╝╚═╝     ╚═╝  ╚══════╝',
];
const TAGLINE = 'The control room for your coding agents';
/** The dashboard tab ignores q, so its hint has no `q quit`. */
const HINT = '←/→ range · t/w/m/y jump · r reload';

const TITLE = { fg: tone.body, bold: true };
/** Lower blocks `eighths` tall as one solid bar: font blocks leave hairlines between cells. */
const solid = (text: string, fg: string, eighths = 8, bg?: string): Segment => seg(text, { fg, bg, pixel: { kind: 'block', x: 0, w: 8, h: eighths } });
const LOGO = { fg: tone.accent, bold: true };
/** palette.rs::Palette::forecast_tone: a tone faded halfway to the background. */
const faded = new Map<string, string>();
const fade = (hex: string) => faded.get(hex) ?? faded.set(hex, blend(hex, tone.bg, 0.5)).get(hex)!;

/**
 * dashboard.rs::LADDER, from its one-line Assists step: the full Assists block
 * never fits the room's pane. Each step gives up a little more height.
 */
type Fit = { big: boolean; heatmap: boolean; blank: boolean; plot: number; models: number; teams: number; providers: number; profiles: number; showProfiles: boolean; showPairs: boolean };
const LADDER: Fit[] = [
  {},
  { blank: false },
  { profiles: 3 },
  { teams: 3 },
  { profiles: 2 },
  { teams: 2, providers: 2 },
  { models: 4 },
  { plot: 4 },
  { plot: 2 },
  { big: false },
  { heatmap: false },
  { showProfiles: false },
  { showPairs: false },
].reduce<Fit[]>(
  (steps, change) => [...steps, { ...(steps[steps.length - 1] ?? { big: true, heatmap: true, blank: true, plot: 7, models: 7, teams: 4, providers: 3, profiles: 4, showProfiles: true, showPairs: true }), ...change }],
  [],
);

const at = (day: number) => new Date(day * 86_400_000);
/** fmt.rs::fmt_day */
const fmtDay = (day: number) => MONTHS[at(day).getUTCMonth()] + ' ' + at(day).getUTCDate();
const weekStart = (day: number) => day - ((day + 3) % 7);
const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** fmt.rs::fmt_usd */
const usd = (v: number) => (v > 0 && v < 1 ? '<$1' : '$' + group(v));
/** fmt.rs::fmt_usd_compact */
function usdCompact(v: number): string {
  if (v < 1 || Math.round(v) < 1000) return usd(v);
  const [scale, suffix] = v < 999_500 ? [1e3, 'k'] : [1e6, 'M'];
  const units = Math.round((v / scale) * 10) / 10;
  return '$' + (units < 10 && units % 1 ? units.toFixed(1) : (v / scale).toFixed(0)) + suffix;
}
/** fmt.rs::fmt_tokens */
const fmtTokens = (n: number) => (n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(0) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(0) + 'K' : n.toFixed(0));
/** theme/fmt.rs::active_duration */
function duration(sec: number): string {
  const s = Math.floor(sec);
  const two = (n: number) => String(n).padStart(2, '0');
  if (s < 60) return s + 's';
  if (s < 3600) return Math.floor(s / 60) + 'm';
  if (s < 86_400) return Math.floor(s / 3600) + 'h' + two(Math.floor((s % 3600) / 60)) + 'm';
  return Math.floor(s / 86_400) + 'd' + two(Math.floor((s % 86_400) / 3600)) + 'h';
}
const ratio = (value: number, total: number) => (total > 0 ? value / total : 0);
/** dashboard.rs::percent */
const percent = (share: number) => (share <= 0 ? '0%' : share < 0.01 ? '<1%' : (share * 100).toFixed(0) + '%');
const sum = (values: number[]) => values.reduce((n, v) => n + v, 0);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const padTo = (row: Row, width: number): Row => [...row, blank(width - rowWidth(row))];
const padLeft = (row: Row, width: number): Row => [blank(width - rowWidth(row)), ...row];
/** fmt.rs::muted_units: unit letters muted, digits as they are. */
const units = (text: string): Row => text.split(/([A-Za-z]+)/).filter(Boolean).map((part) => seg(part, /[A-Za-z]/.test(part) ? { fg: tone.muted } : {}));
/** panel.rs::ellipsize */
const ellipsize = (text: string, max: number) => (cells(text) <= max ? text : [...text].slice(0, max - 1).join('') + '…');

/** A breakdown row in one range; `other` marks a folded remainder. */
type Item = { name: string; usd: number; tokens: number; kind?: Kind; hit?: number; rate?: number; sec?: number; sessions?: number; other?: boolean };

/** dashboard.rs::fold: the top `limit` rows of at least 1% each, the rest as one Other; a lone leftover keeps its name. */
function fold(items: Item[], limit: number): Item[] {
  const rows = items.filter((r) => r.usd > 0 || r.tokens > 0 || r.sec).sort((a, b) => b.usd - a.usd || b.tokens - a.tokens || (a.name < b.name ? -1 : 1));
  const total = sum(rows.map((r) => r.usd));
  const named: Item[] = [];
  const tail: Item[] = [];
  for (const r of rows) (named.length < limit && ratio(r.usd, total) >= 0.01 ? named : tail).push(r);
  if (tail.length < 2) return [...named, ...tail];
  const tokens = sum(tail.map((r) => r.tokens));
  return [
    ...named,
    {
      name: 'Other',
      other: true,
      usd: sum(tail.map((r) => r.usd)),
      tokens,
      sec: sum(tail.map((r) => r.sec ?? 0)),
      sessions: sum(tail.map((r) => r.sessions ?? 0)),
      hit: tokens ? Math.round(sum(tail.map((r) => (r.hit ?? 0) * r.tokens)) / tokens) : undefined,
    },
  ];
}

function modelItems(s: Stats, range: number): Item[] {
  const window = s.days.slice(-SPANS[range]);
  return s.models.map((m, i) => {
    const spent = sum(window.map((d) => d[i]));
    return { name: m.name, kind: m.kind, usd: spent, tokens: spent * m.tokensPerUsd, hit: m.hit[range], rate: m.rate[range] };
  });
}

/** Providers sum their models; `agent_display_name` capitalises the kind. */
function providerItems(s: Stats, range: number, models: Item[]): Item[] {
  return (Object.keys(brand) as Kind[]).map((kind) => {
    const own = models.filter((m) => m.kind === kind);
    const tokens = sum(own.map((m) => m.tokens));
    return {
      name: kind[0].toUpperCase() + kind.slice(1),
      kind,
      usd: sum(own.map((m) => m.usd)),
      tokens,
      hit: tokens ? Math.round(sum(own.map((m) => (m.hit ?? 0) * m.tokens)) / tokens) : undefined,
      sessions: s.sessions[kind][range],
    };
  });
}

const roleItems = (roles: StatsRole[], range: number): Item[] => roles.map((r) => ({ name: r.name, usd: r.usd[range], tokens: 0, sec: r.sec?.[range] }));

/** dashboard.rs::Dashboard::chart_lines: dollars per model in each bar, an hour, a day or a week. */
function series(s: Stats, range: number, width: number): number[][] {
  if (range === 0) return s.hours.slice(24);
  const weekly = range === 3;
  const count = weekly ? clamp(width - GUTTER, 1, 52) : SPANS[range];
  const span = weekly ? 7 : 1;
  return Array.from({ length: count }, (_, i) => {
    const end = s.days.length - (count - 1 - i) * span;
    return s.models.map((_, m) => sum(s.days.slice(Math.max(0, end - span), end).map((d) => d[m])));
  });
}

/** One range's unfolded rows and chart bars, which every fit step shares. */
type Figures = { total: number; models: Item[]; providers: Item[]; teams: Item[]; agents: Item[]; subagents: Item[]; bars: number[][] };

function figures(s: Stats, range: number, width: number): Figures {
  const models = modelItems(s, range);
  return {
    total: sum(models.map((m) => m.usd)),
    models,
    providers: providerItems(s, range, models),
    teams: roleItems(s.teams, range),
    agents: roleItems(s.agents, range),
    subagents: roleItems(s.subagents, range),
    bars: series(s, range, width),
  };
}

/**
 * palette.rs::Palette::model_tones over the named models by 30-day rank: a
 * provider's first model takes its brand, a later one the nearest scheme hue
 * that no brand or earlier model holds.
 */
function modelTones(s: Stats, figs: Figures[]): Map<string, string> {
  const named = new Set(figs.flatMap((f) => fold(f.models, 7).filter((m) => !m.other).map((m) => m.name)));
  const month = figs[2].models;
  const ranked = s.models.filter((m) => named.has(m.name)).sort((a, b) => month.find((m) => m.name === b.name)!.usd - month.find((m) => m.name === a.name)!.usd);
  const brands = new Set(ranked.map((m) => brand[m.kind]));
  const hues = [tone.alarm, tone.good, tone.warn, tone.cool, tone.meta, tone.accent].filter((h) => !brands.has(h));
  const taken: string[] = [];
  for (const m of ranked) {
    const own = brand[m.kind];
    const free = hues.filter((h) => !taken.includes(h));
    taken.push(!taken.includes(own) ? own : free.sort((a, b) => chromaticDistance(own, a) - chromaticDistance(own, b))[0]);
  }
  return new Map(ranked.map((m, i) => [m.name, taken[i]]));
}

/** dashboard.rs::SpendColumns: name, dollars and bar widths, and the largest row a bar fills to. */
type Columns = { name: number; gap: number; dollars: number; bar: number; max: number };

const metrics = (rows: Item[]) => ({ dollars: Math.max(7, ...rows.map((r) => cells(usd(r.usd)))), max: Math.max(0, ...rows.map((r) => r.usd)) });
const fixed = (rows: Item[], bar: number): Columns => {
  const m = metrics(rows);
  return { name: 14, gap: 0, ...m, bar: Math.max(0, bar - (m.dollars - 7)) };
};
const sized = (rows: Item[], name: number, width: number, rest: number, maxBar: number): Columns => {
  const m = metrics(rows);
  return { name, gap: 1, ...m, bar: Math.min(maxBar, Math.max(0, width - (rest + name + m.dollars))) };
};
const prefixWidth = (c: Columns) => 4 + c.name + c.gap + c.dollars + c.bar;

/** dashboard.rs::Dashboard::spend_row: marker, name, dollars, a bar against the section's largest row, share, then the section's own columns. */
function spendRow(row: Item, c: Columns, marker: string, fg: string, nameFg: string, total: number | undefined, tail: Row): Row {
  const filled = Math.round(ratio(row.usd, c.max) * c.bar);
  const line: Row = [
    marker === '█' ? solid(marker, fg) : seg(marker, { fg }),
    blank(1),
    ...padTo([seg(ellipsize(row.name, c.name), { fg: nameFg })], c.name + c.gap),
    ...padLeft([seg(usd(row.usd), { fg: tone.money })], c.dollars),
    blank(2),
    seg('━'.repeat(filled), { fg }),
    blank(c.bar - filled),
    ...(total === undefined ? [] : [blank(1), ...padLeft([seg(percent(ratio(row.usd, total)))], 4)]),
    ...tail,
  ];
  return row.other ? line.map((s) => ({ ...s, fg: tone.muted })) : line;
}

/** dashboard.rs::hit: green from 90%, yellow from 70%, red below. */
const hitCell = (r: Item): Row =>
  r.hit === undefined ? [seg('–')] : [seg(r.hit + '%', r.other ? {} : { fg: r.hit >= 90 ? tone.good : r.hit >= 70 ? tone.warn : tone.alarm })];

/** A metric column: its header, its cell in a row, and its width, padding included. */
type Metric = [head: string, cell: (r: Item) => Row, width: number];

/**
 * dashboard.rs::Dashboard::model_lines. Below its 63 columns RimZ clips the
 * table's right edge; here the metric columns give up padding, then the
 * rightmost columns go whole, so no figure is cut.
 */
function modelLines(rows: Item[], total: number, width: number, tones: Map<string, string>): Row[] {
  if (!rows.length) return [];
  const rate = rows.some((r) => !r.other && r.rate !== undefined);
  const c = fixed(rows, Math.min(48, Math.max(0, width - (rate ? 63 : 51))));
  const speed = (r: Item): Row => [seg(r.other || r.rate === undefined ? '–' : String(r.rate))];
  const tokens = (r: Item): Row => units(fmtTokens(r.tokens));
  let metrics: Metric[] = [['HIT', hitCell, 13], ...(rate ? [['TOK/S', speed, 12] satisfies Metric] : []), ['TOKENS', tokens, 8]];
  const least = ([head, cell]: Metric) => Math.max(cells(head), ...rows.map((r) => rowWidth(cell(r)))) + 2;
  const room = width - prefixWidth(c) - 5;
  while (sum(metrics.map(least)) > room) metrics = metrics.slice(0, -1);
  const widths = metrics.map(([, , w]) => w);
  while (sum(widths) > room) {
    const slack = widths.map((w, i) => w - least(metrics[i]));
    widths[slack.indexOf(Math.max(...slack))]--;
  }
  const head = [...padTo([seg('Models', TITLE)], prefixWidth(c) + 5), ...metrics.flatMap(([name], i) => padLeft([seg(name)], widths[i]))];
  return [
    head,
    ...rows.map((r) => {
      const fg = tones.get(r.name) ?? tone.muted;
      return spendRow(r, c, '█', fg, fg, total, metrics.flatMap(([, cell], i) => padLeft(cell(r), widths[i])));
    }),
  ];
}

function teamLines(rows: Item[], width: number, since?: string): Row[] {
  if (!rows.length) return [];
  const total = sum(rows.map((r) => r.usd));
  const name = clamp(Math.max(...rows.map((r) => cells(r.name))), 8, 12);
  const time = Math.max(7, ...rows.map((r) => duration(r.sec ?? 0).length)) + 2;
  const c = sized(rows, name, width, 10 + time, 48);
  const rowW = prefixWidth(c) + 5 + time;
  const left: Row = [seg('Teams', TITLE), seg(' ' + usd(total))];
  if (since && rowWidth(left) + cells(since) + 12 <= rowW) left.push(seg(since, { fg: tone.muted }));
  return [
    [...padTo(left, Math.max(rowW - 10, rowWidth(left) + 2)), seg('AGENT-TIME')],
    ...rows.map((r) => spendRow(r, c, '●', tone.accent, tone.body, total, padLeft(units(duration(r.sec ?? 0)), time))),
  ];
}

function providerLines(rows: Item[], total: number, width: number): Row[] {
  if (!rows.length) return [];
  const name = clamp(Math.max(...rows.map((r) => cells(r.name))), 8, 14);
  const sessions = Math.max(8, ...rows.map((r) => group(r.sessions ?? 0).length)) + 2;
  const c = sized(rows, name, width, 11 + sessions, 24);
  return [
    [...padTo([seg('Providers', TITLE)], prefixWidth(c)), ...padLeft([seg('HIT')], 6), ...padLeft([seg('SESSIONS')], sessions)],
    ...rows.map((r) => {
      const fg = r.kind && !r.other ? brand[r.kind] : tone.muted;
      const hit = ratio(r.usd, total) >= 0.01 ? hitCell(r) : [seg('–')];
      return spendRow(r, c, '█', fg, fg, undefined, [...padLeft(hit, 6), ...padLeft([seg(group(r.sessions ?? 0))], sessions)]);
    }),
  ];
}

function profileLines(label: string, rows: Item[], noOwner: number | undefined, width: number, fg: string, since?: string): Row[] {
  if (!rows.length && noOwner === undefined) return [];
  const total = sum(rows.map((r) => r.usd));
  const head: Row = [seg(label, TITLE), seg(' ' + usd(total))];
  if (noOwner !== undefined) head.push(seg(' · no owner ' + usd(noOwner), { fg: tone.muted }));
  if (since && rowWidth(head) + cells(since) <= width) head.push(seg(since, { fg: tone.muted }));
  if (!rows.length) return [head];
  const c = fixed(rows, Math.min(24, Math.max(0, width - 30)));
  return [head, ...rows.map((r) => spendRow(r, c, '●', fg, tone.body, total, []))];
}

/** panel.rs::heatmap_lines and grid_activity_summary, as dashboard.rs::Dashboard::heatmap lays them out. */
function heatmap(s: Stats, width: number): Row[] {
  const weeks = clamp(Math.floor((width - 6) / 2), 4, 52);
  const first = weekStart(s.today) - (weeks - 1) * 7;
  const tokensOn = (day: number) => {
    const spend = s.days[s.days.length - 1 - (s.today - day)];
    return spend ? sum(spend.map((v, m) => v * s.models[m].tokensPerUsd)) : 0;
  };
  const grid = Array.from({ length: weeks }, (_, col) => Array.from({ length: 7 }, (_, row) => (first + col * 7 + row > s.today ? undefined : tokensOn(first + col * 7 + row))));
  const levels = grid.flat().filter((v): v is number => !!v).sort((a, b) => a - b);
  const ceiling = levels.length ? levels[Math.ceil(0.9 * levels.length) - 1] : 0;
  const shade = (v: number) => (v <= 0 || ceiling <= 0 ? 0 : Math.max(0.15, Math.sqrt(Math.min(1, v / ceiling))));
  const heat = (t: number) => (t < 0.34 ? tone.faint : t < 0.67 ? tone.muted : tone.cool);

  const months = Array.from({ length: weeks }, (_, col) => at(first + col * 7).getUTCMonth());
  const label = Array<string>(weeks * 2).fill(' ');
  for (let col = 0; col < weeks; ) {
    let end = col + 1;
    while (end < weeks && months[end] === months[col]) end++;
    if (end - col >= 2) [...MONTHS[months[col]]].forEach((ch, i) => col * 2 + i < label.length && (label[col * 2 + i] = ch));
    col = end;
  }
  const rows: Row[] = Array.from({ length: 7 }, (_, row) => [
    seg('   ' + ['Mon', '', 'Wed', '', 'Fri', '', ''][row].padEnd(4), { fg: tone.muted }),
    ...grid.flatMap((week) => {
      const v = week[row];
      if (v === undefined) return [blank(2)];
      const t = shade(v);
      const level = t <= 0 ? 0 : Math.min(4, 1 + Math.round(t * 3));
      return [seg(RAMP[level], { fg: level ? heat(t) : tone.faint }), blank(1)];
    }),
  ]);

  const year = (day: number) => at(day).getUTCFullYear();
  const dated = (day: number) => fmtDay(day) + (year(day) < year(s.today) ? ' ' + year(day) : '');
  const active = Array.from({ length: s.today - first + 1 }, (_, i) => first + i).filter((d) => tokensOn(d) > 0);
  const busiest = active.reduce((best, d) => (tokensOn(d) >= tokensOn(best) ? d : best), active[0]);
  let streak = 0;
  for (let d = tokensOn(s.today) > 0 ? s.today : s.today - 1; tokensOn(d) > 0; d--) streak++;
  const summary = active.length + ' active days since ' + dated(first) + ' · streak ' + streak + ' day' + (streak === 1 ? '' : 's') + ' · busiest ' + (active.length ? dated(busiest) : '–');

  const key: Row = [seg('  Less ', { fg: tone.muted }), ...[...RAMP].flatMap((g, i) => [seg(g, { fg: i ? heat(i / 4) : tone.faint }), blank(1)]), seg('More', { fg: tone.muted })];
  const at40 = Math.min(40, Math.max(0, width - cells(summary)));
  const keyRows: Row[] = rowWidth(key) + 2 <= at40 ? [[...padTo(key, at40), seg(summary, { fg: tone.muted })]] : [key, ...wrap(summary, width).map((line) => [seg(line, { fg: tone.muted })])];
  return [[seg('Token activity', TITLE)], [seg('       ' + label.join('').trimEnd(), { fg: tone.muted })], ...rows, ...keyRows];
}

/** dashboard.rs::round_ceiling */
function roundCeiling(max: number): number {
  if (max <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  return ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((step) => step * magnitude).find((c) => c >= max) ?? magnitude * 10);
}

/** dashboard.rs::eighths */
const eighths = (spent: number, ceiling: number, height: number) => (spent <= 0 ? 0 : clamp(Math.round((spent / ceiling) * height * 8), 1, height * 8));

/** The model whose stacked dollars hold the height `at`; Other has no name. */
function segmentAt(segments: [string | undefined, number][], at: number): string | undefined {
  let total = 0;
  return segments.find(([, spent]) => (total += spent) > at)?.[0];
}

/** panel.rs::spend_trend and trend_label: the window against the equal one before it. */
function trend(s: Stats, span: number): string {
  const spent = (from: number) => sum(s.days.slice(s.days.length - from - span, s.days.length - from).flat());
  const prior = spent(span);
  if (prior <= 0) return '';
  const change = ((spent(0) - prior) / prior) * 100;
  const label = Math.round(Math.abs(change)) === 0 ? '±0%' : (change >= 0 ? '↑' : '↓') + (Math.abs(change) > 999 ? '999%+' : Math.abs(change).toFixed(0) + '%');
  return label + ' vs prior ' + span + ' days';
}

/** dashboard.rs::Dashboard::chart_lines: spend bars stacked by the Models table's named rows, on a labelled axis. */
function chart(s: Stats, range: number, spend: number[][], shown: number, width: number, height: number, titleBlank: boolean, named: string[], tones: Map<string, string>): Row[] {
  const hourly = range === 0;
  const weekly = range === 3;
  const count = spend.length;
  const span = weekly ? 7 : 1;
  const totals = spend.map(sum);
  const yesterday = hourly ? s.hours.slice(0, 24).map(sum) : totals.map(() => 0);
  const today = sum(s.days[s.days.length - 1]);
  const extension = hourly ? 0 : Math.max(0, s.forecast - today);
  const ceiling = roundCeiling(Math.max(0, ...totals, ...yesterday, totals[count - 1] + extension));
  const average = hourly ? 0 : sum(totals) / count;
  const ghosts = yesterday.map((v) => Math.round((v / ceiling) * height));
  const comparison = fade(tone.muted);
  const nearest = (v: number) => clamp(Math.round((v / ceiling) * height), 1, height) - 1;
  const averageRow = average > 0 ? nearest(average) : -1;
  const magnitude = 10 ** Math.floor(Math.log10(ceiling));
  const tick = [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((step) => step * magnitude).filter((v) => v <= ceiling && v % 1 === 0).pop();
  const ticks = new Map<number, string>();
  for (const v of tick ? [tick, tick / 2] : []) if (v >= 1 && v % 1 === 0) ticks.set(nearest(v), usdCompact(v));
  const stride = clamp(Math.floor((width - GUTTER + 1) / count), 1, weekly ? 2 : width);
  const barWidth = weekly ? 1 : Math.max(1, stride - 1);
  const gap = stride - barWidth;
  const toneOf = (name?: string) => (name && tones.get(name)) || tone.muted;

  const left = hourly ? 'Spend per hour · today' : weekly ? 'Spend per week · last ' + count + ' weeks' : 'Spend per day · last ' + SPANS[range] + ' days';
  let right = hourly
    ? 'today ' + usd(today) + ' so far · ~' + usd(s.forecast) + ' by midnight · █ yesterday ' + usd(sum(yesterday))
    : weekly
      ? ''
      : trend(s, SPANS[range]);
  if (hourly && cells(left) + 2 + cells(right) > width) right = right.slice(right.indexOf(' · ') + 3);
  // Where RimZ would clip the title mid-word, whole clauses go: the title's, then the comparison's.
  let title = left;
  const over = () => cells(title) + 2 + cells(right) > width;
  while (over() && title.includes(' · ')) title = title.slice(0, title.lastIndexOf(' · '));
  while (over() && right.includes(' · ')) right = right.slice(right.indexOf(' · ') + 3);
  const [before, after] = right.split('█');
  const rightRow: Row = after === undefined ? [seg(before, { fg: tone.muted })] : [seg(before, { fg: tone.muted }), seg('█', { fg: comparison }), seg(after, { fg: tone.muted })];
  const lines: Row[] = [[...padTo([seg(title, TITLE)], width - cells(right)), ...rightRow]];
  if (titleBlank) lines.push([]);

  const top = named.map((name) => s.models.findIndex((m) => m.name === name));
  const bars = spend.map((models, i) => {
    const total = totals[i];
    const projected = total + (i === count - 1 ? extension : 0);
    if (projected <= 0 || (hourly && i >= shown)) return [];
    const stack: [string | undefined, number][] = [...top.map((m): [string, number] => [s.models[m].name, models[m]]), [undefined, Math.max(0, total - sum(top.map((m) => models[m])))]];
    const units = eighths(projected, ceiling, height);
    const spent = eighths(total, ceiling, height);
    const forecast = fade(toneOf(spent ? segmentAt(stack, ((spent - ((spent - 1) % 8 + 1) / 2) / spent) * total) : undefined));
    const n = Math.ceil(units / 8);
    return Array.from({ length: n }, (_, cell): Segment => {
      const full = Math.min(8, units - cell * 8);
      const part = clamp(spent - cell * 8, 0, 8);
      if (!part) return solid(BLOCKS[full - 1], forecast, full);
      const bg = full > part ? forecast : ghosts[i] > n && cell + 1 === n ? comparison : undefined;
      return solid(BLOCKS[part - 1], toneOf(segmentAt(stack, ((cell * 8 + part / 2) / spent) * total)), part, bg);
    });
  });
  for (let row = height - 1; row >= 0; row--) {
    const isAverage = row === averageRow;
    const base = isAverage ? '┄' : ' ';
    const line: Row = [seg((isAverage ? usdCompact(average) : (ticks.get(row) ?? '')).padStart(GUTTER - 3) + (isAverage ? ' ┼ ' : ' ┤ '), { fg: isAverage ? tone.faint : tone.muted })];
    bars.forEach((bar, i) => {
      const cell = bar[row];
      if (cell) line.push({ ...cell, text: cell.text.repeat(barWidth) });
      else if (row < ghosts[i]) line.push(solid('█'.repeat(barWidth), comparison));
      else line.push(seg(base.repeat(barWidth), { fg: tone.faint }));
      if (i + 1 < count) line.push(seg(base.repeat(gap), { fg: tone.faint }));
    });
    lines.push(line);
  }

  const last = hourly ? '23' : weekly ? 'now' : 'today';
  const lastStart = barWidth >= last.length ? (count - 1) * stride : Math.max(0, count * stride - gap - last.length);
  let axis: Row = [];
  for (let i = 0; i < count - 1; i += [6, 1, 7, 13][range]) {
    const label = hourly ? String(i).padStart(2, '0') : fmtDay(s.today - (count - 1 - i) * span);
    const start = i * stride;
    if ((axis.length && start < rowWidth(axis) + 1) || start + label.length + 1 >= lastStart) continue;
    axis = [...padTo(axis, start), seg(label, { fg: tone.muted })];
  }
  lines.push([seg('$0'.padStart(GUTTER - 3) + ' └─', { fg: tone.muted }), ...padTo(axis, lastStart), seg(last, { fg: hourly ? tone.muted : tone.accent })]);
  return lines;
}

/** dashboard.rs::pair: two sections side by side from 100 columns, else one under the other. */
function pair(left: Row[], right: Row[], split?: [number, number]): Row[] {
  if (!left.length) return right;
  if (!right.length) return left;
  if (!split) return [...left, [], ...right];
  return Array.from({ length: Math.max(left.length, right.length) }, (_, i) => [...padTo(clip(left[i] ?? [], split[0]), split[0] + PAIR_GAP), ...clip(right[i] ?? [], split[1])]);
}

/**
 * The range rail. Where dashboard.rs's compact rail would still overrun the
 * pane, the separators tighten, then whole tabs wrap to a second row.
 */
function rail(tabs: Segment[], width: number): Row[] {
  const sep = seg(rowWidth(tabs) + 5 * (tabs.length - 1) <= width ? '  ·  ' : ' · ', { fg: tone.muted });
  const rows: Row[] = [[]];
  for (const tab of tabs) {
    const row = rows[rows.length - 1];
    if (row.length && rowWidth(row) + rowWidth([sep, tab]) > width) rows.push([tab]);
    else row.push(...(row.length ? [sep, tab] : [tab]));
  }
  return rows;
}

/** What a frame draws from, whichever range and fit step. */
type View = { heat: Row[]; tones: Map<string, string>; figs: Figures[] };

/** dashboard.rs::Dashboard::lines: one range's frame at one fit step. */
function lines(s: Stats, range: number, width: number, f: Fit, view: View, shown: number): Row[] {
  const { heat, tones, figs } = view;
  const fig = figs[range];
  const out: Row[] = [];
  const section = (block: Row[]) => {
    if (!block.length) return;
    if (out.length && out[out.length - 1].length) out.push([]);
    out.push(...block);
  };
  if (f.big) {
    const indent = blank(Math.floor((width - cells(WORDMARK[0])) / 2));
    const wordmark = (line: string) => line.split(/(█+)/).filter(Boolean).map((part) => (part[0] === '█' ? solid(part, LOGO.fg) : seg(part, LOGO)));
    out.push(...WORDMARK.map((line) => [indent, ...wordmark(line)]), [blank(Math.floor((width - cells(TAGLINE)) / 2)), seg(TAGLINE, { fg: tone.muted })], []);
  } else {
    const line = 'RimZ · ' + TAGLINE;
    out.push([blank(Math.floor((width - cells(line)) / 2)), seg(line, LOGO)]);
  }
  if (f.heatmap) section(f.blank ? [heat[0], [], ...heat.slice(1)] : heat);

  const totals = figs.map((x) => x.total);
  const labels = TABS.map((tab, r) => tab + ' ' + usd(totals[r]));
  const full = sum(labels.map(cells)) + 19;
  section(rail(TABS.map((tab, r) => (r === range ? seg('[ ' + labels[r] + ' ]', { fg: tone.accent, bold: true }) : seg(full > width ? tab : labels[r], { fg: tone.body }))), width));

  const models = fold(fig.models, f.models);
  section(chart(s, range, fig.bars, shown, width, f.plot, f.blank, models.filter((m) => !m.other).map((m) => m.name), tones));
  section(modelLines(models, totals[range], width, tones));

  const left = Math.floor((width - PAIR_GAP) / 2);
  const split: [number, number] | undefined = width >= PAIR_MIN_WIDTH ? [left, width - left - PAIR_GAP] : undefined;
  const band = (both: boolean): [number, number] => (split && both ? split : [width, width]);
  const since = s.today - SPANS[range] + 1 < s.rolesSince ? ' · roles since ' + MONTHS[at(s.rolesSince).getUTCMonth()] + ' ' + String(at(s.rolesSince).getUTCDate()).padStart(2, '0') : undefined;
  const allTeams = fig.teams;
  const teamsShown = f.showPairs && allTeams.some((t) => t.usd > 0);
  if (f.showPairs) {
    const teams = teamsShown ? fold(allTeams, f.teams) : [];
    const providers = fold(fig.providers, f.providers);
    const [tw, pw] = band(teams.length > 0 && providers.length > 0);
    section(pair(teamLines(teams, tw, since), providerLines(providers, totals[range], pw), split));
  }
  if (f.showProfiles) {
    const allAgents = fig.agents;
    const agents = fold(allAgents, f.profiles);
    const subagents = fold(fig.subagents, f.profiles);
    const owned = sum(allAgents.map((a) => a.usd)) + sum(allTeams.map((t) => t.usd));
    const noOwner = totals[range] - owned >= 0.01 ? totals[range] - owned : undefined;
    const agentsDrawn = agents.length > 0 || noOwner !== undefined;
    const [aw, sw] = band(agentsDrawn && subagents.length > 0);
    section(
      pair(
        profileLines('Agents', agents, noOwner, aw, tone.meta, teamsShown ? undefined : since),
        profileLines('Subagents', subagents, undefined, sw, tone.cool, teamsShown || agentsDrawn ? undefined : since),
        split,
      ),
    );
  }

  const kinds = s.assists;
  const assists: Row = kinds.length ? [seg('Assists', TITLE), seg('  ' + kinds.length + ' kind' + (kinds.length === 1 ? '' : 's') + ' · rimz stats --assists', { title: kinds.join(' · ') })] : [];
  const hint: Row = [seg(HINT, { fg: tone.muted })];
  if (assists.length && rowWidth(assists) + 2 + rowWidth(hint) <= width) section([[...padTo(assists, width - rowWidth(hint)), ...hint]]);
  else {
    section(assists.length ? [assists] : []);
    section([hint]);
  }
  return out;
}

/**
 * dashboard.rs::Dashboard::frame: the first ladder step at which every range
 * fits, so switching ranges never moves the frame.
 */
function fitted(s: Stats, w: number, height: number): { step: Fit; tallest: number; view: View } {
  const figs = TABS.map((_, r) => figures(s, r, w));
  const view: View = { heat: heatmap(s, w), tones: modelTones(s, figs), figs };
  for (const step of LADDER) {
    const tallest = Math.max(...TABS.map((_, r) => lines(s, r, w, step, view, 24).length));
    if (tallest <= height) return { step, tallest, view };
  }
  return { step: LADDER[LADDER.length - 1], tallest: height, view };
}

/**
 * Finding the fit builds every range at each ladder step, about twenty frames'
 * work. worldAt hands each frame a fresh copy of the history, so the fit is
 * kept by the history's content.
 */
let kept: { key: string; fit: ReturnType<typeof fitted> } | undefined;

/** The dashboard's rows at up to 113 columns, before the pane centres them; the key hint survives a cut. */
export function statsFrame(pane: StatsPane, width: number, height: number): Row[] {
  const s = pane.stats;
  const w = Math.min(width, MAX_WIDTH);
  const key = w + 'x' + height + JSON.stringify(s);
  if (kept?.key !== key) kept = { key, fit: fitted(s, w, height) };
  const { step, view } = kept.fit;
  const out = lines(s, pane.range, w, step, view, pane.shown ?? 24);
  if (out.length <= height) return out;
  const hint = out[out.length - 1];
  const head = out.slice(0, height - 1);
  while (head.length && !head[head.length - 1].length) head.pop();
  return [...head, hint];
}

/** The dashboard centred in the pane at up to 113 columns, and by its tallest range's height. */
export function composeStatsPane(pane: StatsPane, width: number, height: number): Row[] {
  const w = Math.min(width, MAX_WIDTH);
  const out = statsFrame(pane, width, height);
  const top = Math.floor((height - kept!.fit.tallest) / 2);
  const margin = blank(Math.floor((width - w) / 2));
  return Array.from({ length: height }, (_, i) => {
    const row = out[i - top];
    return fit(row?.length ? [margin, ...clip(row, w)] : [], width);
  });
}
