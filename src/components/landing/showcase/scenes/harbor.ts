import type { Block, Provider, Totals } from '../world.ts';

// The one room every scene plays in: the workspace, its logins and the totals
// across them, all invented.

const HOUR = 3600;
const DAY = 24 * HOUR;

export const WORKSPACE = { workspace: 'harbor', path: '~/code/harbor' };

export const WEEK: Totals = { sessions: 448, total: 196_400_000, input: 170_900_000, output: 25_500_000, cacheRead: 2_880_000_000, usd: 2519.3 };
export const MONTH: Totals = { sessions: 1870, total: 812_600_000, input: 706_300_000, output: 106_300_000, cacheRead: 11_940_000_000, usd: 10412.8 };

const CLAUDE: Block = {
  plan: 'Claude Max',
  version: 'v2.1.341',
  credits: { count: 2, expirySec: 6 * DAY },
  sessions: 31,
  tokens: { total: 9_800_000, input: 8_100_000, output: 1_700_000, cacheRead: 212_000_000 },
  usd: 84.2,
  budgets: [
    { label: '5h', remaining: 62, windowSec: 5 * HOUR, resetSec: 41 * 60 },
    { label: '7d', remaining: 58, windowSec: 7 * DAY, resetSec: 3 * DAY + 4 * HOUR, tick: { label: 'Fable', remaining: 42 } },
  ],
};

/** Pro plans carry no 5h window (docs/internals/agents/plans.md), so the block shows 7d alone. */
const CODEX: Block = {
  plan: 'ChatGPT Pro 200',
  version: 'v0.175.0',
  credits: { count: 3, expirySec: 23 * DAY },
  sessions: 42,
  tokens: { total: 16_400_000, input: 15_200_000, output: 1_200_000, cacheRead: 272_000_000 },
  usd: 288.88,
  budgets: [{ label: '7d', remaining: 71, windowSec: 7 * DAY, resetSec: 4 * DAY + 6 * HOUR }],
};

/** Antigravity reports its Gemini 5h and weekly windows and no reset credits (antigravity/usage.rs). */
const ANTIGRAVITY: Block = {
  plan: 'Google AI Ultra',
  version: 'v1.5.28',
  sessions: 12,
  tokens: { total: 6_100_000, input: 5_600_000, output: 500_000, cacheRead: 88_000_000 },
  usd: 61.4,
  budgets: [
    { label: '5h', remaining: 74, windowSec: 5 * HOUR, resetSec: 2 * HOUR + 12 * 60 },
    { label: '7d', remaining: 66, windowSec: 7 * DAY, resetSec: 5 * DAY + HOUR },
  ],
};

/** Pi on an OpenAI API key: no windows or credits, a $500 monthly cap with $312 left. */
const PI: Block = {
  plan: 'OpenAI API Key',
  version: 'v1.9.0',
  sessions: 19,
  tokens: { total: 8_000_000, input: 7_000_000, output: 1_000_000, cacheRead: 142_000_000 },
  usd: 188,
  budgets: [],
  api: { capUsd: 500, spentUsd: 188 },
};

/** The room's logins, in snapshot order. */
export const PROVIDERS: Provider[] = [
  { kind: 'claude', label: 'Claude · w', block: CLAUDE },
  { kind: 'codex', label: 'Codex', block: CODEX },
  { kind: 'antigravity', label: 'Antigravity', block: ANTIGRAVITY },
  { kind: 'pi', label: 'Pi', block: PI },
];
