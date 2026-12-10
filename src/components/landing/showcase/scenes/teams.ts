import type { Scene } from '../engine.ts';
import type { Pane, PaneLine } from '../pane.ts';
import type { Card, Entry, World } from '../world.ts';
import { MONTH, PROVIDERS, WEEK, WORKSPACE } from './harbor.ts';
import { card, envelope, last, measured, notice, pane, select, tool, tween } from './script.ts';

// Scene 1, Teams: the shipped forge team (examples/teams/forge/forge.md) takes
// one change through its stages on lane checkout-tax. Each hand-off is a stage
// flip, which RimZ delivers to the next stage's owner as a STAGE notice. The
// coder finds a case the plan missed and asks the Plan owner, who amends the
// plan and pings back: the seats' own messages. The reviewer fans out two
// subagents, finds the change clear and flips itself on to Submit.

const MIN = 60;
const HOUR = 3600;

const STAGES = ['Explore', 'Plan', 'Implement', 'Review', 'Submit', 'Reflect'];

/** Seats as RimZ names them in prose: role, then the session's own name (address.rs::handle_with_name). */
const PLANNER = '@planner (@tidy-heron)';
const CODER = '@coder (@bold-quill)';
const REVIEWER = '@reviewer (@calm-ridge)';

/** The flip notes forge.md prescribes; Submit has none, so its note is ours. */
const PLAN_NOTE = 'plan ready in .rimz/team/plan-notes.md; agreed scope recorded';
const REVIEW_NOTE = 'implementation committed; report in .rimz/team/implement-notes.md';
const SUBMIT_NOTE = 'review clear; one advisory for the PR body';

const QUESTION = 'invoice.ts re-totals stored invoices with taxFor, so rounding per line moves old invoices by a cent. Keep invoices on order-total rounding?';
const AMENDED = 'plan amended at .rimz/team/plan-notes.md:18-26, re-read before step 3';

const flip = (to: string, note: string) => 'rimz teams flip ' + to + ' "' + note + '"';

/** cli/teams/flip.rs::run: what a flip prints back to the seat that ran it. */
const receipt = (by: string, from: string, to: string, owner: string) => [
  'Flipped ' + from + ' -> ' + to + ' by ' + by + '  (forge#checkout-tax · checkout-tax)',
  '  ' + [...STAGES, 'Done'].map((s) => (s === to ? '[' + s + ']' : s)).join(' → '),
  '  owner    ' + owner,
];

/** team_stage.rs::stage_open_body: the notice the new owner gets; a seat that is not the leader also gets the leader line. */
const stageOpen = (by: string, from: string, to: string, note: string): PaneLine =>
  notice(
    'STAGE',
    by + ' flipped the stage ' + from + ' -> ' + to + '. ' + to + ' is yours: pick it up from .rimz/team/blackboard.md.\n\nNote: ' + note +
      '\n\nYour report goes in your stage file and anything for the user to @planner; end the turn with the flip and no pane text.',
  );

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
    { kind: 'user', text: 'You lead the forge team on checkout-tax: explore, plan, then flip the plan to @coder.' },
    { kind: 'assistant', text: 'Ready for the request.' },
    { kind: 'done', text: 'Brewed for 4s' },
    {
      kind: 'user',
      text: 'Checkout rounds tax once on the order total, so carts with many items can be a cent off. Round per line item instead (issue #212).',
    },
    { kind: 'assistant', text: 'Exploring first: where tax is computed, who calls it, and what the tests pin.' },
    { kind: 'note', text: 'Searched for 3 patterns, read 5 files' },
    tool('Bash', 'rg -l "taxFor\\(" src', 'src/checkout/cart.ts', 'src/checkout/invoice.ts', 'src/tax/round.ts'),
    tool('Bash', 'git log --oneline -3 -- src/tax', 'c81d0f4 feat(tax): per-region rates', '5e2a9b1 fix(tax): round half to even', '09bb7e3 test(tax): pin the region table'),
    tool('Bash', 'pnpm test tax', '✓ src/tax/round.test.ts (31 tests) 380ms', 'Tests  31 passed (31)'),
    tool('Write', '.rimz/team/explore-notes.md', 'Wrote 41 lines to .rimz/team/explore-notes.md'),
    { kind: 'note', text: 'Called rimz' },
    {
      kind: 'assistant',
      text: 'Tax is rounded once in `taxFor`, which cart and invoice both call, and no test has more than three lines. The plan: round each line, keep the order total as the sum, and pin it with table tests.',
    },
  ],
  working: { verb: 'Pondering', detail: '6m 02s · ↓ 3.1k tokens' },
};

