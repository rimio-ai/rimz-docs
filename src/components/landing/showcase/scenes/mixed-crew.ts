import type { Scene } from '../engine.ts';
import type { Pane } from '../pane.ts';
import type { Card, World } from '../world.ts';
import { MONTH, PROVIDERS, WEEK, WORKSPACE } from './harbor.ts';
import { card, envelope, last, measured, pane, select, tool, tween } from './script.ts';

// Scene 2, Mixed crew: four CLIs launched ad hoc on lane ledger-export with
// `rimz agents 'claude:planner+pi:research,codex:coder+antigravity:reviewer'
// -w ledger-export`, tiled 2×2 so every native pane shows at once. The planner
// asks Pi for prior art and hands the writer to Codex while Antigravity
// reviews; Pi answers, the planner stops to ask the user a question, and
// Antigravity sends the coder a fix.

const MIN = 60;
const HOUR = 3600;

const RESEARCH_MSG = 'Find how other exporters stream CSV: a row cursor, or a buffer per page? Reply with what you find.';
const FINDINGS = 'ledgerkit and pgexport stream rows from a keyset cursor and flush every 500; sheetsync buffers whole pages and holds them all in memory.';
const BUILD_MSG = 'Write the CSV row writer with its header row and tests; paging comes once the approach is settled.';
const FIX_MSG = 'The export cursor restarts at page one on retry, so a failed flush writes rows twice. Resume from the last flushed key.';
const ASKING = 'Stream rows, or buffer each page? +1';

/** Codex's elapsed clock: `2m 51s`, seconds alone under a minute. */
const elapsed = (s: number) => (s < MIN ? Math.floor(s) + 's' : Math.floor(s / MIN) + 'm ' + String(Math.floor(s % MIN)).padStart(2, '0') + 's');

const planner: Card = {
  id: 'planner',
  handle: 'planner',
  kind: 'claude',
  model: 'Opus 5.5',
  effort: 'high',
  point: 272_000,
  capacity: 1_000_000,
  usd: 0.84,
  role: 'thinking',
  description: 'ship streaming CSV export for the ledger',
  context: measured(52_000, 2_400, 700, 1_100),
  hit: 93,
};

const research: Card = {
  id: 'research',
  handle: 'research',
  kind: 'pi',
  model: 'GPT Sol 6.2',
  effort: 'high',
  point: 320_000,
  capacity: 400_000,
  usd: 0.21,
  role: 'idle',
  description: 'find prior art for the ledger export',
  context: measured(18_000, 0, 900, 400),
  hit: 87,
};

const coder: Card = {
  id: 'coder',
  handle: 'coder',
  kind: 'codex',
  model: 'Astra 6',
  effort: 'xhigh',
  point: 360_000,
  capacity: 400_000,
  usd: 1.02,
  role: 'working',
  description: 'scaffold ledger export --format csv',
  context: measured(84_000, 0, 1_300, 900),
  hit: 90,
};

const reviewer: Card = {
  id: 'reviewer',
  handle: 'reviewer',
  kind: 'antigravity',
  model: 'Neon 4',
  effort: 'xhigh',
  point: 358_000,
  capacity: 1_000_000,
  usd: 0.47,
  role: 'working',
  description: 'review the export cursor and memory use',
  context: measured(96_000, 0, 1_800, 700),
  hit: 91,
};

const plannerPane: Pane = {
  title: 'claude (@keen-otter)',
  kind: 'claude',
  lines: [
    { kind: 'user', text: 'Ship streaming CSV export for the ledger (issue #318). @research finds prior art, @coder builds it, @reviewer checks it.' },
    { kind: 'note', text: 'Read 3 files' },
    tool('Bash', 'rg -n "toArray" src/ledger', 'src/ledger/export.ts:31:  const rows = await entries.toArray();'),
    { kind: 'assistant', text: 'Export loads the whole ledger before it writes a byte (`toArray` in export.ts). I will ask @research how other exporters stream.' },
  ],
  working: { verb: 'Pondering', detail: '1m 12s · ↓ 1.4k tokens' },
};

const researchPane: Pane = {
  title: 'pi (@quiet-fern)',
  kind: 'pi',
  lines: [
    { kind: 'user', text: 'You research prior art for the ledger-export crew. Wait for @planner to send a question.' },
    { kind: 'note', text: 'Nothing to look up until the planner asks.' },
    { kind: 'assistant', text: 'Ready. Send the question and I will look at how other exporters stream large tables.' },
  ],
  banner: { version: 'v1.9.0', cwd: '~/code/harbor-worktrees/ledger-export (ledger-export)' },
  model: 'gpt-6.2-sol • high',
  stats: '↑14k ↓1.2k R96k CH87.3% $0.210 4.5%/400k (auto)',
};

