import { blank, cells, clip, countdown, fit, pin, rowWidth, seg, type Row, type Segment } from './cells.ts';
import { FRAMES, G, HOUR_FACES } from './glyphs.ts';
import { blend, brand, budgetTone, contextHeat, heatTone, lift, tone, type Kind } from './palette.ts';
import type { Block, Booking, Budget, Cache, Card, Entry, Group, Pipeline, Provider, Role, Strip, Tokens, Totals, Trigger, World } from './world.ts';

// The RimZ sidebar at 54 columns: cockpit on top, worktree groups of agent
// cards in the middle, the provider dashboard pinned to the bottom. Layout and
// tones follow crates/rimz/src/sidebar_pane/render (compose.rs, sections/*).
// Every row is 54 cells: a gutter, 52 content cells, a gutter.

export const SIDEBAR_COLS = 54;
const CONTENT = SIDEBAR_COLS - 2;
/** Cells of the meter bar beside its lead, percent and age pin (gauge.rs::bar_row). */
const METER_CELLS = 36;
const ART_CELLS = 9;
/** The provider block's width right of the emblem column. */
const BLOCK = CONTENT - ART_CELLS - 1;
const BUDGET_CELLS = 29;

/** Clickable places in the sidebar, each named in plain words: a card's rows, and a provider tab's cells. */
export type Hits = {
  cards: { id: string; top: number; height: number; label: string }[];
  /** `shown`: the tab whose provider the dashboard shows. */
  tabs: { kind: Kind; top: number; left: number; width: number; label: string; shown: boolean }[];
  /** The footer's `? for help`. */
  help: { top: number; left: number; width: number };
  /** The open help overlay's box. */
  legend?: { top: number; left: number; width: number; height: number };
};

/**
 * `provider` is a visitor's pick on the tab rail; without one the dashboard
 * shows the scene's own tab click while the selection stays on that
 * provider's agents (render/mod.rs::dashboard_pick), else the selected
 * agent's provider, which also leads the rail (render/mod.rs::dashboard_lead,
 * sections/provider.rs::rail_order).
 */
export function composeSidebar(
  world: World,
  { height, selection, tick, provider, help }: { height: number; selection: string; tick: number; provider?: Kind; help?: boolean },
): { rows: Row[]; hits: Hits } {
  const cards = world.groups.flatMap((g) => g.cards);
  const kindOf = (id: string) => cards.find((c) => c.id === id)?.kind;
  const lead = world.providers.find((p) => p.kind === kindOf(selection)) ?? world.providers[0];
  const rail = [lead, ...world.providers.filter((p) => p !== lead)];
  const top = cockpit(world).map((r) => framed(r, 'none'));
  const clicked = world.provider && world.provider.at >= world.selectionAt && kindOf(selection) === kindOf(world.selection) ? world.provider.kind : undefined;
  const dash = dashboard(world, rail, provider ?? clicked ?? lead.kind);
  const bottom = dash.rows.map((r) => framed(r, 'none'));
  const viewport = height - top.length - bottom.length;
  const body: Row[] = [];
  const hits: Hits = {
    cards: [],
    tabs: dash.tabs.map((t) => ({ ...t, top: height - bottom.length + t.top, left: 1 + t.left })),
    help: { top: height - 1, left: 1 + CONTENT - cells(HELP), width: cells(HELP) },
  };
  world.groups.forEach((group, i) => {
    if (i > 0) body.push(framed([], 'none'));
    const lane = group.cards.some((c) => c.id === selection);
    const frame = lane ? 'lane' : 'none';
    body.push(framed(groupHeader(group, lane), frame));
    for (const strip of group.strips ?? []) body.push(framed(stripRow(strip, group.cards), frame));
    if (group.pipeline) body.push(framed(pipelineRow(group.pipeline, group.cards), frame));
    for (const card of group.cards) {
      const selected = card.id === selection;
      const start = body.length;
      for (const row of cardRows(card, selected, tick)) {
        body.push(framed(row, selected ? 'selected' : lane ? 'lane' : 'none'));
      }
      if (start < viewport && world.windows.some((w) => card.id in w.panes)) {
        hits.cards.push({ id: card.id, top: top.length + start, height: Math.min(body.length, viewport) - start, label: cardLabel(card) });
      }
    }
  });
  const shown = body.slice(0, viewport);
  while (shown.length < viewport) shown.push(framed([], 'none'));
  const rows = [...top, ...shown, ...bottom];
  if (help) {
    // render/mod.rs::draw_help_overlay: flush right, on the dashboard's top edge, clipped to the cards' rows.
    const box = helpBox();
    const y = Math.max(top.length, top.length + viewport - box.length);
    const x = SIDEBAR_COLS - rowWidth(box[0]);
    const shownBox = box.slice(0, top.length + viewport - y);
    shownBox.forEach((row, i) => (rows[y + i] = [...clip(rows[y + i], x), ...row]));
    hits.legend = { top: y, left: x, width: rowWidth(box[0]), height: shownBox.length };
  }
  return { rows, hits };
}

// Frames: the gutters either side of the 52 content cells (sections/mod.rs::with_gutter).

type Frame = 'none' | 'lane' | 'selected';

const rail = (text: string, x: number, w: number, style: Omit<Segment, 'text'>): Segment =>
  seg(text, { fg: tone.selection, ...style, pixel: { kind: 'block', x, w } });

/** theme.rs::Theme::selection_band: the selected card's recessed background. */
const BAND = lift(tone.selectionBg, -0.05);

function framed(content: Row, frame: Frame): Row {
  const row = fit(content, CONTENT);
  switch (frame) {
    case 'none':
      return [blank(1), ...row, blank(1)];
    case 'lane':
      return [rail('▎', 0, 2, { dim: true }), ...row, rail('🮇', 6, 2, { dim: true })];
    case 'selected':
      return [
        rail('▌', 0, 4, { bold: true, bg: BAND }),
        ...row.map((s) => ({ ...s, bg: s.bg ?? BAND })),
        rail('▐', 4, 4, { bold: true, bg: BAND }),
      ];
  }
}

// Formats (theme/fmt.rs, sidebar_pane/render/fmt.rs).

/** compact_count: floored whole k / M / B. */
function count(n: number): string {
  if (n < 1e3) return String(Math.floor(n));
  if (n < 1e6) return Math.floor(n / 1e3) + 'k';
  if (n < 1e9) return Math.floor(n / 1e6) + 'M';
  return Math.floor(n / 1e9) + 'B';
}

