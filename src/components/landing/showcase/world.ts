import type { Kind } from './palette.ts';
import type { Pane } from './pane.ts';

// The state a scene animates. Everything the room draws derives from it, so a
// scene sets facts (tokens, ages, roles), never colours or glyphs.

/** The card head: RimZ's lead role (labels/glyphs.rs::agent_role). */
export type Role = 'working' | 'thinking' | 'delegating' | 'compacting' | 'asking' | 'idle' | 'done';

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
  context: Context;
  /** Session cache-hit percent. */
  hit: number;
  /** Messages queued for it and due now (store/message.rs::MessageRecord::is_open_and_due). */
  due?: number;
  /** Absent while the agent's own turn runs. */
  cache?: Cache;
  /** Compacted since its last real prompt: no age pin and no cache line. */
  compacted?: boolean;
  subagents?: Entry[];
  launched?: Entry[];
  waits?: Entry[];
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

export type Group = { lane: string; ahead: number; added: number; removed: number; pipeline?: Pipeline; cards: Card[] };

export type Tokens = { total: number; input: number; output: number; cacheRead: number };

export type Budget = {
  label: string;
  remaining: number;
  windowSec: number;
  resetSec: number;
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
  panes: Record<string, Pane>;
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
  windows: Window[];
};