const coderPane: Pane = {
  title: 'codex (@brisk-lark)',
  kind: 'codex',
  lines: [
    { kind: 'user', text: 'Scaffold `ledger export --format csv` behind the csvExport flag. @planner sends the plan for the writer.' },
    { kind: 'tool', name: 'Explored', arg: '', result: ['Read export.ts', 'Search format in src/cli'] },
    {
      kind: 'tool',
      name: 'Edited',
      arg: 'src/cli/export.ts (+38 -4)',
      diff: [
        { line: 22, sign: '-', text: "  .option('--json', 'write JSON')" },
        { line: 22, sign: '+', text: "  .option('--format <kind>', 'json or csv', 'json')" },
      ],
    },
  ],
  banner: { version: 'v0.175.0', cwd: '~/code/harbor-worktrees/ledger-export' },
  model: 'GPT-6-Astra xhigh',
  diff: '+38 -4',
  working: { verb: 'Working', detail: elapsed(171) },
};

const reviewerPane: Pane = {
  title: 'antigravity (@pale-comet)',
  kind: 'antigravity',
  lines: [
    { kind: 'user', text: 'Review the ledger export path for cursor and memory bugs before the CSV work lands.' },
    { kind: 'note', text: 'Thought for 41.2s (Export holds every row before writing.)' },
    { kind: 'tool', name: 'Explored', arg: '4 files', result: ['export.ts', 'cursor.ts', 'ledger.ts', '+1'] },
  ],
  working: { verb: 'Reading file', detail: '' },
  banner: { version: '1.5.28', cwd: '~/code/harbor-worktrees/ledger-export', account: 'dev@harbor.example (Google AI Ultra)' },
  session: 'rimz-reviewer-3f8c21a9d04e',
  model: 'Gemini 4 Neon · xhigh',
};

const initial: World = {
  ...WORKSPACE,
  sessions: 40,
  tokens: { total: 11_800_000, input: 9_900_000, output: 1_900_000, cacheRead: 248_000_000 },
  spendBase: 67.3,
  groups: [{ lane: 'ledger-export', ahead: 1, added: 38, removed: 4, cards: [planner, research, coder, reviewer] }],
  providers: PROVIDERS,
  week: WEEK,
  month: MONTH,
  selection: 'planner',
  selectionAt: 0,
  windows: [
    {
      layout: 'claude:planner+pi:research,codex:coder+antigravity:reviewer',
      panes: { planner: plannerPane, research: researchPane, coder: coderPane, reviewer: reviewerPane },
    },
  ],
};

const setTokens = (id: string) => (w: World, v: number) => {
  const ctx = card(w, id).context;
  if (ctx.kind === 'measured') ctx.tokens = Math.round(v);
};

/** A turn ends: the spinner goes and the agent rests. */
const rest = (w: World, id: string) => {
  card(w, id).role = 'idle';
  pane(w, id).working = undefined;
};

