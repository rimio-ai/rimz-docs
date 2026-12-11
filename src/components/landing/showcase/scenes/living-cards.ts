import type { Scene } from '../engine.ts';
import type { Pane } from '../pane.ts';
import type { Card, Entry, World } from '../world.ts';
import { MONTH, PROVIDERS, WEEK, WORKSPACE } from './harbor.ts';
import { card, measured, pane, select, tool, tween } from './script.ts';

// Scene 3, Living cards: four solo Claude agents on one lane, each showing a
// harness behaviour on its card (time-lapse, one second per minute of cache
// clock). atlas auto-compacts at the 272k point while its subagents run; scout
// waits on a peer and keep-warm pings its cache; docs is compacted by RimZ a
// minute before its cache would expire; notes has let its cache expire.

const MIN = 60;
const HOUR = 3600;

/** config/harness.rs::DEFAULT_COMPACT_INSTRUCTION, the brief RimZ types after /compact. */
const COMPACT_BRIEF = "Summarize the transcript inside <summary></summary> tags. Include relevant information in the summary such that this conversation will be continued by a new context window without needing to redo work or be reprovided with relevant constraints or context. Be sure to preserve: (1) any difficulties or problems that came up, and how they were handled or resolved; (2) any possibilities, options, or approaches that were raised, tried, or set aside, and why; (3) anything that was asked for, decided, agreed, ruled out, or established as a preference, constraint, or boundary — stated exactly; (4) exactly where things stand now — what has been covered, settled, or completed so far; (5) anything still open, unresolved, promised, or expected to happen next; (6) specific details that would be hard to reconstruct — names, numbers, dates, exact wording, links or references — kept exactly. Be complete on these even at the cost of length; keep everything else concise. Weight the two voices differently: keep what the user said, asked for, shared, or established carefully and close to their own words; your own explanations and reasoning can be condensed much further, to what they concluded or produced — as long as nothing in the six items above is dropped.";


const atlas: Card = {
  id: 'atlas',
  handle: 'atlas',
  kind: 'claude',
  model: 'Opus 5.5',
  effort: 'high',
  point: 272_000,
  capacity: 1_000_000,
  usd: 4.12,
  role: 'delegating',
  description: 'speed up the query cache: readers, eviction, bench',
  context: measured(158_000, 9_000, 4_000, 2_000),
  hit: 96,
  subagents: [
    { name: 'explorer', kind: 'claude', task: 'map the cache readers', role: 'working', usd: 0.28, tokens: 38_000, model: 'Haiku 4.5', runtimeSec: 3 * MIN },
    { name: 'reviewer', kind: 'claude', task: 'audit the eviction path', role: 'thinking', usd: 0.2, tokens: 52_000, model: 'Opus 5.5', runtimeSec: 2 * MIN },
  ],
  launched: [{ name: 'bench', kind: 'claude', task: 'load-test the cache layer', role: 'working', runtimeSec: 12 * MIN }],
};

const scout: Card = {
  id: 'scout',
  handle: 'scout',
  kind: 'claude',
  model: 'Fable 5.2',
  effort: 'high',
  point: 358_000,
  capacity: 1_000_000,
  usd: 2.36,
  role: 'delegating',
  description: 'wakes when @deft-wren reports',
  waiting: true,
  context: measured(165_000, 2_000, 1_000, 1_000),
  hit: 97,
  cache: { ageSec: 52 * MIN, ttlSec: HOUR, held: true },
  waits: [{ name: 'shim', kind: 'claude', task: 'port the cache shim', role: 'working', runtimeSec: 34 * MIN }],
};

const docs: Card = {
  id: 'docs',
  handle: 'docs',
  kind: 'claude',
  model: 'Opus 5.5',
  effort: 'high',
  point: 272_000,
  capacity: 1_000_000,
  usd: 1.92,
  role: 'idle',
  description: 'document the cache config keys',
  context: measured(111_500, 1_100, 400, 2_300),
  hit: 93,
  cache: { ageSec: 49 * MIN, ttlSec: HOUR },
};

const notes: Card = {
  id: 'notes',
  handle: 'notes',
  kind: 'claude',
  model: 'Opus 5.5',
  effort: 'high',
  point: 272_000,
  capacity: 1_000_000,
  usd: 3.18,
  role: 'idle',
  description: 'summarize the cache incidents',
  context: measured(139_000, 2_600, 900, 3_100),
  hit: 94,
  cache: { ageSec: 2 * HOUR + 10 * MIN, ttlSec: HOUR, rewarmUsd: 1.4 },
};

