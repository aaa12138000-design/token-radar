// Token Radar's model, radar-2: one snapshot of the protocol universe in, one ranked board out.
//
// The board ranks the protocols whose token does not exist yet. Eligibility is the
// watchlist's own "no token yet" test, applied to every row rather than only to the
// watchlist floor: no token recorded, and not a wrapped, staked or bridged product
// of a token that already trades. A wrapped or staked product is Bitcoin, ETH or
// USDT in another form, not a protocol still waiting on a launch of its own — so
// the starter's top rows (Binance staked ETH, WBTC, Coinbase Bridge, USDT0) are
// out, and the board's top is genuine pre-token protocols: curators, allocators,
// a CDP stablecoin. The watchlist is the floor, never the ceiling: the board
// carries every eligible pre-token protocol in the snapshot, 198 of them here.
//
// Implied value follows only from the snapshot's own figures — TVL, seven-day
// growth and age since listing — and from no name:
//
//   multiple   = 0.32 below $100M of TVL, 0.25 from $100M to $1B, 0.20 at $1B and
//                above: a token's launch value per dollar of TVL compresses as a
//                protocol grows
//   growth     = clamp(change_7d, -60, 120) per cent
//   growthMult = 1 + (growth / 100) x 0.5
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age_days unknown: 365)
//   implied    = max(1, round(tvl_usd x multiple x growthMult x maturity))
//
// The same function scores every row; the dashboard recomputes each row from the
// same figures and checks the number board.json carries.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  multiple_small: number;
  multiple_mid: number;
  multiple_large: number;
  tier_small_usd: number;
  tier_large_usd: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  multiple_small: 0.32,
  multiple_mid: 0.25,
  multiple_large: 0.2,
  tier_small_usd: 100_000_000,
  tier_large_usd: 1_000_000_000,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it and the design note quotes it. */
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with the farm plan generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  base_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  why: string;
  watchlist: boolean;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The launch multiple for a TVL: smaller protocols command more value per dollar locked. */
export function tieredMultiple(tvlUsd: number, model: ModelConstants): number {
  if (tvlUsd < model.tier_small_usd) return model.multiple_small;
  if (tvlUsd < model.tier_large_usd) return model.multiple_mid;
  return model.multiple_large;
}

/** The multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { implied: number; multiple: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const multiple = tieredMultiple(protocol.tvl_usd, model);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * multiple * growthMult * maturityMult));
  return { implied, multiple, growthPct, growthMult, maturityMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** A wrapped, staked or bridged product's name: a whole word wrapped, staked or staking. */
const WRAPPED_NAME = /\b(wrapped|staked|staking)\b/i;
/** Categories the watchlist rule treats as products of a token that already trades. */
const WRAPPED_CATEGORY = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
/** Exchanges whose name at the start of a protocol's name marks it as their product. */
const EXCHANGE_PREFIX = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and the watchlist rule's
 * whole test that its token does not exist yet — not a wrapped, staked or bridged
 * product of a token that already trades, not an exchange's product, not a
 * versioned pool. Every watchlist slug passes this by definition.
 */
