import type { Scene } from '../engine.ts';
import type { Pane } from '../pane.ts';
import type { LoopList, ShellPane, WorkflowRun } from '../shell-pane.ts';
import type { Card, Trigger, World } from '../world.ts';
import { MONTH, PROVIDERS, WEEK, WORKSPACE } from './harbor.ts';
import { card, measured, pane, select, shell, tween } from './script.ts';

// Scene 4, Workflows (time-lapse, two minutes a second, from 01:44): a `ship`
// run's coder step works on cursor-fix while the steward that started it waits
// for its report. A watcher sleeps on a 30m check-in and on pr.merged; the
// check-in wakes it. At 02:00 the steward's booked deps bump launches. The
// run ends and its report wakes the steward. The user's shell beside them
// shows the run and the room's loop tasks.

const MIN = 60;
const HOUR = 3600;
/** Clock seconds per scene second. */
const LAPSE = 120;
const lapsed = (ms: number) => (ms / 1000) * LAPSE;

const RUN_ID = 'wf_019e9a4c71d070008000000000000014';

/** harness/schedule/runner/prompt.rs::wait_line: a timer self-wait's wake. */
const WAKE = 'Type: WAIT\nFrom: @rimz\nContent:\nwaited 30m [watch-quiet-fern]';

/** launcher/workflow_host.rs::report_message: the run's end, to the agent that started it. */
const REPORT =
  'Type: WORKFLOW_REPORT\nFrom: @rimz\nContent:\nworkflow run ' + RUN_ID + ' (ship) ended done\n' +
  'checkout /home/dev/code/harbor-worktrees/cursor-fix on branch cursor-fix\nhistory: rimz workflow show ' + RUN_ID;

const steward: Card = {
  id: 'steward',
  handle: 'steward',
  kind: 'claude',
  model: 'Opus 5.5',
  effort: 'high',
  point: 272_000,
  capacity: 1_000_000,
  usd: 3.84,
  role: 'delegating',
  description: 'ship the cursor fix and book the nightly jobs',
  context: measured(96_000, 1_200, 300, 900),
  hit: 95,
  cache: { ageSec: 2 * MIN, ttlSec: HOUR },
  triggers: [{ kind: 'workflow', subject: 'ship', ageSec: 100 * MIN }],
  bookings: [
    { profile: 'bumper', task: 'deps bump', at: '2026-12-11 02:00' },
    { profile: 'writer', task: 'changelog', at: '2026-12-11 07:00' },
  ],
};

const watcher: Card = {
  id: 'watcher',
  handle: 'watcher',
  kind: 'codex',
  model: 'Astra 6',
  effort: 'medium',
  point: 360_000,
  capacity: 400_000,
  usd: 0.42,
  role: 'sleeping',
  description: 'check #91 in the merge queue',
  context: measured(41_000, 0, 600, 300),
  hit: 92,
  triggers: [
    { kind: 'timer', leftSec: 12 * MIN, ageSec: 18 * MIN },
    { kind: 'signal', subject: 'pr.merged', ageSec: 18 * MIN },
  ],
};

const coder: Card = {
  id: 'coder',
  handle: 'coder',
  kind: 'codex',
  model: 'Astra 6',
  effort: 'xhigh',
  point: 360_000,
  capacity: 400_000,
  usd: 1.1,
  role: 'working',
  description: 'fix cursor drift on page boundaries',
  context: measured(148_000, 0, 2_400, 1_100),
  hit: 90,
};

const bumper: Card = {
  id: 'bumper',
  handle: 'bumper',
  kind: 'claude',
  model: 'Haiku 4.5',
  effort: 'medium',
  point: 160_000,
  capacity: 200_000,
  usd: 0.02,
  role: 'working',
  description: 'deps bump',
  context: measured(21_000, 6_000, 1_000, 400),
  hit: 67,
};