export const mixedCrew: Scene<World> = {
  id: 'mixed-crew',
  label: 'Mixed crew',
  caption: 'Claude, Codex, Antigravity and Pi work in one room, each in its own native CLI, and the room flags the one that needs you.',
  summary: 'A RimZ room: four agents on lane ledger-export, in Claude Code, Codex, Antigravity and Pi, share a two-by-two grid of panes and message each other while the sidebar tracks each one.',
  durationMs: 18_000,
  keyFrameMs: 10_000,
  initial,
  tweens: [
    tween(0, 5_000, 171, 176, (w, v) => {
      const p = pane(w, 'coder');
      if (p.working) p.working.detail = elapsed(v);
    }),
    tween(6_800, 14_000, 0, 7.2, (w, v) => {
      const p = pane(w, 'coder');
      if (p.working) p.working.detail = elapsed(v);
    }),
    tween(16_000, 18_000, 0, 2, (w, v) => {
      const p = pane(w, 'coder');
      if (p.working) p.working.detail = elapsed(v);
    }),
    tween(2_000, 15_000, 0, 13, (w, v) => {
      const p = pane(w, 'reviewer');
      if (p.working) p.working.detail = Math.floor(v) + 's';
    }),
    tween(800, 6_000, 0.21, 0.43, (w, v) => (card(w, 'research').usd = v)),
    tween(800, 6_000, 18_000, 61_000, setTokens('research')),
    tween(0, 5_000, 1.02, 1.21, (w, v) => (card(w, 'coder').usd = v)),
    tween(6_800, 14_000, 1.21, 1.88, (w, v) => (card(w, 'coder').usd = v)),
    tween(6_800, 14_000, 84_000, 131_000, setTokens('coder')),
    tween(0, 15_400, 0.47, 0.93, (w, v) => (card(w, 'reviewer').usd = v)),
    tween(0, 15_400, 96_000, 142_000, setTokens('reviewer')),
    tween(6_000, 11_000, 0.84, 1.37, (w, v) => (card(w, 'planner').usd = v)),
    tween(6_000, 11_000, 52_000, 88_000, setTokens('planner')),
  ],
  beats: [
    // The planner asks Pi for prior art.
    {
      at: 400,
      apply: (w) => {
        pane(w, 'planner').lines.push({ kind: 'note', text: 'Called rimz' });
        card(w, 'research').due = 1;
      },
    },
    {
      at: 800,
      apply: (w) => {
        const r = card(w, 'research');
        r.due = 0;
        r.role = 'working';
        r.description = 'find how other exporters stream CSV';
        const p = pane(w, 'research');
        p.lines.push(envelope('@planner', RESEARCH_MSG, true));
        p.working = { verb: 'Working', detail: '' };
      },
    },
    {
      at: 1_200,
      apply: (w) => {
        pane(w, 'planner').lines.push({ kind: 'assistant', text: 'Asked @research; I will plan the writer once the findings land.' }, { kind: 'done', text: 'Brewed for 1m 14s' });
        rest(w, 'planner');
        // Of the four, only Claude's prompt cache runs a clock on the card (Antigravity's is Off, Pi has none).
        card(w, 'planner').cache = { ageSec: 0, ttlSec: HOUR };
      },
    },
    { at: 1_600, apply: (w) => pane(w, 'research').lines.push({ kind: 'tool', name: 'bash', arg: 'rg -l "text/csv" vendor', running: true }) },
    {
      at: 2_400,
      apply: (w) => {
        // Pi's bash band ends with its timer under the output.
        Object.assign(last(pane(w, 'research')), {
          running: false,
          result: ['vendor/ledgerkit/csv.ts', 'vendor/pgexport/stream.go', 'vendor/sheetsync/export.py', '', 'Took 0.3s'],
        });
        pane(w, 'research').stats = '↑23k ↓2.1k R148k CH88.0% $0.282 7.9%/400k (auto)';
      },
    },
    { at: 3_000, apply: (w) => select(w, 'research', 3_000) },
    { at: 3_200, apply: (w) => pane(w, 'research').lines.push({ kind: 'tool', name: 'read', arg: 'vendor/ledgerkit/csv.ts', running: true }) },
    { at: 3_800, apply: (w) => (last(pane(w, 'research')).running = false) },
    { at: 4_200, apply: (w) => pane(w, 'research').lines.push({ kind: 'tool', name: 'read', arg: 'vendor/sheetsync/export.py', running: true }) },
    { at: 4_800, apply: (w) => (last(pane(w, 'research')).running = false) },
    {
      at: 5_000,
      apply: (w) => {
        pane(w, 'research').lines.push({ kind: 'note', text: 'Two of three walk a keyset cursor and flush in batches; sheetsync keeps every page in memory.' });
        const p = pane(w, 'coder');
        p.lines.push({ kind: 'assistant', text: 'Added `--format csv` behind the `csvExport` flag; rows still buffer until the writer lands.' }, { kind: 'done', text: 'Worked for 2m 56s' });
        p.working = undefined;
        card(w, 'coder').role = 'idle';
      },
    },
    // Pi answers through RimZ's MCP server, and the reply lands in the Claude pane.
    {
      at: 5_600,
      apply: (w) => {
        pane(w, 'research').lines.push({ kind: 'tool', name: 'rimz/message', arg: 'to="@planner" text="' + FINDINGS + '"', running: true });
        card(w, 'planner').due = 1;
      },
    },
    {
      at: 6_000,
      apply: (w) => {
        const r = pane(w, 'research');
        Object.assign(last(r), { running: false, result: ['{"messages":[{"message_id":"msg_7b1d52e0","status":"sent","to":"@planner"}]}'] });
        r.lines.push({ kind: 'assistant', text: 'Sent @planner the findings: stream from a keyset cursor and flush in batches.' });
        r.stats = '↑38k ↓4.6k R318k CH89.1% $0.430 15.3%/400k (auto)';
        rest(w, 'research');
        const c = card(w, 'planner');
        c.due = 0;
        c.role = 'thinking';
        c.cache = undefined;
        const p = pane(w, 'planner');
        p.lines.push(envelope('@research', FINDINGS));
        p.working = { verb: 'Pondering', detail: '2s · ↓ 0.3k tokens' };
      },
    },
    // The planner hands the writer to Codex.
    {
      at: 6_400,
      apply: (w) => {
        pane(w, 'planner').lines.push({ kind: 'note', text: 'Called rimz' });
        card(w, 'coder').due = 1;
      },
    },
    {
      at: 6_800,
      apply: (w) => {
        const c = card(w, 'coder');
        c.due = 0;
        c.role = 'working';
        c.description = 'write the CSV row writer and its tests';
        const p = pane(w, 'coder');
        p.lines.push(envelope('@planner', BUILD_MSG));
        p.working = { verb: 'Working', detail: '0s' };
        pane(w, 'planner').working = { verb: 'Pondering', detail: '3s · ↓ 0.9k tokens' };
        select(w, 'coder', 6_800);
      },
    },
    { at: 7_400, apply: (w) => pane(w, 'coder').lines.push({ kind: 'tool', name: 'Explored', arg: '', result: ['Read csv.ts'], running: true }) },
    { at: 8_000, apply: (w) => Object.assign(last(pane(w, 'coder')), { running: false, result: ['Read csv.ts', 'Read export.ts'] }) },
    // Antigravity, reviewing all along, reasons about the cursor.
    {
      at: 8_000,
      apply: (w) => {
        const p = pane(w, 'reviewer');
        p.lines.push(
          { kind: 'note', text: 'Thought for 8.1s (A retry restarts the cursor at page one.)' },
          { kind: 'tool', name: 'Explored', arg: '3 files', result: ['cursor.ts', 'retry.ts', 'export.test.ts'] },
        );
        p.working = { verb: 'Checking the export cursor', detail: '6s' };
        select(w, 'reviewer', 8_000);
      },
    },
    {
      at: 8_600,
      apply: (w) => {
        const p = pane(w, 'coder');
        p.lines.push({
          kind: 'tool',
          name: 'Edited',
          arg: 'src/export/csv.ts (+56 -3)',
          diff: [
            { line: 14, sign: '-', text: '  return rows.map(toCsv).join(EOL);' },
            { line: 14, sign: '+', text: '  yield header(columns);' },
            { line: 15, sign: '+', text: '  for (const row of rows) yield toCsv(row);' },
          ],
        });
        p.diff = '+94 -7';
        Object.assign(w.groups[0], { added: 94, removed: 7 });
      },
    },
    { at: 9_600, apply: (w) => pane(w, 'coder').lines.push({ kind: 'tool', name: 'Ran', arg: 'pnpm test export', running: true }) },
    // The planner needs the user's call: its card asks. Claude draws its own
    // chooser in the pane, which no capture shows, so the pane just waits.
    {
      at: 11_000,
      apply: (w) => {
        const c = card(w, 'planner');
        c.role = 'asking';
        c.description = ASKING;
        const p = pane(w, 'planner');
        p.lines.push({ kind: 'assistant', text: 'Two approaches came back. I need your call before @coder builds the paging.' });
        p.working = undefined;
        select(w, 'planner', 11_000);
      },
    },
    {
      at: 13_200,
      apply: (w) => Object.assign(last(pane(w, 'coder')), { running: false, result: ['✓ src/export/csv.test.ts (14 tests) 188ms', 'Tests  14 passed (14)'] }),
    },
    // Answered in the pane: the planner works again, and the coder finishes.
    {
      at: 14_000,
      apply: (w) => {
        const c = card(w, 'planner');
        c.role = 'thinking';
        c.description = 'ship streaming CSV export for the ledger';
        const pp = pane(w, 'planner');
        pp.lines.push({ kind: 'assistant', text: 'Streaming rows it is, flushed every 500. Next: the paging plan for @coder.' });
        pp.working = { verb: 'Pondering', detail: '8s · ↓ 1.6k tokens' };
        const p = pane(w, 'coder');
        p.lines.push({ kind: 'assistant', text: 'The row writer and header are in `csv.ts`; 14 export tests pass.' }, { kind: 'done', text: 'Worked for 7s' });
        p.working = undefined;
        card(w, 'coder').role = 'idle';
      },
    },
    // Antigravity sends the coder its finding.
    {
      at: 15_000,
      apply: (w) => pane(w, 'reviewer').lines.push({ kind: 'tool', name: 'Called', arg: '1 MCP tool', result: ['rimz_tools/message'], running: true }),
    },
    {
      at: 15_400,
      apply: (w) => {
        const p = pane(w, 'reviewer');
        last(p).running = false;
        p.lines.push({ kind: 'assistant', text: 'A retry restarts the cursor at page one; sent @coder the fix.' });
        rest(w, 'reviewer');
        card(w, 'coder').due = 1;
      },
    },
    {
      at: 16_000,
      apply: (w) => {
        const c = card(w, 'coder');
        c.due = 0;
        c.role = 'working';
        c.description = 'resume the export from the last flushed key';
        const p = pane(w, 'coder');
        p.lines.push(envelope('@reviewer', FIX_MSG));
        p.working = { verb: 'Working', detail: '0s' };
      },
    },
  ],
};