/** tokens_short: one decimal from 1k up. */
function tokensShort(n: number): string {
  if (n < 1e3) return String(n);
  const [unit, suffix] = n < 1e6 ? [1e3, 'k'] : n < 1e9 ? [1e6, 'M'] : [1e9, 'B'];
  return (n / unit).toFixed(1) + suffix;
}

/** dollars2: grouped dollars, always two cents digits. */
function dollars(n: number): string {
  const cents = Math.round(Math.max(0, n) * 100);
  return '$' + Math.floor(cents / 100).toLocaleString('en-US') + '.' + String(cents % 100).padStart(2, '0');
}

/** dollars_estimate: two significant figures behind a tilde. */
function dollarsEstimate(n: number): string {
  const rounded = Number(n.toPrecision(2));
  return '~$' + (rounded < 10 ? rounded.toFixed(2) : String(Math.round(rounded)));
}

/** pct_label: five cells, one decimal. */
function pctLabel(p: number): string {
  if (p >= 99.95) return ' 100%';
  if (p > 0 && p < 0.1) return '<0.1%';
  return p.toFixed(1).padStart(4) + '%';
}

/** model_display.rs::window_short: whole k or M. */
function windowShort(n: number): string {
  return n >= 1e6 ? Math.floor(n / 1e6) + 'M' : Math.floor(n / 1e3) + 'k';
}

/** age_label: the largest whole unit. */
function age(sec: number): string {
  if (sec < 60) return Math.floor(sec) + 's';
  if (sec < 3600) return Math.floor(sec / 60) + 'm';
  if (sec < 86400) return Math.floor(sec / 3600) + 'h';
  return Math.min(99, Math.floor(sec / 86400)) + 'd';
}

/** theme/fmt.rs::run_duration: one unit under an hour, then hours and minutes, then days and hours. */
function runDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  if (s < 60) return s + 's';
  if (s < 3600) return Math.floor(s / 60) + 'm';
  if (s < 86400) return Math.floor(s / 3600) + 'h' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + 'm';
  return Math.floor(s / 86400) + 'd' + String(Math.floor((s % 86400) / 3600)).padStart(2, '0') + 'h';
}

function runtime(sec: number): string {
  if (sec < 60) return '<1m';
  return sec < 3600 ? Math.floor(sec / 60) + 'm' : Math.floor(sec / 3600) + 'h';
}

const sep = (fg: string = tone.muted) => seg(' · ', { fg });

// Cockpit (sections/cockpit.rs, sections/fleet.rs).

function cockpit(world: World): Row[] {
  const cards = world.groups.flatMap((g) => g.cards);
  const spend = cards.reduce((n, c) => n + c.usd, world.spendBase);
  const roles = cards.map((c) => bucketOf(c.role));
  const bucket = (role: Bucket, title: string): Row => {
    const { glyph, fg } = STATUS[role];
    const n = roles.filter((r) => r === role).length;
    const label = title + ': ' + n;
    return n === 0
      ? [seg(glyph, { fg, title: label }), seg(' 0', { fg: tone.body, title: label })]
      : [seg(glyph + ' ' + n, { fg, title: label })];
  };
  const join = (rows: Row[]) => rows.flatMap((r, i) => (i ? [blank(3), ...r] : r));
  return [
    pin(
      [seg(G.workspace + ' ' + world.workspace, { fg: tone.good, bold: true, title: 'Workspace' })],
      [seg(world.path, { fg: tone.muted, title: 'Workspace root' })],
      CONTENT,
    ),
    [],
    pin(
      [seg(G.sessions, { fg: tone.accent, title: 'Sessions today' }), seg(' ' + world.sessions, { fg: tone.body, title: 'Sessions today' })],
      tokenSpans(world.tokens, 'today'),
      CONTENT,
    ),
    pin(
      [seg(G.liveAgents, { fg: tone.clay, title: 'Live agents in this room' }), seg(' ' + cards.length, { fg: tone.body, title: 'Live agents in this room' })],
      [seg(dollars(spend), { fg: tone.money, bold: true, title: 'Spent today in this workspace' })],
      CONTENT,
    ),
    [seg('─'.repeat(CONTENT), { fg: tone.rule, dim: true })],
    pin(
      join([
        bucket('ask', 'Waiting on you'),
        bucket('failed', 'Failed'),
        bucket('paused', 'Paused'),
        bucket('done', 'Done'),
      ]),
      join([
        bucket('working', 'Working'),
        bucket('sleeping', 'Sleeping'),
        bucket('idle', 'Idle'),
      ]),
      CONTENT,
    ),
    [],
  ];
}

type Bucket = 'ask' | 'failed' | 'paused' | 'done' | 'working' | 'sleeping' | 'idle';

/** Each status's glyph and resting tone (labels/glyphs.rs::status_rest_style), in the cockpit and the help legend. */
const STATUS: Record<Bucket, { glyph: string; fg: string }> = {
  ask: { glyph: G.ask, fg: tone.warn },
  failed: { glyph: G.failed, fg: tone.alarm },
  paused: { glyph: G.paused, fg: tone.cool },
  done: { glyph: G.done, fg: tone.good },
  working: { glyph: G.working, fg: tone.clay },
  sleeping: { glyph: G.sleeping, fg: tone.cool },
  idle: { glyph: G.idle, fg: tone.body },
};

const bucketOf = (role: Role): Bucket =>
  role === 'asking' ? 'ask' : role === 'paused' ? 'paused' : role === 'sleeping' ? 'sleeping' : role === 'idle' ? 'idle' : role === 'done' ? 'done' : 'working';

/** labels/meters.rs::token_breakdown_spans: total, then input, output and cache reads. */
function tokenSpans(t: Tokens, when: string): Row {
  return [
    seg(G.total, { fg: tone.cool, title: 'Tokens ' + when + ': ' + tokensShort(t.total) + ' total' }),
    seg(' ' + count(t.total), { fg: tone.body }),
    seg(' ' + G.input + ' ', { fg: tone.expense, title: 'Input tokens ' + when + ', cache writes included' }),
    seg(count(t.input), { fg: tone.body }),
    seg(' ' + G.output + ' ', { fg: tone.accent, title: 'Output tokens ' + when }),
    seg(count(t.output), { fg: tone.body }),
    seg(' ' + G.cacheRead + ' ', { fg: tone.good, title: 'Cache-read tokens ' + when }),
    seg(count(t.cacheRead), { fg: tone.body }),
  ];
}