const coderPane: Pane = {
  title: 'coder (@bold-quill)',
  kind: 'codex',
  team: 'forge',
  lines: [
    { kind: 'user', text: 'You code for the forge team on checkout-tax. Wait for @planner to flip the plan to Implement.' },
    { kind: 'tool', name: 'Explored', arg: '', result: ['Read blackboard.md', 'Read explore-notes.md'] },
    { kind: 'assistant', text: 'Ready. I have the board and the explore notes, and will start when Implement opens.' },
    { kind: 'done', text: 'Worked for 9s • Dec 10 at 2:01 PM' },
  ],
  banner: { version: 'v0.175.0', cwd: '~/code/harbor-worktrees/checkout-tax' },
  model: 'GPT-6-Astra xhigh',
  diff: 'No changes',
};

const reviewerPane: Pane = {
  title: 'reviewer (@calm-ridge)',
  kind: 'claude',
  team: 'forge',
  lines: [
    { kind: 'user', text: 'You review for the forge team on checkout-tax. Wait for @coder to flip the change to Review.' },
    { kind: 'note', text: 'Read 2 files' },
    tool('Bash', 'git log --oneline -1 main', 'a41c9e2 fix(cart): keep currency on empty carts'),
    { kind: 'assistant', text: 'Ready. I have the board and the explore notes, and will review against .rimz/team/plan-notes.md when Review opens.' },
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

const pipeline = (w: World) => w.groups[0].pipeline!;
const sub = (w: World, i: number): Entry => card(w, 'reviewer').subagents![i];

const stage = (w: World, index: number, owner: string) => Object.assign(pipeline(w), { stage: index, owner, stageSec: 0 });

/** A seat ends its turn: idle, its cache warm, the spinner gone and the turn's closing line. */
const rest = (w: World, id: string, done: string) => {
  const c = card(w, id);
  c.role = 'idle';
  c.cache = { ageSec: 0, ttlSec: HOUR };
  const p = pane(w, id);
  p.lines.push({ kind: 'done', text: done });
  p.working = undefined;
};

/** A message or notice lands in a resting seat's pane and starts its turn. */
const wake = (w: World, id: string, line: PaneLine, role: Card['role'], working: Pane['working']) => {
  const c = card(w, id);
  c.role = role;
  c.cache = undefined;
  const p = pane(w, id);
  p.lines.push(line);
  p.working = working;
};

export const teams: Scene<World> = {
  id: 'teams',
  label: 'Teams',
  caption: 'A forge team takes one change through its stages in its own worktree: each flip hands the next stage to its seat, and the coder and planner message each other when the plan misses a case.',
  summary: 'A RimZ room: the sidebar lists a planner, a Codex coder and a reviewer on lane checkout-tax with their stage track, costs and context; their panes show each stage flip arrive and a question and answer between the coder and the planner.',
  durationMs: 19_000,
  keyFrameMs: 12_000,
  initial,
  tweens: [
    // Each stage's clock counts from 0s on its first visit.
    tween(3_000, 10_400, 0, 7.4, (w, v) => (pipeline(w).stageSec = v)),
    tween(10_400, 17_200, 0, 6.8, (w, v) => (pipeline(w).stageSec = v)),
    tween(17_200, 19_000, 0, 1.8, (w, v) => (pipeline(w).stageSec = v)),
    tween(3_000, 6_200, 0, 3.2, (w, v) => {
      const p = pane(w, 'coder');
      if (p.working) p.working.detail = Math.floor(v) + 's';
    }),
    tween(7_400, 10_400, 0, 3, (w, v) => {
      const p = pane(w, 'coder');
      if (p.working) p.working.detail = Math.floor(v) + 's';
    }),
    tween(3_000, 10_400, 0.21, 1.94, (w, v) => (card(w, 'coder').usd = v)),
    tween(3_000, 10_400, 29_000, 97_000, (w, v) => {
      const ctx = card(w, 'coder').context;
      if (ctx.kind === 'measured') ctx.tokens = Math.round(v);
    }),
    tween(5_800, 7_800, 1.12, 1.31, (w, v) => (card(w, 'planner').usd = v)),
    tween(11_200, 16_000, 0, 0.19, (w, v) => (sub(w, 0).usd = v)),
    tween(11_200, 16_000, 0, 0.43, (w, v) => (sub(w, 1).usd = v)),
    tween(11_200, 16_000, 0, 5, (w, v) => {
      sub(w, 0).runtimeSec = v;
      sub(w, 1).runtimeSec = v;
    }),
    tween(10_400, 17_200, 0.38, 1.21, (w, v) => (card(w, 'reviewer').usd = v)),
  ],
  beats: [
    // The planner writes the plan and flips Implement to the coder.
    {
      at: 1_500,
      apply: (w) => {
        card(w, 'planner').role = 'working';
        const p = pane(w, 'planner');
        p.lines.push(tool('Write', '.rimz/team/plan-notes.md', 'Wrote 64 lines to .rimz/team/plan-notes.md'));
        p.working = { verb: 'Pondering', detail: '6m 20s · ↓ 4.0k tokens' };
      },
    },
    { at: 2_400, apply: (w) => pane(w, 'planner').lines.push({ ...tool('Bash', flip('Implement', PLAN_NOTE)), running: true }) },
    // The coder rests, so RimZ sends the STAGE notice at once.
    {
      at: 3_000,
      apply: (w) => {
        Object.assign(last(pane(w, 'planner')), { running: false, result: receipt(PLANNER, 'Plan', 'Implement', CODER + ', sent now') });
        stage(w, 2, 'coder');
        wake(w, 'coder', stageOpen(PLANNER, 'Plan', 'Implement', PLAN_NOTE), 'working', { verb: 'Working', detail: '0s' });
      },
    },
    { at: 3_400, apply: (w) => rest(w, 'planner', 'Brewed for 6m 22s') },
    { at: 4_000, apply: (w) => select(w, 'coder', 4_000) },
    {
      at: 4_600,
      apply: (w) => pane(w, 'coder').lines.push({ kind: 'tool', name: 'Explored', arg: '', result: ['Read blackboard.md, plan-notes.md'], running: true }),
    },
    {
      at: 5_200,
      apply: (w) => Object.assign(last(pane(w, 'coder')), { running: false, result: ['Read blackboard.md, plan-notes.md', 'Read round.ts, invoice.ts'] }),
    },
    // The plan missed stored invoices: the coder asks the Plan owner and rests.
    {
      at: 5_800,
      apply: (w) => {
        pane(w, 'coder').lines.push({
          kind: 'tool',
          name: 'Ran',
          arg: 'rimz message @planner --reply-wanted "' + QUESTION + '"',
          result: ['sent to ' + PLANNER + ' (msg_5c1d8e20)'],
        });
        wake(w, 'planner', envelope('@coder', QUESTION, true), 'thinking', { verb: 'Pondering', detail: '1s · ↓ 0.1k tokens' });
      },
    },
    {
      at: 6_200,
      apply: (w) => {
        pane(w, 'coder').lines.push({ kind: 'assistant', text: 'Asked @planner whether stored invoices keep order-total rounding; resting until the plan is amended.' });
        rest(w, 'coder', 'Worked for 3s • Dec 10 at 2:12 PM');
      },
    },
    // The Plan owner amends the plan and steers the coder back to it.
    {
      at: 6_800,
      apply: (w) => {
        card(w, 'planner').role = 'working';
        pane(w, 'planner').lines.push(tool('Update', '.rimz/team/plan-notes.md', 'Updated .rimz/team/plan-notes.md with 7 additions and 2 removals'));
      },
    },
    {
      at: 7_400,
      apply: (w) => {
        pane(w, 'planner').lines.push(tool('Bash', 'rimz message --steer @coder "' + AMENDED + '"', 'sent to ' + CODER + ' (msg_7a02f3b9)'));
        wake(w, 'coder', envelope('@planner', AMENDED), 'working', { verb: 'Working', detail: '0s' });
      },
    },
    { at: 7_800, apply: (w) => rest(w, 'planner', 'Brewed for 38s') },
    {
      at: 8_400,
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
    { at: 9_000, apply: (w) => pane(w, 'coder').lines.push({ kind: 'tool', name: 'Ran', arg: 'pnpm test tax', running: true }) },
    {
      at: 9_600,
      apply: (w) => Object.assign(last(pane(w, 'coder')), { running: false, result: ['✓ src/tax/round.test.ts (38 tests) 412ms', 'Tests  38 passed (38)'] }),
    },
    // The coder flips Review to the reviewer and ends its turn with no pane text.
    { at: 10_000, apply: (w) => pane(w, 'coder').lines.push({ kind: 'tool', name: 'Ran', arg: flip('Review', REVIEW_NOTE), running: true }) },
    {
      at: 10_400,
      apply: (w) => {
        Object.assign(last(pane(w, 'coder')), { running: false, result: receipt(CODER, 'Implement', 'Review', REVIEWER + ', sent now') });
        rest(w, 'coder', 'Worked for 3s • Dec 10 at 2:14 PM');
        stage(w, 3, 'reviewer');
        wake(w, 'reviewer', stageOpen(CODER, 'Implement', 'Review', REVIEW_NOTE), 'thinking', { verb: 'Mulling', detail: '1s · ↓ 0.2k tokens' });
        select(w, 'reviewer', 10_400);
      },
    },
    // The tree gates the pass; then the reviewer fans out two subagents.
    { at: 10_800, apply: (w) => pane(w, 'reviewer').lines.push(tool('Bash', 'git status --short', '(No content)')) },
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
          { kind: 'assistant', text: 'The tree is clean. I will trace every caller of `taxFor` and run the full gate in parallel.' },
          { kind: 'note', text: 'Called rimz 2 times' },
        );
        p.working = { verb: 'Mulling', detail: '6s · ↓ 1.1k tokens' };
      },
    },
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
    // Clear, with one advisory for the PR body: the reviewer owns Submit too, so its flip wakes nobody.
    {
      at: 16_600,
      apply: (w) => {
        const p = pane(w, 'reviewer');
        p.lines.push(tool('Write', '.rimz/team/review-notes.md', 'Wrote 22 lines to .rimz/team/review-notes.md'), { ...tool('Bash', flip('Submit', SUBMIT_NOTE)), running: true });
      },
    },
    {
      at: 17_200,
      apply: (w) => {
        const p = pane(w, 'reviewer');
        Object.assign(last(p), { running: false, result: receipt(REVIEWER, 'Review', 'Submit', 'you, carry on') });
        p.working = { verb: 'Composing', detail: '8s · ↓ 1.6k tokens' };
        stage(w, 4, 'reviewer');
      },
    },
    { at: 18_000, apply: (w) => pane(w, 'reviewer').lines.push({ kind: 'note', text: 'Read 4 files' }) },
  ],
};
