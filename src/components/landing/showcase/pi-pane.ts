import { blank, cells, clip, fit, pin, rowWidth, seg, wrap, type Row, type Segment } from './cells.ts';
import type { Pane, PaneLine } from './pane.ts';

// Pi's own look, from its render code (pi-coding-agent 1.9: components/*.js
// and the built-in dark theme): no prompt glyphs, user prompts and tool calls
// drawn as full-width bands, and an editor between two rules whose colour is
// the thinking level.

const c = {
  fg: '#c0caf5',
  text: '#dee0e1',
  muted: '#9da5a9',
  dim: '#7e888e',
  accent: '#a798d7',
  thinking: '#96a0a4',
  warning: '#cd9a22',
  error: '#ea7f81',
  userBg: '#213b49',
  pendingBg: '#34383a',
  successBg: '#254131',
} as const;

/** theme.getThinkingBorderColor: the editor's rules, by thinking level. */
const LEVEL: Record<string, string> = {
  off: '#6c767b',
  minimal: '#68808d',
  low: '#5489a4',
  medium: '#6185cc',
  high: '#9776e5',
  xhigh: '#de54c1',
  max: '#fe5462',
};

const SPINNER = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';

/** components/pi-logo.js::piLogoLines: four cells of half blocks over two rows. */
const LOGO: Row[] = [
  [seg('▀', { fg: '#e48a7a', bg: '#4f8eb3' }), seg('▀█', { fg: '#e48a7a' }), blank(1)],
  [seg('█▀', { fg: '#4f8eb3' }), blank(1), seg('█', { fg: '#eab65d' })],
];

/** Rows on a full-width band, indented one cell, with an empty band row above and below. */
function band(rows: Row[], width: number, bg: string): Row[] {
  const fill = (row: Row): Row => {
    const body = clip([blank(1), ...row], width).map((s) => ({ ...s, bg }));
    return [...body, seg(' '.repeat(width - rowWidth(body)), { bg })];
  };
  return [[], ...rows, []].map(fill);
}

/** `code` spans in the accent colour, without the backticks. */
function inline(text: string, fg: string, style: Omit<Segment, 'text'> = {}): Segment[] {
  return text.split('`').map((part, i) => seg(part, { fg: i % 2 ? c.accent : fg, ...style }));
}

/**
 * A call's title as its renderer writes it: bash as `$ command`, read with
 * its path, and any other tool (MCP: `server/tool`) by name with its
 * arguments, cut at 100 characters.
 */
function title(line: Extract<PaneLine, { kind: 'tool' }>): Segment[] {
  if (line.name === 'bash') return [seg('$ ' + line.arg, { fg: c.text, bold: true })];
  if (line.name === 'read') return [seg('read', { fg: c.text, bold: true }), seg(' ' + line.arg, { fg: c.accent })];
  const args = line.arg.length > 100 ? line.arg.slice(0, 97) + '...' : line.arg;
  return [seg(line.name, { fg: c.text, bold: true }), seg(' ' + args, { fg: c.muted })];
}

function lineRows(line: PaneLine, width: number): Row[] {
  switch (line.kind) {
    case 'user':
      return band(wrap(line.text, width - 2).map((l) => inline(l, c.text)), width, c.userBg);
    case 'assistant':
      return wrap(line.text, width - 2).map((l) => [blank(1), ...inline(l, c.fg)]);
    case 'tool': {
      const [first, ...rest] = wrap(title(line).map((s) => s.text).join(''), width - 2);
      const rows: Row[] = [clip(title(line), cells(first)), ...rest.map((l) => [seg(l, { fg: c.muted })])];
      // bash keeps the last five lines of its output, an MCP tool the first five.
      const out = (line.result ?? []).flatMap((r) => wrap(r, width - 2));
      const shown = line.name === 'bash' ? out.slice(-5) : out.slice(0, 5);
      if (shown.length) rows.push([], ...shown.map((l) => [seg(l, { fg: c.muted })]));
      return band(rows, width, line.running ? c.pendingBg : c.successBg);
    }
    case 'note':
      return wrap(line.text, width - 2).map((l) => [blank(1), seg(l, { fg: c.thinking, italic: true })]);
    case 'done':
      return [];
  }
}

/** interactive-mode.js::BuiltInHeader, collapsed: logo and version, the key hints, then two dim lines. */
function banner(version: string, width: number): Row[] {
  const rows: Row[] = [[blank(1), ...LOGO[0], seg(' ' + version, { fg: c.dim })], [blank(1), ...LOGO[1], blank(1)]];
  HINTS.forEach(([key, what], i) => {
    const hint = [...(i ? [seg(' · ', { fg: c.muted })] : []), seg(key, { fg: c.dim }), seg(' ' + what, { fg: c.muted })];
    const row = rows[rows.length - 1];
    if (rowWidth(row) + rowWidth(hint) > width - 1) rows.push([blank(1), ...hint.slice(i ? 1 : 0)]);
    else row.push(...hint);
  });
  return [
    ...rows,
    ...wrap('Press ctrl+o to show full startup help and loaded resources.', width - 2).map((l) => [blank(1), seg(l, { fg: c.dim })]),
    [],
    ...wrap('Pi can explain its own features and look up its docs. Ask it how to use or extend Pi.', width - 2).map((l) => [blank(1), seg(l, { fg: c.dim })]),
  ];
}

const HINTS = [
  ['escape', 'interrupt'],
  ['ctrl+c/ctrl+d', 'clear/exit'],
  ['/', 'commands'],
  ['!', 'bash'],
  ['ctrl+o', 'more'],
];

/** The pane's rows: the transcript fills from the top and scrolls off it (chat-viewport.js), over the editor and footer pinned below. */
export function composePiPane(pane: Pane, width: number, height: number, { tick, active }: { tick: number; active: boolean }): Row[] {
  const header: Row[] = pane.banner ? banner(pane.banner.version, width) : [];
  const body = [...header, ...pane.lines.flatMap((l) => [[], ...lineRows(l, width)])];
  const level = pane.model?.split(' • ')[1] ?? 'off';
  const rule = LEVEL[level] ?? LEVEL.off;
  // The working indicator rides in the editor's top rule.
  const top: Row = pane.working
    ? [seg('── ' + SPINNER[tick % SPINNER.length] + ' ' + pane.working.verb + ' ', { fg: rule }), seg('─'.repeat(Math.max(0, width - 5 - cells(pane.working.verb))), { fg: rule })]
    : [seg('─'.repeat(width), { fg: rule })];
  const stats = pane.stats ?? '';
  const context = /\S+%\/\S+( \(auto\))?$/.exec(stats);
  const left: Row = context
    ? [seg(stats.slice(0, context.index), { fg: c.dim }), seg(context[0], { fg: c.fg })]
    : [seg(stats, { fg: c.dim })];
  const foot: Row[] = [
    [],
    top,
    active ? [seg(' ', { fg: c.fg, bg: c.fg })] : [],
    [seg('─'.repeat(width), { fg: rule })],
    [seg(pane.banner?.cwd ?? '', { fg: c.dim })],
    // The stats stay whole; the model gives way, cut to what is left after two spaces.
    pin(left, clip([seg(pane.model ?? '', { fg: c.dim })], Math.max(0, width - rowWidth(left) - 2)), width),
  ];
  const room = height - foot.length;
  const shown = body.slice(Math.max(0, body.length - room));
  const pad: Row[] = Array.from({ length: Math.max(0, room - shown.length) }, () => []);
  return [...shown, ...pad, ...foot].map((r) => fit(r, width));
}