// Worktree group header (sections/worktree.rs::group_header).

/** The trunk's own checkout: its header carries no branch summary. */
const TRUNK = 'main';

function groupHeader(g: Group, lane: boolean): Row {
  const left = [seg(G.branch + ' ' + g.lane, { fg: tone.body, bold: true, title: g.lane === TRUNK ? 'The main checkout' : 'Worktree ' + g.lane })];
  const pr = g.pr === undefined ? '' : 'Pull request #' + g.pr;
  if (pr) left.push(blank(1), seg(G.ciPassing, { fg: tone.good, title: pr + ': CI passing' }), blank(1), seg('#' + g.pr, { fg: tone.cool, title: pr }));
  const git = 'Branch ' + g.lane + ': ' + g.ahead + ' commits ahead of main, +' + g.added + ' -' + g.removed + ' lines';
  const right = g.lane === TRUNK ? [] : [
    seg('⇡' + g.ahead, { fg: tone.body, dim: true, title: git }),
    blank(2),
    seg('+' + g.added, { fg: tone.good, dim: true, title: git }),
    blank(1),
    seg('-' + g.removed, { fg: tone.alarm, dim: true, title: git }),
    blank(2),
    pr
      ? seg(G.prQueue + ' main', { fg: tone.cool, title: pr + ' is in the merge queue for main' })
      : seg(G.trunk + ' main', { fg: tone.body, title: 'Branched from main and not merged yet' }),
  ];
  const gap = CONTENT - rowWidth(left) - rowWidth(right);
  const filler = lane
    ? [blank(1), seg('┄'.repeat(gap - 2), { fg: tone.selection, dim: true }), blank(1)]
    : [seg(' '.repeat(gap), { fg: tone.faint })];
  return [...left, ...filler, ...right];
}

/** workflow.rs::workflow_line: the run's open step and its age, the run's age pinned right; the step owner's card, when in the group, says the state. */
function stripRow(s: Strip, cards: Card[]): Row {
  const title = 'Workflow ' + s.name + ': step ' + s.summary + ', ' + runDuration(s.stepSec) + ' in this step';
  const word = cards.some((c) => c.id === s.owner) ? [] : [blank(1), seg(s.word, { fg: tone.body, title })];
  return pin(
    [blank(2), seg(s.name, { fg: tone.meta, title }), blank(1), seg('◉ ' + s.summary, { fg: tone.clay, bold: true, title }), ...word, seg(' ' + runDuration(s.stepSec), { fg: tone.muted, title })],
    [seg(runDuration(s.runSec), { fg: tone.muted, title: 'Workflow ' + s.name + ' has run ' + runDuration(s.runSec) })],
    CONTENT,
  );
}

/**
 * worktree.rs::pipeline_line: passed stages green, the current one in its
 * owner's status tone with its clock, later ones hollow; the team's total
 * time pinned right.
 */
function pipelineRow(p: Pipeline, cards: Card[]): Row {
  const owner = cards.find((c) => c.id === p.owner);
  const ownerTone = !owner ? tone.muted : owner.role === 'done' ? tone.good : owner.role === 'idle' ? tone.fg : tone.clay;
  const name = p.stages[p.stage];
  const title = 'Team ' + p.team + ': ' + name + ', stage ' + (p.stage + 1) + ' of ' + p.stages.length + ', ' + runDuration(p.stageSec) + ' in this stage';
  const track = p.stages.flatMap((_, i): Row => {
    const lead = i ? [blank(1)] : [];
    if (i < p.stage) return [...lead, seg('●', { fg: tone.good, title })];
    if (i > p.stage) return [...lead, seg('○', { fg: tone.muted, title })];
    return [...lead, seg('◉ ' + name, { fg: ownerTone, title }), seg(' ' + runDuration(p.stageSec), { fg: tone.muted, title })];
  });
  return pin(
    [blank(2), seg(p.team, { fg: tone.meta, title }), blank(1), ...track],
    [seg(runDuration(p.totalSec), { fg: tone.muted, title: 'Team ' + p.team + ' has run ' + runDuration(p.totalSec) })],
    CONTENT,
  );
}

// Agent cards (sections/agent_card/*), expanded density: every engaged card
// keeps its stats line, cache notice and delegation entries.

function cardRows(card: Card, selected: boolean, tick: number): Row[] {
  const rows = [identity(card, selected, tick), description(card, selected), meter(card)];
  if (card.context.kind === 'measured') rows.push(stats(card));
  const cache = cacheLine(card);
  if (cache) rows.push(cache);
  return [...rows, ...delegation(card, tick)];
}

const NATURAL: Partial<Record<Role, string>> = {
  working: tone.clay,
  thinking: tone.clay,
  delegating: tone.clay,
  compacting: tone.meta,
  asking: tone.warn,
  paused: tone.cool,
  sleeping: tone.cool,
  done: tone.good,
};

const ROLE_TITLE: Record<Role, string> = {
  working: 'Working',
  thinking: 'Thinking',
  delegating: 'Delegating: its subagents or waits hold the turn',
  compacting: 'Compacting its context',
  asking: 'Waiting on you: it asked a question',
  paused: 'Paused: its provider stopped it on a limit',
  sleeping: 'Sleeping: a wait will wake it',
  idle: 'Idle',
  done: 'Done',
};

const ROLE_WORD: Record<Role, string> = {
  working: 'working',
  thinking: 'thinking',
  delegating: 'delegating',
  compacting: 'compacting',
  asking: 'waiting on you',
  paused: 'paused',
  sleeping: 'sleeping',
  idle: 'idle',
  done: 'done',
};

const cardLabel = (card: Card) => card.handle + ', ' + card.model + ', ' + ROLE_WORD[card.role] + ': ' + describe(card).text;

/** agents/state.rs::PendingWaitTrigger::headline. */
const headline = (t: Trigger) => (t.kind !== 'timer' ? t.subject : t.leftSec > 0 ? 'in ' + Math.ceil(t.leftSec / 60) + 'm' : 'due');

/** agents/state.rs::PendingWait::label. */
function waitLabel(t: Trigger): string {
  if (t.kind === 'timer') return t.leftSec > 0 ? 'wakes ' + headline(t) : 'wakes now';
  return t.kind === 'signal' ? 'wakes on ' + t.subject : 'wakes when workflow ' + t.subject + ' ends';
}

