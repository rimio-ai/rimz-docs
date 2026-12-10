import { blank, cells, clip, fit, pin, rowWidth, seg, wrap, type Row, type Segment } from './cells.ts';
import { FRAMES } from './glyphs.ts';
import type { Pane, PaneLine } from './pane.ts';

// Antigravity's own look, from live captures of Antigravity panes in a RimZ
// room: the logo banner, `●` actions with a bold amber verb and a
// parenthesised summary, `○` thought lines, prompts between rules, and the
// session footer. It draws inline, not on the alternate screen, so a short
// session leaves the rows under its footer empty.

const c = {
  text: '#c0caf5',
  prose: '#a9b1d6',
  muted: '#9aa5ce',
  dim: '#7e86ad',
  blue: '#7aa2f7',
  ok: '#9ece6a',
  verb: '#e0af68',
  rule: '#414868',
  mode: '#ff9e64',
} as const;

/** The status text's highlight band, in cells, sweeping one cell per tick. */
const SHIMMER = 4;

/** The banner logo: half blocks in a gradient, as [column, glyph, fg, bg]. */
const LOGO: [number, string, string, string?][][] = [
  [[6, '▄', '#dbb131'], [7, '▀', '#f2922e', '#f6912e'], [8, '▀', '#f07236', '#f37337'], [9, '▄', '#f0583b']],
  [[5, '▀', '#9ec345', '#86c64e'], [6, '▀', '#b5b43e', '#75b45e'], [7, '▀', '#e2993d', '#cc954d'], [8, '▀', '#f67a34', '#ef7947'], [9, '▀', '#f86a35', '#e16652'], [10, '▀', '#ef5442', '#e14f59']],
  [[4, '▀', '#7cc251', '#80c654'], [5, '▀', '#71c25c', '#54b881'], [6, '▀', '#5ca98f', '#4097de'], [7, '▀', '#5c91b3'], [8, '▀', '#8373b0'], [9, '▀', '#746fc3', '#4a7ee4'], [10, '▀', '#995da8', '#706ece'], [11, '▀', '#9c5b97', '#8f64b4']],
  [[3, '▄', '#6dc694'], [4, '▀', '#61c37d', '#62bad5'], [5, '▀', '#43aeab', '#47a8dc'], [10, '▀', '#4a80ea', '#3d89fb'], [11, '▀', '#6c73d8', '#4a81f0'], [12, '▄', '#6579e1']],
  [[2, '▄', '#67b9f4'], [3, '▀', '#6bc7a3', '#64b6f6'], [4, '▀', '#64b6f6'], [11, '▀', '#3886fb'], [12, '▀', '#4881f4', '#3883f9'], [13, '▄', '#3d85fc']],
];

/** The banner's text column. */
const BANNER_TEXT = 18;

/** `code` spans in blue. */
function inline(text: string, fg: string): Segment[] {
  return text.split('`').map((part, i) => seg(part, { fg: i % 2 ? c.blue : fg }));
}

function lineRows(line: PaneLine, width: number, tick: number): Row[] {
  switch (line.kind) {
    case 'user': {
      const rows = wrap(line.text, width - 2).map((l, i) => [seg((i ? '  ' : '> ') + l, { fg: c.blue, bold: true })]);
      return [[seg('─'.repeat(Math.min(60, width)), { fg: c.rule })], ...rows];
    }
    case 'assistant':
      return wrap(line.text, width - 2).map((l) => [blank(2), ...inline(l, c.prose)]);
    case 'tool': {
      // A running action's bullet blinks between filled and hollow.
      const bullet = line.running ? seg(tick % 10 < 5 ? '●' : '○', { fg: c.verb }) : seg('●', { fg: c.ok });
      const verb = line.running ? line.name.replace(/ed$/, 'ing').replace(/^Ran$/, 'Running') : line.name;
      const detail = line.result?.length ? ' (' + line.result.join(', ') + ')' : '';
      const [first, ...rest] = wrap((line.arg ? line.arg : '') + detail, width - 3 - cells(verb));
      const head: Row = [bullet, blank(1), seg(verb, { fg: c.verb, bold: true }), blank(1)];
      const object = line.arg && first.startsWith(line.arg) ? [seg(line.arg, { fg: c.text }), seg(first.slice(line.arg.length), { fg: c.muted })] : [seg(first, { fg: c.muted })];
      return [[...head, ...object], ...rest.map((l) => [blank(2), seg(l, { fg: c.muted })])];
    }
    case 'note':
      return wrap(line.text, width - 2).map((l, i) => [i ? blank(2) : seg('○ ', { fg: c.muted }), seg(l, { fg: c.muted })]);
    case 'done':
      return [];
  }
}

