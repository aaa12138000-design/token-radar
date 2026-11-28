# Token Radar — model design (radar-2)

## What the board ranks

The snapshot holds 758 DefiLlama protocols (as of 2026-11-14). The board ranks the
protocols whose token does **not exist yet** — 198 of them — by the implied value of
a token they might one day issue. It is a model, not a prediction of whether or
when any token launches.

## Eligibility: the house's own "no token yet" test, applied to every row

The starter's board ranked wrapped, staked and bridged products of tokens that
already trade at the top (Binance staked ETH, WBTC, Coinbase Bridge, USDT0): those
are not tokens waiting to launch, they are Bitcoin, ETH and USDT in another form.
The watchlist rule already says so — a wrapped or staked product of a token that
already trades is not a token that does not exist yet — so this entry applies that
rule to the whole board, not only to the watchlist floor:

A protocol is eligible when **all** of these hold (all read from the snapshot):

- it records no token: `mcap_usd`, `gecko_id` and `symbol` are all null;
- its category is not `Bridge`, `Canonical Bridge`, `Liquid Staking`,
  `Liquid Restaking`, `Restaked BTC` or `CEX`;
- its name carries no whole word `wrapped`, `staked` or `staking` (any case);
- its name does not begin with an exchange's name (`Binance`, `Coinbase`,
  `Bybit`, `Kraken`, `Bitget`, `OKX`, `Bitfinex`, `Gemini`);
- its name does not end in a version marker (`V2`, `v2`, `2.0` and the like).

That is the watchlist's own definition, extended from the 40-row floor to the
whole board. All 40 watchlist slugs pass it (checked: none excluded), so coverage
is complete by construction. 198 protocols are eligible: the 40 watchlist rows,
20 more at or above the $50M floor that the watchlist leaves out, and 138 below
the floor. Protocols whose token already trades are never ranked; the dashboard
shows the largest 24 of them separately, with their market caps, as the live view.

## Implied value: three snapshot figures, one function, no name special-cased

```
implied = round( tvl_usd x multiple(tvl_usd)
                 x (1 + clamp(change_7d, -60, 120) / 100 x 0.5)
                 x (0.6 + min(age_days, 1095) / 1095 x 0.4) )
```

- **Base — TVL.** A token's launch value scales with the value already locked in
  the protocol. The multiple is tiered because a token's launch value per dollar
  of TVL compresses as a protocol grows: `0.32` below $100M of TVL, `0.25` from
  $100M to $1B, `0.20` at $1B and above. The tiers are a function of TVL alone;
  no protocol is ever named.
- **Growth — change_7d.** Seven-day TVL growth, clamped to [-60, +120] per cent
  so one week's spike (the snapshot's largest is +4,448%) cannot dominate, then
  weighted 0.5: the multiplier runs 0.70 to 1.60. Missing growth counts as 0.
- **Maturity — age.** Days since DefiLlama first listed the protocol, the best
  record of how long it has run with no token: 0.60 for a brand-new protocol,
  rising linearly to 1.00 at three years. A missing listing date uses 365 days.

The same function scores every row. The dashboard recomputes each row from the
same figures and says whether its number matches the board's.

## Sanity check (snapshot 2026-11-14)

Top of the board: Steakhouse Financial ($435M implied, $2.75B TVL, 543 days),
Sentora Curator ($418M), Gauntlet ($259M), Veda ($249M), USDD ($171M) — large,
established, pre-token protocols, three of them on the watchlist. The board's
implied values run $931K to $435M, all 198 distinct, no ties. The smallest rows
are young, sub-$10M protocols: the model ranks them last, as it should.

## Farm plans

Seven steps per protocol, derived from its own record — category, chains, TVL
and age — never from a hand-written list of names:

1. a fresh wallet, seed phrase kept offline;
2. the category's main action (supply, provide liquidity, stake, mint, deposit
   into a vault, bridge, open a hedge, place a market position …) on its first
   chain, with capital sized by TVL tier ($50 / $100 / $150 / $250);
3. a second, category-specific qualifying action to repeat weekly;
4. a hold of 30–60 days (longer for younger protocols) so activity spans more
   than one snapshot;
5. a check of the protocol's own points or rewards page, claiming only from a
   link it publishes, never paying to claim;
6. a risk read of the protocol's own docs before adding more capital;
7. a farm log of wallet, dates and transactions.

Each step states what it costs and how long it takes. No step promises a
reward, a dollar amount from the protocol, or a guaranteed airdrop: the plan is
how to be a real user of the protocol, which is what any future distribution
would measure.

## Files

- `main.ts` — entrypoint: reads the snapshot, writes `board.json`, `data.js`,
  copies `dashboard/` and `screenshots/`, writes `dossier.json`.
- `lib/model.ts` — the eligibility rule, the value function, the farm plans,
  the board builder and the gate's own checks.
- `dashboard/` — the page: `index.html`, `app.css`, `app.js`. Static, no
  network, no framework. Sortable, searchable, filterable by category and
  chain, a watchlist-only toggle, a live-token tab, and a detail drawer per
  protocol with its model breakdown and farm plan.
- `vendor/makefun-board.ts` — make.fun's dossier library, vendored as shipped.