/** row.rs::AgentCard::description: a card at rest on a wait says what wakes it. */
function describe(card: Card): { text: string; waiting: boolean } {
  if (card.role === 'paused' && card.error) return { text: card.error, waiting: true };
  const wait = card.role === 'sleeping' || card.role === 'delegating' ? card.triggers?.[0] : undefined;
  return wait ? { text: waitLabel(wait), waiting: true } : { text: card.description, waiting: !!card.waiting };
}

function head(role: Role, tick: number): string {
  if (role === 'idle') return G.idle;
  if (role === 'done') return G.done;
  if (role === 'asking') return G.ask;
  if (role === 'paused') return G.paused;
  if (role === 'sleeping') return G.sleeping;
  const frames = [...FRAMES[role]];
  return frames[tick % frames.length];
}

/** A read card off the selection paints softer: OKLab lightness -0.05 (theme.rs::body_brand). */
const soften = (hex: string, selected: boolean) => (selected ? hex : lift(hex, -0.05));

function identity(card: Card, selected: boolean, tick: number): Row {
  const natural = NATURAL[card.role];
  const lead = seg(head(card.role, tick), {
    fg: natural ? soften(natural, selected) : selected ? tone.fg : tone.body,
    title: ROLE_TITLE[card.role],
  });
  const left = [
    lead,
    blank(1),
    seg(card.handle, { fg: soften(brand[card.kind], selected), title: 'Agent ' + card.handle }),
    sep(),
    seg(card.model, { fg: tone.muted, title: 'Model' }),
    sep(),
    seg(card.effort, { fg: tone.muted, title: 'Reasoning effort' }),
    sep(),
    seg(windowShort(card.point), { fg: tone.meta, dim: true, title: 'Compacts at ' + windowShort(card.point) + ' of a ' + windowShort(card.capacity) + ' window' }),
    seg('/' + windowShort(card.capacity), { fg: tone.muted, title: 'Context window' }),
  ];
  return pin(left, [seg(dollars(card.usd), { fg: tone.money, bold: true, title: 'Spent by ' + card.handle + ' and its subagents' })], CONTENT);
}

/** The due-message mark ends level with the meter's percent (agent_card/mod.rs::message_marks). */
function description(card: Card, selected: boolean): Row {
  const { text, waiting } = describe(card);
  const fg = waiting || !selected ? tone.body : tone.fg;
  const what = card.role === 'paused' ? "Its provider's error" : waiting ? 'What it waits on' : 'What it is doing';
  const left = [blank(2), seg(text, { fg, italic: waiting, title: what })];
  if (!card.due) return left;
  const title = card.due + (card.due === 1 ? ' message' : ' messages') + ' queued for ' + card.handle + ', due now';
  return pin(left, [seg(G.due, { fg: tone.cool, title }), seg(' ' + card.due, { fg: tone.body, title }), blank(6)], CONTENT);
}

/** gauge.rs::log_scaled_fill: big windows draw their early fill wider. */
function warp(fraction: number, denominator: number): number {
  const k = 4 * Math.min(1, Math.max(0, (denominator - 256_000) / 744_000));
  const f = Math.min(1, Math.max(0, fraction));
  return k === 0 ? f : Math.log(1 + k * f) / Math.log(1 + k);
}

type Phase = { kind: 'calm' } | { kind: 'closing'; heat: number; leftSec: number } | { kind: 'expired' };

/** gauge.rs::CacheAge::phase: calm, then a warning band before the TTL, then expired. */
function phase(c: Cache): Phase {
  if (c.ageSec >= c.ttlSec) return { kind: 'expired' };
  const band = Math.min(3600, Math.max(Math.floor(c.ttlSec / 2), Math.min(c.ttlSec, 600)));
  const start = c.ttlSec - band;
  if (c.ageSec <= start) return { kind: 'calm' };
  return { kind: 'closing', heat: 1 / 3 + ((c.ageSec - start) / band) * (2 / 3), leftSec: c.ttlSec - c.ageSec };
}

const expiredOf = (card: Card) => !!card.cache && !card.cache.held && phase(card.cache).kind === 'expired';

function meter(card: Card): Row {
  const ctx = card.context;
  const tokens = ctx.kind === 'measured' ? ctx.tokens : ctx.estimate;
  const pct = tokens === undefined ? null : Math.min(100, (100 * tokens) / card.point);
  const heat = contextHeat(pct ?? 0, tokens ?? 0);
  const expired = expiredOf(card);
  const fill = warp((pct ?? 0) / 100, card.point);
  const point = windowShort(card.point);
  let glyph: string = G.context;
  let lead = heat;
  let health = heat;
  let segments: [number, string][] = [];
  let title: string;
  if (ctx.kind === 'compacted') {
    glyph = G.compacted;
    if (pct === null) {
      lead = tone.good;
      health = tone.muted;
      title = 'Compacted: no reading yet';
    } else {
      title = 'Compacted: about ' + pct.toFixed(1) + '% of the ' + point + ' compaction point (estimate)';
    }
  } else {
    const read = ctx.tokens - ctx.write - ctx.fresh;
    title = 'Context ' + pct!.toFixed(1) + '% of the ' + point + ' compaction point: cache read ' + count(read) + ', cache write ' + count(ctx.write) + ', fresh ' + count(ctx.fresh);
    if (expired) {
      lead = health = tone.cacheExpired;
      title += '; cache expired';
    } else {
      segments = [
        [read, heat],
        [ctx.write, tone.meta],
        [ctx.fresh, tone.expense],
      ];
    }
  }
  return [
    blank(2),
    seg(glyph, { fg: lead, title }),
    blank(1),
    seg(' '.repeat(METER_CELLS), {
      title,
      pixel: { kind: 'meter', spec: { cells: METER_CELLS, fill, health, segments, wall: true, empty: pct === null } },
    }),
    blank(1),
    pct === null ? blank(5) : seg(pctLabel(pct), { fg: tone.muted, title }),
    blank(1),
    agePin(card, pct !== null) ?? blank(5),
  ];
}

/** labels/glyphs.rs::hour_age_glyph: one face per eighth of the first hour. */
const hourFace = (sec: number) => HOUR_FACES[Math.min(8, Math.max(1, Math.floor((Math.min(sec, 3600) * 8) / 3600))) - 1];