const run: WorkflowRun = {
  id: RUN_ID,
  name: 'ship',
  sec: 100 * MIN,
  checkout: '~/code/harbor-worktrees/cursor-fix',
  started: 'Fri 2026-12-11 00:04:00 +00:00',
  launches: 1,
  maxLaunches: 50,
  steps: [
    { kind: 'shell', subject: 'make lint', sec: 3 * MIN },
    { kind: 'shell', subject: 'make test', sec: 25 * MIN },
    { kind: 'agent', subject: 'coder', agent: { handle: 'swift-otter', kind: 'codex' }, sec: 72 * MIN, midTurnSince: '01:43' },
  ],
};

/** `rimz loop list` at 01:58: the room's routine, the steward's two bookings, and the watcher's one wait left. */
const loops: LoopList = {
  path: '~/code/harbor',
  next: 'bump in 2m',
  routines: [{ name: 'lint', runs: 'cron `30 * * * *`', next: 'in 32m', action: 'run make lint', last: '✓ 28m ago' }],
  waiting: [
    { name: 'bump', waitingFor: 'once at 2026-12-11 02:00 · deps bump', then: 'launch bumper' },
    { name: 'notes', waitingFor: 'once at 2026-12-11 07:00 · changelog', then: 'launch writer' },
  ],
  wakeUps: 1,
};

const stewardPane: Pane = {
  title: 'steward (@still-brook)',
  kind: 'claude',
  lines: [
    { kind: 'user', text: 'What is still open on harbor before the weekend?' },
    { kind: 'note', text: 'Ran 2 shell commands' },
    { kind: 'assistant', text: 'Two lanes: cursor-fix (the paging cursor drift, 3 commits) and merge-lane (#91, in the merge queue with CI green).' },
    { kind: 'done', text: 'Brewed for 21s' },
    { kind: 'user', text: 'Is the cursor fix ready to ship?' },
    { kind: 'note', text: 'Ran 2 shell commands' },
    { kind: 'assistant', text: 'Yes: cursor-fix is 3 commits ahead of main and its paging tests pass locally.' },
    { kind: 'done', text: 'Brewed for 14s' },
    { kind: 'user', text: 'Ship it with `ship` on cursor-fix. Then book the nightly deps bump for 02:00 and the changelog for 07:00.' },
    { kind: 'note', text: 'Ran 1 shell command' },
    { kind: 'assistant', text: 'ship is running on cursor-fix. Its third step hands the fix to a coder; the run reports here when it ends.' },
    { kind: 'note', text: 'Called rimz 2 times' },
    { kind: 'assistant', text: 'Booked bumper for the deps bump at 02:00 and writer for the changelog at 07:00.' },
    { kind: 'done', text: 'Cooked for 1m 12s' },
    { kind: 'user', text: 'How far along is ship?' },
    { kind: 'note', text: 'Ran 1 shell command' },
    { kind: 'assistant', text: 'Step 3 of 3: coder is mid-turn on cursor-fix, 1h10m in. Lint and tests passed in the first two steps.' },
    { kind: 'done', text: 'Brewed for 9s' },
  ],
};

const watcherPane: Pane = {
  title: 'watcher (@amber-heron)',
  kind: 'codex',
  lines: [
    { kind: 'user', text: 'What landed on main today?' },
    { kind: 'tool', name: 'Ran', arg: 'git log --oneline --since=midnight origin/main', result: ['c2e7a90 api: cap the page size (#87)', '6b1f3d4 docs: ledger export flags (#86)'] },
    { kind: 'assistant', text: 'Two merges today, #86 and #87, both green in the queue.' },
    { kind: 'done', text: 'Worked for 12s' },
    { kind: 'user', text: 'Which PRs are in the merge queue?' },
    { kind: 'tool', name: 'Ran', arg: 'gh pr list --search is:queued', result: ['#88  ledger: stream exports', '#90  api: retry budget', '#91  cursor: keep rows on page ends'] },
    { kind: 'assistant', text: 'Three PRs are queued, #88 first. #91 is the cursor fix from merge-lane.' },
    { kind: 'done', text: 'Worked for 21s' },
    { kind: 'user', text: 'Watch #91 through the merge queue: check on it every 30m, and wake when it merges.' },
    { kind: 'tool', name: 'Ran', arg: 'gh pr view 91', result: ['state: OPEN · in merge queue · checks passing', 'queue: 3rd of 3'] },
    { kind: 'assistant', text: '#91 is third in the merge queue with CI green. Armed a 30m check-in and a wake on `pr.merged`.' },
    { kind: 'done', text: 'Worked for 38s' },
  ],
  banner: { version: 'v0.175.0', cwd: '~/code/harbor' },
  model: 'GPT-6-Astra medium',
  diff: 'No changes',
};

