import type { Scene } from '../engine.ts';
import type { Pane, PaneLine } from '../pane.ts';
import type { Card, Context, Entry, World } from '../world.ts';
import { MONTH, PROVIDERS, WEEK, WORKSPACE } from './harbor.ts';

// Scene 1, Teams: the shipped forge team (examples/teams/forge/forge.md) takes
// one change through its stages on lane checkout-tax. The planner hands the
// plan to the Codex coder, the coder hands the change to the reviewer, and the
// reviewer fans out two subagents and sends back a nit. Each hand-off is a
// RimZ message: queued on the recipient's card, then typed into its pane.

const MIN = 60;
const HOUR = 3600;

const measured = (tokens: number, write: number, fresh: number, output: number): Context => ({ kind: 'measured', tokens, write, fresh, output });

/** address.rs::header: the envelope RimZ types ahead of a message. */
const envelope = (from: string, body: string, reply = false): PaneLine => ({
  kind: 'user',
  text: 'Type: AGENT_MESSAGE\nFrom: ' + from + (reply ? ', wants a reply' : '') + '\nContent:\n' + body,
});

const PLAN_MSG = 'plan.md is ready: read it and implement.';
const REVIEW_MSG = 'Implemented per-line rounding; tax tests are green. Please review.';
const NIT_MSG = 'Approved with one nit: name the rounding mode (half-even) in round.ts, then reply.';

const planner: Card = {
  id: 'planner',
  handle: 'planner',
  kind: 'claude',
  model: 'Fable 5.2',
  effort: 'high',
  point: 358_000,
  capacity: 1_000_000,
  usd: 1.12,
  role: 'thinking',
  description: 'plan per-line tax rounding for checkout',
  context: measured(61_000, 3_200, 900, 1_400),
  hit: 94,
};

const coder: Card = {
  id: 'coder',
  handle: 'coder',
  kind: 'codex',
  model: 'Astra 6',
  effort: 'xhigh',
  point: 360_000,
  capacity: 400_000,
  usd: 0.21,
  role: 'idle',
  description: 'implement the checkout tax plan',
  context: measured(29_000, 0, 1_100, 600),
  hit: 91,
};

const reviewer: Card = {
  id: 'reviewer',
  handle: 'reviewer',
  kind: 'claude',
  model: 'Opus 5.5',
  effort: 'high',
  point: 272_000,
  capacity: 1_000_000,
  usd: 0.38,
  role: 'idle',
  description: 'review the change against the plan',
  context: measured(24_000, 1_800, 600, 900),
  hit: 92,
  cache: { ageSec: 13 * MIN, ttlSec: HOUR },
};

const steward: Card = {
  id: 'steward',
  handle: 'steward',
  kind: 'claude',
  model: 'Opus 5.5',
  effort: 'high',
  point: 272_000,
  capacity: 1_000_000,
  usd: 0.6,
  role: 'idle',
  description: 'triage new issues each morning',
  context: measured(48_000, 1_200, 400, 1_100),
  hit: 95,
  cache: { ageSec: 25 * MIN, ttlSec: HOUR },
};

const plannerPane: Pane = {
  title: 'planner (@tidy-heron)',
  kind: 'claude',
  team: 'forge',
  lines: [
    {
      kind: 'user',
      text: 'Checkout rounds tax once on the order total, so carts with many items can be a cent off. Round per line item instead (issue #212).',
    },
    { kind: 'note', text: 'Searched for 2 patterns, read 4 files' },
    { kind: 'assistant', text: 'Tax is rounded once in `taxFor`. The plan: round each line, keep the order total as the sum, and pin it with table tests.' },
  ],
  working: { verb: 'Pondering', detail: '6m 02s · ↓ 3.1k tokens' },
};

const coderPane: Pane = {
  title: 'coder (@bold-quill)',
  kind: 'codex',
  team: 'forge',
  lines: [],
  banner: { version: 'v0.175.0', cwd: '~/code/harbor-worktrees/checkout-tax' },
  model: 'GPT-6-Astra xhigh',
  diff: 'No changes',
};

const reviewerPane: Pane = {
  title: 'reviewer (@calm-ridge)',
  kind: 'claude',
  team: 'forge',
  lines: [
    { kind: 'user', text: 'You review for the forge team on checkout-tax. Wait for @coder to hand you the change.' },
    { kind: 'assistant', text: 'Ready. I will review against .rimz/team/plan.md when @coder sends the change.' },
    { kind: 'done', text: 'Brewed for 9s' },
  ],
};

const stewardPane: Pane = {
  title: 'steward (@still-brook)',
  kind: 'claude',
  lines: [
    { kind: 'user', text: 'Triage the new issues: label them, and hand anything with a clear fix to a team.' },
    { kind: 'note', text: 'Called rimz 2 times' },
    { kind: 'assistant', text: 'Labelled four new issues. #212 (checkout tax rounding) went to a forge team on lane checkout-tax.' },
    { kind: 'done', text: 'Sautéed for 1m 12s' },
  ],
};

