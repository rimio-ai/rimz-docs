import { blank, cells, countdown, fit, rowWidth, seg, wrap, type Row } from './cells.ts';
import { brand, budgetTone, tone, type Kind } from './palette.ts';

// A plain shell in a layout's `term` cell: commands the user typed and what
// RimZ printed back, top-anchored and scrolling like a terminal. RimZ's own
// output follows cli/workflow_view/render.rs, cli/loop_cmd/list_render.rs and
// cli/accounts/report.rs.

/** One step of a run as `rimz workflow show` lists it: done, or open with its agent mid-turn. */
type RunStep = {
  kind: 'shell' | 'agent';
  /** The command, or the agent's profile. */
  subject: string;
  agent?: { handle: string; kind: Kind };
  /** Opened to settled, or opened to now. */
  sec: number;
  /** An open step's turn start, as `HH:MM`. */
  midTurnSince?: string;
};

export type WorkflowRun = {
  id: string;
  name: string;
  sec: number;
  checkout: string;
  /** As `Fri 2026-12-11 00:04:00 +00:00`. */
  started: string;
  launches: number;
  maxLaunches: number;
  steps: RunStep[];
};

export type LoopList = {
  path: string;
  /** The earliest next fire, as `<task> in 2m`. */
  next: string;
  routines: { name: string; runs: string; next: string; action: string; last: string }[];
  /** One-offs: name, what they wait for, what they launch. */
  waiting: { name: string; waitingFor: string; then: string }[];
  wakeUps: number;
};

/** A window as `rimz accounts` reads it; no `resetSec` before its clock starts. */
type Reading = { remaining: number; windowSec: number; resetSec?: number };

export type Login = {
  /** `next`: the account the next launch from here uses (●); `new`: the default for new rooms (○). */
  marker?: 'next' | 'new';
  name: string;
  label?: string;
  plan: string;
  /** By window label: its reading, or `no limit` for a window the provider lifted. */
  windows: Record<string, Reading | 'no limit'>;
  extra?: string;
  credits?: string;
  agents: number;
};

/** One provider's block: the heading (product, version, the week's spend), then a row per login. */
export type AccountBlock = { kind: Kind; product: string; version: string; spend: string; logins: Login[] };

type ShellLine =
  | { kind: 'command'; text: string }
  | { kind: 'text'; text: string }
  | { kind: 'run'; run: WorkflowRun }
  | { kind: 'loops'; list: LoopList }
  | { kind: 'accounts'; blocks: AccountBlock[] };

export type ShellPane = { kind: 'shell'; title: string; lines: ShellLine[] };

const header = (text: string) => seg(text, { fg: tone.muted, bold: true });
const muted = (text: string) => seg(text, { fg: tone.muted });
const plain = (text: string) => seg(text, { fg: tone.fg });

/** theme/fmt.rs::active_duration: one unit under an hour, then two. */
function took(sec: number): string {
  const s = Math.floor(sec);
  if (s < 1) return '<1s';
  if (s < 60) return s + 's';
  if (s < 3600) return Math.floor(s / 60) + 'm';
  if (s < 86400) return Math.floor(s / 3600) + 'h' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + 'm';
  return Math.floor(s / 86400) + 'd' + String(Math.floor((s % 86400) / 3600)).padStart(2, '0') + 'h';
}

/**
 * render.rs::render_run at a 50-79 column terminal: index in columns 3-5, glyph
 * at 7, kind at 10, subject at 20, the duration ending at the right edge; no
 * start clock or provider. Steps not yet opened are not printed.
 */