const peer = (id: string, task: string, usd: number, tokens: number): Card => ({
  id,
  handle: id,
  kind: 'claude',
  model: 'Opus 5.5',
  effort: 'high',
  point: 272_000,
  capacity: 1_000_000,
  usd,
  role: 'working',
  description: task,
  context: measured(tokens, 3_000, 1_000, 1_500),
  hit: 95,
});

// Claude Code folds reads, searches, shell and MCP calls into one grey
// summary line; only edits and writes print as calls.
const atlasPane: Pane = {
  title: 'atlas (@calm-otter)',
  kind: 'claude',
  lines: [
    { kind: 'user', text: 'Bump the cache client to 4.2 and run the cache tests.' },
    tool('Update', 'package.json', 'Updated package.json with 1 addition and 1 removal'),
    tool('Bash', 'pnpm test cache', '✓ src/cache/query-cache.test.ts (46 tests) 518ms', 'Tests  46 passed (46)'),
    { kind: 'assistant', text: 'Bumped the client to 4.2.0, and all 46 cache tests pass.' },
    { kind: 'done', text: 'Cooked for 1m 05s' },
    { kind: 'user', text: 'Add a p99 panel for the query cache to the ops dashboard.' },
    tool('Update', 'ops/dashboards/cache.json', 'Updated ops/dashboards/cache.json with 18 additions'),
    { kind: 'assistant', text: 'Added the p99 panel beside the hit-ratio graph.' },
    { kind: 'done', text: 'Baked for 46s' },
    { kind: 'user', text: 'Why do cache hits drop after deploys? Check the metrics and the eviction config.' },
    { kind: 'note', text: 'Read 4 files, ran 2 shell commands' },
    {
      kind: 'assistant',
      text: 'The hit ratio falls from 0.92 to 0.61 for about 20 minutes after each deploy. The cache starts cold, and some readers skip the eviction hook, so hot keys never settle.',
    },
    { kind: 'done', text: 'Churned for 3m 40s' },
    { kind: 'user', text: 'The query cache misses too often under load. Find every reader, fix the eviction path, and benchmark the result.' },
    { kind: 'assistant', text: "I'll split this: an explorer maps the readers, a reviewer audits eviction, and a peer benchmarks in its own worktree." },
    { kind: 'note', text: 'Called rimz 3 times, read 1 file' },
  ],
  working: { verb: 'Orchestrating', detail: '4m 12s · ↓ 18.4k tokens' },
};

const explorerPane: Pane = {
  title: 'atlas (@calm-otter) › explorer subagent (@quiet-reed)',
  kind: 'claude',
  lines: [
    {
      kind: 'user',
      text: 'Map every reader of QueryCache in src/. Report each call site with file:line and whether it goes through the eviction hook. Read only: do not edit, and keep the report under 20 lines.',
    },
    { kind: 'assistant', text: 'Starting at the QueryCache class, then every reader of it.' },
    { kind: 'note', text: 'Searched for 1 pattern, read 2 files' },
    tool('Bash', 'rg -n "class QueryCache" src', 'src/cache/query-cache.ts:12:export class QueryCache<K, V> {'),
    tool('Bash', 'rg -n "evict\\(" src/cache', 'src/cache/query-cache.ts:64:    this.evict(key);', 'src/cache/query-cache.ts:97:  private evict(key) {'),
    tool('Bash', 'git log --oneline -2 -- src/cache', '7f3c2d1 perf(cache): batch evictions', 'b19e4a0 feat(cache): add peek for warmers'),
    tool('Bash', 'rg -l "cache\\.(get|peek)\\(" src', 'src/api/rows.ts', 'src/api/search.ts', 'src/jobs/warm.ts', '… +3 lines (ctrl+o to expand)'),
    { kind: 'assistant', text: '`get` runs the eviction hook on every read and `peek` does not. Checking which readers peek.' },
    tool('Bash', 'rg -n "cache\\.peek\\(" src', 'src/api/rows.ts:41:    const hit = cache.peek(key);', 'src/jobs/warm.ts:88:  cache.peek(k) ?? warm(k);'),
    { kind: 'note', text: 'Read 3 files' },
  ],
  working: { verb: 'Exploring', detail: '1m 48s · ↓ 6.1k tokens' },
};

