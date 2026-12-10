'use client';

import { useCallback, useEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';

/**
 * The live room: a RimZ sidebar beside the focused agent's pane, drawn in HTML
 * and set in a Nerd Font subset, so it reads like the terminal it imitates.
 *
 * Every glyph, colour and card line follows the real sidebar renderer
 * (crates/rimz/src/sidebar_pane/render upstream, Tokyo Night, Nerd Font set).
 * Each agent carries a short script of beats: clicking its card focuses its
 * pane and plays them (a question pops up, subagents spawn, a message lands).
 * Left alone, the demo tours the room itself. Names, models, ages and dollar
 * figures are examples; nothing here talks to a server.
 */

/* ---------- glyphs (Nerd Font set, as theme/glyphs.rs resolves them) ---------- */

const G = {
  ws: '\u{eda7}',
  sessions: '\u{ee83}',
  agents: '\u{ee9c}',
  prs: '\u{efa0}',
  total: '\u{ed58}',
  input: '\u{f103}',
  output: '\u{f102}',
  cacheRead: '\u{f1978}',
  cacheWrite: '\u{f1c0}',
  waiting: '\u{f128}',
  failed: '\u{f12a}',
  paused: '\u{f04c}',
  sleeping: '\u{f0904}',
  done: '\u{f00c}',
  idle: '\u{f2dd}',
  branch: '\u{e0a0}',
  prOpen: '\u{f407}',
  trunk: '\u{f418}',
  meterFull: '\u{f0570}',
  meterEmpty: '\u{f11d9}',
  ctxUsed: '\u{f0fe6}',
  subagents: '\u{ed50}',
  waits: '\u{f00a0}',
  booked: '\u{f00f0}',
  typing: '\u{f03eb}',
  due: '\u{f10da}',
  reset: '\u{f0450}',
  clock: '\u{f0aa1}',
};

const SPIN = {
  working: '⣾⣽⣻⢿⡿⣟⣯⣷',
  thinking: '⠁⠂⠄⡀⡈⡐⡠⣀⣁⣂⣄⣌⣔⣤⣥⣦⣮⣶⣷⣿⡿⠿⢟⠟⡛⠛⠫⢋⠋⠍⡉⠉⠑⠡⢁',
  delegating: '⢄⢂⢁⡁⡈⡐⡠',
};

/* ---------- the model ---------- */

type Status = 'working' | 'thinking' | 'delegating' | 'waiting' | 'done' | 'failed' | 'sleeping' | 'idle';
type Kind = 'claude' | 'codex' | 'pi';
const LIVE: Status[] = ['working', 'thinking', 'delegating', 'waiting'];
const BUSY: Status[] = ['working', 'thinking', 'delegating'];

type Sub = { name: string; task: string; st: Status; cost: number };
type PLine = {
  k: 'user' | 'msg' | 'say' | 'tool' | 'out' | 'ok' | 'dim';
  t: string;
  who?: string;
  run?: boolean;
};
type Ask = {
  tool: string;
  cmd: string;
  why: string;
  always: string;
  hover: number;
};

type Agent = {
  id: string;
  lane: string;
  handle: string;
  kind: Kind;
  model: string;
  effort: string;
  win: string;
  task: string;
  st: Status;
  cost: number;
  ctx: number;
  tok: number;
  secs: number;
  verb: string;
  unread: boolean;
  due: number;
  typing?: boolean;
  note?: string;
  booked?: string;
  subs: Sub[];
  ask: Ask | null;
  pane: PLine[];
};

type World = { agents: Agent[]; focus: string; pulse: string | null };

type Lane = {
  name: string;
  pr?: string;
  ahead: number;
  add: number;
  del: number;
};
const LANES: Lane[] = [
  { name: 'auth-refresh', pr: '#41', ahead: 3, add: 412, del: 87 },
  { name: 'query-cache', ahead: 1, add: 96, del: 12 },
  { name: 'main', ahead: 0, add: 0, del: 0 },
];

function base(
  a: Partial<Agent> & Pick<Agent, 'id' | 'lane' | 'handle' | 'kind' | 'model' | 'effort' | 'win' | 'task' | 'st'>,
): Agent {
  return {
    cost: 0,
    ctx: 0,
    tok: 0,
    secs: 0,
    verb: 'Working',
    unread: false,
    due: 0,
    subs: [],
    ask: null,
    pane: [],
    ...a,
  };
}

function initial(): World {
  return {
    focus: 'planner',
    pulse: null,
    agents: [
      base({
        id: 'planner',
        lane: 'auth-refresh',
        handle: 'planner',
        kind: 'claude',
        model: 'Opus 4.8',
        effort: 'xhigh',
        win: '1M',
        task: 'Plan the token-refresh rewrite',
        st: 'thinking',
        cost: 2.41,
        ctx: 14.2,
        tok: 142,
        secs: 18,
        verb: 'Cogitating',
        pane: [
          {
            k: 'user',
            t: 'Plan the token-refresh rewrite and hand the steps to @coder.',
          },
          {
            k: 'say',
            t: 'I will map the refresh paths before writing the plan.',
          },
        ],
      }),
      base({
        id: 'coder',
        lane: 'auth-refresh',
        handle: 'coder',
        kind: 'codex',
        model: 'GPT 5.5',
        effort: 'xhigh',
        win: '258k',
        task: 'Waiting for a plan from @planner',
        st: 'idle',
        cost: 0.86,
        ctx: 8.4,
        tok: 21,
        pane: [{ k: 'dim', t: 'Ready. Messages from the room land here.' }],
      }),
      base({
        id: 'reviewer',
        lane: 'auth-refresh',
        handle: 'reviewer',
        kind: 'claude',
        model: 'Opus 4.8',
        effort: 'high',
        win: '1M',
        task: 'Review the auth-refresh diff',
        st: 'sleeping',
        note: 'wakes when @coder is done',
        cost: 0.41,
        ctx: 3.1,
        tok: 31,
        verb: 'Pondering',
        pane: [
          { k: 'tool', t: 'Bash(rimz wait --until @coder:done)' },
          {
            k: 'out',
            t: 'sleeping until @coder finishes · no tokens spent while asleep',
          },
        ],
      }),
      base({
        id: 'cache',
        lane: 'query-cache',
        handle: 'claude',
        kind: 'claude',
        model: 'Fable 5',
        effort: 'high',
        win: '1M',
        task: 'Add an LRU cache in front of the planner',
        st: 'working',
        cost: 3.86,
        ctx: 22.8,
        tok: 228,
        secs: 41,
        verb: 'Simmering',
        pane: [
          {
            k: 'user',
            t: 'Add an LRU cache in front of the query planner; keep p95 under 10ms.',
          },
          { k: 'tool', t: 'Read(src/planner/mod.rs)' },
          { k: 'out', t: 'Read 412 lines' },
          {
            k: 'say',
            t: 'Planner output is pure on (query, schema version), so it caches cleanly.',
          },
        ],
      }),
      base({
        id: 'audit',
        lane: 'main',
        handle: 'codex',
        kind: 'codex',
        model: 'GPT 5.5',
        effort: 'medium',
        win: '258k',
        task: 'Nightly dependency audit: 0 advisories',
        st: 'done',
        cost: 0.94,
        ctx: 12.9,
        tok: 33,
        booked: 'next run 02:00',
        pane: [
          { k: 'user', t: 'Run the nightly dependency audit.' },
          { k: 'tool', t: 'cargo deny check advisories' },
          { k: 'out', t: 'advisories ok · 214 crates scanned' },
          {
            k: 'say',
            t: 'No advisories tonight. Next run is booked for 02:00.',
          },
        ],
      }),
      base({
        id: 'notes',
        lane: 'main',
        handle: 'pi',
        kind: 'pi',
        model: 'Astra 2',
        effort: 'medium',
        win: '128k',
        task: 'Draft release notes from merged PRs',
        st: 'idle',
        cost: 0.18,
        ctx: 6.3,
        tok: 8,
        pane: [{ k: 'dim', t: 'pi · idle, last turn 14m ago' }],
      }),
    ],
  };
}

const find = (s: World, id: string) => s.agents.find((a) => a.id === id)!;
const log = (s: World, id: string, ...lines: PLine[]) => {
  const a = find(s, id);
  a.pane = [...a.pane, ...lines].slice(-14);
};

/* ---------- beats: each agent's short story ---------- */

type Beat = { d: number; f?: (s: World) => void; fx?: () => void; ask?: true };
type Ctl = { run: (id: string, beats: Beat[]) => void };

function beatsFor(id: string, ctl: Ctl): Beat[] {
  switch (id) {
    case 'planner':
      return [
        {
          d: 900,
          f: (s) => {
            const a = find(s, id);
            a.st = 'delegating';
            a.subs = [
              {
                name: 'Explore',
                task: 'map token refresh call sites',
                st: 'thinking',
                cost: 0.02,
              },
            ];
            log(s, id, {
              k: 'tool',
              t: 'Task(Explore · map token refresh call sites)',
              run: true,
            });
          },
        },
        {
          d: 900,
          f: (s) => {
            find(s, id).subs.push({
              name: 'Plan',
              task: 'order the migration steps',
              st: 'working',
              cost: 0.01,
            });
            log(s, id, {
              k: 'tool',
              t: 'Task(Plan · order the migration steps)',
              run: true,
            });
          },
        },
        {
          d: 2600,
          f: (s) => {
            const a = find(s, id);
            a.subs[0].st = 'done';
            a.pane = a.pane.map((l) => (l.t.startsWith('Task(Explore') ? { ...l, run: false } : l));
            log(s, id, {
              k: 'out',
              t: 'Done (14 tool uses · 38.2k tokens · 41s)',
            });
          },
        },
        {
          d: 2000,
          f: (s) => {
            const a = find(s, id);
            a.subs[1].st = 'done';
            a.st = 'thinking';
            a.pane = a.pane.map((l) => (l.t.startsWith('Task(Plan') ? { ...l, run: false } : l));
            log(s, id, {
              k: 'out',
              t: 'Done (6 tool uses · 12.4k tokens · 22s)',
            });
          },
        },
        {
          d: 1500,
          f: (s) => {
            find(s, id).st = 'working';
            log(
              s,
              id,
              { k: 'tool', t: 'Write(plan.md)' },
              {
                k: 'out',
                t: 'Wrote 3 steps: tests first, then the refresh path, then retries',
              },
            );
          },
        },
        {
          d: 1500,
          f: (s) => {
            log(
              s,
              id,
              {
                k: 'tool',
                t: 'Bash(rimz message @coder "implement plan.md steps 1-3")',
              },
              { k: 'out', t: 'sent to @coder#auth-refresh' },
            );
            const c = find(s, 'coder');
            c.due = 1;
            c.unread = true;
            c.task = 'from @planner: implement plan.md steps 1-3';
          },
        },
        {
          d: 900,
          f: (s) => {
            const a = find(s, id);
            a.st = 'done';
            a.unread = s.focus !== id;
            a.task = 'Plan handed off to @coder';
            log(s, id, {
              k: 'say',
              t: 'Plan is in plan.md. Handed off to @coder.',
            });
          },
        },
      ];
    case 'coder':
      return [
        {
          d: 300,
          f: (s) => {
            const a = find(s, id);
            a.st = 'working';
            a.due = 0;
            a.secs = 0;
            a.task = 'from @planner: implement plan.md steps 1-3';
            log(s, id, {
              k: 'msg',
              who: '@planner',
              t: 'implement plan.md steps 1-3',
            });
          },
        },
        {
          d: 1400,
          f: (s) =>
            log(
              s,
              id,
              { k: 'tool', t: 'Explored' },
              {
                k: 'out',
                t: 'Read plan.md, src/auth/refresh.rs, src/auth/token.rs',
              },
            ),
        },
        {
          d: 1600,
          f: (s) => log(s, id, { k: 'tool', t: 'Edited src/auth/refresh.rs (+38 -6)' }),
        },
        {
          d: 1600,
          f: (s) =>
            log(
              s,
              id,
              { k: 'tool', t: 'Ran cargo test -p auth' },
              { k: 'out', t: 'test result: ok. 42 passed; 0 failed' },
            ),
        },
        {
          d: 1400,
          f: (s) => {
            const a = find(s, id);
            a.st = 'done';
            a.unread = s.focus !== id;
            a.task = 'Steps 1-3 done, tests green';
            log(s, id, {
              k: 'say',
              t: 'Steps 1-3 are in and the auth tests pass.',
            });
          },
          fx: () => ctl.run('reviewer', beatsFor('reviewer', ctl)),
        },
      ];
    case 'reviewer':
      return [
        {
          d: 300,
          f: (s) => {
            const a = find(s, id);
            a.st = 'thinking';
            a.note = undefined;
            a.secs = 0;
            a.unread = s.focus !== id;
            log(s, id, {
              k: 'msg',
              who: 'rimz',
              t: '@coder is done · review auth-refresh',
            });
          },
        },
        {
          d: 1300,
          f: (s) => {
            find(s, id).st = 'working';
            log(
              s,
              id,
              { k: 'tool', t: 'Bash(git diff main...auth-refresh --stat)' },
              {
                k: 'out',
                t: '4 files changed, 412 insertions(+), 87 deletions(-)',
              },
            );
          },
        },
        {
          d: 1300,
          f: (s) => {
            const a = find(s, id);
            a.st = 'delegating';
            a.subs = [
              {
                name: 'Explore',
                task: 'check refresh races',
                st: 'thinking',
                cost: 0.03,
              },
            ];
            log(s, id, {
              k: 'tool',
              t: 'Task(Explore · check refresh races)',
              run: true,
            });
          },
        },
        {
          d: 2600,
          f: (s) => {
            const a = find(s, id);
            a.subs[0].st = 'done';
            a.st = 'thinking';
            a.pane = a.pane.map((l) => ({ ...l, run: false }));
            log(s, id, {
              k: 'out',
              t: 'Done (9 tool uses · 21.7k tokens · 33s)',
            });
          },
        },
        {
          d: 1400,
          f: (s) => {
            const a = find(s, id);
            a.st = 'done';
            a.task = 'Approved with one nit';
            a.unread = s.focus !== id;
            log(
              s,
              id,
              {
                k: 'tool',
                t: 'Bash(rimz message @coder "nit: cap the retry backoff at 30s")',
              },
              { k: 'out', t: 'sent to @coder#auth-refresh' },
              {
                k: 'say',
                t: 'Looks right. One nit on retry backoff, sent to @coder.',
              },
            );
            const c = find(s, 'coder');
            c.due = 1;
            c.unread = true;
          },
        },
      ];
    case 'cache':
      return [
        {
          d: 1300,
          f: (s) => log(s, id, { k: 'tool', t: 'Edit(src/planner/cache.rs)' }, { k: 'out', t: 'Added 64 lines' }),
        },
        {
          d: 1500,
          ask: true,
          f: (s) => {
            const a = find(s, id);
            a.st = 'waiting';
            a.unread = s.focus !== id;
            a.task = 'Bash: cargo test -p planner --features cache';
            a.ask = {
              tool: 'Bash command',
              cmd: 'cargo test -p planner --features cache',
              why: 'Run the planner tests with the cache enabled',
              always: 'cargo test commands in query-engine',
              hover: 0,
            };
          },
        },
        {
          d: 500,
          f: (s) => {
            const a = find(s, id);
            a.st = 'working';
            a.secs = 0;
            a.task = 'Add an LRU cache in front of the planner';
            log(s, id, {
              k: 'tool',
              t: 'Bash(cargo test -p planner --features cache)',
              run: true,
            });
          },
        },
        {
          d: 2200,
          f: (s) => {
            const a = find(s, id);
            a.pane = a.pane.map((l) => ({ ...l, run: false }));
            log(s, id, { k: 'out', t: 'test result: ok. 18 passed; 0 failed' });
          },
        },
        {
          d: 1400,
          f: (s) => {
            const a = find(s, id);
            a.st = 'done';
            a.unread = s.focus !== id;
            a.task = 'Cache in: p95 planning 41ms to 6ms';
            log(s, id, {
              k: 'say',
              t: 'Cache is in. p95 planning time went from 41ms to 6ms.',
            });
          },
        },
      ];
    case 'notes':
      return [
        {
          d: 300,
          f: (s) => {
            const a = find(s, id);
            a.st = 'working';
            a.secs = 0;
            a.pane = [];
            log(s, id, {
              k: 'user',
              t: 'Draft release notes from the PRs merged this week.',
            });
          },
        },
        {
          d: 1300,
          f: (s) =>
            log(s, id, { k: 'tool', t: 'gh pr list --state merged --limit 6' }, { k: 'out', t: '6 pull requests' }),
        },
        {
          d: 1700,
          f: (s) => {
            find(s, id).typing = true;
            log(s, id, { k: 'tool', t: 'write CHANGELOG.md' }, { k: 'out', t: '+24 lines under v0.4.4' });
          },
        },
        {
          d: 1500,
          f: (s) => {
            const a = find(s, id);
            a.st = 'done';
            a.typing = false;
            a.task = 'Release notes drafted for v0.4.4';
            log(s, id, {
              k: 'say',
              t: 'Drafted v0.4.4 notes: 3 features, 2 fixes, 1 docs change.',
            });
          },
        },
      ];
    case 'audit':
      return [
        {
          d: 300,
          f: (s) =>
            log(s, id, {
              k: 'msg',
              who: 'rimz schedule',
              t: 'booked: nightly audit · next run 02:00',
            }),
        },
      ];
  }
  return [];
}

/** What a click on an already-played card replays: a fresh copy of that agent. */
function freshAgent(id: string) {
  return initial().agents.find((a) => a.id === id)!;
}

/* ---------- motion preference ---------- */

const REDUCED = '(prefers-reduced-motion: reduce)';
function subscribeReduced(cb: () => void) {
  const m = window.matchMedia(REDUCED);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
}

/* ---------- formatting ---------- */

const money = (n: number) => '$' + n.toFixed(2);
const kfmt = (k: number) => (k >= 1000 ? (k / 1000).toFixed(1) + 'M' : Math.round(k) + 'k');
const heat = (p: number) => (p < 40 ? '#9ece6a' : p < 60 ? '#e0af68' : p < 80 ? '#faa14f' : '#f7768e');
const BRAND: Record<Kind, string> = {
  claude: 'b-claude',
  codex: 'b-codex',
  pi: 'b-pi',
};

function head(a: Agent, frame: number, still: boolean) {
  if (BUSY.includes(a.st)) {
    const seq = SPIN[a.st as 'working' | 'thinking' | 'delegating'];
    return [...seq][still ? 3 % [...seq].length : frame % [...seq].length];
  }
  return G[a.st as 'waiting' | 'failed' | 'sleeping' | 'done' | 'idle'];
}

function Bar({ pct, cells = 26 }: { pct: number; cells?: number }) {
  const fill = Math.max(1, Math.round((pct / 100) * cells));
  return (
    <>
      <span style={{ color: heat(pct) }}>{'━'.repeat(fill - 1) + '╺'}</span>
      <span className="c-track">{'─'.repeat(cells - fill)}</span>
    </>
  );
}

/* ---------- the component ---------- */

export function RoomDemo() {
  const [w, apply] = useReducer(
    (s: World, f: (d: World) => void) => {
      const d = structuredClone(s);
      f(d);
      return d;
    },
    undefined,
    initial,
  );
  const [frame, setFrame] = useState(0);
  const [live, setLive] = useState(false);
  const reduced = useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
  const root = useRef<HTMLDivElement>(null);
  const chains = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pending = useRef(new Map<string, Beat[]>());
  const played = useRef(new Set<string>());
  const tour = useRef<ReturnType<typeof setTimeout>[]>([]);
  const engaged = useRef(false);
  const agentsRef = useRef(w.agents);
  useEffect(() => {
    agentsRef.current = w.agents;
  }, [w.agents]);

  const run = useCallback((id: string, beats: Beat[]) => {
    clearTimeout(chains.current.get(id));
    pending.current.delete(id);
    played.current.add(id);
    const step = (i: number) => {
      if (i >= beats.length) return;
      const b = beats[i];
      chains.current.set(
        id,
        setTimeout(() => {
          if (b.f) apply(b.f);
          if (b.fx) b.fx();
          if (b.ask) pending.current.set(id, beats.slice(i + 1));
          else step(i + 1);
        }, b.d),
      );
    };
    step(0);
  }, []);

  const ctl = useRef<Ctl>({ run: () => {} });
  useEffect(() => {
    ctl.current.run = (id, beats) => run(id, beats);
  }, [run]);

  const play = useCallback((id: string) => run(id, beatsFor(id, ctl.current)), [run]);

  const answer = useCallback(
    (id: string, choice: number) => {
      const rest = pending.current.get(id);
      if (!rest) return;
      pending.current.delete(id);
      apply((s) => {
        const a = find(s, id);
        a.ask = null;
        if (choice === 3) {
          a.st = 'idle';
          a.task = 'Add an LRU cache in front of the planner';
          log(
            s,
            id,
            { k: 'out', t: 'Interrupted by user' },
            {
              k: 'say',
              t: 'Understood, I will not run the tests. What should I do instead?',
            },
          );
        }
      });
      if (choice !== 3) run(id, rest);
    },
    [run],
  );

  const focus = useCallback(
    (id: string, byUser: boolean) => {
      if (byUser) {
        engaged.current = true;
        tour.current.forEach(clearTimeout);
        tour.current = [];
      }
      apply((s) => {
        s.focus = id;
        s.pulse = byUser ? null : id;
        const a = find(s, id);
        a.unread = false;
      });
      if (!byUser) return;
      // A click plays the agent's story; a finished one starts over fresh.
      const a = agentsRef.current.find((x) => x.id === id)!;
      if (pending.current.has(id)) return;
      if (played.current.has(id) && !LIVE.includes(a.st)) {
        apply((s) => {
          const i = s.agents.findIndex((x) => x.id === id);
          s.agents[i] = { ...freshAgent(id), unread: false };
        });
        play(id);
      } else if (!played.current.has(id)) {
        play(id);
      }
    },
    [play],
  );

  /* visibility */
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setLive(e.isIntersecting), {
      threshold: 0.15,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  /* spinners: 100ms per frame, as the sidebar draws them */
  useEffect(() => {
    if (!live || reduced) return;
    const t = setInterval(() => setFrame((f) => f + 1), 100);
    return () => clearInterval(t);
  }, [live, reduced]);

  /* meters: costs, context and clocks tick while an agent works */
  useEffect(() => {
    if (!live) return;
    const t = setInterval(
      () =>
        apply((s) => {
          for (const a of s.agents) {
            if (!BUSY.includes(a.st)) continue;
            const rate = a.kind === 'claude' ? 0.031 : a.kind === 'codex' ? 0.017 : 0.006;
            a.cost += rate;
            a.ctx = Math.min(92, a.ctx + 0.17);
            a.tok += 1.6;
            a.secs += 1;
            for (const c of a.subs) if (BUSY.includes(c.st)) c.cost += 0.012;
          }
        }),
      1000,
    );
    return () => clearInterval(t);
  }, [live]);

  /* the self-guided tour, until someone clicks */
  useEffect(() => {
    if (!live || engaged.current || tour.current.length) return;
    const at = (ms: number, fn: () => void) => tour.current.push(setTimeout(fn, ms));
    const loop = () => {
      tour.current = [];
      chains.current.forEach(clearTimeout);
      chains.current.clear();
      pending.current.clear();
      played.current.clear();
      apply((s) => Object.assign(s, initial()));
      play('planner');
      play('cache');
      at(10800, () => focus('coder', false));
      at(11000, () => play('coder'));
      at(19600, () => focus('cache', false));
      at(20900, () =>
        apply((s) => {
          const a = find(s, 'cache');
          if (a.ask) a.ask.hover = 1;
        }),
      );
      at(21700, () =>
        apply((s) => {
          const a = find(s, 'cache');
          if (a.ask) a.ask.hover = 0;
        }),
      );
      at(22600, () => answer('cache', 1));
      at(27400, () => focus('reviewer', false));
      at(36000, loop);
    };
    loop();
    const t = tour.current;
    return () => {
      t.forEach(clearTimeout);
      tour.current = [];
    };
  }, [live, play, focus, answer]);

  /* clear every chain on unmount */
  useEffect(() => {
    const c = chains.current;
    return () => c.forEach(clearTimeout);
  }, []);

  const still = reduced || !live;
  const by = (st: Status[]) => w.agents.filter((a) => st.includes(a.st)).length;
  const spend = w.agents.reduce((n, a) => n + a.cost + a.subs.reduce((m, c) => m + c.cost, 0), 0);
  const tokens = w.agents.reduce((n, a) => n + a.tok, 0);
  const cur = find(w, w.focus);
  const curLane = cur.lane;

  return (
    <div className="room" ref={root}>
      <div className="room-chrome" aria-hidden="true">
        <span className="lights">
          <i />
          <i />
          <i />
        </span>
        <span className="room-title">rimz attach query-engine</span>
      </div>

      <div className="room-body">
        {/* ---------------- sidebar ---------------- */}
        <div className="side" role="list" aria-label="Agents in the room">
          <Row
            l={
              <>
                <b className="c-green">{G.ws} query-engine</b>
              </>
            }
            r={<span className="c-mute">~/code/query-engine</span>}
          />
          <Row />
          <Row
            l={
              <>
                <span className="c-cyan">{G.sessions}</span> <span className="c-num">3</span>{' '}
                <span className="c-claude">{G.agents}</span> <span className="c-num">{w.agents.length}</span>
              </>
            }
            r={
              <>
                <span className="c-blue">{G.total}</span> <span className="c-num">{kfmt(tokens * 6)}</span>{' '}
                <span className="c-red2">{G.input}</span> <span className="c-num">{kfmt(tokens * 4)}</span>{' '}
                <span className="c-cyan">{G.output}</span> <span className="c-num">{kfmt(tokens * 0.4)}</span>{' '}
                <span className="c-green">{G.cacheRead}</span> <span className="c-num">{kfmt(tokens * 1.6)}</span>
              </>
            }
          />
          <Row
            l={
              <>
                <span className="c-blue">{G.prs}</span> <span className="c-num">1</span>
              </>
            }
            r={<b className="c-money">{money(spend)}</b>}
          />
          <div className="side-rule" />
          <Row
            l={
              <>
                <Count g={G.waiting} n={by(['waiting'])} c="c-yellow" /> <Count g={G.failed} n={0} c="c-red" />{' '}
                <Count g={G.paused} n={0} c="c-blue" /> <Count g={G.done} n={by(['done'])} c="c-green" />
              </>
            }
            r={
              <>
                <Count g="⢿" n={by(BUSY)} c="c-claude" /> <Count g={G.sleeping} n={by(['sleeping'])} c="c-blue" />{' '}
                <Count g={G.idle} n={by(['idle'])} c="c-num" />
              </>
            }
          />

          {LANES.map((lane) => {
            const sel = lane.name === curLane;
            const members = w.agents.filter((a) => a.lane === lane.name);
            return (
              <div className={'lane' + (sel ? ' sel' : '')} key={lane.name}>
                <Row
                  gut
                  l={
                    <>
                      <b className="c-lane">
                        {G.branch} {lane.name}
                      </b>
                      {lane.pr ? <span className="c-blue"> {lane.pr}</span> : null}
                      {sel ? <span className="c-dots"> {'┄'.repeat(lane.pr ? 4 : 6)}</span> : null}
                    </>
                  }
                  r={
                    lane.ahead ? (
                      <>
                        <span className="c-num dim">↑{lane.ahead}</span>{' '}
                        <span className="c-green dim">+{lane.add}</span> <span className="c-red dim">-{lane.del}</span>{' '}
                        <span className={lane.pr ? 'c-blue' : 'c-num'}>{lane.pr ? G.prOpen : G.trunk} main</span>
                      </>
                    ) : (
                      <span className="c-faint">≡ main</span>
                    )
                  }
                />
                {members.map((a) => (
                  <Card
                    a={a}
                    frame={frame}
                    still={still}
                    key={a.id}
                    on={a.id === w.focus}
                    pulse={w.pulse === a.id}
                    onPick={() => focus(a.id, true)}
                  />
                ))}
              </div>
            );
          })}

          <div className="side-foot">
            <Row
              l={
                <span className="c-faint">
                  ─── <b className="prov on">Claude</b> ──── <span className="b-codex">Codex</span> ────{' '}
                  <span className="b-pi">Pi</span> ───
                </span>
              }
            />
            <Row
              l={<span className="c-mute"> Claude Max · v2.1.201</span>}
              r={<span className="c-mute">things are humming</span>}
            />
            <Row
              l={
                <>
                  <span className="c-mute"> 5h </span>
                  <Bar pct={37} cells={22} />
                </>
              }
              r={<span className="c-mute">{G.reset} 2h41m</span>}
            />
            <Row
              l={
                <>
                  <span className="c-mute"> 7d </span>
                  <Bar pct={18} cells={22} />
                </>
              }
              r={<span className="c-mute">{G.reset} 3d02h</span>}
            />
            <Row r={<span className="c-faint">? for help</span>} />
          </div>
        </div>

        {/* ---------------- focused pane ---------------- */}
        <Pane a={cur} frame={frame} still={still} onAnswer={(c) => answer(cur.id, c)} />
      </div>

      <div className="room-mux" aria-hidden="true">
        <span className="mux-session">rimz-query-engine</span>
        {LANES.map((lane) => {
          const ms = w.agents.filter((a) => a.lane === lane.name);
          const mark = ms.some((a) => a.st === 'waiting')
            ? '?'
            : ms.some((a) => BUSY.includes(a.st))
              ? '⢿'
              : ms.some((a) => a.st === 'done')
                ? '✓'
                : '';
          return (
            <span className={'mux-tab' + (lane.name === curLane ? ' on' : '')} key={lane.name}>
              #{lane.name}
              {mark ? <i className={'mux-' + (mark === '?' ? 'ask' : mark === '✓' ? 'ok' : 'run')}> {mark}</i> : null}
            </span>
          );
        })}
        <span className="mux-clock">04:00</span>
      </div>
    </div>
  );
}

function Row({ l, r, gut }: { l?: React.ReactNode; r?: React.ReactNode; gut?: boolean }) {
  return (
    <div className={'r' + (gut ? ' gut' : '')}>
      <span className="r-l">{l}</span>
      {r ? <span className="r-r">{r}</span> : null}
    </div>
  );
}

function Count({ g, n, c }: { g: string; n: number; c: string }) {
  return (
    <span className="count">
      <span className={c}>{g}</span> <span className={n ? c : 'c-num'}>{n}</span>
    </span>
  );
}

function Card({
  a,
  frame,
  still,
  on,
  pulse,
  onPick,
}: {
  a: Agent;
  frame: number;
  still: boolean;
  on: boolean;
  pulse: boolean;
  onPick: () => void;
}) {
  const engagedCard = LIVE.includes(a.st);
  const doneSubs = a.subs.filter((c) => c.st === 'done').length;
  const subCost = a.subs.reduce((n, c) => n + c.cost, 0);
  const marks = (
    <>
      {a.typing ? <span className="c-cyan">{G.typing} </span> : null}
      {a.due ? (
        <span className="c-blue">
          {G.due} <span className="c-num">{a.due}</span>
        </span>
      ) : null}
    </>
  );
  return (
    <button
      type="button"
      role="listitem"
      className={'card st-' + a.st + (on ? ' on' : '') + (a.unread && !on ? ' unread' : '') + (pulse ? ' pulse' : '')}
      onClick={onPick}
      aria-label={a.handle + ', ' + a.st + ': ' + a.task}
    >
      <Row
        gut
        l={
          <>
            <span className="st">{head(a, frame, still)}</span>{' '}
            <span className={BRAND[a.kind] + ' hd'}>{a.handle}</span>
            <span className="c-mute">
              {' '}
              · {a.model} · {a.effort}
              {a.st !== 'idle' ? ' · ' : ''}
            </span>
            {a.st !== 'idle' ? <span className={a.win === '1M' ? 'c-cyan dim' : 'c-blue dim'}>{a.win}</span> : null}
          </>
        }
        r={a.cost >= 0.005 ? <b className="c-money">{money(a.cost)}</b> : null}
      />
      <Row
        gut
        l={
          <span className={'desc' + (a.note ? ' it' : '') + (a.st === 'waiting' ? ' ask' : '')}>
            {'  '}
            {a.note ?? a.task}
          </span>
        }
        r={a.typing || a.due ? marks : null}
      />
      {engagedCard ? (
        <Row
          gut
          l={
            <>
              {'  '}
              <span style={{ color: heat(a.ctx) }}>{G.meterFull}</span> <Bar pct={a.ctx} />
            </>
          }
          r={<span className="c-mute">{a.ctx.toFixed(1)}%</span>}
        />
      ) : null}
      {on && engagedCard ? (
        <Row
          gut
          l={
            <span className="c-mute">
              {'  '}
              <span style={{ color: heat(a.ctx) }}>{G.ctxUsed}</span> {kfmt(a.tok)} ·{' '}
              <span className="c-green">{G.cacheRead}</span> {kfmt(a.tok * 0.86)}{' '}
              <span className="c-violet">{G.cacheWrite}</span> {Math.round(a.tok * 0.09)}k{' '}
              <span className="c-cyan">{G.output}</span> {Math.round(a.tok * 0.05)}k
            </span>
          }
        />
      ) : null}
      {a.booked ? (
        <Row
          gut
          l={
            <span className="c-num">
              {'  '}
              <span className="c-violet">{G.booked}</span> {a.booked}
            </span>
          }
        />
      ) : null}
      {a.st === 'sleeping' ? (
        <Row
          gut
          l={
            <span className="c-num">
              {'  '}
              <span className="c-violet">{G.waits}</span> waits (1)
            </span>
          }
        />
      ) : null}
      {a.subs.length ? (
        <>
          <Row
            gut
            l={
              <span className="c-num">
                {'  '}
                <span className="c-violet">{G.subagents}</span> subagents ({a.subs.length})
              </span>
            }
            r={
              <>
                {doneSubs ? (
                  <span className="c-mute">
                    {G.done} done ({doneSubs}){'  '}
                  </span>
                ) : null}
                <b className="c-money">{money(subCost)}</b>
              </>
            }
          />
          {a.subs.map((c) => (
            <Row
              gut
              key={c.name}
              l={
                <>
                  {'    '}
                  <span className={'st-' + c.st}>
                    <span className="st">
                      {BUSY.includes(c.st)
                        ? [...SPIN[c.st as 'working']][
                            still ? 0 : (frame + c.name.length) % [...SPIN[c.st as 'working']].length
                          ]
                        : G.done}
                    </span>
                  </span>{' '}
                  <span className={BRAND[a.kind]}>{c.name}</span> <span className="c-num">· {c.task}</span>
                </>
              }
              r={<b className="c-money">{money(c.cost)}</b>}
            />
          ))}
        </>
      ) : null}
    </button>
  );
}

/* ---------- the pane: each provider's own TUI, roughly ---------- */

const STAR = ['·', '*', '✶', '*'];

function Pane({
  a,
  frame,
  still,
  onAnswer,
}: {
  a: Agent;
  frame: number;
  still: boolean;
  onAnswer: (c: number) => void;
}) {
  const busy = BUSY.includes(a.st);
  const bullet = a.kind === 'claude' ? '●' : '•';
  return (
    <div className={'pane pk-' + a.kind} aria-live="polite">
      <div className="pane-frame">
        <span>─ </span>
        <b className={BRAND[a.kind]}>{a.handle}</b>
        <span className="c-mute">
          {' '}
          · {a.lane} · {a.kind === 'claude' ? 'Claude Code' : a.kind === 'codex' ? 'Codex' : 'Pi'}{' '}
        </span>
        <span className="pane-fill" />
      </div>

      <div className="pane-scroll">
        <div>
          <div className="pane-log">
            {a.kind === 'claude' ? (
              <div className="cc-head">
                <b className="b-claude">✶</b> <b>Claude Code</b> <span className="c-mute">v2.1.201</span>
                <br />
                <span className="c-mute">
                  {a.model} with {a.effort} effort · Claude Max
                </span>
              </div>
            ) : a.kind === 'codex' ? (
              <div className="cx-head">
                <b>&gt;_ OpenAI Codex</b> <span className="c-mute">(v0.98.0)</span>
                <br />
                <span className="c-mute">model: </span>gpt-5.5 {a.effort}{' '}
                <span className="c-mute">· directory: ~/code/query-engine</span>
              </div>
            ) : (
              <div className="cx-head">
                <b className="b-pi">π</b> <b>pi</b> <span className="c-mute">· {a.model} · ~/code/query-engine</span>
              </div>
            )}

            {a.pane.map((l, i) => {
              switch (l.k) {
                case 'user':
                  return (
                    <div className="ln user" key={i}>
                      <span className="c-mute">{a.kind === 'codex' ? '›' : '>'}</span> {l.t}
                    </div>
                  );
                case 'msg':
                  return (
                    <div className="ln user msg" key={i}>
                      <span className="c-mute">{a.kind === 'codex' ? '›' : '>'}</span>{' '}
                      <span className="c-cyan">from {l.who}:</span> {l.t}
                    </div>
                  );
                case 'say':
                  return (
                    <div className="ln" key={i}>
                      <span className="c-fg">{bullet}</span> {l.t}
                    </div>
                  );
                case 'tool': {
                  const run = l.run && !still;
                  const dot = (
                    <span className={l.run ? (run && frame % 10 < 5 ? 'c-faint' : 'c-fg') : 'c-green'}>{bullet}</span>
                  );
                  if (a.kind === 'codex') {
                    const [verb, ...rest] = l.t.split(' ');
                    return (
                      <div className="ln" key={i}>
                        {dot} <b>{verb}</b> {rest.join(' ')}
                      </div>
                    );
                  }
                  const m = /^(\w+)\((.*)\)$/.exec(l.t);
                  return (
                    <div className="ln" key={i}>
                      {dot}{' '}
                      {m ? (
                        <>
                          <b>{m[1]}</b>({m[2]})
                        </>
                      ) : (
                        <b>{l.t}</b>
                      )}
                    </div>
                  );
                }
                case 'out':
                  return (
                    <div className="ln out c-mute" key={i}>
                      {'  '}└ {l.t}
                    </div>
                  );
                default:
                  return (
                    <div className="ln c-mute" key={i}>
                      {l.t}
                    </div>
                  );
              }
            })}

            {a.ask ? (
              <div className="perm">
                <div className="perm-k">{a.ask.tool}</div>
                <div className="perm-cmd"> {a.ask.cmd}</div>
                <div className="c-mute"> {a.ask.why}</div>
                <div className="perm-q">Do you want to proceed?</div>
                {[
                  'Yes',
                  "Yes, and don't ask again for " + a.ask.always,
                  'No, and tell Claude what to do differently (esc)',
                ].map((t, i) => (
                  <button
                    type="button"
                    className={'perm-opt' + (a.ask!.hover === i ? ' on' : '')}
                    key={t}
                    onClick={() => onAnswer(i + 1)}
                  >
                    {a.ask!.hover === i ? '❯' : ' '} {i + 1}. {t}
                  </button>
                ))}
              </div>
            ) : busy ? (
              a.kind === 'claude' ? (
                <div className="ln spin b-claude">
                  {still ? '✶' : STAR[Math.floor(frame / 2) % STAR.length]} {a.verb}…{' '}
                  <span className="c-mute">
                    ({a.secs}s · ↓ {kfmt(a.tok * 0.05)} tokens · esc to interrupt)
                  </span>
                </div>
              ) : (
                <div className="ln spin">
                  <span className="c-mute">•</span> <span className="shimmer">Working</span>{' '}
                  <span className="c-mute">({a.secs}s • esc to interrupt)</span>
                </div>
              )
            ) : null}
          </div>

          {a.ask ? null : (
            <div className="pane-input">
              <div className="pi-box">
                <span className="c-mute">{a.kind === 'codex' ? '›' : '❯'}</span> <span className="caret" />
              </div>
              <div className="pi-foot">
                {a.kind === 'claude' ? (
                  <>
                    <span className="c-yellow">▸▸ auto mode on</span>{' '}
                    <span className="c-mute">(shift+tab to cycle)</span>
                  </>
                ) : a.kind === 'codex' ? (
                  <span className="c-mute">
                    gpt-5.5 {a.effort} · {busy ? 'Working' : 'Ready'} · 258K window · {kfmt(a.tok)} used
                  </span>
                ) : (
                  <span className="c-mute">
                    {a.model} · {a.ctx.toFixed(1)}% of {a.win}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
