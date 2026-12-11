// RimZ's default Nerd Font glyphs (crates/rimz/src/theme/glyphs.rs::GLYPH_CATALOG)
// and animation frames (sidebar_pane/render/animation.rs::builtin). Written as
// escapes: the private-use code points are invisible in most editors.

export const G = {
  workspace: '\u{eda7}',
  sessions: '\u{ee83}',
  total: '\u{ed58}',
  input: '\u{f103}',
  output: '\u{f102}',
  cacheRead: '\u{f1978}',
  cacheWrite: '\u{f1c0}',
  liveAgents: '\u{ee9c}',
  ask: '\u{f128}',
  failed: '\u{f12a}',
  paused: '\u{f04c}',
  done: '\u{f00c}',
  working: '\u{28bf}',
  sleeping: '\u{f0904}',
  idle: '\u{f2dd}',
  branch: '\u{e0a0}',
  ciPassing: '\u{f058}',
  prQueue: '\u{f4db}',
  trunk: '\u{f418}',
  context: '\u{f0570}',
  compacted: '\u{f0e2}',
  filled: '\u{f0fe6}',
  timer: '\u{f051f}',
  subagents: '\u{ed50}',
  waits: '\u{f00a0}',
  signal: '\u{f1720}',
  booked: '\u{f00f0}',
  autoCredit: '\u{f006a}',
  reset: '\u{f0450}',
  due: '\u{f10da}',
  keysMove: '\u{f07d}',
  keysFocus: '\u{f05b}',
  keysInbox: '\u{f01c}',
  keysRead: '\u{f0e0}',
  keysUnread: '\u{f111}',
  keysAll: '\u{f03a}',
  keysAccounts: '\u{f07e}',
  keysReload: '\u{f021}',
  keysDismiss: '\u{f00d}',
  keysSidebar: '\u{f0db}',
  alert: '⚠',
} as const;

/** Quiet-age faces, one per eighth of an hour (labels/glyphs.rs::hour_age_glyph). */
export const HOUR_FACES = [
  '\u{f0a9e}',
  '\u{f0a9f}',
  '\u{f0aa0}',
  '\u{f0aa1}',
  '\u{f0aa2}',
  '\u{f0aa3}',
  '\u{f0aa4}',
  '\u{f0aa5}',
];

/** Card heads: one frame per 100 ms tick. */
export const FRAMES = {
  working: '⣾⣽⣻⢿⡿⣟⣯⣷',
  thinking: '⠁⠂⠄⡀⡈⡐⡠⣀⣁⣂⣄⣌⣔⣤⣥⣦⣮⣶⣷⣿⡿⠿⢟⠟⡛⠛⠫⢋⠋⠍⡉⠉⠑⠡⢁',
  delegating: '⢄⢂⢁⡁⡈⡐⡠',
  compacting: '▁▃▄▅▆▇▆▅▄▃',
} as const;
