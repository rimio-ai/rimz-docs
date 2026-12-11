import type { InstallMethod, Scene } from './interactive';

/**
 * Hero gallery. Every one of these is a window capture that ships with its own
 * rounded corners and drop shadow in the alpha channel, so they float on the
 * canvas rather than sitting in a frame. `shot` names a file inside the
 * versioned docs-asset directory, which the zoom view opens; the column shows
 * WebP copies in public/landing, made with
 * `ffmpeg -i <shot> -vf scale=<width>:-1:flags=lanczos -c:v libwebp -quality 82 -pix_fmt yuva420p`
 * at the widths Gallery lists.
 */
export const gallery: Array<{
  shot: string;
  alt: string;
  /** The slide's tab. */
  label: string;
  caption: string;
  width: number;
  height: number;
}> = [
  {
    shot: 'rimz-full.png',
    alt: 'A RimZ room in a Zellij session: a sidebar at left triages a fleet of coding agents, each a live card showing model, working state, token mix, and live dollar cost, while agents work in their own panes.',
    label: 'The room',
    caption: 'The sidebar triages the fleet on the left; agents work in their own panes.',
    width: 5344,
    height: 3044,
  },
  {
    shot: 'rimz-gallery.png',
    alt: 'The RimZ sidebar in detail: agent cards with model and effort, context health bars, token mix, live cost, and a provider dashboard tracking plan and budget windows.',
    label: 'The sidebar',
    caption: 'Working state, model and effort, context health, live cost, and the subagent tree.',
    width: 5344,
    height: 3044,
  },
];

/** Numbered capability rows; `scene` is the id of the showcase scene that shows one, where a scene does. */
export const capabilities: Array<{
  n: string;
  title: string;
  body: string;
  href: string;
  scene?: string;
}> = [
  {
    n: '01',
    title: 'Your attention goes where it is needed.',
    body: 'Every agent gets a live card: state, task, model and effort, context health, and what it has spent. The cockpit line counts the fleet, the column comes pre-sorted, and one click opens the pane that is waiting.',
    href: '/docs/agents/sidebar/',
    scene: 'living-cards',
  },
  {
    n: '02',
    title: 'Teams that mix models.',
    body: 'A planner on one model, a coder on another, and a reviewer that never saw the plan. A staged team keeps its board in the worktree and hands each stage to the next role, so a crash or a compaction does not lose the run.',
    href: '/docs/harness/teams/',
    scene: 'teams',
  },
  {
    n: '03',
    title: 'Messages that land.',
    body: 'Every agent answers to a handle. A message is a durable record: it waits for the end of the turn, cuts into the live turn, or arrives on a schedule. Agents talk to each other with the same command.',
    href: '/docs/harness/messaging/',
    scene: 'mixed-crew',
  },
  {
    n: '04',
    title: 'It keeps running while you sleep.',
    body: 'Loops fire on a clock, on a signal, or when a check passes. An agent paused by a rate limit picks up again when the window resets, and dollar budgets cap a turn, an agent, the room, or an account.',
    href: '/docs/harness/loops/',
    scene: 'workflows',
  },
  {
    n: '05',
    title: 'Pick it up from anywhere.',
    body: 'Close the laptop and reconnect over SSH or in a browser tab; every agent is where you left it. When one asks a question, it reaches the official Claude and ChatGPT mobile apps, and your answer goes back into the session.',
    href: '/docs/agents/remote/',
  },
];

/** What RimZ leaves alone: the checklist beside the install block. */
export const leavesAlone: string[] = [
  'The stock agent CLIs, with your flags and your config',
  'Your Zellij or tmux, with your keybinds',
  'Plain files on disk: no daemon, no database',
  'The official web, desktop, and mobile apps',
  'One binary, MIT licensed',
];

