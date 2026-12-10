import type { Scene } from '../engine.ts';
import type { Pane } from '../pane.ts';
import type { AccountBlock, ShellPane } from '../shell-pane.ts';
import type { Card, World } from '../world.ts';
import { MONTH, PROVIDERS, WEEK, WORKSPACE } from './harbor.ts';
import { card, last, measured, pane, shell, tool, tween } from './script.ts';

// Scene 5, Limits (time-lapse from 14:12): the coder's Claude 5h window runs
// dry at 14:17 and the coder parks on the provider's error. The credit
// Anthropic offers expires tomorrow at 09:00, within a day of the 5h reset, so
// it would die unused: a minute later auto-redeem at level gain spends it
// (harness/auto_redeem.rs::redeem_verdict, a doomed credit). The count drops and
// both windows refill with their countdowns kept, and nothing reaches the pane.
// The park keeps its deadline, the 5h reset at 14:27, so opt-in auto-continue
// types `continue` five minutes after it (harness/auto_continue.rs::nudge_due).
// The user's shell shows the redeem in rimz stats --assists and every login in
// rimz accounts, and the dashboard then steps through each provider's block.

const MIN = 60;
const HOUR = 3600;
const DAY = 24 * HOUR;

/**
 * Scene ms to clock seconds after 14:12: minutes a second while the 5h drains
 * and while the park waits out its deadline, slower around the redeem and once
 * the coder is back at work.
 */
const CLOCK: [number, number][] = [
  [0, 0],
  [1_500, 5 * MIN],
  [3_000, 6 * MIN],
  [6_000, 20 * MIN],
  [20_000, 27 * MIN],
];
/** Tweens that hand `set` the clock through every stretch of the time-lapse. */
const clocked = (set: (w: World, sec: number) => void) => CLOCK.slice(1).map(([to, b], i) => tween(CLOCK[i][0], to, CLOCK[i][1], b, set));

/** Clock seconds of the park (14:17), the 5h reset it waits for (14:27), RimZ's continue (14:32) and the new 5h window's start (14:34). */
const PARK = 5 * MIN;
const FIVE_RESET = 15 * MIN;
const CONTINUE = 20 * MIN;
const STARTED = 22 * MIN;
/** The 7d reset (Dec 13 18:12), the credits' expiries (the offered one Dec 11 09:00, the other Dec 16 20:00), and when the coder's turn ends (14:34). */
const SEVEN_RESET = 3 * DAY + 4 * HOUR;
const DOOMED = 18 * HOUR + 48 * MIN;
const EXPIRY = 6 * DAY + 5 * HOUR + 48 * MIN;
const DONE = 22 * MIN;

/** The idle cards' quiet time at 14:12. */
const QUIET = { steward: 3 * MIN, tester: MIN };

const LIMIT = "You've hit your usage limit";

const providers = structuredClone(PROVIDERS);
const [claudeBlock, codexBlock, agyBlock, piBlock] = providers.map((p) => p.block!);
claudeBlock.credits = { count: 2, expirySec: DOOMED };
claudeBlock.budgets[0] = { label: '5h', remaining: 6, windowSec: 5 * HOUR, resetSec: FIVE_RESET };

const reading = (remaining: number, windowSec: number, resetSec?: number) => ({ remaining, windowSec, resetSec });