function runRows(run: WorkflowRun, width: number): Row[] {
  const steps = run.steps.flatMap((step, i): Row[] => {
    const open = step.midTurnSince !== undefined;
    const subject: Row = step.agent
      ? [plain(step.subject + '  '), seg('@' + step.agent.handle, { fg: brand[step.agent.kind] })]
      : [plain(step.subject)];
    const left: Row = [
      muted(String(i + 1).padStart(5)),
      blank(1),
      open ? seg('▸', { fg: tone.cool }) : seg('✓', { fg: tone.good }),
      blank(2),
      muted(step.kind.padEnd(8)),
      blank(2),
      ...subject,
    ];
    const time = took(step.sec).padStart(5);
    const row = [...left, blank(width - rowWidth(left) - cells(time)), plain(time)];
    if (!open) return [row];
    return [row, [blank(19), seg('running', { fg: tone.cool }), plain(' · mid-turn since ' + step.midTurnSince)]];
  });
  return [
    [plain(run.id)],
    [seg(run.name, { fg: tone.body, bold: true }), plain(' · '), seg('running', { fg: tone.cool }), plain(' ' + took(run.sec))],
    [muted('checkout'), plain('  ' + run.checkout)],
    [muted('started'), plain('   ' + run.started + ' · launches ' + run.launches + ' of ' + run.maxLaunches)],
    [],
    ...steps,
    [],
    [muted('→'), plain(' rimz workflow show ' + run.id + ' ' + (run.steps.findIndex((s) => s.midTurnSince !== undefined) + 1))],
  ];
}

/** render/mod.rs::Table: an indent, two-cell gaps, each column as wide as its widest cell. */
function table(heads: string[], rows: Row[][], indent = 2): Row[] {
  const widths = heads.map((h, i) => Math.max(cells(h), ...rows.map((r) => rowWidth(r[i]))));
  const line = (row: Row[]): Row =>
    row.flatMap((cell, i) => [blank(i ? 2 : indent), ...(i < row.length - 1 ? fit(cell, widths[i]) : cell)]);
  return [line(heads.map((h) => [header(h)])), ...rows.map(line)];
}

/** list_render.rs::write: the room heading, then ROUTINE, WAITING and the folded WAKE-UPS line. */
function loopRows(list: LoopList, width: number): Row[] {
  const tasks = list.routines.length + list.waiting.length + list.wakeUps;
  const note = 'one-offs, fire once';
  const waits = list.wakeUps === 1 ? '1 wait' : list.wakeUps + ' waits';
  return [
    [header(list.path + ' · room open · ' + tasks + ' tasks · next: ' + list.next)],
    [],
    [header('ROUTINE')],
    ...table(
      ['NAME', 'RUNS', 'NEXT', 'ACTION', 'LAST'],
      list.routines.map((r) => [
        [plain(r.name)],
        [plain(r.runs)],
        [plain(r.next)],
        [plain(r.action)],
        [seg(r.last, { fg: r.last.startsWith('✓') ? tone.good : tone.fg })],
      ]),
    ),
    [],
    [header('WAITING'), blank(Math.max(2, width - cells('WAITING') - cells(note))), plain(note)],
    ...table(
      ['NAME', 'WAITING FOR', 'THEN'],
      list.waiting.map((r) => [[plain(r.name)], [plain(r.waitingFor)], [plain(r.then)]]),
    ),
    [],
    [header('WAKE-UPS'), plain('  ' + waits + ' · all healthy · rimz loop list --all')],
  ];
}

/** render/mod.rs::window_pace: used share over elapsed share, a dash in the window's first twentieth, none before it starts or once spent. */
function pace(r: Reading): string | undefined {
  if (r.resetSec === undefined || r.remaining <= 0) return undefined;
  const elapsed = Math.min(1, (r.windowSec - r.resetSec) / r.windowSec);
  if (elapsed <= 0) return undefined;
  if (elapsed < 0.05) return '–';
  const ratio = Math.round(((100 - r.remaining) / 100 / elapsed) * 10) / 10;
  return ratio >= 10 ? '>10x' : ratio.toFixed(1) + 'x';
}

/** render/mod.rs::window_cells: percents and countdowns right-aligned down the column, then the pace. */
function windowColumn(readings: (Reading | 'no limit' | undefined)[]): Row[] {
  const known = readings.filter((r): r is Reading => typeof r === 'object');
  const clock = (r: Reading) => (r.resetSec === undefined ? 'ready' : countdown(r.resetSec));
  const percent = Math.max(...known.map((r) => cells(Math.round(r.remaining) + '%')));
  const reset = Math.max(...known.map((r) => cells(clock(r))));
  return readings.map((r): Row => {
    if (r === undefined) return [seg('–', { fg: tone.faint })];
    if (r === 'no limit') return [plain('no limit')];
    const left = Math.round(r.remaining);
    const p = pace(r);
    return [
      seg((left + '%').padStart(percent), { fg: budgetTone(left) }),
      plain(' · ' + clock(r).padStart(reset)),
      ...(p ? [plain(' · '), seg(p, { fg: p === '–' ? tone.faint : tone.fg })] : []),
    ];
  });
}