/** gauge.rs::cache_age_pin: an hour face and the quiet time, from five minutes on. */
function agePin(card: Card, measured: boolean): Segment | null {
  const c = card.cache;
  if (!c || card.compacted || !measured || c.ageSec < 300) return null;
  const face = hourFace(c.ageSec);
  const p = phase(c);
  const ttl = Math.round(c.ttlSec / 60) + 'm cache';
  let fg: string = tone.muted;
  let title = 'Quiet ' + age(c.ageSec) + '; ' + ttl + ' still warm';
  if (c.held) {
    fg = tone.good;
    title = 'Quiet ' + age(c.ageSec) + '; keep-warm holds the cache';
  } else if (p.kind === 'expired') {
    fg = tone.cacheExpired;
    title = 'Quiet ' + age(c.ageSec) + '; the ' + ttl + ' has expired';
  } else if (p.kind === 'closing') {
    fg = heatTone(p.heat);
    title = 'Quiet ' + age(c.ageSec) + '; the ' + ttl + ' expires soon';
  }
  return seg(face + ' ' + age(c.ageSec).padStart(3), { fg, title });
}

/** gauge.rs::context_tokens_line. */
function stats(card: Card): Row {
  if (card.context.kind !== 'measured') return [];
  const { tokens, write, fresh, output } = card.context;
  const heat = contextHeat((100 * tokens) / card.point, tokens);
  const field = (glyph: string, n: number, fg: string, title: string): Row =>
    n > 0 ? [seg(glyph, { fg, title }), seg(' ' + count(n), { fg: tone.muted, title })] : [];
  const split = [
    field(G.cacheRead, tokens - write - fresh, tone.good, 'Cache read in the last call'),
    field(G.cacheWrite, write, tone.meta, 'Cache write in the last call'),
    field(G.input, fresh, tone.expense, 'Fresh input in the last call'),
    field(G.output, output, tone.accent, 'Output of the last call'),
  ].filter((f) => f.length);
  const hitTone = card.hit >= 90 ? tone.good : card.hit >= 70 ? tone.warn : tone.alarm;
  return [
    blank(2),
    ...field(G.filled, tokens, heat, 'Context in use'),
    ...(split.length ? [sep()] : []),
    ...split.flatMap((f, i) => (i ? [blank(1), ...f] : f)),
    sep(),
    seg(card.hit + '%', { fg: hitTone, title: 'Cache hit rate this session' }),
    // labels/meters.rs::context_compaction_spans
    ...(card.compactions ? [sep(), seg('↻', { fg: tone.warn, title: COMPACTIONS }), seg(' ' + card.compactions, { fg: tone.muted, title: COMPACTIONS })] : []),
  ];
}

const COMPACTIONS = 'Compactions this session';

/** gauge.rs::cache_line: the countdown in the warning band, or the expired notice. */
function cacheLine(card: Card): Row | null {
  const c = card.cache;
  if (!c || c.held || card.compacted) return null;
  const p = phase(c);
  if (p.kind === 'calm') return null;
  if (p.kind === 'closing') {
    const left = p.leftSec < 60 ? Math.ceil(p.leftSec) + 's' : Math.max(1, Math.ceil(p.leftSec / 60)) + 'm';
    const text = G.timer + ' cache expires in ' + left;
    return [blank(2), seg(text, { fg: heatTone(p.heat), title: 'The prompt cache expires unless the agent runs before then' })];
  }
  const row: Row = [blank(2), seg('◉ cache expired', { fg: tone.cacheExpired, title: 'The prompt cache has expired' })];
  if (c.rewarmUsd && c.rewarmUsd >= 0.005) {
    const title = 'Rewriting this context to the cache would cost about ' + dollarsEstimate(c.rewarmUsd);
    row.push(sep(), seg(G.cacheWrite + ' ' + dollarsEstimate(c.rewarmUsd) + ' to re-warm', { fg: tone.meta, title }));
  }
  return row;
}

// The help overlay (chrome.rs::help_lines, help_body_rows and help_grid): the
// default sidebar keys and the room's tmux chords, the status glyphs, in a box.

const HELP = '? for help';

type HelpEntry = { icon?: Segment; key: string; label: string };

const helpIcon = (glyph: string): Segment => seg(glyph, { fg: tone.muted });
const e = (icon: Segment | undefined, key: string, label: string): HelpEntry => ({ icon, key, label });

const HELP_SECTIONS = ((): [string, [HelpEntry, HelpEntry?][]][] => {
  const status = (b: Bucket): Segment => seg(STATUS[b].glyph, { fg: STATUS[b].fg });
  const [move, focus, inbox, read] = [G.keysMove, G.keysFocus, G.keysInbox, G.keysRead].map(helpIcon);
  return [
  [
    'keys',
    [
      [e(undefined, '/', 'search'), e(helpIcon(G.keysDismiss), 'Esc', 'clear')],
      [e(move, 'j/k', 'cards/entries'), e(move, 'J/K', 'worktrees')],
      [e(move, 'gg/G', 'ends'), e(move, '^f/^b', 'page')],
      [e(focus, '1-9', 'direct'), e(move, '^d/^u', 'half page')],
      [e(inbox, 'n/N', 'next/prev'), e(move, 'H/M/L', 'screen')],
      [e(focus, 'Tab', 'last card'), e(focus, 'Enter', 'focus/open')],
      [e(read, 'm', 'read/unread'), e(read, 'U', 'read all')],
      [e(helpIcon(G.keysAccounts), '←/→', 'account tabs'), e(helpIcon(G.keysReload), 'R', 'reload')],
      [e(undefined, 'zi', 'inactive fold'), e(move, '</>', 'width')],
      [e(undefined, 'za', 'card fold'), e(undefined, 'zR/zM', 'all groups')],
      [e(undefined, 'dd', 'close'), e(undefined, ':', 'commands')],
      [e(undefined, 'o/O', 'new agent'), e(undefined, '.', 'repeat')],
      [e(focus, 'q', 'return'), e(move, '=', 'reset width')],
      [e(undefined, '^l', 'redraw')],
    ],
  ],
  [
    'filter',
    [
      [e(status('ask'), 'f?', 'waiting'), e(status('failed'), 'f!', 'attention')],
      [e(status('paused'), 'fp', 'paused'), e(status('done'), 'fd', 'done')],
      [e(status('working'), 'fw', 'working'), e(status('idle'), 'fi', 'idle')],
      [e(status('sleeping'), 'fz', 'sleeping'), e(inbox, 'fn', 'needs you')],
      [e(helpIcon(G.keysUnread), 'fu', 'unread'), e(helpIcon(G.keysAll), 'F', 'all')],
    ],
  ],
];
})();
const ROOM_KEYS = [e(helpIcon(G.keysSidebar), 'alt p', 'sidebar'), e(undefined, 'alt g', 'zoom')];

