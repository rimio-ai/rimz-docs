import { blank, cells, clip, fit, rowWidth, seg, wrap, type Row, type Segment } from './cells.ts';
import type { DiffLine, Pane, PaneLine } from './pane.ts';

// Codex CLI's own look, from live captures of Codex panes in a RimZ room: `•`
// items with `└` children, a shaded composer, and the model status line.

const c = {
  text: '#c0caf5',
  dim: '#6d728d',
  ok: '#9ece6a',
  link: '#63a8f8',
  cmd: '#8ec07c',
  arg: '#fbf1c7',
  code: '#fabd2f',
  history: '#282828',
  composer: '#353640',
  model: '#f1bd45',
  sep: '#7d84a2',
  state: '#e8513f',
  diff: '#b6b83a',
  removed: '#f7768e',
  addedBg: '#213a2b',
  removedBg: '#4a221d',
} as const;

/** The bullet of a running item breathes, one shade per tick. */
const PULSE = ['#c0caf5', '#b1bae3', '#8c93b4', '#5e627b', '#383b4c', '#2a2c3a', '#383b4c', '#5e627b', '#8c93b4', '#b1bae3'];

/** Items Codex marks done with a dim bullet rather than a green one. */
const QUIET = new Set(['Explored', 'Edited', 'Added']);

/** A row shaded to the pane's full width. */
const shaded = (row: Row, width: number, bg: string): Row => [...row, seg(' '.repeat(Math.max(0, width - rowWidth(row))), { bg })];

const dim = (text: string, style: Omit<Segment, 'text'> = {}) => seg(text, { fg: c.dim, ...style });

/** `code` spans in the code colour. */
function inline(text: string, style: Omit<Segment, 'text'> = {}): Segment[] {
  return text.split('`').map((part, i) => seg(part, { fg: i % 2 ? c.code : c.text, ...style }));
}

/** A call's argument as Codex colours it: a shell command, a file's line counts, or `server.tool(args)`. */
function argument(name: string, arg: string): Segment[] {
  const counts = /^(.*) \((\+\d+) (-\d+)\)$/.exec(arg);
  if (counts) return [seg(counts[1] + ' ('), seg(counts[2], { fg: c.ok }), blank(1), seg(counts[3], { fg: c.removed }), seg(')')];
  if (name === 'Ran') {
    const [cmd, ...rest] = arg.split(' ');
    return [seg(cmd, { fg: c.cmd }), seg(rest.length ? ' ' + rest.join(' ') : '', { fg: c.arg })];
  }
  const call = /^(\w+)\.(\w+)\((.*)\)$/.exec(arg);
  if (!call) return [seg(arg, { fg: c.text })];
  return [seg(call[1], { fg: c.link }), seg('.'), seg(call[2], { fg: c.link }), seg('('), dim(call[3]), seg(')')];
}

/** A child line under `└`: an exploration names its action in blue; other results are dim. */
function child(name: string, text: string): Segment[] {
  if (name !== 'Explored') return [dim(text)];
  const [verb, ...rest] = text.split(' ');
  return [seg(verb, { fg: c.link }), seg(' ' + rest.join(' '), { fg: c.text })];
}

/** diff_render.rs::render_wrapped_diff_line: a line too wide breaks by character, its sign on the first row only. */
function diffRows(lines: DiffLine[], width: number): Row[] {
  const digits = String(Math.max(...lines.map((l) => l.line))).length;
  const span = Math.max(1, width - 4 - digits - 2);
  return lines.flatMap((l) => {
    const bg = l.sign === '+' ? c.addedBg : l.sign === '-' ? c.removedBg : undefined;
    const chunks = l.text.match(new RegExp('.{1,' + span + '}', 'gu')) ?? [''];
    return chunks.map((chunk, i) => [
      seg('    ', { bg }),
      i ? dim(' '.repeat(digits + 2), { bg }) : dim(String(l.line).padStart(digits) + ' ', { bg }),
      ...(i ? [] : [seg(l.sign, { fg: l.sign === '+' ? c.ok : c.removed, bg })]),
      seg(chunk, { fg: c.arg, bg }),
    ]);
  });
}