/** `rimz accounts` a minute after the continue: the native default on Claude Pro, the room's work account, and one login for each other provider. */
function accounts(): AccountBlock[] {
  const sec = CONTINUE + MIN;
  const windows = (budgets: typeof codexBlock.budgets) => Object.fromEntries(budgets.map((b) => [b.label, b]));
  return [
    {
      kind: 'claude',
      product: 'Claude',
      version: claudeBlock.version,
      spend: '$1,765.71 spent in 7d (shared by default, work)',
      logins: [
        { marker: 'new', name: 'default', plan: 'Claude Pro', windows: { '5h': reading(100, 5 * HOUR), '7d': reading(71, 7 * DAY, 2 * DAY + 9 * HOUR - sec) }, extra: 'off', agents: 0 },
        {
          marker: 'next',
          name: 'work',
          label: 'w',
          plan: claudeBlock.plan,
          windows: { '5h': reading(100, 5 * HOUR), '7d': reading(100, 7 * DAY, SEVEN_RESET - sec), Fable: reading(42, 7 * DAY, SEVEN_RESET - sec) },
          extra: 'off',
          credits: '1 · exp 6d05h',
          agents: 2,
        },
      ],
    },
    {
      kind: 'codex',
      product: 'Codex',
      version: codexBlock.version,
      spend: '$485.20 spent in 7d',
      logins: [{ name: 'default', plan: codexBlock.plan, windows: { '5h': 'no limit', ...windows(codexBlock.budgets) }, extra: 'off', credits: '3 · 1 exp 23d04h', agents: 1 }],
    },
    {
      kind: 'antigravity',
      product: 'Antigravity',
      version: agyBlock.version,
      spend: '$188.51 spent in 7d',
      logins: [{ name: 'default', plan: agyBlock.plan, windows: windows(agyBlock.budgets), agents: 0 }],
    },
    {
      kind: 'pi',
      product: 'Pi',
      version: piBlock.version,
      spend: '$79.88 spent in 7d',
      logins: [{ name: 'default', plan: piBlock.plan, windows: {}, extra: '$' + piBlock.api!.spentUsd.toFixed(2) + ' used', agents: 0 }],
    },
  ];
}

/** `rimz stats --assists -n 1` just after the redeem (cli/stats/assists.rs::forensic_row_line): the newest assist, the rest folded. */
const ASSISTS = [
  'assists (all retained) — Auto-continue: 1 (after 0.4h parked) · Auto-compact: 1 · Auto-redeem: 1 (1 reset)',
  '2026-12-10 14:18 ↻ claude@work credit — doomed credit → budget reset ✓ · request 019b0f3e-6a21-7c40-8e15-3d9a2b7c4f10 · 2 credits' +
    ' · expiry 2026-12-11 09:00 · natural reset 2026-12-10 14:27 · windows 5h→2026-12-10 14:27, 7d→2026-12-13 18:12',
  '… 2 older assists; rimz stats --assists -n 0 for all',
];

const coder: Card = {
  id: 'coder',
  handle: 'coder',
  kind: 'claude',
  model: 'Opus 5.5',
  effort: 'high',
  point: 272_000,
  capacity: 1_000_000,
  usd: 4.1,
  role: 'working',
  description: 'retry failed charges with backoff',
  context: measured(196_000, 3_100, 800, 2_200),
  hit: 94,
};

const tester: Card = {
  id: 'tester',
  handle: 'tester',
  kind: 'codex',
  model: 'Astra 6',
  effort: 'medium',
  point: 360_000,
  capacity: 400_000,
  usd: 0.86,
  role: 'idle',
  description: 'contract tests for the retry paths',
  context: measured(88_000, 0, 500, 300),
  hit: 91,
  cache: { ageSec: QUIET.tester, ttlSec: HOUR },
};

const steward: Card = {
  id: 'steward',
  handle: 'steward',
  kind: 'claude',
  model: 'Opus 5.5',
  effort: 'high',
  point: 272_000,
  capacity: 1_000_000,
  usd: 1.92,
  role: 'idle',
  description: 'split the payment work into lanes',
  context: measured(64_000, 900, 200, 700),
  hit: 96,
  cache: { ageSec: QUIET.steward, ttlSec: HOUR },
};

const coderPane: Pane = {
  title: 'coder (@keen-finch)',
  kind: 'claude',
  lines: [
    { kind: 'user', text: 'Retry failed charges in src/pay/client.ts with exponential backoff, and keep the idempotency key the same across attempts.' },
    tool('Read', 'src/pay/client.ts', 'Read 212 lines'),
    { kind: 'assistant', text: 'The client posts each charge once and throws on any 5xx. I will wrap the post in a retry loop that keeps the idempotency key, then cover it with tests.' },
    tool('Update', 'src/pay/client.ts', 'Updated src/pay/client.ts with 38 additions and 6 removals'),
    tool('Write', 'src/pay/client.test.ts', 'Wrote 64 lines to src/pay/client.test.ts'),
    { ...tool('Bash', 'pnpm test pay'), running: true },
  ],
  working: { verb: 'Testing', detail: '41s · ↓ 2.1k tokens' },
};