/** The overlay's entries as sentences, for a screen reader. */
export function helpLegend(): string[] {
  const say = (entries: (HelpEntry | undefined)[]) =>
    entries
      .filter((x) => x !== undefined)
      .map((x) => x.key + ' ' + x.label)
      .join(', ');
  return [...HELP_SECTIONS.map(([name, rows]) => name + ': ' + say(rows.flat())), say(ROOM_KEYS), 'notices: rimz doctor'];
}

function helpBox(): Row[] {
  const entry = ({ icon: mark, key, label }: HelpEntry, keyWidth = cells(key)): Row => [
    mark ?? blank(1),
    blank(1),
    seg(key, { fg: tone.accent, bold: true }),
    blank(keyWidth - cells(key) + 1),
    seg(label, { fg: tone.faint }),
  ];
  const lefts = HELP_SECTIONS.flatMap(([, rows]) => rows.map(([left]) => left));
  const rights = HELP_SECTIONS.flatMap(([, rows]) => rows.flatMap(([, right]) => (right ? [right] : [])));
  const leftKey = Math.max(...lefts.map((l) => cells(l.key)));
  const leftHalf = 3 + leftKey + Math.max(...lefts.map((l) => cells(l.label)));
  const rightKey = Math.max(...rights.map((r) => cells(r.key)));
  const body: Row[] = [
    ...HELP_SECTIONS.flatMap(([name, rows], i) => [
      ...(i ? [[]] : []),
      [seg(name, { fg: tone.faint })],
      ...rows.map(([left, right]) => (right ? [...fit(entry(left, leftKey), leftHalf + 2), ...entry(right, rightKey)] : entry(left, leftKey))),
    ]),
    [],
    ...ROOM_KEYS.map((k) => entry(k)),
    [seg(G.alert, { fg: tone.caution, bold: true }), seg(' notices   ', { fg: tone.faint }), seg('rimz doctor', { fg: tone.accent, bold: true })],
  ];
  const width = Math.max(...body.map(rowWidth)) + 4;
  const line = (glyph: string, n: number) => seg(glyph.repeat(n), { fg: tone.muted });
  const caption = ' any key to close ';
  const side = width - 2 - cells(caption);
  return [
    [line('╭', 1), line(' help ', 1), line('─', width - 8), line('╮', 1)],
    ...body.map((row) => [line('│', 1), blank(1), ...fit(row, width - 4), blank(1), line('│', 1)]),
    [line('╰', 1), line('─', Math.floor(side / 2)), line(caption, 1), line('─', side - Math.floor(side / 2)), line('╯', 1)],
  ];
}

// Delegation bands (agent_card/mod.rs::delegation_title, bands.rs, waits.rs, launched.rs).

function delegation(card: Card, tick: number): Row[] {
  const subs = card.subagents ?? [];
  const launched = card.launched ?? [];
  const waits = card.waits ?? [];
  const triggers = card.triggers ?? [];
  const bookings = card.bookings ?? [];
  const kinds: [string, string, number][] = [
    [G.subagents, 'subagents', subs.length],
    ['▶', 'launched', launched.length],
    [G.waits, 'waits', waits.length + triggers.length],
    [G.booked, 'booked', bookings.length],
  ];
  const halves = (long: boolean): Row =>
    kinds
      .filter(([, , n]) => n > 0)
      .flatMap(([glyph, label, n], i): Row => [
        ...(i ? [sep()] : []),
        seg(glyph, { fg: tone.meta, title: label[0].toUpperCase() + label.slice(1) + ' (' + n + ')' }),
        seg(long ? ' ' + label + ' (' + n + ')' : ' ' + n, { fg: tone.body }),
      ]);
  if (!kinds.some(([, , n]) => n > 0)) return [];
  const done = [...subs, ...launched].filter((e) => e.role === 'done').length;
  const spend = subs.reduce((n, e) => n + (e.usd ?? 0), 0);
  const running = bookings.filter((b) => b.live).length;
  const next = bookings.find((b) => !b.live);
  const right = [
    running ? [seg(running + ' running', { fg: tone.muted, title: running + ' booked launch running' })] : [],
    !running && next ? [seg('once at ' + next.at, { fg: tone.muted, title: 'The next booked launch' })] : [],
    done ? [seg(G.done + ' done (' + done + ')', { fg: tone.muted, title: 'Finished subagents and launches' })] : [],
    spend >= 0.005 ? [seg(dollars(spend), { fg: tone.money, title: 'Spent by its subagents' })] : [],
  ]
    .filter((r) => r.length)
    .flatMap((r, i) => (i ? [blank(2), ...r] : r));
  const room = rowWidth(right) + (right.length ? 1 : 0);
  const left = rowWidth(halves(true)) + 2 + room <= CONTENT ? halves(true) : halves(false);
  const active = (e: Entry) => e.role !== 'done';
  const entries = [
    ...subs.filter(active).flatMap((e) => entry(e, tick, 'subagent')),
    ...waits.flatMap((e) => entry(e, tick, 'peer')),
    ...triggers.map(triggerRow),
    ...launched.filter(active).flatMap((e) => entry(e, tick, 'peer')),
    ...bookings.flatMap((b) => bookingRows(b, tick)),
    ...[...subs, ...launched].filter((e) => !active(e)).flatMap((e) => entry(e, tick, subs.includes(e) ? 'subagent' : 'peer')),
  ];
  return [pin([blank(2), ...left], right, CONTENT), ...entries];
}

const TRIGGER: Record<Trigger['kind'], { glyph: string; title: string }> = {
  timer: { glyph: G.timer, title: 'A timer wakes it' },
  signal: { glyph: G.signal, title: 'A signal wakes it' },
  workflow: { glyph: G.signal, title: "The workflow run's report wakes it" },
};

/** waits.rs::wait_entry: the trigger and its headline, the time since it was armed pinned right. */
function triggerRow(t: Trigger): Row {
  const { glyph, title } = TRIGGER[t.kind];
  const armed = t.ageSec < 60 ? '<1m' : age(t.ageSec);
  return pin(
    [blank(4), seg(glyph, { fg: tone.meta, title }), blank(1), seg(t.kind, { fg: tone.body, title }), sep(), seg(headline(t), { fg: tone.body, title })],
    [seg(hourFace(t.ageSec) + ' ' + armed.padStart(3), { fg: tone.muted, title: 'Armed ' + armed + ' ago' })],
    CONTENT,
  );
}

