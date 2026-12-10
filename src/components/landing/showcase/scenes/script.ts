import type { Pane, PaneLine } from '../pane.ts';
import type { ShellPane } from '../shell-pane.ts';
import type { Context, World } from '../world.ts';

// The verbs scenes script their worlds with.

export const measured = (tokens: number, write: number, fresh: number, output: number): Context => ({ kind: 'measured', tokens, write, fresh, output });

/** address.rs::header: the envelope RimZ types ahead of a message from an agent. */
export const envelope = (from: string, body: string, reply = false): PaneLine => ({
  kind: 'user',
  text: 'Type: AGENT_MESSAGE\nFrom: ' + from + (reply ? ', wants a reply' : '') + '\nContent:\n' + body,
});

/** address.rs::header: the envelope of RimZ's own notices (STAGE, WAIT, WORKFLOW_REPORT). */
export const notice = (type: string, body: string): PaneLine => ({ kind: 'user', text: 'Type: ' + type + '\nFrom: @rimz\nContent:\n' + body });

export const card = (w: World, id: string) => w.groups.flatMap((g) => g.cards).find((c) => c.id === id)!;

const windowPane = (w: World, id: string) => w.windows.find((x) => id in x.panes)!.panes[id];

export const pane = (w: World, id: string) => windowPane(w, id) as Pane;

export const shell = (w: World, id: string) => windowPane(w, id) as ShellPane;

export const select = (w: World, id: string, at: number) => {
  w.selection = id;
  w.selectionAt = at;
};

/** A value moving from a to b over [from, to] ms. */
export const tween = (from: number, to: number, a: number, b: number, set: (w: World, v: number) => void) => ({ from, to, a, b, set });

/** A finished tool call and its result lines. */
export const tool = (name: string, arg: string, ...result: string[]): Extract<PaneLine, { kind: 'tool' }> => ({ kind: 'tool', name, arg, result });

/** The last tool line in a pane, to finish a running call. */
export const last = (p: Pane) => p.lines[p.lines.length - 1] as Extract<PaneLine, { kind: 'tool' }>;
