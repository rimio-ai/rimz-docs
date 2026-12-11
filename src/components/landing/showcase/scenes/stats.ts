import { worldAt, type Scene } from '../engine.ts';
import type { Kind } from '../palette.ts';
import { SPANS, type Stats, type StatsPane, type StatsRole } from '../stats-pane.ts';
import type { World } from '../world.ts';
import { MONTH, WEEK } from './harbor.ts';
import { card, pane, tween } from './script.ts';
import { teams } from './teams.ts';

// Scene 6, Stats: the room's dashboard tab holds `rimz stats --refresh` at
// 14:20 while the Teams crew rests, and the range rail steps from Today to 52
// weeks. The history is generated: five months since the room's first session,
// shaped by weekday and hour, scaled so 7 days and 30 days are the sidebar's W:
// and M:.

const MIN = 60;
const HOUR = 3600;
/** 2026-12-10, a Thursday, in days since the epoch; the clock reads 14:20. */
const TODAY = 20_797;
const NOW = 14 + 1 / 3;
const TODAY_USD = 412;
/** Days ago of the room's first session, and of the first spend RimZ tied to a team or agent. */
const FIRST = 150;
const ROLES = 100;

/** Name, provider, tokens per dollar, share of a day's spend, days since first use, cache-hit percent, tokens per second. */
const MODELS: [string, Kind, number, number, number, number, number][] = [
  ['Opus 5.5', 'claude', 1.0e6, 46, FIRST, 95, 58],
  ['Astra 6', 'codex', 1.3e6, 21.5, FIRST, 92, 121],
  ['Fable 5.2', 'claude', 0.9e6, 21, 76, 93, 44],
  ['Neon 4', 'antigravity', 1.5e6, 7.8, 118, 78, 147],
  ['Sol 6.2', 'pi', 1.6e6, 3.2, 61, 86, 96],
  ['Haiku 4.5', 'claude', 4e6, 0.4, FIRST, 88, 183],
  ['Luna 6', 'codex', 5e6, 0.35, FIRST, 84, 212],
];

/** Relative spend per hour of a working day. */
const HOURS = [2, 1.5, 1, 1, 1, 1.5, 2.5, 4, 6, 7, 7.5, 7, 5.5, 7, 7.5, 7, 6.5, 6, 5, 4, 3.5, 3, 2.5, 2];
/** Monday to Sunday. */
const WEEKDAYS = [1, 1, 1, 1, 1, 0.6, 0.5];

const SESSIONS_PER_USD: Record<Kind, number> = { claude: 0.14, codex: 0.22, antigravity: 0.19, pi: 0.65 };

/** Profile name, share of the spend it owns, and agent-seconds per dollar for a team. */
const TEAMS: [string, number, number][] = [
  ['forge', 0.33, 75],
  ['spot', 0.09, 90],
  ['mill', 0.035, 120],
];
const AGENTS: [string, number][] = [
  ['steward', 0.09],
  ['research', 0.06],
  ['watcher', 0.045],
  ['bumper', 0.03],
  ['writer', 0.02],
  ['atlas', 0.015],
  ['scout', 0.01],
];
const SUBAGENTS: [string, number][] = [
  ['explorer', 0.045],
  ['general', 0.035],
  ['gatekeeper', 0.02],
  ['websearcher', 0.012],
  ['codesearcher', 0.006],
];

/** Scene 5's redeem at 14:18 and an earlier compaction: the assist log's only records at 14:20, before its continue at 14:32. */
const ASSISTS = ['Auto-compact: 1', 'Auto-redeem: 1'];

const sum = (values: number[]) => values.reduce((n, v) => n + v, 0);

