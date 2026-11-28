# Token Radar

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/c/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/aaa12138000-design/token-radar/rank.svg)](https://make.fun/c/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/aaa12138000-design/token-radar/reward.svg)](https://make.fun/c/token-radar-01)

A token launch radar: it ranks the protocols whose token does **not exist yet**
by the implied value of a token they might one day issue, and shows a reader how
to farm each one. Built for the [make.fun token launch radar
competition](https://make.fun/c/token-radar-01).

> If the repository is created under a different name, update the three badge
> URLs above to that name before submitting.

## What it does

`main.ts` (Node 22, standard library only) reads the sealed DefiLlama snapshot
at `/input/snapshot.json` and writes:

- `board.json` — 198 pre-token protocols, ranked 1–198 by implied value, each
  with a seven-step farm plan.
- `data.js` — the same board, compact, for the dashboard.
- `dashboard/` — the page: a sortable, searchable board with category and chain
  filters, a watchlist-only toggle, a live-token tab, and a detail drawer per
  protocol with its model breakdown and farm plan. Static, no network.
- `screenshots/` — the board, a protocol detail view, and a filtered view.
- `dossier.json` — the dashboard's dossier, built with make.fun's vendored
  library, byte for byte what the scorer rebuilds.

## The model (radar-2)

Full design note: [`MODEL.md`](MODEL.md).

**Eligibility.** A protocol is ranked only when its token does not exist yet,
by the watchlist's own test, applied to the whole board: no token recorded
(`mcap_usd`, `gecko_id`, `symbol` all null), and not a wrapped, staked or
bridged product of a token that already trades (category, name and
exchange-prefix rules). That keeps Binance staked ETH, WBTC, Coinbase Bridge
and USDT0 out of the ranking — they are Bitcoin, ETH and USDT in another form,
not launches waiting to happen. All 40 watchlist protocols pass the test, so
coverage is complete by construction; the board adds every other eligible
pre-token protocol in the snapshot (158 early rows).

**Implied value.** One function of three snapshot figures, no name
special-cased:

```
implied = round( tvl_usd x multiple(tvl_usd)
                 x (1 + clamp(change_7d, -60, 120) / 100 x 0.5)
                 x (0.6 + min(age_days, 1095) / 1095 x 0.4) )
```

`multiple(tvl_usd)` is 0.32 below $100M of TVL, 0.25 from $100M to $1B, and
0.20 at $1B and above. Age is the time since DefiLlama first listed the
protocol; a missing listing date uses 365 days. The dashboard recomputes each
row from the same figures and says whether its number matches the board's.

**Farm plans.** Seven steps per protocol, derived from its own category,
chains, TVL and age: a fresh wallet, the category's main action with capital
sized by TVL tier, a weekly qualifying action, a 30–60 day hold, a check of the
protocol's own points page, a risk read of its docs, and a farm log. Each step
states what it costs and how long it takes. No step promises a reward or a
guaranteed airdrop.

Protocols whose token already trades are never ranked; the dashboard shows the
largest 24 of them separately, with their market caps.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
node ../verify-token-radar.mjs out   # the gate's seven rows, checked locally (kept beside the repo)
```

The program runs twice in grading and both runs must write the same bytes; it
is deterministic — no clock, no randomness, no network.

## Layout

```
main.ts                  entrypoint
lib/model.ts             eligibility, value model, farm plans, board builder
vendor/makefun-board.ts  make.fun's dossier library, vendored as shipped
dashboard/               index.html, app.css, app.js (static, no network)
screenshots/              1-board.png, 2-detail.png, 3-filtered.png
MODEL.md                 the design note
```

Implied value is a model, not a promise and not a price. Nothing here is
investment advice.
