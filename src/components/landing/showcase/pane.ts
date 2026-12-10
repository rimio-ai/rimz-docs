import { composeClaudePane } from './claude-pane.ts';
import type { Row } from './cells.ts';
import { composeCodexPane } from './codex-pane.ts';
import type { Kind } from './palette.ts';

// A work-area pane: the agent CLI's transcript as semantic lines, which each
// CLI's composer draws in that CLI's own look.

export type PaneLine =
  /** A prompt typed into the pane: by the user, or by RimZ (a message envelope, /compact). */
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string }
  | { kind: 'tool'; name: string; arg: string; result?: string[]; running?: boolean; diff?: DiffLine[] }
  /** A grey indented note: a collapsed tool summary or a compaction notice. */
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
  /** Codex's status line: model and effort, and the session's diff. */
  model?: string;
  diff?: string;
  /** Codex's session banner, shown until the transcript scrolls it away. */
  banner?: { version: string; cwd: string };
};

export function composePane(pane: Pane, width: number, height: number, opts: { tick: number; active: boolean }): Row[] {
  return pane.kind === 'codex' ? composeCodexPane(pane, width, height, opts) : composeClaudePane(pane, width, height, opts);
}