const scoutPane: Pane = {
  title: 'scout (@keen-lark)',
  kind: 'claude',
  lines: [
    { kind: 'user', text: 'Which services still pin the 3.x cache client? Bump the ones that only need a version change.' },
    { kind: 'note', text: 'Searched for 1 pattern, read 4 files' },
    tool('Update', 'services/api/package.json', 'Updated services/api/package.json with 1 addition and 1 removal'),
    tool('Update', 'services/search/package.json', 'Updated services/search/package.json with 1 addition and 1 removal'),
    tool('Update', 'services/jobs/package.json', 'Updated services/jobs/package.json with 1 addition and 1 removal'),
    tool('Bash', 'pnpm -r test cache', '✓ services/api (17 tests) 240ms', '✓ services/search (12 tests) 211ms', '✓ services/jobs (9 tests) 187ms', 'Tests  38 passed (38)'),
    { kind: 'assistant', text: 'Bumped api, search and jobs to 4.2, and their cache tests pass. The shim still pins 3.2: it wraps the old exports, so it needs a port, not a bump.' },
    { kind: 'done', text: 'Brewed for 1m 36s' },
    { kind: 'user', text: 'Port the cache shim to the new client; hand the work to a peer and pick it up when it lands.' },
    { kind: 'note', text: 'Called rimz' },
    { kind: 'assistant', text: "Handed the shim to @deft-wren. I'll pick up when it reports." },
    { kind: 'done', text: 'Cooked for 2m 4s' },
  ],
};

const docsPane: Pane = {
  title: 'docs (@soft-pine)',
  kind: 'claude',
  lines: [
    { kind: 'user', text: 'Rename docs/configuration.md to docs/config.md, to match the config command.' },
    { kind: 'note', text: 'Ran 1 shell command' },
    tool('Update', 'docs/config.md', 'Updated docs/config.md with 1 addition and 1 removal'),
    { kind: 'assistant', text: 'Moved the page and retitled it Config. Links to the old path now break; I can fix them next.' },
    { kind: 'done', text: 'Baked for 41s' },
    { kind: 'user', text: 'Fix the broken links in docs/ after the config rename.' },
    { kind: 'note', text: 'Searched for 2 patterns, read 6 files' },
    tool('Update', 'docs/config.md', 'Updated docs/config.md with 4 additions and 4 removals'),
    tool('Update', 'docs/install.md', 'Updated docs/install.md with 2 additions and 2 removals'),
    tool('Bash', 'pnpm docs:check', '✓ 214 pages, 0 broken links'),
    { kind: 'assistant', text: 'Fixed six links across two pages, and the link check is clean.' },
    { kind: 'done', text: 'Baked for 1m 18s' },
    { kind: 'user', text: 'Document the cache config keys in docs/cache.md.' },
    { kind: 'note', text: 'Read 1 file' },
    tool('Write', 'docs/cache.md', 'Wrote 88 lines to docs/cache.md'),
    { kind: 'assistant', text: 'Documented all 12 keys with their defaults and one example each.' },
    { kind: 'done', text: 'Cooked for 1m 52s' },
  ],
};

const shimPane: Pane = {
  title: 'shim (@deft-wren)',
  kind: 'claude',
  lines: [
    { kind: 'user', text: 'Port the cache shim to the new client in src/cache/shim.ts. Keep the old exports as deprecated wrappers, and report to @scout when the tests pass.' },
    { kind: 'note', text: 'Read 3 files' },
    tool('Update', 'src/cache/shim.ts', 'Updated src/cache/shim.ts with 64 additions and 21 removals'),
    { kind: 'note', text: 'Ran 1 shell command' },
  ],
  working: { verb: 'Simmering', detail: '34m 10s · ↓ 9.2k tokens' },
};

const benchPane: Pane = {
  title: 'bench (@brisk-finch)',
  kind: 'claude',
  lines: [
    { kind: 'user', text: 'Load-test the cache layer: 10k reads/s for 60 s against main and against query-cache, then report p50 and p99.' },
    { kind: 'note', text: 'Read 2 files, ran 3 shell commands' },
    { kind: 'assistant', text: 'main: p50 4.1 ms, p99 38 ms. Running the same load against query-cache now.' },
    { kind: 'note', text: 'Ran 1 shell command' },
  ],
  working: { verb: 'Percolating', detail: '12m 03s · ↓ 4.8k tokens' },
};