/** The logo beside the CLI version, login, model and directory, then a blank row. */
function banner({ version, cwd, account = '' }: NonNullable<Pane['banner']>, model: string, width: number): Row[] {
  const [name, effort = ''] = model.split(' · ');
  const info = [
    seg('Antigravity CLI ' + version, { fg: c.blue, bold: true }),
    seg(account, { fg: c.dim }),
    seg(name + ' (' + effort.replace(/^x?./, (m) => m.toUpperCase()) + ')', { fg: c.dim }),
    seg(cwd, { fg: c.dim }),
  ];
  const rows = LOGO.map((glyphs, i) => {
    const row: Row = [];
    let col = 0;
    for (const [at, ch, fg, bg] of glyphs) {
      row.push(blank(at - col), seg(ch, { fg, bg }));
      col = at + 1;
    }
    if (info[i]) row.push(blank(BANNER_TEXT - col), info[i]);
    return clip(row, width);
  });
  return [...rows, []];
}

/** Action lines (`●` and `○`) run together; a blank row parts everything else. */
const action = (line: PaneLine) => line.kind === 'tool' || line.kind === 'note';

/** The working line's text with its highlight band at this tick. */
function shimmer(text: string, tick: number): Segment[] {
  const chars = [...text];
  const at = (tick % (chars.length + SHIMMER * 2)) - SHIMMER;
  return chars.map((ch, i) => seg(ch, { fg: i >= at && i < at + SHIMMER ? c.blue : c.dim }));
}

/** The pane's rows from the top: banner, transcript, prompt and footer; once they overflow, the top scrolls away. */
export function composeAgyPane(pane: Pane, width: number, height: number, { tick, active }: { tick: number; active: boolean }): Row[] {
  const lines = pane.lines.filter((l) => l.kind !== 'done');
  const body = [
    ...(pane.banner ? banner(pane.banner, pane.model ?? '', width) : []),
    ...lines.flatMap((l, i) => [...(i > 0 && !(action(l) && action(lines[i - 1])) ? [[]] : []), ...lineRows(l, width, tick)]),
  ];
  if (pane.working) {
    body.push(
      [seg(FRAMES.working[tick % FRAMES.working.length], { fg: c.text }), blank(2), ...shimmer(pane.working.verb + '... ' + pane.working.detail, tick)],
      [seg('└ Tip: Press esc to interrupt generation.', { fg: c.dim })],
    );
  }
  const rule = [seg('─'.repeat(width), { fg: c.rule })];
  const session = [
    seg('auto', { fg: c.mode }),
    seg(' · ', { fg: c.dim }),
    seg(pane.session ?? '', { fg: c.blue }),
    seg(' (' + (pane.model ?? '') + ')', { fg: c.dim }),
    seg('  /agents', { fg: c.blue }),
  ];
  // A narrow pane drops the /agents hint, then the key hint, before the session.
  const full = rowWidth(session) <= width ? session : clip(session.slice(0, -1), width);
  const hint = seg(pane.working ? 'esc to cancel' : '? for shortcuts', { fg: c.dim });
  const left = cells(hint.text) + 1 + rowWidth(full) <= width ? [hint] : [];
  // The spinner and its tip sit right on the prompt's rule; an idle transcript leaves a blank row.
  const foot: Row[] = [
    ...(pane.working ? [] : [[]]),
    rule,
    [seg('>', { fg: c.blue }), blank(1), ...(active ? [seg(' ', { bg: c.text })] : [])],
    rule,
    pin(left, full, width),
  ];
  const room = height - foot.length;
  const shown = body.slice(Math.max(0, body.length - room));
  const under: Row[] = Array.from({ length: Math.max(0, room - shown.length) }, () => []);
  return [...shown, ...foot, ...under].map((r) => fit(r, width));
}