/** bookings.rs::booking_entry: a waiting booking and when it fires; a fired one is its live agent, with its runtime. */
function bookingRows(b: Booking, tick: number): Row[] {
  if (!b.live) {
    const title = 'Booked: launches ' + b.profile + ' once at ' + b.at;
    return [
      [blank(4), seg(G.booked, { fg: tone.muted, title }), blank(1), seg(b.profile, { fg: tone.body, title }), sep(), seg(b.task, { fg: tone.muted, title })],
      [blank(6), seg('once at ' + b.at, { fg: tone.muted, title })],
    ];
  }
  const { role, runtimeSec } = b.live;
  return [
    pin(
      [blank(4), seg(head(role, tick), { fg: NATURAL[role] ?? tone.body, title: ROLE_TITLE[role] }), blank(1), seg(b.profile, { fg: tone.body }), sep(), seg(b.task, { fg: tone.body })],
      [seg(runtime(runtimeSec).padStart(5), { fg: tone.muted, title: 'Launched ' + runtime(runtimeSec) + ' ago' })],
      CONTENT,
    ),
  ];
}

function entry(e: Entry, tick: number, shape: 'subagent' | 'peer'): Row[] {
  const natural = NATURAL[e.role];
  const left = [
    blank(4),
    seg(head(e.role, tick), { fg: natural ?? tone.body, title: ROLE_TITLE[e.role] }),
    blank(1),
    seg(e.name, { fg: lift(brand[e.kind], -0.05) }),
    sep(),
    seg(e.task, { fg: tone.body }),
  ];
  const clock = e.runtimeSec === undefined ? [] : [seg(runtime(e.runtimeSec).padStart(5), { fg: tone.muted, title: 'Running for ' + runtime(e.runtimeSec) })];
  if (shape === 'peer') return [pin(left, e.role === 'done' ? [] : clock, CONTENT)];
  const cost = e.usd !== undefined && e.usd >= 0.005 ? [seg(dollars(e.usd), { fg: tone.money, title: 'Spent by ' + e.name })] : [];
  const first = pin(left, cost, CONTENT);
  if (e.role === 'done' || e.tokens === undefined) return [first];
  const meta: Row = [
    blank(6),
    seg(G.filled, { fg: contextHeat(0, e.tokens), title: 'Context in use' }),
    seg(' ' + count(e.tokens), { fg: tone.body }),
    ...[e.model, e.effort].filter((s) => s !== undefined).flatMap((s) => [sep(), seg(s, { fg: tone.muted })]),
  ];
  return [first, pin(meta, clock, CONTENT)];
}

// Provider dashboard (sections/provider.rs) and totals, pinned to the bottom.

/** The CLI whose version a block's header shows. */
const CLI: Record<Kind, string> = { claude: 'Claude Code', codex: 'Codex CLI', antigravity: 'Antigravity', pi: 'Pi' };

/** The rows, and where each tab with a block sits: `top` in rows from the first, `left` in content cells. */
function dashboard(world: World, rail: Provider[], active: Kind): { rows: Row[]; tabs: Hits['tabs'] } {
  const shown = rail.find((p) => p.kind === active)!;
  const tabs = tabRail(rail, active);
  const block = shown.block;
  const art = (logo: boolean): Row => [
    logo && block
      ? seg(' '.repeat(ART_CELLS), { pixel: { kind: 'logo', provider: active, halfRow: block.budgets.length + (block.api ? 1 : 0) === 2 }, title: shown.label.split(' · ')[0] })
      : blank(ART_CELLS),
    blank(1),
  ];
  const week = wmColumns([world.week, world.month]);
  return {
    rows: [
      [],
      tabs.row,
      [],
      ...(block
        ? [
            [...art(true), ...providerHeader(block, active)],
            [...art(false), ...providerStats(block)],
            ...block.budgets.map((b) => [...art(false), ...budgetRow(b)]),
            ...(block.api ? [[...art(false), ...apiRow(block.api)]] : []),
          ]
        : []),
      [],
      [blank(1), seg('── Total: ', { fg: tone.cool }), seg('─'.repeat(CONTENT - 11), { fg: tone.faint })],
      wmRow('W', world.week, week, 'This week'),
      wmRow('M', world.month, week, 'This month'),
      [],
      pin([], [seg(HELP, { fg: tone.faint })], CONTENT),
    ],
    tabs: tabs.tabs.filter((t) => rail.find((p) => p.kind === t.kind)!.block).map((t) => ({ ...t, top: 1, shown: t.kind === active })),
  };
}

/** provider.rs::provider_tab_rail: the tabs that fit, in rail order; the rest are left off whole. */
function tabRail(rail: Provider[], active: Kind): { row: Row; tabs: { kind: Kind; left: number; width: number; label: string }[] } {
  const hair = (n: number) => seg('─'.repeat(n), { fg: tone.body });
  const row: Row = [hair(2)];
  const tabs: { kind: Kind; left: number; width: number; label: string }[] = [];
  let used = 2;
  for (const [i, p] of rail.entries()) {
    const gap = i ? 2 : 0;
    const width = cells(p.label) + 4;
    if (used + gap + width > CONTENT) break;
    tabs.push({ kind: p.kind, left: used + gap, width, label: p.label + ' usage' });
    used += gap + width;
    const chip =
      p.kind === active
        ? seg(' ' + p.label + ' ', { fg: '#000000', bg: brand[p.kind], bold: true, title: p.label + ': the provider and account shown below' })
        : seg(' ' + p.label + ' ', { fg: brand[p.kind], title: p.label + ': another provider in this room' });
    row.push(hair(gap + 1), chip, hair(1));
  }
  return { row: fit([...row, hair(CONTENT)], CONTENT), tabs };
}

/**
 * provider.rs::extra_credits_bar_row: the month's cap drains toward $0, and the
 * floored dollars left stand where a window's reset clock would.
 */
function apiRow({ capUsd, spentUsd }: { capUsd: number; spentUsd: number }): Row {
  const left = Math.max(0, capUsd - spentUsd);
  const remaining = left > 0 ? Math.max(1, Math.round((left / capUsd) * 100)) : 0;
  const title = 'API budget: $' + Math.floor(left) + ' of $' + capUsd + ' left this month';
  return [
    seg('api', { fg: budgetTone(remaining), title }),
    blank(1),
    seg(' '.repeat(BUDGET_CELLS), { title, pixel: { kind: 'budget', spec: { cells: BUDGET_CELLS, remaining, fill: budgetTone(remaining) } } }),
    blank(1),
    seg(('$' + Math.floor(left)).padStart(8), { fg: tone.body, title }),
  ];
}