function lineRows(line: PaneLine, width: number, tick: number): Row[] {
  switch (line.kind) {
    case 'user': {
      const shade = { bg: c.history };
      const [first, ...rest] = wrap(line.text, width - 2);
      return [
        [],
        [seg('› ', { fg: c.dim, bold: true, ...shade }), ...inline(first, shade)],
        ...rest.map((l) => [seg('  ', shade), ...inline(l, shade)]),
        [],
      ].map((r) => shaded(r, width, c.history));
    }
    case 'assistant':
      return wrap(line.text, width - 2).map((l, i) => [i ? blank(2) : dim('• '), ...inline(l)]);
    case 'tool': {
      const bullet = line.running
        ? seg('•', { fg: PULSE[tick % PULSE.length], bold: true })
        : QUIET.has(line.name)
          ? dim('•')
          : seg('•', { fg: c.ok, bold: true });
      const verb = line.running ? line.name.replace(/ed$/, 'ing').replace(/^Ran$/, 'Running') : line.name;
      const head: Row = [bullet, blank(1), seg(verb, { bold: true })];
      const results = line.result ?? [];
      // A call too long for the head line moves under it and wraps; its result follows, indented.
      if (line.name === 'Called' && cells(verb) + 3 + cells(line.arg) > width) {
        const [call, ...more] = wrap(line.arg, width - 8);
        const open = call.indexOf('(') + 1;
        return [
          head,
          [dim('  └ '), ...argument(line.name, call.slice(0, open) + ')').slice(0, -1), dim(call.slice(open))],
          ...more.map((l) => [blank(8), dim(l)]),
          ...results.flatMap((r) => wrap(r, width - 4).map((l) => [blank(4), dim(l)])),
        ];
      }
      const kids = results.flatMap((r, i) =>
        wrap(r, width - 4).map((l, j) => [i === 0 && j === 0 ? dim('  └ ') : blank(4), ...child(line.name, l)]),
      );
      // A command too long for the head line wraps under a bar, two lines at most, then a count of the rest.
      if (line.name === 'Ran' && cells(verb) + 3 + cells(line.arg) > width) {
        const call = verb + ' ' + line.arg;
        const [first] = wrap(call, width - 2);
        const more = wrap(call.slice(first.length).trimStart(), width - 4);
        head.push(...argument(line.name, first.slice(verb.length)));
        const bars = more.length > 3 ? [...more.slice(0, 2), '… +' + (more.length - 2) + ' lines'] : more;
        return [head, ...bars.map((l): Row => [dim('  │ '), ...argument(line.name, l)]), ...kids];
      }
      if (line.arg) head.push(blank(1), ...argument(line.name, line.arg));
      return [head, ...kids, ...(line.diff ? diffRows(line.diff, width) : [])];
    }
    case 'note':
      return wrap(line.text, width - 4).map((l) => [blank(4), dim(l)]);
    case 'done':
      return [[blank(2), dim(line.text)]];
  }
}

/** The pane's rows, bottom-anchored: the transcript scrolls off the top over the pinned composer and status line. */
export function composeCodexPane(pane: Pane, width: number, height: number, { tick, active }: { tick: number; active: boolean }): Row[] {
  const banner: Row[] = pane.banner
    ? [
        [blank(2), seg('>_ ', { fg: c.link }), seg('OpenAI Codex', { bold: true }), dim(' (' + pane.banner.version + ')')],
        [blank(5), dim(pane.banner.cwd)],
        [],
      ]
    : [];
  const body = [...banner, ...pane.lines.flatMap((l, i) => [...(i > 0 ? [[]] : []), ...lineRows(l, width, tick)])];
  if (pane.working) {
    body.push(
      [],
      [
        seg('•', { fg: PULSE[tick % PULSE.length], bold: true }),
        blank(1),
        seg(pane.working.verb, { fg: c.dim }),
        dim(' (' + pane.working.detail + ' • '),
        seg('esc', { fg: c.text, bold: true }),
        dim(' to interrupt)'),
      ],
    );
  }
  const shade = { bg: c.composer };
  // A focused composer's cursor sits on the placeholder's first letter.
  const placeholder = 'Ask Codex to do anything';
  const prompt: Row = [
    seg('› ', { fg: c.text, bold: true, ...shade }),
    active ? seg(placeholder[0], { fg: c.composer, bg: c.text }) : dim(placeholder[0], shade),
    dim(placeholder.slice(1), shade),
  ];
  const shortcuts = [seg('?', { fg: c.text, bold: true }), seg(' for shortcuts', { fg: c.sep })];
  // A session with no turn yet shows only the shortcuts hint under its composer.
  const status: Row[] =
    pane.lines.length || pane.working
      ? [
          [
            blank(2),
            seg(pane.model ?? '', { fg: c.model }),
            seg(' · ', { fg: c.sep }),
            seg(pane.working ? 'Working' : 'Ready', { fg: c.state }),
            ...(pane.diff ? [seg(' · ', { fg: c.sep }), seg(pane.diff, { fg: c.diff })] : []),
          ],
          [blank(2), seg('←', { fg: c.text, bold: true }), seg(' for agents · ', { fg: c.sep }), ...shortcuts],
        ]
      : [[blank(2), ...shortcuts]];
  const foot: Row[] = [[], shaded([], width, c.composer), shaded(prompt, width, c.composer), shaded([], width, c.composer), ...status];
  const room = height - foot.length;
  const shown = body.slice(Math.max(0, body.length - room));
  const top: Row[] = Array.from({ length: Math.max(0, room - shown.length) }, () => []);
  return [...top, ...shown, ...foot].map((r) => fit(r, width));
}
