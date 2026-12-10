import { blank, cells, fit, seg, type Row, type Segment } from './cells.ts';

// Claude Code's own look, from live captures of Claude Code 2.1 panes in a
// RimZ room: grey chrome, a green dot on finished tool calls, a clay spinner
// while it works, and the prompt box with the mode line pinned to the bottom.

const c = {
  text: '#c0caf5',
  white: '#ffffff',
  grey: '#999999',
  rule: '#888888',
  ok: '#4eba65',
  prompt: '#373737',
  code: '#b1b9f9',
  spin: '#d77757',
  verb: '#e99a7a',
  mode: '#ffc107',
} as const;

export type PaneLine =
  /** A prompt typed into the pane: by the user, or by RimZ (a message envelope, /compact). */
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string }
  | { kind: 'tool'; name: string; arg: string; result?: string[]; running?: boolean }
  /** A grey indented note: a collapsed tool summary or a compaction notice. */
  | { kind: 'note'; text: string }
  /** `✻ Brewed for 4s`: the turn's closing line. */
  | { kind: 'done'; text: string };

export type ClaudePane = {
  lines: PaneLine[];
  /** The spinner line while a turn runs: verb and the parenthesised detail. */
  working?: { verb: string; detail: string };
};

const SPINNER = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢'];

/** Greedy word wrap to `width` cells; a word longer than the line is cut. */
export function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (cells(next) <= width) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      line = word;
      while (cells(line) > width) {
        out.push([...line].slice(0, width).join(''));
        line = [...line].slice(width).join('');
      }
    }
    out.push(line);
  }
  return out;
}

/** ``inline code`` spans in the code colour; the rest in `fg`. */
function inline(text: string, fg: string): Segment[] {
  return text.split('`').map((part, i) => seg(part, { fg: i % 2 ? c.code : fg }));
}

function block(lines: string[], lead: Segment[], indent: number, fg: string): Row[] {
  return lines.map((l, i) => (i === 0 ? [...lead, ...inline(l, fg)] : [blank(indent), ...inline(l, fg)]));
}

function lineRows(line: PaneLine, width: number, tick: number): Row[] {
  switch (line.kind) {
    case 'user': {
      const [first, ...rest] = wrap(line.text, width - 2);
      return [
        [seg('❯ ', { fg: c.grey, bg: c.prompt }), seg(first, { fg: c.white, bg: c.prompt })],
        ...rest.map((l) => [blank(2), seg(l, { fg: c.white })]),
      ];
    }
    case 'assistant':
      return block(wrap(line.text, width - 2), [seg('●', { fg: c.white }), blank(1)], 2, c.text);
    case 'tool': {
      const dot = line.running ? (tick % 10 < 5 ? c.grey : c.white) : c.ok;
      const [first, ...rest] = wrap(line.name + '(' + line.arg + ')', width - 2);
      const head: Row[] = [
        [seg('●', { fg: dot }), blank(1), seg(line.name, { fg: c.text, bold: true }), seg(first.slice(line.name.length), { fg: c.text })],
        ...rest.map((l) => [blank(2), seg(l, { fg: c.text })]),
      ];
      const result = (line.result ?? []).flatMap((r, i) =>
        block(wrap(r, width - 5), i === 0 ? [seg('  ⎿  ', { fg: c.grey })] : [blank(5)], 5, c.grey),
      );
      return [...head, ...result];
    }
    case 'note':
      return block(wrap(line.text, width - 2), [blank(2)], 2, c.grey);
    case 'done':
      return [[seg('✻', { fg: c.grey }), blank(1), seg(line.text, { fg: c.grey })]];
  }
}

/**
 * The pane's rows, bottom-anchored like a terminal: the transcript scrolls off
 * the top while the spinner, prompt box and mode line stay pinned.
 */
export function composeClaudePane(
  pane: ClaudePane,
  width: number,
  height: number,
  { tick, active }: { tick: number; active: boolean },
): Row[] {
  const body = pane.lines.flatMap((l, i) => [...(i > 0 ? [[]] : []), ...lineRows(l, width, tick)]);
  if (pane.working) {
    const glyph = SPINNER[tick % SPINNER.length];
    body.push(
      [],
      [
        seg(glyph, { fg: c.spin }),
        blank(1),
        seg(pane.working.verb + '…', { fg: c.verb }),
        seg(' (' + pane.working.detail + ')', { fg: c.grey }),
      ],
    );
  }
  const rule = [seg('─'.repeat(width), { fg: c.rule })];
  const foot: Row[] = [
    [],
    rule,
    [seg('❯ ', { fg: c.grey }), active ? seg(' ', { bg: c.text }) : blank(1)],
    rule,
    [],
    [
      blank(2),
      seg('⏵⏵ auto mode on', { fg: c.mode }),
      seg(pane.working ? ' · esc to interrupt' : ' (shift+tab to cycle)', { fg: c.grey }),
    ],
  ];
  const room = height - foot.length;
  const shown = body.slice(Math.max(0, body.length - room));
  const top: Row[] = Array.from({ length: Math.max(0, room - shown.length) }, () => []);
  return [...top, ...shown, ...foot].map((r) => fit(r, width));
}