const notesPane: Pane = {
  title: 'notes (@dry-fern)',
  kind: 'claude',
  lines: [
    { kind: 'user', text: "Summarize this week's cache incidents into notes/cache.md." },
    tool('Write', 'notes/cache.md', 'Wrote 41 lines to notes/cache.md'),
    { kind: 'assistant', text: 'Three incidents, all from readers that skip eviction. The notes are in `notes/cache.md`.' },
    { kind: 'done', text: 'Sautéed for 58s' },
  ],
};

const initial: World = {
  ...WORKSPACE,
  sessions: 38,
  tokens: { total: 11_400_000, input: 9_600_000, output: 1_800_000, cacheRead: 241_000_000 },
  spendBase: 71.4,
  groups: [
    { lane: 'query-cache', ahead: 4, added: 612, removed: 87, cards: [atlas, scout, docs, notes] },
    { lane: 'cache-shim', ahead: 2, added: 148, removed: 31, cards: [peer('shim', 'port the cache shim to the new client', 1.12, 88_000), peer('bench', 'load-test the cache layer', 0.86, 61_000)] },
  ],
  providers: PROVIDERS,
  week: WEEK,
  month: MONTH,
  selection: 'atlas',
  selectionAt: 0,
  // A solo parent's subagent splits to its right (launcher/placement/zone.rs::select_subagent_zone_strategy).
  windows: [
    { layout: 'atlas,atlas.explorer', panes: { atlas: atlasPane, 'atlas.explorer': explorerPane } },
    { layout: 'scout', panes: { scout: scoutPane } },
    { layout: 'docs', panes: { docs: docsPane } },
    { layout: 'notes', panes: { notes: notesPane } },
    { layout: 'shim', panes: { shim: shimPane } },
    { layout: 'bench', panes: { bench: benchPane } },
  ],
};

const claude = (w: World) => w.providers[0].block!;
const sub = (w: World, i: number): Entry => card(w, 'atlas').subagents![i];

const setTokens = (id: string) => (w: World, v: number) => {
  const ctx = card(w, id).context;
  if (ctx.kind === 'measured') ctx.tokens = Math.round(v);
};