/** report.rs::write_comparison per provider, then account_marker_legend. Optional columns show when a login fills them. */
function accountRows(blocks: AccountBlock[]): Row[] {
  const mark = { next: seg('●', { fg: tone.accent }), new: seg('○', { fg: tone.muted }) };
  const rows = blocks.flatMap((b, i): Row[] => {
    const windows = [...new Set(b.logins.flatMap((l) => Object.keys(l.windows)))];
    const columns = windows.map((label) => windowColumn(b.logins.map((l) => l.windows[label])));
    const has = (key: 'label' | 'extra' | 'credits') => b.logins.some((l) => l[key]);
    const heads = [
      '',
      'NAME',
      ...(has('label') ? ['LABEL'] : []),
      'PLAN',
      ...windows.map((w) => w + ' LEFT'),
      ...(has('extra') ? ['EXTRA LEFT'] : []),
      ...(has('credits') ? ['RESET CREDITS'] : []),
      'AGENTS',
    ];
    const logins = b.logins.map((l, r): Row[] => [
      [l.marker ? mark[l.marker] : blank(1)],
      [plain(l.name)],
      ...(has('label') ? [[plain(l.label ?? '')]] : []),
      [plain(l.plan)],
      ...columns.map((c) => c[r]),
      ...(has('extra') ? [[plain(l.extra ?? '–')]] : []),
      ...(has('credits') ? [[plain(l.credits ?? '-')]] : []),
      [plain(l.agents ? String(l.agents) : '-')],
    ]);
    const heading: Row = [seg(b.product, { fg: brand[b.kind], bold: true }), plain(' · ' + b.version + ' · ' + b.spend)];
    return [...(i ? [[]] : []), heading, ...table(heads, logins, 0)];
  });
  const markers = new Set(blocks.flatMap((b) => b.logins.map((l) => l.marker)));
  const legend: Row = [
    ...(markers.has('next') ? [mark.next, plain(' next launch from here (this room)')] : []),
    ...(markers.has('next') && markers.has('new') ? [blank(3)] : []),
    ...(markers.has('new') ? [mark.new, plain(' new rooms')] : []),
  ];
  return legend.length ? [...rows, [], legend] : rows;
}

function lineRows(line: ShellLine, width: number): Row[] {
  switch (line.kind) {
    case 'command':
      return wrap('$ ' + line.text, width).map((l, i): Row => (i ? [plain(l)] : [muted('$'), plain(l.slice(1))]));
    case 'text':
      return wrap(line.text, width).map((l) => [plain(l)]);
    case 'run':
      return runRows(line.run, width);
    case 'loops':
      return loopRows(line.list, width);
    case 'accounts':
      return accountRows(line.blocks);
  }
}

/** A row wider than the pane carries on in the next row, as tmux reflows a shell's output when its pane narrows. */
function reflow(row: Row, width: number): Row[] {
  const rows: Row[] = [[]];
  let left = width;
  for (const s of row) {
    let text = '';
    for (const ch of s.text) {
      if (cells(ch) > left) {
        if (text) rows.at(-1)!.push({ ...s, text });
        rows.push([]);
        text = '';
        left = width;
      }
      text += ch;
      left -= cells(ch);
    }
    if (text) rows.at(-1)!.push({ ...s, text });
  }
  return rows;
}

/** The pane's rows: output from the top, then a fresh prompt unless a command still runs; the oldest rows scroll off. */
export function composeShellPane(pane: ShellPane, width: number, height: number): Row[] {
  const running = pane.lines.at(-1)?.kind === 'command';
  const rows = [...pane.lines.flatMap((l) => lineRows(l, width)).flatMap((r) => reflow(r, width)), ...(running ? [] : [[muted('$'), blank(1)]])];
  const shown = rows.slice(Math.max(0, rows.length - height));
  return [...shown, ...Array.from({ length: height - shown.length }, (): Row => [])].map((r) => fit(r, width));
}