/** provider.rs::reset_expiry_heat_amount: calm a week out, hot inside a day. */
function expiryHeat(sec: number): number {
  const h = sec / 3600;
  if (h >= 168) return 0;
  if (h >= 72) return ((168 - h) / 96) * (1 / 3);
  if (h >= 48) return 1 / 3 + ((72 - h) / 24) * (1 / 3);
  if (h >= 24) return 2 / 3 + ((48 - h) / 24) * (1 / 3);
  return 1;
}

/** theme/fmt.rs::expiry_label: the nearest expiry, floored to one unit. */
function expiryLabel(sec: number): string {
  if (sec >= 86400) return Math.floor(sec / 86400) + 'd';
  if (sec >= 3600) return Math.floor(sec / 3600) + 'h';
  return Math.floor(sec / 60) + 'm';
}

function providerHeader(b: Block, kind: Kind): Row {
  const left = [seg(b.plan, { fg: tone.muted, title: 'Plan' }), sep(tone.faint), seg(b.version, { fg: tone.muted, title: CLI[kind] + ' version' })];
  if (!b.credits) return pin(left, [], BLOCK);
  const { count: n, expirySec } = b.credits;
  const expiry = expiryLabel(expirySec);
  const credits = n + ' reset credit' + (n === 1 ? '' : 's') + '; RimZ spends one that would otherwise expire unused. The nearest expires in ' + expiry;
  return pin(
    left,
    [
      seg(G.autoCredit, { fg: tone.good, title: credits }),
      seg(' ' + n, { fg: tone.body, title: credits }),
      sep(tone.faint),
      seg(expiry, { fg: expirySec >= 168 * 3600 ? tone.muted : blend(tone.body, tone.good, expiryHeat(expirySec)), title: credits }),
    ],
    BLOCK,
  );
}

function providerStats(b: Block): Row {
  return pin(
    [
      seg(G.sessions, { fg: tone.accent, title: 'Sessions this window' }),
      seg(' ' + b.sessions, { fg: tone.body, title: 'Sessions this window' }),
      blank(2),
      ...tokenSpans(b.tokens, 'on this account'),
    ],
    [seg(dollars(b.usd), { fg: tone.money, bold: true, title: 'Spent on this account' })],
    BLOCK,
  );
}

/** palette.rs::pace_tone: the reset marker warms when the window burns faster than it resets. */
function paceTone(b: Budget, resetSec: number): string {
  const elapsed = Math.min(1, Math.max(0, (b.windowSec - resetSec) / b.windowSec));
  const pace = Math.round((100 - b.remaining) / Math.max(elapsed, 0.05));
  if (pace > 100) return heatTone(1 / 3 + (2 / 3) * Math.min(1, (pace - 100) / 100));
  if (elapsed >= 0.4 && pace < 67) return blend(tone.body, tone.good, Math.min(1, (67 - pace) / 34));
  return tone.body;
}

/** provider.rs::metered_bar_row: a window whose clock has not started leaves the reset slot blank. */
function budgetRow(b: Budget): Row {
  const reset = b.resetSec;
  let title = b.label + ' window: ' + Math.round(b.remaining) + '% left' + (reset === undefined ? '; its clock starts with the next request' : ', resets in ' + countdown(reset));
  if (b.tick) title += '; ' + b.tick.label + ' limit: ' + Math.round(b.tick.remaining) + '% left';
  const ticks = b.tick ? [{ remaining: b.tick.remaining, color: budgetTone(b.tick.remaining) }] : [];
  return [
    seg(b.label.padEnd(3), { fg: budgetTone(b.remaining), title }),
    blank(1),
    seg(' '.repeat(BUDGET_CELLS), {
      title,
      pixel: { kind: 'budget', spec: { cells: BUDGET_CELLS, remaining: b.remaining, fill: budgetTone(b.remaining), ticks } },
    }),
    blank(1),
    ...(reset === undefined
      ? [blank(8)]
      : [
          seg(G.reset, { fg: paceTone(b, reset), title: 'Resets in ' + countdown(reset) + '; the marker warms when usage outpaces the window' }),
          seg(' ' + countdown(reset).padStart(6), { fg: tone.body, title }),
        ]),
  ];
}

type WmColumns = { sessions: number; total: number; input: number; output: number; usd: number };

/** provider.rs::WmColumns::measure: each slot as wide as its widest figure. */
function wmColumns(rows: Totals[]): WmColumns {
  const widest = (f: (t: Totals) => string) => Math.max(...rows.map((t) => f(t).length));
  return {
    sessions: widest((t) => String(t.sessions)),
    total: widest((t) => tokensShort(t.total)),
    input: widest((t) => tokensShort(t.input)),
    output: widest((t) => tokensShort(t.output)),
    usd: widest((t) => dollars(t.usd)),
  };
}

function wmRow(label: string, t: Totals, w: WmColumns, when: string): Row {
  const title = when + ' across every provider';
  return pin(
    [
      blank(1),
      seg(label + ': ', { fg: tone.cool, title }),
      seg(G.sessions, { fg: tone.accent, title: 'Sessions, ' + when.toLowerCase() }),
      seg(' ' + String(t.sessions).padStart(w.sessions), { fg: tone.body }),
      blank(2),
      seg(G.total, { fg: tone.cool, title: 'Tokens, ' + when.toLowerCase() }),
      seg(' ' + tokensShort(t.total).padStart(w.total), { fg: tone.body }),
      seg(' ' + G.input + ' ', { fg: tone.expense, title: 'Input tokens' }),
      seg(tokensShort(t.input).padStart(w.input), { fg: tone.body }),
      seg(' ' + G.output + ' ', { fg: tone.accent, title: 'Output tokens' }),
      seg(tokensShort(t.output).padStart(w.output), { fg: tone.body }),
      seg(' ' + G.cacheRead + ' ', { fg: tone.good, title: 'Cache-read tokens' }),
      seg(tokensShort(t.cacheRead), { fg: tone.body }),
    ],
    [seg(dollars(t.usd).padStart(w.usd), { fg: tone.money, bold: true, title: 'Spent, ' + when.toLowerCase() })],
    CONTENT,
  );
}