export const livingCards: Scene<World> = {
  id: 'living-cards',
  label: 'Living cards',
  caption: 'Every card is live: context, cache, cost, subagents, and the compaction and keep-warm RimZ runs for you.',
  summary: 'A RimZ room: the sidebar cards show context meters, prompt-cache countdowns, subagents, a launched peer, a wait on another agent, a held cache and a compaction, beside the selected agent\'s pane.',
  timeLapse: true,
  durationMs: 18_000,
  keyFrameMs: 12_000,
  initial,
  tweens: [
    // atlas fills toward its 272k point while its subagents work.
    tween(0, 5_000, 158_000, 262_000, setTokens('atlas')),
    tween(0, 5_000, 4.12, 6.8, (w, v) => (card(w, 'atlas').usd = v)),
    tween(7_000, 18_000, 6.8, 7.35, (w, v) => (card(w, 'atlas').usd = v)),
    tween(0, 14_000, 0.28, 0.62, (w, v) => (sub(w, 0).usd = v)),
    tween(0, 14_000, 0.2, 0.56, (w, v) => (sub(w, 1).usd = v)),
    tween(0, 18_000, 3 * MIN, 21 * MIN, (w, v) => (sub(w, 0).runtimeSec = v)),
    tween(0, 18_000, 2 * MIN, 20 * MIN, (w, v) => (sub(w, 1).runtimeSec = v)),
    tween(0, 18_000, 12 * MIN, 30 * MIN, (w, v) => (card(w, 'atlas').launched![0].runtimeSec = v)),
    // scout's cache ages while it waits, held warm; the ping restarts the clock.
    tween(0, 7_000, 52 * MIN, 59 * MIN, (w, v) => (card(w, 'scout').cache!.ageSec = v)),
    tween(7_000, 18_000, 0, 11 * MIN, (w, v) => (card(w, 'scout').cache!.ageSec = v)),
    tween(0, 18_000, 34 * MIN, 52 * MIN, (w, v) => (card(w, 'scout').waits![0].runtimeSec = v)),
    // docs' cache closes on its TTL; notes' expired long ago.
    tween(0, 10_000, 49 * MIN, 59 * MIN, (w, v) => (card(w, 'docs').cache!.ageSec = v)),
    tween(0, 18_000, 2 * HOUR + 10 * MIN, 2 * HOUR + 28 * MIN, (w, v) => (card(w, 'notes').cache!.ageSec = v)),
    // The Claude windows drain a little and count down.
    tween(0, 18_000, 62, 57, (w, v) => (claude(w).budgets[0].remaining = v)),
    tween(0, 18_000, 41 * MIN, 23 * MIN, (w, v) => (claude(w).budgets[0].resetSec = v)),
    tween(0, 18_000, 3 * 24 * HOUR + 4 * HOUR, 3 * 24 * HOUR + 3 * HOUR + 42 * MIN, (w, v) => (claude(w).budgets[1].resetSec = v)),
  ],
  beats: [
    // 5 s: atlas reaches its point; the auto-compaction runs.
    {
      at: 5_000,
      apply: (w) => {
        card(w, 'atlas').role = 'compacting';
        pane(w, 'atlas').working = { verb: 'Compacting conversation', detail: '9s' };
      },
    },
    {
      at: 6_000,
      apply: (w) => {
        const a = card(w, 'atlas');
        a.role = 'delegating';
        a.context = { kind: 'compacted' };
        a.compactions = 1;
        const p = pane(w, 'atlas');
        p.lines.push({ kind: 'note', text: '✻ Conversation compacted · ctrl+o for history' });
        p.working = { verb: 'Orchestrating', detail: '4m 31s · ↓ 2.1k tokens' };
      },
    },
    { at: 7_000, apply: (w) => (card(w, 'atlas').context = { kind: 'compacted', estimate: 32_100 }) },
    // 7 s: keep-warm pings scout a minute before its cache would expire.
    {
      at: 7_000,
      apply: (w) => {
        select(w, 'scout', 7_000);
        const s = card(w, 'scout');
        s.role = 'working';
        s.usd = 2.41;
        s.context = measured(166_200, 1_200, 40, 120);
        pane(w, 'scout').lines.push({
          kind: 'user',
          text: 'Type: CACHE_KEEPALIVE\nFrom: @rimz\nContent:\nCache keepalive, no action needed. Waiting on:\n- @deft-wren: 41m, active 3m ago',
        });
      },
    },
    {
      at: 7_600,
      apply: (w) => {
        card(w, 'scout').role = 'delegating';
        pane(w, 'scout').lines.push(
          { kind: 'assistant', text: 'Still waiting on @deft-wren; nothing to do until it reports.' },
          { kind: 'done', text: 'Brewed for 4s' },
        );
      },
    },
    // 10 s: docs is a minute from expiry; RimZ types /compact with its brief.
    { at: 10_000, apply: (w) => select(w, 'docs', 10_000) },
    {
      at: 10_500,
      apply: (w) => {
        card(w, 'docs').role = 'compacting';
        const p = pane(w, 'docs');
        p.lines.push({ kind: 'user', text: '/compact ' + COMPACT_BRIEF });
        p.working = { verb: 'Compacting conversation', detail: '14s' };
      },
    },
    {
      at: 13_000,
      apply: (w) => {
        const d = card(w, 'docs');
        d.role = 'idle';
        d.usd = 2.13;
        d.context = { kind: 'compacted' };
        d.compacted = true;
        d.compactions = 1;
        const p = pane(w, 'docs');
        p.lines.push({ kind: 'note', text: '⎿  Compacted (ctrl+o to see full summary)' });
        p.working = undefined;
      },
    },
    // 14 s: atlas's subagents report; its first real reading after compaction.
    {
      at: 14_000,
      apply: (w) => {
        select(w, 'atlas', 14_000);
        const a = card(w, 'atlas');
        a.role = 'working';
        a.context = measured(36_400, 4_300, 1_200, 1_800);
        for (const s of a.subagents!) s.role = 'done';
        const p = pane(w, 'atlas');
        p.lines.push(
          {
            kind: 'user',
            text: 'Type: SUBAGENT_REPORT\nFrom: @quiet-reed\nContent:\nSix readers; two bypass the eviction hook: src/api/rows.ts:41 and src/jobs/warm.ts:88.',
          },
          { kind: 'assistant', text: 'Both reports are in. Routing the two stray readers through the eviction hook.' },
          tool('Update', 'src/api/rows.ts', 'Updated src/api/rows.ts with 3 additions and 2 removals'),
        );
        p.working = { verb: 'Editing', detail: '5m 02s · ↓ 3.4k tokens' };
        const e = pane(w, 'atlas.explorer');
        e.lines.push(
          { kind: 'assistant', text: 'Six readers; two bypass the eviction hook: `src/api/rows.ts:41` and `src/jobs/warm.ts:88`.' },
          { kind: 'done', text: 'Worked for 3m 12s' },
        );
        e.working = undefined;
      },
    },
  ],
};