const coderPane: Pane = {
  title: 'coder (@swift-otter)',
  kind: 'codex',
  lines: [
    { kind: 'user', text: 'Fix the cursor drift on page boundaries in src/ledger/cursor.ts. Keep the paging tests green.' },
    { kind: 'tool', name: 'Explored', arg: '', result: ['Read cursor.ts, page.ts', 'Search pageEnd in src/ledger'] },
    { kind: 'tool', name: 'Ran', arg: 'pnpm test paging', result: ['38 passed, 2 failed'] },
    { kind: 'assistant', text: 'Both failures are at a short last page: the cursor drops its row when the page ends early.' },
    { kind: 'tool', name: 'Edited', arg: 'src/ledger/cursor.ts (+24 -9)' },
    { kind: 'tool', name: 'Edited', arg: 'src/ledger/page.ts (+6 -2)' },
    { kind: 'tool', name: 'Ran', arg: 'pnpm test paging', result: ['39 passed, 1 failed'] },
  ],
  banner: { version: 'v0.175.0', cwd: '~/code/harbor-worktrees/cursor-fix' },
  model: 'GPT-6-Astra xhigh',
  diff: '+24 -9',
  working: { verb: 'Working', detail: '1m 02s' },
};

const bumperPane: Pane = {
  title: 'bumper (@fresh-moss)',
  kind: 'claude',
  lines: [{ kind: 'user', text: 'Bump the dependencies that have patch releases, run the tests, and open a PR.' }],
  working: { verb: 'Bumping', detail: '4s · ↓ 0.2k tokens' },
};

const shellPane: ShellPane = {
  kind: 'shell',
  title: 'bash',
  lines: [
    { kind: 'command', text: 'git log --oneline -4 cursor-fix' },
    { kind: 'text', text: 'a41c9e2 fix: keep the cursor on page boundaries' },
    { kind: 'text', text: '7d0b3f8 test: cover paging past the last row' },
    { kind: 'text', text: 'e52a6c1 refactor: one cursor type for every reader' },
    { kind: 'text', text: '3f9d2b7 chore: bump the ledger fixtures' },
    { kind: 'command', text: 'rimz workflow show ' + RUN_ID },
    { kind: 'run', run },
  ],
};

const initial: World = {
  ...WORKSPACE,
  sessions: 36,
  tokens: { total: 10_800_000, input: 9_100_000, output: 1_700_000, cacheRead: 228_000_000 },
  spendBase: 64.7,
  groups: [
    { lane: 'main', ahead: 0, added: 0, removed: 0, cards: [steward, watcher] },
    {
      lane: 'cursor-fix',
      ahead: 3,
      added: 84,
      removed: 19,
      strips: [{ name: 'ship', summary: 'coder', word: 'working', owner: 'coder', stepSec: 72 * MIN, runSec: 100 * MIN }],
      cards: [coder],
    },
    {
      lane: 'merge-lane',
      ahead: 2,
      added: 120,
      removed: 14,
      pr: 91,
      strips: [{ name: 'land', summary: 'merge queue', word: 'watching', stepSec: 23 * MIN, runSec: 25 * MIN }],
      cards: [],
    },
  ],
  providers: PROVIDERS,
  week: WEEK,
  month: MONTH,
  selection: 'steward',
  selectionAt: 0,
  // The steward and the watcher stack in one column, the open seat following the selection.
  windows: [
    { layout: 'claude:steward/codex:watcher,term', panes: { steward: stewardPane, watcher: watcherPane, term: shellPane } },
    { layout: 'coder', panes: { coder: coderPane } },
  ],
};