/** mulberry32: the same invented history on every load. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function history(): Stats {
  // A seed under which the last 7 and 30 days trend up on the windows before them.
  const rnd = random(105);
  const jitter = () => 0.6 + 0.8 * rnd();
  // Dollars per model, by days ago; some Sundays sit idle.
  const ago = Array.from({ length: 364 }, (_, a) => {
    const weekday = (TODAY - a + 3) % 7;
    const idle = a > FIRST || (a > 2 && weekday === 6 && rnd() < 0.35);
    const level = WEEKDAYS[weekday] * (1 - (0.55 * a) / FIRST);
    return MODELS.map(([, , , share, since]) => (idle || a > since ? 0 : share * level * jitter()));
  });
  const spent = (from: number, to: number) => sum(ago.slice(from, to).flat());
  const scale = (from: number, to: number, k: number) => ago.slice(from, to).forEach((d) => d.forEach((v, m) => (d[m] = v * k)));
  scale(0, 1, TODAY_USD / spent(0, 1));
  scale(1, 7, (WEEK.usd - TODAY_USD) / spent(1, 7));
  scale(7, 364, (MONTH.usd - WEEK.usd) / spent(7, 30));

  /** A day's dollars per model spread over its hours up to `until`. */
  const spread = (day: number[], until: number) => {
    const shapes = day.map(() => HOURS.map((v, h) => v * Math.min(1, Math.max(0, until - h)) * jitter()));
    return HOURS.map((_, h) => day.map((usd, m) => (usd * shapes[m][h]) / sum(shapes[m])));
  };
  const hours = [...spread(ago[1], 24), ...spread(ago[0], NOW)];
  // dashboard.rs::Dashboard::forecast: today so far, plus the 7 prior days' mean spend after this hour.
  const late = sum(HOURS.slice(Math.floor(NOW) + 1)) / sum(HOURS);
  const forecast = TODAY_USD + (sum(hours.slice(Math.floor(NOW) + 1, 24).flat()) + late * spent(2, 8)) / 7;

  const kinds = [...new Set(MODELS.map(([, kind]) => kind))];
  const sessions = Object.fromEntries(
    kinds.map((kind) => [kind, SPANS.map((span) => Math.round(sum(ago.slice(0, span).flatMap((d) => d.filter((_, m) => MODELS[m][1] === kind))) * SESSIONS_PER_USD[kind]))]),
  ) as Stats['sessions'];
  // W: and M: count every session; Claude, the busiest, takes the rounding.
  [WEEK.sessions, MONTH.sessions].forEach((total, i) => (sessions.claude[i + 1] += total - sum(kinds.map((k) => sessions[k][i + 1]))));

  const owned = SPANS.map((span) => spent(0, Math.min(span, ROLES + 1)));
  const role = ([name, share, secPerUsd]: [string, number, number?]): StatsRole => {
    const usd = owned.map((v) => v * share * (0.85 + 0.3 * rnd()));
    return { name, usd, sec: secPerUsd ? usd.map((v) => v * secPerUsd) : undefined };
  };

  return {
    today: TODAY,
    models: MODELS.map(([name, kind, tokensPerUsd, , , hit, rate]) => ({
      name,
      kind,
      tokensPerUsd,
      hit: [1, 0, -1, -3].map((d) => hit + d),
      rate: [1.04, 1, 0.98, 0.95].map((k) => Math.round(rate * k)),
    })),
    days: ago.reverse(),
    hours,
    forecast,
    sessions,
    teams: TEAMS.map(role),
    agents: AGENTS.map(role),
    subagents: SUBAGENTS.map(role),
    rolesSince: TODAY - ROLES,
    assists: ASSISTS,
  };
}

/** Each card's quiet time when the scene opens. */
const QUIET: Record<string, number> = { planner: 9 * MIN, coder: 6 * MIN, reviewer: 2 * MIN, steward: 31 * MIN };

/** The crew at rest `sec` into the scene: caches ageing, the pipeline's clocks running on Submit. */
function rest(w: World, sec: number) {
  for (const c of w.groups.flatMap((g) => g.cards)) c.cache = { ageSec: QUIET[c.id] + sec, ttlSec: HOUR };
  Object.assign(w.groups[0].pipeline!, { stageSec: 4 * MIN + sec, totalSec: 18 * MIN + sec });
}

const dashboard = (w: World) => w.windows[0].panes.dashboard as StatsPane;

function initial(): World {
  const w = worldAt(teams, teams.durationMs);
  for (const c of w.groups.flatMap((g) => g.cards)) c.role = 'idle';
  card(w, 'reviewer').subagents = undefined;
  const reviewer = pane(w, 'reviewer');
  reviewer.working = undefined;
  reviewer.lines.push({ kind: 'done', text: 'Baked for 3m 40s' });
  rest(w, 0);
  const stats: StatsPane = { kind: 'stats', title: 'rimz', range: 0, shown: 0, stats: history() };
  return { ...w, selection: 'dashboard', selectionAt: 0, windows: [{ layout: 'dashboard', panes: { dashboard: stats } }, ...w.windows] };
}

export const stats: Scene<World> = {
  id: 'stats',
  label: 'Stats',
  caption: 'rimz stats --refresh in the dashboard tab: spend by model, provider, team, agent and subagent, with each model’s cache hits and speed and a year of token activity.',
  summary:
    'A RimZ room’s dashboard tab holds rimz stats --refresh: a year of token activity, then spend stacked by model as the range steps from today by the hour, with yesterday ghosted and a projection to midnight, to 7 days, 30 days and 52 weeks with a forecast and a dashed average. Opus 5.5, Astra 6, Fable 5.2, Neon 4 and Sol 6.2 list their cache hits and tokens per second, beside spend by team, by provider (Claude, Codex, Antigravity and Pi), by agent and by subagent.',
  durationMs: 18_000,
  keyFrameMs: 6_000,
  initial: initial(),
  tweens: [
    // Today's hour bars rise one per 80 ms.
    tween(0, 1_200, 0, 15, (w, v) => (dashboard(w).shown = Math.floor(v))),
    tween(0, 18_000, 0, 18, rest),
  ],
  beats: [5_000, 9_000, 13_000].map((at, i) => ({ at, apply: (w: World) => (dashboard(w).range = i + 1) })),
};