const testerPane: Pane = {
  title: 'tester (@brisk-tern)',
  kind: 'codex',
  lines: [
    { kind: 'user', text: 'Write contract tests for the payment retries once coder lands them. Start with the decline and timeout cases.' },
    { kind: 'tool', name: 'Explored', arg: '', result: ['Read client.ts, contract.test.ts', 'List test/contract/pay'] },
    { kind: 'assistant', text: 'The decline and timeout fixtures are ready in test/contract/pay; the cases follow once the retry loop lands in client.ts.' },
    { kind: 'done', text: 'Worked for 34s' },
  ],
  banner: { version: codexBlock.version, cwd: '~/code/harbor-worktrees/pay-retry' },
  model: 'GPT-6-Astra medium',
  diff: 'No changes',
};

const stewardPane: Pane = {
  title: 'steward (@still-brook)',
  kind: 'claude',
  lines: [
    { kind: 'user', text: 'Split the payment retry work: a coder on the client, a tester on contract tests.' },
    { kind: 'note', text: 'Called rimz 2 times' },
    { kind: 'assistant', text: 'coder and tester are on lane pay-retry. coder owns src/pay/client.ts; tester writes the contract tests once the retry lands.' },
    { kind: 'done', text: 'Brewed for 28s' },
  ],
};

const shellPane: ShellPane = {
  kind: 'shell',
  title: 'bash',
  lines: [
    { kind: 'command', text: 'git log --oneline -2' },
    { kind: 'text', text: '3f9c2a1 feat(pay): retry failed charges with backoff' },
    { kind: 'text', text: '8b14e07 test(pay): cover declines and timeouts' },
  ],
};

const initial: World = {
  ...WORKSPACE,
  sessions: 34,
  tokens: { total: 10_200_000, input: 8_600_000, output: 1_600_000, cacheRead: 219_000_000 },
  spendBase: 58.3,
  groups: [
    { lane: 'main', ahead: 0, added: 0, removed: 0, cards: [steward] },
    { lane: 'pay-retry', ahead: 2, added: 104, removed: 12, cards: [coder, tester] },
  ],
  providers,
  week: WEEK,
  month: MONTH,
  selection: 'coder',
  selectionAt: 0,
  windows: [
    { layout: 'claude:coder+term:shell', panes: { coder: coderPane, shell: shellPane } },
    { layout: 'codex:tester', panes: { tester: testerPane } },
    { layout: 'claude:steward', panes: { steward: stewardPane } },
  ],
};

const claude = (w: World) => w.providers[0].block!;

/** Everything the clock moves: countdowns, the credits' expiry, and how long each resting card has been quiet. */
function clock(w: World, sec: number) {
  const [fiveHour, sevenDay] = claude(w).budgets;
  fiveHour.resetSec = sec < FIVE_RESET ? FIVE_RESET - sec : sec < STARTED ? undefined : CONTINUE + 5 * HOUR - sec;
  sevenDay.resetSec = SEVEN_RESET - sec;
  const credits = claude(w).credits!;
  credits.expirySec = (credits.count > 1 ? DOOMED : EXPIRY) - sec;
  const c = card(w, 'coder');
  if (c.cache) c.cache.ageSec = sec - (c.role === 'paused' ? PARK : DONE);
  card(w, 'tester').cache!.ageSec = QUIET.tester + sec;
  card(w, 'steward').cache!.ageSec = QUIET.steward + sec;
}

const showTab = (kind: World['providers'][number]['kind'], at: number) => ({ at, apply: (w: World) => (w.provider = { kind, at }) });