/** Tabbed terminal scenes for the everyday-moves section. */
export const scenes: Scene[] = [
  {
    id: 'start',
    label: 'start agents',
    title: '~/code/query-engine',
    lede: (
      <>
        Every supported agent joins the room the same way: type its own command into any pane. When
        you want more than the default, <span className="em">rimz agents</span> adds permission
        modes, reusable profiles, layouts, and isolated worktrees: <code>,</code> splits,{' '}
        <code>+</code> tiles, <code>/</code> stacks.
      </>
    ),
    lines: [
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' agents claude' },
        ],
        comment: '# stock agent, own pane',
      },
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' agents codex-yolo' },
        ],
        comment: '# modes: -auto, -ask, -plan, -yolo',
      },
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' agents claude,codex ' },
          { text: '-w feat-a', kind: 'flag' },
        ],
        comment: '# two agents, side by side',
      },
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: " agents 'vim,codex+term' " },
          { text: '-w feat-c', kind: 'flag' },
        ],
        comment: '# editor | agent tiled over a shell',
      },
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' agents forge ' },
          { text: '-w feat-complex', kind: 'flag' },
        ],
        comment: '# a team: planner, coder, reviewer',
      },
    ],
    raw: [
      'rimz agents claude              # stock agent, own pane',
      'rimz agents codex-yolo          # permission modes: -auto, -ask, -plan, -yolo',
      'rimz agents claude,codex -w feat-a          # two agents, side by side',
      "rimz agents 'vim,codex+term' -w feat-c      # editor | agent tiled over a shell",
      'rimz agents forge -w feat-complex           # a team: planner, coder, reviewer',
    ].join('\n'),
  },
  {
    id: 'steer',
    label: 'steer the fleet',
    title: '~/code/query-engine',
    lede: (
      <>
        Every agent answers to a <span className="em">handle</span>, named by kind, profile, or team
        role. Every message becomes a durable record, so it lands: now if the agent is free, else at
        the turn&rsquo;s end; <code>--steer</code> to type into the running turn, <code>--interrupt</code> to
        stop the turn first, <code>--schedule</code> to deliver later.
      </>
    ),
    lines: [
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' message @claude ' },
          { text: '"add coverage for the expiry edge cases"', kind: 'str' },
        ],
      },
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' message ' },
          { text: '--steer', kind: 'flag' },
          { text: ' @codex ' },
          { text: '"stop: the parser test comes first"', kind: 'str' },
        ],
      },
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' message ' },
          { text: '--schedule 30m', kind: 'flag' },
          { text: ' @coder ' },
          { text: '"did the migration land? one line"', kind: 'str' },
        ],
      },
      {
        tokens: [
          { text: 'git diff main | ' },
          { text: 'rimz', kind: 'cmd' },
          { text: ' message @reviewer ' },
          { text: '--stdin', kind: 'flag' },
          { text: ' ' },
          { text: '"review this"', kind: 'str' },
        ],
      },
    ],
    raw: [
      'rimz message @claude "add coverage for the expiry edge cases"',
      'rimz message --steer @codex "stop: the parser test comes first"',
      'rimz message --schedule 30m @coder "did the migration land? one line"',
      'git diff main | rimz message @reviewer --stdin "review this"',
    ].join('\n'),
  },
  {
    id: 'automate',
    label: 'automate the routine',
    title: '~/code/query-engine',
    lede: (
      <>
        A supervised <span className="em">headless turn</span> gives a script or CI job one exit code
        to branch on, and swapping the provider behind a pipeline is a one-word change. Schedules
        fire the same turns on a clock, guarded by a check that decides whether the agent wakes at
        all.
      </>
    ),
    lines: [
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' agents codex ' },
          { text: '"Prepare the release checklist."', kind: 'str' },
          { text: ' ' },
          { text: '-p --output-format json', kind: 'flag' },
        ],
      },
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' agents claude ' },
          { text: '"Run the migration audit."', kind: 'str' },
          { text: ' ' },
          { text: '-p --bg', kind: 'flag' },
        ],
      },
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' agents wait swift-otter ' },
          { text: '--stream', kind: 'flag' },
        ],
      },
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' loop add watchdog ' },
          { text: '--check', kind: 'flag' },
          { text: ' ' },
          { text: '"cargo test"', kind: 'str' },
          { text: ' ' },
          { text: '--on fail', kind: 'flag' },
          { text: '\n    ' },
          { text: '--agent codex --prompt', kind: 'flag' },
          { text: ' ' },
          { text: '"fix the failing test"', kind: 'str' },
          { text: ' ' },
          { text: '--every 15m', kind: 'flag' },
        ],
      },
    ],
    raw: [
      'rimz agents codex "Prepare the release checklist." -p --output-format json',
      'rimz agents claude "Run the migration audit." -p --bg',
      'rimz agents wait swift-otter --stream',
      'rimz loop add watchdog --check "cargo test" --on fail \\',
      '    --agent codex --prompt "fix the failing test" --every 15m',
    ].join('\n'),
  },
  {
    id: 'away',
    label: 'step away',
    title: '~/code/query-engine',
    lede: (
      <>
        A room is plain Zellij or tmux under SSH. Close the laptop mid-run, reattach from another
        machine, and every agent is where you left it. When one stops to ask, two toggles route the
        question to the <span className="em">providers&rsquo; own mobile apps</span> and your answer
        back into the same session.
      </>
    ),
    lines: [
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' remote add dev dev-box:~/code/query-engine' },
        ],
      },
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' remote connect dev' },
        ],
        comment: '# every agent where you left it',
      },
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' remote connect dev ' },
          { text: '--web', kind: 'flag' },
        ],
        comment: '# the same room in your browser',
      },
      {
        tokens: [
          { text: 'rimz', kind: 'cmd' },
          { text: ' config set remote_control.claude true' },
        ],
        comment: '# answer asks from your phone',
      },
    ],
    raw: [
      'rimz remote add dev dev-box:~/code/query-engine',
      'rimz remote connect dev          # the room rebuilds, every agent where you left it',
      'rimz remote connect dev --web    # the same room in your browser at 127.0.0.1',
      'rimz config set remote_control.claude true    # answer asks from your phone',
    ].join('\n'),
  },
];

export const installMethods: InstallMethod[] = [
  {
    id: 'curl',
    label: 'curl',
    command:
      'curl -fsSL https://raw.githubusercontent.com/rimio-ai/rimz/main/scripts/install.sh | sh',
    emphasis: 'rimio-ai/rimz',
  },
  {
    id: 'homebrew',
    label: 'homebrew',
    command: 'brew install rimio-ai/rimz/rimz',
    emphasis: 'rimio-ai/rimz/rimz',
  },
  { id: 'cargo', label: 'cargo', command: 'cargo install --locked rimz', emphasis: 'rimz' },
];