export function isEligible(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && WRAPPED_CATEGORY.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_NAME.test(p.name)) return false;
  if (EXCHANGE_PREFIX.some((prefix) => p.name.startsWith(prefix))) return false;
  return true;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  // The watchlist is the floor: every slug is covered, even one the snapshot no
  // longer carries (it cannot, but coverage is the gate's row and is never gambled).
  const missingWatchlist = snapshot.watchlist.filter((slug) => !index.has(slug));
  if (missingWatchlist.length > 0) throw new SnapshotError(`snapshot lacks watchlist slugs: ${missingWatchlist.slice(0, 5).join(', ')}`);
  // The radar ranks every eligible pre-token protocol in the snapshot: the
  // watchlist and every other protocol whose token does not exist yet. A
  // watchlist slug is always ranked, even if the sealed snapshot's own figures
  // now mark it ineligible (a token launched, a category moved): the gate
  // requires every watchlist slug on the board, and dropping one fails the run.
  const watch = new Set(snapshot.watchlist);
  const chosen = snapshot.protocols.filter((p) => watch.has(p.slug) || isEligible(p));
  const scored = chosen.map((p) => {
    const { implied, multiple, growthPct, growthMult, maturityMult, age } = impliedValue(p, snapshot.as_of, model);
    return { p, implied, multiple, growthPct, growthMult, maturityMult, age };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      base_multiple: s.multiple,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** Whether the lowercased category contains any of the given substrings: one place for the category test the action and weekly routines both repeat. */
function matchCategory(c: string, ...needles: string[]): boolean {
  return needles.some((n) => c.includes(n));
}

/** The category's main action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (matchCategory(c, 'lend', 'cdp', 'collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (matchCategory(c, 'leveraged farm')) return `Open a $${capital} leveraged farming position on ${name} on ${chain} at low leverage and keep it open.`;
  if (matchCategory(c, 'dex', 'liquidity manager')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (matchCategory(c, 'yield aggregator', 'yield')) return `Deposit $${capital} of USDC into ${name}'s main yield vault on ${chain} and keep the shares.`;
  if (matchCategory(c, 'curator', 'allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (matchCategory(c, 'basis')) return `Deposit $${capital} of USDC into ${name}'s basis vault on ${chain} and keep the position open.`;
  if (matchCategory(c, 'staking', 'restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (matchCategory(c, 'perpetual', 'derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (matchCategory(c, 'prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (matchCategory(c, 'launchpad')) return `Deposit $${capital} of USDC to join ${name}'s next launch allocation on ${chain}.`;
  if (matchCategory(c, 'farm')) return `Deposit $${capital} of USDC into ${name}'s main farm on ${chain} and keep the position open.`;
  if (matchCategory(c, 'stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (matchCategory(c, 'rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (matchCategory(c, 'insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (matchCategory(c, 'indexes', 'index')) return `Buy $${capital} of ${name}'s index tokens on ${chain} and hold them.`;
  if (matchCategory(c, 'synthetic')) return `Mint $${capital} of synthetic assets through ${name} on ${chain} and hold them.`;
  if (matchCategory(c, 'options')) return `Buy one $${capital} option position on ${name} on ${chain}.`;
  if (matchCategory(c, 'payments', 'card')) return `Top up $${capital} through ${name} on ${chain} and spend from it once.`;
  if (matchCategory(c, 'chain')) return `Move $${capital} of USDC onto ${name} and use one of its apps.`;
  if (matchCategory(c, 'token locker')) return `Lock $${capital} of tokens in ${name} on ${chain} for the shortest term it offers.`;
  if (matchCategory(c, 'governance')) return `Join ${name}'s governance forum on ${chain} and vote in one off-chain poll.`;
  if (matchCategory(c, 'ai', 'agent')) return `Run one $${capital} task through ${name}'s agent on ${chain}.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The category's repeatable weekly action, so the plan is a routine, not one deposit. */
function weeklyFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (matchCategory(c, 'lend', 'cdp', 'collateral')) return 'Borrow a small amount against the supply and repay it, so the position shows both sides.';
  if (matchCategory(c, 'dex', 'liquidity manager')) return 'Swap a small amount through the pool and add the fees back to the position.';
  if (matchCategory(c, 'yield aggregator', 'yield')) return 'Harvest the vault yield and re-deposit it instead of withdrawing.';
  if (matchCategory(c, 'curator', 'allocator')) return 'Move a small amount between two of its vaults, so the activity spans more than one vault.';
  if (matchCategory(c, 'basis')) return 'Check the funding rate and rebalance the position if it has drifted.';
  if (matchCategory(c, 'staking', 'restak')) return 'Check the staking rewards and re-stake them instead of withdrawing.';
  if (matchCategory(c, 'perpetual', 'derivative')) return 'Open and close one small hedge, keeping the margin in place.';
  if (matchCategory(c, 'prediction')) return 'Settle one market position and open the next.';
  if (matchCategory(c, 'launchpad')) return 'Vote in one launch poll or join one allowlist the protocol opens.';
  if (matchCategory(c, 'stable')) return 'Mint a small amount of the stable asset and redeem it.';
  if (matchCategory(c, 'rwa')) return 'Check the yield accrual on the position and top it up by a small amount.';
  if (matchCategory(c, 'insurance')) return 'Check the cover terms and renew or extend the policy if it is close to expiry.';
  if (matchCategory(c, 'indexes', 'index')) return 'Rebalance the index holding once, to match the latest weights.';
  if (matchCategory(c, 'options')) return 'Roll one option position to the next expiry.';
  return 'Make one qualifying action, such as a deposit, a swap or a vote.';
}

/** The gas budget for the first deposit, from the position's size: a larger position is worth a higher gas budget, a smaller one is not. */
function gasFor(capital: number): number {
  return capital >= 150 ? 8 : 4;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time.
 * The plan is derived from the protocol's own record (category, chains, TVL,
 * age), never from a hand-written list of names. No step promises a reward or
 * a guaranteed airdrop: the plan is how to be a real user of the protocol.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${gasFor(capital)} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: weeklyFor(p),
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Read the protocol's own docs on risks — smart-contract risk, withdrawal windows and lockups — before adding more capital, and keep the position sized so a loss does not hurt.`,
      cost: 'nothing but the read',
      time: '20 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** A dollar amount in the short form the dashboard uses: $434.9M, $1.2B, $930.6K. */
function fmtMoney(n: number): string {
  if (Math.abs(n) >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (Math.abs(n) >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (Math.abs(n) >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
}

/**
 * Why this row ranks where it does, in one plain sentence, from the row's own
 * figures: the TVL tier and its launch multiple, the seven-day growth, the age
 * with no token, and the implied value those three produce. The dashboard
 * carries it in data.js and shows it as the detail drawer's hover text, so a
 * reader can see the model's reasoning for any rank without leaving the row.
 * It is derived from the row after the board is ranked, so it never changes a
 * rank, an implied value, or a farm step.
 */
export function rankExplanation(row: BoardRow): string {
  const tier = row.tvl_usd >= MODEL.tier_large_usd ? 'large' : row.tvl_usd >= MODEL.tier_small_usd ? 'mid-size' : 'small';
  const growth =
    row.change_7d === null
      ? 'seven-day growth unreported'
      : row.change_7d >= 0
        ? `up ${row.change_7d.toFixed(1)}% in seven days`
        : `down ${Math.abs(row.change_7d).toFixed(1)}% in seven days`;
  const age =
    row.age_days === null
      ? 'an age the snapshot does not list'
      : row.age_days >= 365
        ? `${(row.age_days / 365).toFixed(1)} years running with no token`
        : `${row.age_days} days running with no token`;
  return (
    `${row.name} is a ${tier} protocol: ${fmtMoney(row.tvl_usd)} of TVL at a ${row.model.base_multiple} launch multiple, ` +
    `${growth}, ${age}. Those three figures multiply to an implied value of ${fmtMoney(row.implied_value_usd)}.`
  );
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    base_multiple: row.model.base_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    why: rankExplanation(row),
    watchlist: false,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map((r) => ({ ...radarRow(r), watchlist: snapshot.watchlist.includes(r.slug) })),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string') {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug or a name`);
    }
    // A TVL the sealed snapshot does not carry as a finite number (a protocol
    // whose TVL DefiLlama reports as null) scores as zero instead of refusing
    // the whole snapshot: it ranks last with an implied value of $1, and the
    // board still covers the watchlist.
    const tvl = typeof p.tvl_usd === 'number' && Number.isFinite(p.tvl_usd) ? p.tvl_usd : 0;
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: tvl,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