const initial: World = {
  ...WORKSPACE,
  sessions: 41,
  tokens: { total: 12_100_000, input: 10_200_000, output: 1_900_000, cacheRead: 256_000_000 },
  spendBase: 68.9,
  groups: [
    {
      lane: 'checkout-tax',
      ahead: 3,
      added: 412,
      removed: 88,
      pipeline: {
        team: 'forge',
        stages: ['Explore', 'Plan', 'Implement', 'Review', 'Submit', 'Reflect'],
        stage: 1,
        owner: 'planner',
        stageSec: 6 * MIN,
        totalSec: 14 * MIN,
      },
      cards: [planner, coder, reviewer],
    },
    { lane: 'main', ahead: 0, added: 0, removed: 0, cards: [steward] },
  ],
  providers: PROVIDERS,
  week: WEEK,
  month: MONTH,
  selection: 'planner',
  selectionAt: 0,
  windows: [
    { layout: 'planner,coder+reviewer', panes: { planner: plannerPane, coder: coderPane, reviewer: reviewerPane } },
    { layout: 'steward', panes: { steward: stewardPane } },
  ],
};

const card = (w: World, id: string) => w.groups.flatMap((g) => g.cards).find((c) => c.id === id)!;
const pane = (w: World, id: string) => w.windows.find((x) => id in x.panes)!.panes[id];
const pipeline = (w: World) => w.groups[0].pipeline!;
const sub = (w: World, i: number): Entry => card(w, 'reviewer').subagents![i];

const select = (w: World, id: string, at: number) => {
  w.selection = id;
  w.selectionAt = at;
};

const stage = (w: World, index: number, owner: string) => Object.assign(pipeline(w), { stage: index, owner, stageSec: 0 });

const tween = (from: number, to: number, a: number, b: number, set: (w: World, v: number) => void) => ({ from, to, a, b, set });

/** The last tool line in a pane, to finish a running call. */
const last = (p: Pane) => p.lines[p.lines.length - 1] as Extract<PaneLine, { kind: 'tool' }>;