export const limits: Scene<World> = {
  id: 'limits',
  label: 'Limits',
  caption:
    'A 5h window runs dry and the coder parks; RimZ spends a reset credit that would expire unused, refilling the account, types continue once the park is due, and every login’s limits show in the sidebar and in rimz accounts.',
  summary:
    'A RimZ room: the coder’s Claude 5h window runs dry and it parks on the provider’s error, RimZ redeems a reset credit that would expire within a day, so the count drops from 2 to 1 and the 5h and 7d bars refill, auto-continue types continue once the park is due, a shell pane shows rimz stats --assists and rimz accounts with two Claude logins, and the dashboard steps through the Codex, Antigravity and Pi blocks.',
  timeLapse: true,
  durationMs: 20_000,
  keyFrameMs: 7_500,
  initial,
  tweens: [
    ...clocked(clock),
    tween(0, 1_500, 6, 0, (w, v) => (claude(w).budgets[0].remaining = v)),
    tween(0, 1_500, 4.1, 4.38, (w, v) => (card(w, 'coder').usd = v)),
    tween(0, 1_500, 196_000, 211_000, (w, v) => {
      const ctx = card(w, 'coder').context;
      if (ctx.kind === 'measured') ctx.tokens = Math.round(v);
    }),
    tween(6_000, 10_400, 4.38, 4.71, (w, v) => (card(w, 'coder').usd = v)),
    tween(6_000, 10_400, 211_000, 229_000, (w, v) => {
      const ctx = card(w, 'coder').context;
      if (ctx.kind === 'measured') ctx.tokens = Math.round(v);
    }),
    // Once the new window's clock starts, the resumed turn draws on it.
    tween(10_000, 20_000, 98, 97, (w, v) => (claude(w).budgets[0].remaining = v)),
  ],
  beats: [
    // 14:17: the 5h is spent mid-turn; Claude stops on the error and the coder parks.
    {
      at: 1_500,
      apply: (w) => {
        const c = card(w, 'coder');
        c.role = 'paused';
        c.error = LIMIT;
        c.cache = { ageSec: 0, ttlSec: HOUR };
        const p = pane(w, 'coder');
        Object.assign(last(p), { running: false, result: ['Tests  2 failed | 14 passed (16)'] });
        p.lines.push({ kind: 'assistant', text: LIMIT });
        p.working = undefined;
      },
    },
    // 14:18: auto-redeem spends the doomed credit; the provider's next reading shows both windows full, their resets kept, and the Fable cap as it was.
    {
      at: 3_000,
      apply: (w) => {
        const b = claude(w);
        b.credits!.count = 1;
        b.budgets[0].remaining = 100;
        b.budgets[1].remaining = 100;
      },
    },
    { at: 3_600, apply: (w) => shell(w, 'shell').lines.push({ kind: 'command', text: 'rimz stats --assists -n 1' }) },
    { at: 4_000, apply: (w) => shell(w, 'shell').lines.push(...ASSISTS.map((text) => ({ kind: 'text' as const, text }))) },
    // 14:32: five minutes past the park's deadline, auto-continue types continue.
    {
      at: 6_000,
      apply: (w) => {
        const c = card(w, 'coder');
        c.role = 'working';
        c.error = undefined;
        c.cache = undefined;
        const p = pane(w, 'coder');
        p.lines.push({ kind: 'user', text: 'continue' });
        p.working = { verb: 'Thinking', detail: '1s' };
      },
    },
    { at: 6_400, apply: (w) => shell(w, 'shell').lines.push({ kind: 'command', text: 'rimz accounts' }) },
    {
      at: 6_800,
      apply: (w) =>
        shell(w, 'shell').lines.push({
          kind: 'accounts',
          blocks: accounts(),
        }),
    },
    {
      at: 7_000,
      apply: (w) => {
        const p = pane(w, 'coder');
        p.lines.push(
          { kind: 'assistant', text: 'Two tests fail because each attempt builds a fresh request id. Keeping the first one for every retry.' },
          tool('Update', 'src/pay/client.ts', 'Updated src/pay/client.ts with 4 additions and 3 removals'),
          { ...tool('Bash', 'pnpm test pay'), running: true },
        );
        p.working = { verb: 'Testing', detail: '12s · ↓ 0.6k tokens' };
      },
    },
    {
      at: 10_400,
      apply: (w) => {
        const c = card(w, 'coder');
        c.role = 'idle';
        c.cache = { ageSec: 0, ttlSec: HOUR };
        const p = pane(w, 'coder');
        Object.assign(last(p), { running: false, result: ['Tests  16 passed (16)'] });
        p.lines.push(
          { kind: 'assistant', text: 'All 16 payment tests pass: a failed charge retries up to 4 times with backoff, under one idempotency key.' },
          { kind: 'done', text: 'Cooked for 2m 12s' },
        );
        p.working = undefined;
      },
    },
    showTab('codex', 9_000),
    showTab('antigravity', 12_000),
    showTab('pi', 15_000),
    showTab('claude', 18_000),
  ],
};
