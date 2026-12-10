# Token Radar // Pre-Token Launch Valuation & Farm Terminal

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Tyo-106/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Tyo-106/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

An offline, deterministic token launch radar built for make.fun's **Build the best token launch radar** (`token-radar-01`) bounty.

The program reads the sealed DefiLlama protocol snapshot (`snapshot.json`), separates protocols that already trade from those recording no token, filters out wrapped/staked/bridged/CEX/versioned/live-sibling artifacts, calibrates empirical category multiples directly from the snapshot's live-token protocols, ranks **191 pre-token protocols** (covering **40/40** of the sealed watchlist plus **151** extended and early-stage discoveries), generates concrete 5-step risk-labeled farm playbooks, and ships a static dark research-terminal dashboard that renders with zero network access.

## Repository Structure

```text
.
├── main.ts                  # Node 22 entrypoint (stdlib only, deterministic, erasable TS)
├── lib/model.ts             # Universe filter, Hierarchical Empirical Bayes model, 5-factor score, farm engine
├── vendor/makefun-board.ts  # Unmodified dossier builder from the official token-radar-01 kit
├── dashboard/               # Static offline research terminal (total < 65,536 B uncut in dossier.json)
│   ├── index.html           # Semantic accessible shell (zero network URLs)
│   ├── app.css              # Dark greenish-black terminal theme (tabular numerals, responsive)
│   ├── model-audit.js       # Client-side formula verifier and live sensitivity sandbox
│   └── app.js               # Interactive board, filters, sorting, dossier view, live comps, methodology
├── screenshots/             # Real 1440x900 captures from the final built dashboard
│   ├── 1-board.png          # Main radar terminal cockpit
│   ├── 2-detail.png         # Full protocol dossier (#1 Polymarket International)
│   └── 3-filtered.png       # Multi-filter view (Watchlist + Ready Now + Score >= 65 + Ethereum)
├── LICENSE                  # MIT License (SPDX-License-Identifier: MIT)
└── README.md
```

## Methodology & Auditability

Every calculation is deterministic, uses zero hardcoded protocol names, and can be audited directly inside the dashboard (`Protocol Dossier`, `Live Comps`, and `Methodology & Sandbox` tabs):

1. **Universe Partition (758 total protocols in snapshot `2026-11-14`)**:
   - **416 Live-Token Protocols** (`mcap_usd`, `gecko_id`, or `symbol` present): strictly separated from the pre-token board; the **128** with positive `mcap_usd` calibrate empirical `MCap / TVL` comps.
   - **151 Excluded Pre-Token Artifacts**: non-watchlist `CEX`, `Bridge` / `Canonical Bridge` / `Cross Chain Bridge`, `Liquid Staking` / `Liquid Restaking` / `Restaked BTC`, versioned pools (`V2`, `2.0`, etc.), `wrapped`/`staked`/`staking`-named products, exchange-branded products, and algorithmic live-token sibling products (e.g., `gmx-solana` -> `gmx-evm`, `solv-strategies` -> `solv-basis-trading`).
   - **191 Ranked Pre-Token Protocols**: all **40/40** sealed watchlist protocols (`>= $50M` TVL) plus **151** extended and early-stage pre-token protocols (`$5M+` TVL). Watchlist protocols sharing a slug root with a live-token sibling (such as `mezo-earn` vs `mezo-bridge`) remain covered with an explicit `28%` caution haircut and amber warning.

2. **Comps-Calibrated Implied Launch Value**:
   ```text
   Implied Launch Value = EffectiveTVL
     × ShrunkCategoryMultiple
     × CaptureFactor
     × GrowthMultiplier
     × MaturityMultiplier
     × ChainMultiplier
     × SiblingMultiplier
   ```
   - **Effective TVL**: linear up to `$500M`, mild concavity (`exponent = 0.88`) above `$500M` so pass-through mega-vaults do not linearly crowd out native protocols.
   - **Hierarchical Empirical Bayes Comps**: winsorizes live `MCap / TVL` ratios to `[3%, 180%]`, shrinks 6 sector families toward the global live median (`21.4%`, `k = 4`), then shrinks categories with `>= 2` live peers toward their sector family (`k = 5`).
   - **Capture Factor**: adjusts pass-through curation/wrapping TVL (`Risk Curators 45%`, `Onchain Capital Allocator 55%`, `Stablecoin Wrapper 45%`) relative to native protocol liquidity (`100%`) and high-velocity trading rails (`Derivatives`/`Prediction Market 115%`, `Dexs 105%`).
   - **7d Momentum, Maturity & Multi-Chain Multipliers**: log-dampened `change_7d` (`0.72x–1.40x`), pre-TGE operating-age curve (`0.74x–1.08x`, neutral `365d` baseline when `listed_at` is null), and multi-chain distribution factor (`1.00x–1.14x`).

3. **5-Factor Radar Readiness Score (0–100)**:
   - **Scale (25%)** · **Activity Proxy (20%)** · **Sector Comps (20%)** · **Maturity (15%)** · **Token Readiness (20%)**.

4. **Data Limitations & Non-Guarantee Notice**:
   - DefiLlama records showing no token (`gecko_id`, `symbol`, `mcap_usd` all `null`) are not proof that a protocol has no token or will launch one.
   - The sealed snapshot provides `tvl_usd`, `change_7d`, `chains`, `category`, and `listed_at`; fees, revenue, and trading volume are absent and proxied via 7d TVL velocity and chain breadth.
   - Farm plans state realistic capital, chain-aware gas costs, time commitments, and risk tiers (`LOW` / `MED` / `HIGH`), and make **no promise of airdrops or profits**.

## Run Locally

Requires **Node.js 22.18+** (or Node 24/26) with zero package installs:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

Outputs written to `out/`:
- `out/board.json` — 191 ranked pre-token rows with implied values, valuation trace, 5-factor scores, and 5-step farm plans
- `out/data.js` — offline payload consumed by `out/dashboard/index.html`
- `out/dashboard/` — static zero-network dashboard (`open out/dashboard/index.html`)
- `out/screenshots/` — 3 verified `1440x900` PNG captures
- `out/dossier.json` — canonical dossier generated via `vendor/makefun-board.ts`

## License

MIT — see [LICENSE](LICENSE).