export const teams: Scene<World> = {
  id: 'teams',
  label: 'Teams',
  caption: 'A forge team plans, builds and reviews one change in its own worktree, and the seats message each other.',
  durationMs: 19_000,
  keyFrameMs: 12_000,
  initial,
  tweens: [
    tween(3_600, 10_000, 0, 6.4, (w, v) => {
      const p = pane(w, 'coder');
      if (p.working) p.working.detail = Math.floor(v) + 's';
    }),
    tween(3_600, 10_000, 0.21, 1.94, (w, v) => (card(w, 'coder').usd = v)),
    tween(3_600, 10_000, 29_000, 97_000, (w, v) => {
      const ctx = card(w, 'coder').context;
      if (ctx.kind === 'measured') ctx.tokens = Math.round(v);
    }),
    tween(11_200, 16_000, 0, 0.19, (w, v) => (sub(w, 0).usd = v)),
    tween(11_200, 16_000, 0, 0.43, (w, v) => (sub(w, 1).usd = v)),
    tween(11_200, 16_000, 0, 5, (w, v) => {
      sub(w, 0).runtimeSec = v;
      sub(w, 1).runtimeSec = v;
    }),
    tween(11_200, 16_000, 0.38, 1.21, (w, v) => (card(w, 'reviewer').usd = v)),
  ],
  beats: [
    // The planner writes the plan and hands it to the coder.
    {
      at: 1_500,
      apply: (w) => {
        card(w, 'planner').role = 'working';
        const p = pane(w, 'planner');
        p.lines.push({ kind: 'tool', name: 'Write', arg: '.rimz/team/plan.md', result: ['Wrote 64 lines to .rimz/team/plan.md'] });
        p.working = { verb: 'Pondering', detail: '6m 20s · ↓ 4.0k tokens' };
      },
    },
    {
      at: 3_000,
      apply: (w) => {
        pane(w, 'planner').lines.push({ kind: 'note', text: 'Called rimz' });
        card(w, 'coder').due = 1;
        stage(w, 2, 'coder');
      },
    },
    {
      at: 3_400,
      apply: (w) => {
        const c = card(w, 'planner');
        c.role = 'idle';
        c.cache = { ageSec: 0, ttlSec: HOUR };
        const p = pane(w, 'planner');
        p.lines.push({ kind: 'assistant', text: 'The plan is in `.rimz/team/plan.md`, and @coder has it.' }, { kind: 'done', text: 'Brewed for 6m 22s' });
        p.working = undefined;
      },
    },
    // Delivered: the envelope lands in the Codex pane and the coder starts.
    {
      at: 3_600,
      apply: (w) => {
        const c = card(w, 'coder');
        c.due = 0;
        c.role = 'working';
        const p = pane(w, 'coder');
        p.lines.push(envelope('@planner', PLAN_MSG));
        p.working = { verb: 'Working', detail: '0s' };
      },
    },
    { at: 4_000, apply: (w) => select(w, 'coder', 4_000) },
    {
      at: 4_800,
      apply: (w) => pane(w, 'coder').lines.push({ kind: 'tool', name: 'Explored', arg: '', result: ['Read plan.md'], running: true }),
    },
    {
      at: 5_600,
      apply: (w) => Object.assign(last(pane(w, 'coder')), { running: false, result: ['Read plan.md', 'Read round.ts', 'Search taxFor in src'] }),
    },
    {
      at: 6_400,
      apply: (w) => {
        const p = pane(w, 'coder');
        p.lines.push({
          kind: 'tool',
          name: 'Edited',
          arg: 'src/tax/round.ts (+48 -12)',
          diff: [
            { line: 18, sign: ' ', text: 'export function taxFor(lines: Line[], rate: number) {' },
            { line: 19, sign: '-', text: '  return round(sum(lines) * rate);' },
            { line: 19, sign: '+', text: '  return sum(lines.map((l) => round(l.cents * rate)));' },
            { line: 20, sign: ' ', text: '}' },
          ],
        });
        p.diff = '+48 -12';
      },
    },
    {
      at: 7_400,
      apply: (w) => pane(w, 'coder').lines.push({ kind: 'tool', name: 'Ran', arg: 'pnpm test tax', running: true }),
    },
    {
      at: 8_800,
      apply: (w) => Object.assign(last(pane(w, 'coder')), { running: false, result: ['✓ src/tax/round.test.ts (38 tests) 412ms', 'Tests  38 passed (38)'] }),
    },
    // The coder hands the change to the reviewer.
    {
      at: 10_000,
      apply: (w) => {
        pane(w, 'coder').lines.push({
          kind: 'tool',
          name: 'Called',
          arg: 'rimz.message({"to":"@reviewer","text":"' + REVIEW_MSG + '"})',
          running: true,
        });
        card(w, 'reviewer').due = 1;
        stage(w, 3, 'reviewer');
      },
    },
    {
      at: 10_600,
      apply: (w) => {
        const p = pane(w, 'coder');
        Object.assign(last(p), { running: false, result: ['{"messages":[{"message_id":"msg_3e9a07c4","status":"sent","to":"@reviewer"}]}'] });
        p.lines.push({ kind: 'assistant', text: 'Rounded per line in `taxFor`; 38 tax tests pass. Sent to @reviewer.' }, { kind: 'done', text: 'Worked for 7s • Dec 10 at 2:14 PM' });
        p.working = undefined;
        const c = card(w, 'coder');
        c.role = 'idle';
        const r = card(w, 'reviewer');
        r.due = 0;
        r.role = 'thinking';
        r.cache = undefined;
        const rp = pane(w, 'reviewer');
        rp.lines.push(envelope('@coder', REVIEW_MSG));
        rp.working = { verb: 'Mulling', detail: '1s · ↓ 0.2k tokens' };
        select(w, 'reviewer', 10_600);
      },
    },
    // The reviewer fans out two subagents.
    {
      at: 11_200,
      apply: (w) => {
        const r = card(w, 'reviewer');
        r.role = 'delegating';
        r.subagents = [
          { name: 'explorer', kind: 'claude', task: 'trace rounding call sites', role: 'working', usd: 0, tokens: 21_000, model: 'Haiku 4.5', runtimeSec: 0 },
          { name: 'general', kind: 'claude', task: 'run the full gate', role: 'thinking', usd: 0, tokens: 34_000, model: 'Opus 5.5', runtimeSec: 0 },
        ];
        const p = pane(w, 'reviewer');
        p.lines.push(
          { kind: 'assistant', text: 'I will trace every caller of `taxFor` and run the full gate in parallel.' },
          { kind: 'note', text: 'Called rimz 2 times' },
        );
        p.working = { verb: 'Mulling', detail: '6s · ↓ 1.1k tokens' };
      },
    },
    // Both report; the reviewer sends one nit back and asks for a reply.
    {
      at: 16_000,
      apply: (w) => {
        for (const s of card(w, 'reviewer').subagents!) s.role = 'done';
        card(w, 'reviewer').role = 'working';
        pane(w, 'reviewer').lines.push({
          kind: 'user',
          text: 'Type: SUBAGENT_REPORT\nFrom: @rapid-finch\nContent:\nThree callers, all through taxFor; the full gate passes.',
        });
      },
    },
    {
      at: 16_600,
      apply: (w) => {
        const p = pane(w, 'reviewer');
        p.lines.push({ kind: 'note', text: 'Called rimz' }, { kind: 'assistant', text: 'Approved with one nit; asked @coder to name the rounding mode.' }, { kind: 'done', text: 'Baked for 6s' });
        p.working = undefined;
        const r = card(w, 'reviewer');
        r.role = 'idle';
        r.cache = { ageSec: 0, ttlSec: HOUR };
        card(w, 'coder').due = 1;
      },
    },
    {
      at: 17_200,
      apply: (w) => {
        const c = card(w, 'coder');
        c.due = 0;
        c.role = 'working';
        const p = pane(w, 'coder');
        p.lines.push(envelope('@reviewer', NIT_MSG, true));
        p.working = { verb: 'Working', detail: '0s' };
      },
    },
  ],
};
