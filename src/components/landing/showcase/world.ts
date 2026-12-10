import type { ClaudePane } from './claude-pane.ts';
import type { Kind } from './palette.ts';

// The state a scene animates. Everything the room draws derives from it, so a
// scene sets facts (tokens, ages, roles), never colours or glyphs.

/** The card head: RimZ's lead role (labels/glyphs.rs::agent_role). */
export type Role = 'working' | 'thinking' | 'delegating' | 'compacting' | 'idle' | 'done';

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
  /** Subagents only: tokens in context and model, for the second line. */
  tokens?: number;
  model?: string;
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
  /** Absent while the agent's own turn runs. */
  cache?: Cache;
  /** Compacted since its last real prompt: no age pin and no cache line. */
  compacted?: boolean;
  subagents?: Entry[];
  launched?: Entry[];
  waits?: Entry[];
};

export type Group = { lane: string; ahead: number; added: number; removed: number; cards: Card[] };

export type Tokens = { total: number; input: number; output: number; cacheRead: number };

export type Budget = {
  label: string;
  remaining: number;
  windowSec: number;
  resetSec: number;
  /** A scoped limit inside this window, drawn as a tick at its own percent left. */
  tick?: { label: string; remaining: number };
};

export type Provider = {
  tabs: { label: string; kind: Kind }[];
  plan: string;
  version: string;
  /** Reset credits RimZ redeems on its own, and the nearest expiry. */
  credits: { count: number; expirySec: number };
  sessions: number;
  tokens: Tokens;
  usd: number;
  budgets: Budget[];
};

export type Totals = Tokens & { sessions: number; usd: number };

export type Pane = { title: string; kind: Kind; claude: ClaudePane };

export type World = {
  workspace: string;
  path: string;
  sessions: number;
  tokens: Tokens;
  /** Today's spend outside the cards on screen. */
  spendBase: number;
  groups: Group[];
  provider: Provider;
  week: Totals;
  month: Totals;
  selection: string;
  /** When the scene last moved the selection: a visitor's later pick outranks it. */
  selectionAt: number;
  /** Each card's tab: the panes the work area shows while it is selected, left to right. */
  tabs: Record<string, Pane[]>;
};