const trigger = (w: World, id: string, kind: Trigger['kind']) => card(w, id).triggers!.find((t) => t.kind === kind)!;
const timer = (w: World, id: string) => trigger(w, id, 'timer') as Extract<Trigger, { kind: 'timer' }>;
const strip = (w: World, lane: string) => w.groups.find((g) => g.lane === lane)!.strips![0];
const claude = (w: World) => w.providers[0].block!;

export const workflows: Scene<World> = {
  id: 'workflows',
  label: 'Workflows',
  caption: 'Workflows run step by step in their worktrees, timers and signals wake sleeping agents, and booked launches start on time.',
  summary:
    'A RimZ room: a ship workflow runs its coder step on lane cursor-fix while the steward that started it waits for its report, a watcher sleeps on a timer and a signal, a booked deps bump launches at 02:00, and a shell pane shows rimz workflow show and rimz loop list.',
  timeLapse: true,
  durationMs: 18_000,
  keyFrameMs: 8_000,
  initial,
  tweens: [
    tween(0, 14_000, 72 * MIN, 72 * MIN + lapsed(14_000), (w, v) => (strip(w, 'cursor-fix').stepSec = v)),
    tween(0, 14_000, 100 * MIN, 100 * MIN + lapsed(14_000), (w, v) => (strip(w, 'cursor-fix').runSec = v)),
    tween(0, 18_000, 23 * MIN, 23 * MIN + lapsed(18_000), (w, v) => (strip(w, 'merge-lane').stepSec = v)),
    tween(0, 18_000, 25 * MIN, 25 * MIN + lapsed(18_000), (w, v) => (strip(w, 'merge-lane').runSec = v)),
    tween(0, 14_000, 100 * MIN, 100 * MIN + lapsed(14_000), (w, v) => (trigger(w, 'steward', 'workflow').ageSec = v)),
    tween(0, 14_000, 2 * MIN, 2 * MIN + lapsed(14_000), (w, v) => (card(w, 'steward').cache!.ageSec = v)),
    tween(0, 6_000, 12 * MIN, 0, (w, v) => (timer(w, 'watcher').leftSec = v)),
    tween(0, 6_000, 18 * MIN, 30 * MIN, (w, v) => (timer(w, 'watcher').ageSec = v)),
    tween(0, 18_000, 18 * MIN, 18 * MIN + lapsed(18_000), (w, v) => (trigger(w, 'watcher', 'signal').ageSec = v)),
    // The re-armed check-in counts down from 30m.
    tween(7_400, 18_000, 30 * MIN, 30 * MIN - lapsed(10_600), (w, v) => (timer(w, 'watcher').leftSec = v)),
    tween(7_400, 18_000, 0, lapsed(10_600), (w, v) => (timer(w, 'watcher').ageSec = v)),
    tween(0, 13_600, 1.1, 1.62, (w, v) => (card(w, 'coder').usd = v)),
    tween(0, 13_600, 148_000, 171_000, (w, v) => {
      const ctx = card(w, 'coder').context;
      if (ctx.kind === 'measured') ctx.tokens = Math.round(v);
    }),
    tween(8_000, 18_000, 0, lapsed(10_000), (w, v) => (card(w, 'steward').bookings![0].live!.runtimeSec = v)),
    tween(8_000, 18_000, 0.02, 0.34, (w, v) => (card(w, 'bumper').usd = v)),
    tween(8_000, 18_000, 21_000, 58_000, (w, v) => {
      const ctx = card(w, 'bumper').context;
      if (ctx.kind === 'measured') ctx.tokens = Math.round(v);
    }),
    tween(0, 18_000, 62, 58, (w, v) => (claude(w).budgets[0].remaining = v)),
    tween(0, 18_000, 41 * MIN, 5 * MIN, (w, v) => (claude(w).budgets[0].resetSec = v)),
  ],
  beats: [
    { at: 5_600, apply: (w) => select(w, 'watcher', 5_600) },
    // 01:56: the check-in is due; RimZ consumes it and wakes the watcher.
    {
      at: 6_000,
      apply: (w) => {
        const c = card(w, 'watcher');
        c.role = 'working';
        c.triggers = c.triggers!.filter((t) => t.kind !== 'timer');
        const p = pane(w, 'watcher');
        p.lines.push({ kind: 'user', text: WAKE });
        p.working = { verb: 'Working', detail: '0s' };
      },
    },
    {
      at: 6_500,
      apply: (w) => {
        pane(w, 'watcher').lines.push({ kind: 'tool', name: 'Ran', arg: 'gh pr view 91', result: ['state: OPEN · in merge queue · checks passing', 'queue: 2nd of 3'] });
        shell(w, 'term').lines.push({ kind: 'command', text: 'rimz loop list' });
      },
    },
    { at: 7_000, apply: (w) => shell(w, 'term').lines.push({ kind: 'loops', list: loops }) },
    {
      at: 7_400,
      apply: (w) => {
        const c = card(w, 'watcher');
        c.role = 'sleeping';
        c.usd = 0.47;
        c.context = measured(43_200, 0, 900, 400);
        c.triggers = [{ kind: 'timer', leftSec: 30 * MIN, ageSec: 0 }, ...c.triggers!];
        const p = pane(w, 'watcher');
        p.lines.push({ kind: 'assistant', text: '#91 moved up to second in the queue; CI is still green. Re-armed the 30m check-in.' }, { kind: 'done', text: 'Worked for 14s' });
        p.working = undefined;
      },
    },
    { at: 7_800, apply: (w) => select(w, 'steward', 7_800) },
    // 02:00: the booked deps bump launches bumper on main.
    {
      at: 8_000,
      apply: (w) => {
        card(w, 'steward').bookings![0].live = { role: 'working', runtimeSec: 0 };
        w.groups[0].cards.push(structuredClone(bumper));
        w.windows.push({ layout: 'bumper', panes: { bumper: structuredClone(bumperPane) } });
      },
    },
    {
      at: 10_000,
      apply: (w) => {
        const p = pane(w, 'bumper');
        p.lines.push(
          { kind: 'note', text: 'Ran 2 shell commands' },
          { kind: 'assistant', text: 'Four dependencies have patch releases. Bumping them in package.json.' },
          { kind: 'tool', name: 'Update', arg: 'package.json', result: ['Updated package.json with 4 additions and 4 removals'] },
        );
        p.working = { verb: 'Testing', detail: '2m 31s · ↓ 1.9k tokens' };
      },
    },
    {
      at: 13_600,
      apply: (w) => {
        card(w, 'coder').role = 'idle';
        const p = pane(w, 'coder');
        p.lines.push({ kind: 'assistant', text: 'The cursor keeps its row across page boundaries; all 40 paging tests pass.' }, { kind: 'done', text: 'Worked for 1h 40m 12s' });
        p.working = undefined;
      },
    },
    // 02:12: ship ends; its report wakes the steward.
    {
      at: 14_000,
      apply: (w) => {
        w.groups[1].strips = [];
        const s = card(w, 'steward');
        s.role = 'working';
        s.triggers = [];
        s.cache = undefined;
        const p = pane(w, 'steward');
        p.lines.push({ kind: 'user', text: REPORT });
        p.working = { verb: 'Reading', detail: '3s · ↓ 0.4k tokens' };
      },
    },
    {
      at: 15_600,
      apply: (w) => {
        const s = card(w, 'steward');
        s.role = 'idle';
        s.usd = 3.97;
        s.context = measured(99_400, 2_100, 400, 1_300);
        s.cache = { ageSec: 0, ttlSec: HOUR };
        const p = pane(w, 'steward');
        p.lines.push(
          { kind: 'note', text: 'Ran 1 shell command' },
          {
            kind: 'assistant',
            text: 'ship is done: lint and tests passed, and coder fixed the cursor drift on cursor-fix.\nThe branch is ready for your review.\nbumper is on the deps bump; writer runs the changelog at 07:00.',
          },
          { kind: 'done', text: 'Brewed for 22s' },
        );
        p.working = undefined;
      },
    },
  ],
};
