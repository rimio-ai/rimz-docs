import type { Kind } from './palette.ts';
import type { WindowPane } from './pane.ts';

// The state a scene animates. Everything the room draws derives from it, so a
// scene sets facts (tokens, ages, roles), never colours or glyphs.

/** The card head: RimZ's lead role (labels/glyphs.rs::agent_role). */
export type Role = 'working' | 'thinking' | 'delegating' | 'compacting' | 'asking' | 'paused' | 'sleeping' | 'idle' | 'done';

export type Context =
  /** A real reading of the latest call; cache reads are the rest of `tokens`. */
  | { kind: 'measured'; tokens: number; write: number; fresh: number; output: number }
  /** Compacted and not yet measured; `estimate` is the provider's post-compaction total. */
  | { kind: 'compacted'; estimate?: number };

/** The prompt cache of a resting agent: quiet time since its last request. */
export type Cache = { ageSec: number; ttlSec: number; held?: boolean; rewarmUsd?: number };

/** A subagent, launched peer or awaited agent under a card. */
export type Entry = {
  name: string;
  kind: Kind;
  task: string;
  role: Role;
  usd?: number;
  /** Subagents only: tokens in context, model and effort, for the second line. */
  tokens?: number;
  model?: string;
  effort?: string;
  runtimeSec?: number;
};

/**
 * A pending wait that wakes its agent (agents/state.rs::PendingWaitTrigger): a
 * timer `leftSec` from due, a signal by its key, or a workflow run's report by
 * the run's name. `ageSec` is the time since it was armed.
 */
export type Trigger = { kind: 'timer'; leftSec: number; ageSec: number } | { kind: 'signal' | 'workflow'; subject: string; ageSec: number };

/** A one-off loop launch the agent booked (store/snapshot/row.rs::SidebarBooking): waiting on its time, then live. */
export type Booking = {
  profile: string;
  task: string;
  /** When it fires, as `YYYY-MM-DD HH:MM`. */
  at: string;
  /** The launched agent once it fires. */
  live?: { role: Role; runtimeSec: number };
};

export type Card = {
  id: string;
  handle: string;
  kind: Kind;
  model: string;
  effort: string;
  /** Compaction point and window, in tokens. */
  point: number;
  capacity: number;
  usd: number;
  role: Role;
  description: string;
  /** The description is a wait label. */
  waiting?: boolean;
  /** While paused: the provider's error, which stands in for the description. */
  error?: string;
  context: Context;
  /** Session cache-hit percent. */
  hit: number;
  /** Messages queued for it and due now (store/message.rs::MessageRecord::is_open_and_due). */
  due?: number;
  /** Absent while the agent's own turn runs. */
  cache?: Cache;
  /** Compacted since its last real prompt: no age pin and no cache line. */
  compacted?: boolean;
  /** Compactions this session, counted on the stats row once a reading follows. */
  compactions?: number;
  subagents?: Entry[];
  launched?: Entry[];
  /** Agents it waits on. */
  waits?: Entry[];
  /** Timers, signals and workflow reports it waits on, in the order the card lists them. */
  triggers?: Trigger[];
  bookings?: Booking[];
};

/** A team's stage track on its lane (store/snapshot/view/model.rs::SidebarPipeline). */
export type Pipeline = {
  team: string;
  stages: string[];
  /** Index of the current stage. */
  stage: number;
  /** The card whose status tones the current stage. */
  owner: string;
  stageSec: number;
  totalSec: number;
};

/** A workflow run in a checkout (sections/worktree/workflow.rs::workflow_line): its open step and the two clocks. */
export type Strip = {
  name: string;
  /** The open step: an agent step's profile, a team's name, a shell step's command. */
  summary: string;
  /** The step's state word, which the step owner's card says instead when it is in the group. */
  word: string;
  owner?: string;
  stepSec: number;
  runSec: number;
};

export type Group = {
  lane: string;
  ahead: number;
  added: number;
  removed: number;
  /** An open PR in the merge queue with CI passing. */
  pr?: number;
  strips?: Strip[];
  pipeline?: Pipeline;
  cards: Card[];
};

export type Tokens = { total: number; input: number; output: number; cacheRead: number };

export type Budget = {
  label: string;
  remaining: number;
  windowSec: number;
  /** Absent before the window's clock starts: it reads full, with no countdown (store/snapshot/view/budget.rs::window_reading). */
  resetSec?: number;
  /** A scoped limit inside this window, drawn as a tick at its own percent left. */
  tick?: { label: string; remaining: number };
};

/** One provider's current login: its rail tab and, once drawn, its dashboard block. */
export type Provider = {
  kind: Kind;
  /** The tab label: product, then the account label for a named account. */
  label: string;
  block?: Block;
};

export type Block = {
  plan: string;
  version: string;
  /** Reset credits RimZ redeems on its own, and the nearest expiry. */
  credits?: { count: number; expirySec: number };
  sessions: number;
  tokens: Tokens;
  usd: number;
  budgets: Budget[];
  /** An API key's monthly dollar cap: the `api` row drains toward $0 (provider.rs::extra_credits_bar_row). */
  api?: { capUsd: number; spentUsd: number };
};

export type Totals = Tokens & { sessions: number; usd: number };

/** A tmux window: its panes, keyed by card id (or `parent.child` for a subagent), laid out by a team layout string. */
export type Window = {
  layout: string;
  panes: Record<string, WindowPane>;
  /** Stack members open when no selected pane is in their stack. */
  open?: string[];
};

export type World = {
  workspace: string;
  path: string;
  sessions: number;
  tokens: Tokens;
  /** Today's spend outside the cards on screen. */
  spendBase: number;
  groups: Group[];
  /** In snapshot order; the selected agent's provider leads the rail. */
  providers: Provider[];
  week: Totals;
  month: Totals;
  selection: string;
  /** When the scene last moved the selection: a visitor's later pick outranks it. */
  selectionAt: number;
  /** A rail tab the scene clicks, and when: it holds like a visitor's tab pick. */
  provider?: { kind: Kind; at: number };
  windows: Window[];
};
