import { composeAgyPane } from './agy-pane.ts';
import { composeClaudePane } from './claude-pane.ts';
import { blank, type Row } from './cells.ts';
import { composeCodexPane } from './codex-pane.ts';
import { composePiPane } from './pi-pane.ts';
import { composeShellPane, type ShellPane } from './shell-pane.ts';
import { composeStatsPane, type StatsPane } from './stats-pane.ts';
import type { Kind } from './palette.ts';

// A work-area pane: the agent CLI's transcript as semantic lines, which each
// CLI's composer draws in that CLI's own look.

export type PaneLine =
  /** A prompt typed into the pane: by the user, or by RimZ (a message envelope, /compact). */
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string }
  | { kind: 'tool'; name: string; arg: string; result?: string[]; running?: boolean; diff?: DiffLine[] }
  /** A grey note: a collapsed tool summary, a compaction notice, or shown reasoning (Antigravity's `○ Thought for …`, Pi's thinking). */
  | { kind: 'note'; text: string }
  /** The turn's closing line, such as `Brewed for 4s`. */
  | { kind: 'done'; text: string };

/** A line of an edit's diff, numbered in the new file. */
export type DiffLine = { line: number; sign: '+' | '-' | ' '; text: string };

export type Pane = {
  /** The border title: `name (@handle)`, with ` › …` for a subagent. */
  title: string;
  kind: Kind;
  /** A team seat's pane: the team name leads its border title. */
  team?: string;
  lines: PaneLine[];
  /** The spinner line while a turn runs: verb and the parenthesised detail. */
  working?: { verb: string; detail: string };
  /** The status line's model and effort (Codex, Antigravity, Pi). */
  model?: string;
  /** Codex's session diff in its status line. */
  diff?: string;
  /** Antigravity's session name, in its footer. */
  session?: string;
  /** Pi's footer stats: tokens, cost and context, as `↑12k ↓3.4k $0.123 12.3%/400k (auto)`. */
  stats?: string;
  /** The session banner (Codex, Pi, Antigravity), shown until the transcript scrolls it away; Pi's footer keeps the directory. */
  banner?: {
    version: string;
    cwd: string;
    /** Antigravity's login and plan. */
    account?: string;
  };
};

/** Any pane a window holds: an agent's, the user's shell, or the dashboard tab's `rimz stats`. */
export type WindowPane = Pane | ShellPane | StatsPane;

const COMPOSERS: Record<Kind, typeof composeClaudePane> = {
  claude: composeClaudePane,
  codex: composeCodexPane,
  antigravity: composeAgyPane,
  pi: composePiPane,
};

/**
 * A stack member tmux shrank to one row keeps the row its cursor was on
 * (screen.c::screen_resize_y): the CLI's prompt line, the last that opens on
 * a prompt glyph.
 */
export function composeCursorRow(pane: WindowPane, width: number, tick: number): Row {
  const rows = composePane(pane, width, 12, { tick, active: false });
  return rows.findLast((row) => /^\s*[❯›] /.test(row.map((s) => s.text).join(''))) ?? [blank(width)];
}

export function composePane(pane: WindowPane, width: number, height: number, opts: { tick: number; active: boolean }): Row[] {
  if (pane.kind === 'shell') return composeShellPane(pane, width, height);
  if (pane.kind === 'stats') return composeStatsPane(pane, width, height);
  return COMPOSERS[pane.kind](pane, width, height, opts);
}
