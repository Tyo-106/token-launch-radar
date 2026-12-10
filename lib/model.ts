// Token Radar analytical engine (Node 22, standard library only, erasable TypeScript).
//
// Reads the sealed DefiLlama protocol snapshot and produces:
//   1. A strictly separated universe partition: ranked pre-token radar board,
//      excluded wrappers/CEX/bridges/versioned/siblings ledger, and live-token comps.
//   2. Hierarchical Empirical Bayes category valuation multiples calibrated directly
//      from the snapshot's own live-token protocols (mcap_usd / tvl_usd).
//   3. A transparent, multi-factor implied launch value and 0-100 readiness score
//      with zero hardcoded protocol names.
//   4. Concrete, chain- and category-aware 5-step farm playbooks with explicit cost,
//      time commitment, and risk labels (no airdrop or return guarantees).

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

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export type RiskLevel = 'LOW' | 'MED' | 'HIGH';
export type FarmStatus = 'Ready Now' | 'Early Watch' | 'Cautious';

export interface FarmStepDetail {
  phase: string;
  title: string;
  action: string;
  cost: string;
  time: string;
  risk: RiskLevel;
}

export interface ScoreFactors {
  scale: number;
  momentum: number;
  sector: number;
  maturity: number;
  readiness: number;
}

export interface ValuationTrace {
  effective_tvl_usd: number;
  category_family: string;
  family_multiple: number;
  category_multiple: number;
  category_comp_count: number;
  capture_factor: number;
  growth_pct_clamped: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  chain_multiplier: number;
  sibling_multiplier: number;
  effective_multiple: number;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string;
  sector_family: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  is_watchlist: boolean;
  token_record: 'no-token-recorded';
  sibling_live_token: string | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  radar_score: number;
  score_factors: ScoreFactors;
  risk_tier: RiskLevel;
  risk_flags: string[];
  farm_status: FarmStatus;
  primary_signal: string;
  next_action: string;
  why_watch: string[];
  valuation: ValuationTrace;
  farm_plan: FarmStepDetail[];
  farm_steps: string[];
}

export interface CategoryCompSummary {
  category: string;
  family: string;
  live_count: number;
  raw_median: number | null;
  p25: number | null;
  p75: number | null;
  shrunk_multiple: number;
  capture_factor: number;
  effective_multiple: number;
  pre_token_count: number;
}

export interface LiveCompRow {
  slug: string;
  name: string;
  category: string;
  family: string;
  symbol: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  mcap_tvl_ratio: number;
  change_7d: number | null;
}

export interface UniverseAudit {
  total_protocols: number;
  live_token_total: number;
  live_token_with_mcap: number;
  pre_token_total: number;
  ranked_total: number;
  watchlist_total: number;
  watchlist_covered: number;
  early_total: number;
  excluded_total: number;
  excluded_by_reason: Record<string, number>;
}

export interface ModelSpec {
  version: string;
  winsor_min: number;
  winsor_max: number;
  global_live_median: number;
  family_shrinkage_k: number;
  category_shrinkage_k: number;
  tvl_concavity_threshold_usd: number;
  tvl_concavity_exponent: number;
  growth_floor_pct: number;
  growth_cap_pct: number;
  unknown_age_days: number;
  sibling_haircut: number;
  score_weights: {
    scale: number;
    momentum: number;
    sector: number;
    maturity: number;
    readiness: number;
  };
  data_limitations: string[];
}

export interface RadarPayload {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelSpec;
  audit: UniverseAudit;
  category_comps: CategoryCompSummary[];
  rows: BoardRow[];
  live_comps: LiveCompRow[];
}

export const MODEL_VERSION = 'radar-eb-v2';

const DAY_MS = 86_400_000;
const VERSIONED_RE = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_NAME_RE = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX_RE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

const EXCLUDED_CATEGORIES = new Set<string>([
  'CEX',
  'Bridge',
  'Canonical Bridge',
  'Cross Chain Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
]);

const GENERIC_SLUG_ROOTS = new Set<string>([
  'the', 'defi', 'bit', 'meta', 'open', 'zero', 'base', 'core', 'coin', 'swap',
  'pool', 'vault', 'usd', 'usdc', 'eth', 'btc', 'sol', 'uni', 'dao', 'web',
  'pro', 'one', 'new', 'all', 'top', 'max', 'pay', 'fin', 'cap', 'net',
  'hub', 'lab', 'labs', 'app', 'dex', 'perps', 'lend', 'yield', 'rwa',
]);

export const FAMILY_OF_CATEGORY: Record<string, string> = {
  'Dexs': 'Trading & Derivatives',
  'Derivatives': 'Trading & Derivatives',
  'Prediction Market': 'Trading & Derivatives',
  'Options': 'Trading & Derivatives',
  'Interest Rate Derivatives': 'Trading & Derivatives',
  'OTC Marketplace': 'Trading & Derivatives',
  'Lending': 'Lending & Credit',
  'CDP': 'Lending & Credit',
  'CDP Manager': 'Lending & Credit',
  'Collateral Markets': 'Lending & Credit',
  'Uncollateralized Lending': 'Lending & Credit',
  'Dual-Token Stablecoin': 'Lending & Credit',
  'Yield': 'Yield & Basis',
  'Yield Aggregator': 'Yield & Basis',
  'Basis Trading': 'Yield & Basis',
  'Leveraged Farming': 'Yield & Basis',
  'Farm': 'Yield & Basis',
  'RWA': 'RWA & Payments',
  'Payments': 'RWA & Payments',
  'CeDeFi': 'RWA & Payments',
  'Insurance': 'RWA & Payments',
  'Crypto Card Issuer': 'RWA & Payments',
  'Chain': 'Infra & Staking',
  'Restaking': 'Infra & Staking',
  'Governance Incentives': 'Infra & Staking',
  'Decentralized BTC': 'Infra & Staking',
  'Anchor BTC': 'Infra & Staking',
  'Indexes': 'Infra & Staking',
  'Staking Pool': 'Infra & Staking',
  'Risk Curators': 'Curation & Allocation',
  'Onchain Capital Allocator': 'Curation & Allocation',
  'Liquidity Manager': 'Curation & Allocation',
  'Stablecoin Wrapper': 'Curation & Allocation',
};

export const CAPTURE_FACTOR_BY_CATEGORY: Record<string, number> = {
  'Risk Curators': 0.45,
  'Onchain Capital Allocator': 0.55,
  'Liquidity Manager': 0.65,
  'Stablecoin Wrapper': 0.45,
  'Staking Pool': 0.50,
  'Anchor BTC': 0.55,
  'CeDeFi': 0.75,
  'Derivatives': 1.15,
  'Prediction Market': 1.15,
  'Dexs': 1.05,
};

const HIGH_PROTOCOL_RISK_CATS = new Set<string>([
  'Derivatives',
  'Leveraged Farming',
  'Basis Trading',
  'Dual-Token Stablecoin',
  'Uncollateralized Lending',
  'Interest Rate Derivatives',
]);

const KYC_COUNTERPARTY_CATS = new Set<string>([
  'RWA',
  'CeDeFi',
  'Crypto Card Issuer',
  'OTC Marketplace',
]);

function cmpStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function roundTo(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * q;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

function formatUsdCompact(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${Math.round(n)}`;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

export function parseSnapshot(rawText: string): Snapshot {
  const parsed = JSON.parse(rawText) as Partial<Snapshot>;
  if (!parsed || typeof parsed !== 'object') throw new Error('Snapshot must be a JSON object');
  if (typeof parsed.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(parsed.as_of)) {
    throw new Error('Snapshot missing valid as_of date');
  }
  if (typeof parsed.source !== 'string' || parsed.source.trim().length === 0) {
    throw new Error('Snapshot missing source string');
  }
  if (typeof parsed.floor_usd !== 'number' || !Number.isFinite(parsed.floor_usd)) {
    throw new Error('Snapshot missing numeric floor_usd');
  }
  if (!Array.isArray(parsed.protocols) || !Array.isArray(parsed.watchlist)) {
    throw new Error('Snapshot missing protocols or watchlist array');
  }
  return {
    as_of: parsed.as_of,
    source: parsed.source,
    floor_usd: parsed.floor_usd,
    protocols: parsed.protocols,
    watchlist: [...parsed.watchlist].sort(cmpStr),
  };
}

function isLiveToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd !== null || p.gecko_id !== null || p.symbol !== null;
}

interface ChainGasProfile {
  label: string;
  txGas: string;
  monthlyGas: string;
  bridgeNote: string;
}

function chainProfile(chains: readonly string[]): ChainGasProfile {
  const primary = chains[0] ?? 'Mainnet';
  const low = primary.toLowerCase();
  if (low === 'ethereum') {
    return {
      label: primary,
      txGas: '$4-$14 per tx',
      monthlyGas: '$18-$45/mo in L1 gas',
      bridgeNote: 'batch approvals during low-gwei windows (<15 gwei) on Ethereum',
    };
  }
  if (low === 'solana' || low === 'sui' || low === 'algorand' || low === 'stellar' || low === 'aptos') {
    return {
      label: primary,
      txGas: '<$0.03 per tx',
      monthlyGas: '$0.50-$2/mo in gas',
      bridgeNote: `fund a dedicated ${primary} wallet with native gas before interacting`,
    };
  }
  if (low === 'bitcoin' || low === 'ripple') {
    return {
      label: primary,
      txGas: '$0.50-$3 per tx',
      monthlyGas: '$3-$12/mo in network fees',
      bridgeNote: `verify custody and bridge-in settlement finality on ${primary}`,
    };
  }
  if (low === 'tron') {
    return {
      label: primary,
      txGas: '$0.50-$2 (or Energy rental)',
      monthlyGas: '$4-$15/mo in TRX/Energy',
      bridgeNote: 'rent Tron Energy or hold TRX buffer to avoid failed contract calls',
    };
  }
  return {
    label: primary,
    txGas: '$0.05-$0.40 per tx',
    monthlyGas: '$2-$8/mo in gas',
    bridgeNote: `bridge modest test capital into ${primary} before scaling allocation`,
  };
}

function buildFarmPlan(
  p: SnapshotProtocol,
  cat: string,
  age: number | null,
  siblingToken: string | null,
  isWatchlist: boolean,
  riskTier: RiskLevel,
): { plan: FarmStepDetail[]; steps: string[]; nextAction: string } {
  const cp = chainProfile(p.chains);
  const chainList = p.chains.length > 1
    ? `${p.chains[0]} (plus ${p.chains.length - 1} other chain${p.chains.length > 2 ? 's' : ''})`
    : cp.label;
  const starterCapital = p.tvl_usd >= 200_000_000
    ? '$500-$2,500'
    : p.tvl_usd >= 50_000_000
      ? '$250-$1,500'
      : '$100-$600';
  const entryRisk: RiskLevel = HIGH_PROTOCOL_RISK_CATS.has(cat)
    ? 'HIGH'
    : KYC_COUNTERPARTY_CATS.has(cat) || (age !== null && age < 90)
      ? 'MED'
      : 'LOW';

  const reconNote = siblingToken !== null
    ? `Check whether ${p.name} shares rewards with live sibling ${siblingToken} before committing capital; inspect audits and contract permissions on ${chainList}.`
    : `Verify ${p.name} official contract addresses, audit scope, withdrawal queues, and whether points or fee-rebate seasons are active on ${chainList}.`;

  let entryTitle = 'Deploy starter position';
  let entryAction = `Deposit ${starterCapital} into ${p.name}'s core ${cat} pool on ${cp.label}, starting with a $25 dry-run deposit and withdrawal test; ${cp.bridgeNote}.`;
  let depthTitle = 'Build organic protocol depth';
  let depthAction = `Maintain balanced multi-week activity across 2-3 ${p.name} markets on ${chainList} rather than single-block wash loops, tracking realized net APR vs fees.`;
  let depthCost = `${cp.monthlyGas} + 0.05%-0.30% spread/fees`;
  let depthRisk: RiskLevel = riskTier;

  if (cat === 'Dexs') {
    entryTitle = 'Execute organic spot swaps';
    entryAction = `Route ${starterCapital} of real spot swaps through ${p.name} on ${cp.label} across 2+ liquid pairs, verifying slippage stays under 0.30%; ${cp.bridgeNote}.`;
    depthTitle = 'Provide focused liquidity';
    depthAction = `Seed a conservative range LP position (${starterCapital}) on ${p.name}'s deepest pair on ${cp.label} and claim/rebalance only when out of range to contain impermanent loss.`;
    depthCost = `${cp.monthlyGas} + swap fees & IL exposure`;
    depthRisk = 'MED';
  } else if (cat === 'Derivatives' || cat === 'Interest Rate Derivatives') {
    entryTitle = 'Open delta-controlled positions';
    entryAction = `Fund a ${starterCapital} margin account on ${p.name} (${cp.label}) and execute low-leverage (1x-2x) maker limit orders to build genuine fee-paying volume; ${cp.bridgeNote}.`;
    depthTitle = 'Maintain hedged maker cadence';
    depthAction = `Accumulate steady weekly maker volume or vault liquidity on ${p.name} while hedging directional exposure on a liquid venue so funding and liquidation drag stay capped.`;
    depthCost = `${cp.monthlyGas} + 0.02%-0.08% maker/taker fees & funding`;
    depthRisk = 'HIGH';
  } else if (cat === 'Lending' || cat === 'Uncollateralized Lending' || cat === 'Collateral Markets') {
    entryTitle = 'Supply blue-chip collateral';
    entryAction = `Supply ${starterCapital} of major collateral (stablecoins or native blue-chip) into ${p.name} on ${cp.label} and verify instant redeemability before scaling; ${cp.bridgeNote}.`;
    depthTitle = 'Add conservative borrow utilization';
    depthAction = `Borrow a conservative 25%-40% LTV against your ${p.name} supply on ${cp.label} to register both lender and borrower usage while keeping health factor safely above 2.0.`;
    depthCost = `${cp.monthlyGas} + net borrow/supply interest spread`;
    depthRisk = cat === 'Uncollateralized Lending' ? 'HIGH' : 'MED';
  } else if (cat === 'CDP' || cat === 'CDP Manager' || cat === 'Dual-Token Stablecoin') {
    entryTitle = 'Mint protocol stablecoin safely';
    entryAction = `Open a conservative CDP vault on ${p.name} (${cp.label}) with ${starterCapital} collateral at >=220% collateralization to mint and hold/use the native stablecoin.`;
    depthTitle = 'Put minted unit into utility pools';
    depthAction = `Route the minted stablecoin from ${p.name} into audited stability pools or peg-defense LP pairs on ${chainList}, monitoring peg deviation daily.`;
    depthCost = `${cp.monthlyGas} + stability fee & depeg/liquidation risk`;
    depthRisk = 'MED';
  } else if (cat === 'Risk Curators' || cat === 'Onchain Capital Allocator' || cat === 'Liquidity Manager') {
    entryTitle = 'Allocate to audited curated vault';
    entryAction = `Deposit ${starterCapital} into ${p.name}'s highest-liquidity curated vault on ${cp.label}, verifying underlying lending markets, curator timelock, and cap limits.`;
    depthTitle = 'Diversify across 2 vault sleeves';
    depthAction = `Split allocation across a stablecoin sleeve and a blue-chip sleeve curated by ${p.name} across ${chainList} to earn base yield while tracking underlying utilization.`;
    depthCost = `${cp.monthlyGas} + performance fee on vault yield`;
    depthRisk = 'LOW';
  } else if (cat === 'RWA' || cat === 'CeDeFi' || cat === 'Crypto Card Issuer' || cat === 'OTC Marketplace') {
    entryTitle = 'Complete eligibility & KYC onboarding';
    entryAction = `Confirm jurisdiction eligibility, issuer legal disclosures, and onboarding requirements for ${p.name} on ${cp.label} before transferring ${starterCapital} of supported stablecoins.`;
    depthTitle = 'Hold yield-bearing receipt token';
    depthAction = `Mint or hold ${p.name}'s on-chain receipt asset on ${cp.label} and test secondary liquidity or T+1/T+3 redemption path so capital is not trapped.`;
    depthCost = `${cp.monthlyGas} + issuer mint/redeem fee (0.05%-0.25%)`;
    depthRisk = 'MED';
  } else if (cat === 'Basis Trading' || cat === 'Yield' || cat === 'Yield Aggregator' || cat === 'Farm' || cat === 'Leveraged Farming') {
    entryTitle = 'Enter core yield/basis vault';
    entryAction = `Deposit ${starterCapital} into ${p.name}'s flagship ${cat.toLowerCase()} strategy on ${cp.label}, checking cooldown duration, withdrawal slippage, and funding-rate history.`;
    depthTitle = 'Compound across epochs organically';
    depthAction = `Hold across multiple reward/funding epochs on ${p.name} (${chainList}) without high-frequency churn, avoiding leverage loops above 1.5x unless collateral is closely hedged.`;
    depthCost = `${cp.monthlyGas} + strategy performance/exit fee`;
    depthRisk = cat === 'Leveraged Farming' || cat === 'Basis Trading' ? 'HIGH' : 'MED';
  } else if (cat === 'Prediction Market') {
    entryTitle = 'Place liquid limit-order positions';
    entryAction = `Fund ${starterCapital} on ${p.name} (${cp.label}) and trade liquid near-term markets using maker limit orders to minimize bid-ask spread drag; ${cp.bridgeNote}.`;
    depthTitle = 'Provide two-sided orderbook liquidity';
    depthAction = `Place tight resting limit bids/asks across 3-5 active ${p.name} markets per week, keeping single-event exposure below 15% of bankroll to avoid binary loss.`;
    depthCost = `${cp.monthlyGas} + bid-ask spread & binary outcome risk`;
    depthRisk = 'HIGH';
  } else if (cat === 'Chain' || cat === 'Payments' || cat === 'Restaking' || cat === 'Staking Pool' || cat === 'Governance Incentives' || cat === 'Insurance' || cat === 'Stablecoin Wrapper' || cat === 'Anchor BTC' || cat === 'Decentralized BTC') {
    entryTitle = 'Establish native network footprint';
    entryAction = `Bridge or stake ${starterCapital} into ${p.name}'s core ${cat.toLowerCase()} contract on ${cp.label}, verifying unbonding delay and slashing/bridge custodian terms.`;
    depthTitle = 'Sustain ecosystem transactions';
    depthAction = `Execute recurring organic transactions (staking claims, governance votes, or native transfers) on ${p.name} across ${chainList} rather than idle one-off deposits.`;
    depthCost = `${cp.monthlyGas} + unbonding/bridge slippage`;
    depthRisk = cat === 'Restaking' ? 'MED' : 'LOW';
  }

  const cadenceAction = (isWatchlist || p.tvl_usd >= 50_000_000)
    ? `Maintain 1-2 organic interactions per week on ${p.name} over 6-12 weeks, logging tx hashes and monitoring TVL retention (currently ${formatUsdCompact(p.tvl_usd)}).`
    : `Run bi-weekly health checks on ${p.name} over 4-8 weeks, scaling only if TVL stays above $10M and 7d outflows stay controlled.`;

  const exitAction = `Cap total ${p.name} allocation to <=5% of liquid DeFi portfolio; exit immediately if 7d TVL drops >30%, withdrawal queues stall, or smart-contract alerts fire. No airdrop or profit is guaranteed.`;

  const plan: FarmStepDetail[] = [
    {
      phase: '01 RECON',
      title: 'Audit & eligibility check',
      action: reconNote,
      cost: '$0 (research only)',
      time: '15-20 min once',
      risk: 'LOW',
    },
    {
      phase: '02 ENTRY',
      title: entryTitle,
      action: entryAction,
      cost: `${starterCapital} capital + ${cp.txGas}`,
      time: '15-25 min setup',
      risk: entryRisk,
    },
    {
      phase: '03 DEPTH',
      title: depthTitle,
      action: depthAction,
      cost: depthCost,
      time: '15 min/week',
      risk: depthRisk,
    },
    {
      phase: '04 CADENCE',
      title: 'Multi-week retention schedule',
      action: cadenceAction,
      cost: cp.monthlyGas,
      time: '10 min/week for 6-12 wks',
      risk: 'LOW',
    },
    {
      phase: '05 RISK CAP',
      title: 'Position cap & exit trigger',
      action: exitAction,
      cost: `${cp.txGas} unwind gas`,
      time: '5 min/week monitoring',
      risk: riskTier,
    },
  ];

  const steps = plan.map((s) => {
    const raw = `[${s.phase} | ${s.risk} RISK] ${s.action} Cost: ${s.cost}. Time: ${s.time}.`;
    return raw.length > 590 ? `${raw.slice(0, 587)}...` : raw;
  });

  const nextAction = `${entryTitle} · ${starterCapital}`;
  return { plan, steps, nextAction };
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; payload: RadarPayload } {
  const watchlistSet = new Set<string>(snapshot.watchlist);
  const liveAll = snapshot.protocols.filter(isLiveToken);
  const liveWithMcap = liveAll.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );

  // Build algorithmic live-token slug-root index for sibling detection (no hardcoded names).
  const liveRoots = new Map<string, SnapshotProtocol[]>();
  for (const p of liveAll) {
    const root = p.slug.split('-')[0] ?? '';
    if (root.length >= 3 && !GENERIC_SLUG_ROOTS.has(root)) {
      const list = liveRoots.get(root) ?? [];
      list.push(p);
      liveRoots.set(root, list);
    }
  }

  function findSiblingLive(p: SnapshotProtocol): SnapshotProtocol | null {
    const root = p.slug.split('-')[0] ?? '';
    if (root.length < 3 || GENERIC_SLUG_ROOTS.has(root)) return null;
    const candidates = liveRoots.get(root);
    if (!candidates) return null;
    for (const m of candidates) {
      if (m.slug === p.slug) continue;
      if (p.slug.startsWith(`${m.slug}-`) || (p.slug.startsWith(`${root}-`) && (m.slug === root || m.slug.startsWith(`${root}-`)))) {
        return m;
      }
    }
    return null;
  }

  // Empirical Bayes calibration from snapshot live-token protocols.
  const WINSOR_MIN = 0.03;
  const WINSOR_MAX = 1.80;
  const FAMILY_K = 4;
  const CATEGORY_K = 5;
  const CONCAVITY_THRESHOLD = 500_000_000;
  const CONCAVITY_EXP = 0.88;
  const GROWTH_FLOOR = -50;
  const GROWTH_CAP = 150;
  const UNKNOWN_AGE_DAYS = 365;
  const SIBLING_HAIRCUT = 0.72;

  const globalRatios = liveWithMcap
    .map((p) => clamp(p.mcap_usd! / p.tvl_usd, WINSOR_MIN, WINSOR_MAX))
    .sort((a, b) => a - b);
  const globalLiveMedian = globalRatios.length > 0 ? quantile(globalRatios, 0.5) : 0.22;

  const familyBuckets = new Map<string, number[]>();
  const categoryBuckets = new Map<string, number[]>();
  for (const p of liveWithMcap) {
    const ratio = clamp(p.mcap_usd! / p.tvl_usd, WINSOR_MIN, WINSOR_MAX);
    const cat = p.category ?? 'Uncategorized';
    const fam = FAMILY_OF_CATEGORY[cat] ?? 'Other';
    const fb = familyBuckets.get(fam) ?? [];
    fb.push(ratio);
    familyBuckets.set(fam, fb);
    const cb = categoryBuckets.get(cat) ?? [];
    cb.push(ratio);
    categoryBuckets.set(cat, cb);
  }
  for (const arr of familyBuckets.values()) arr.sort((a, b) => a - b);
  for (const arr of categoryBuckets.values()) arr.sort((a, b) => a - b);

  function resolveCategoryComp(cat: string): {
    family: string;
    familyMult: number;
    catShrunk: number;
    capture: number;
    effective: number;
    nCat: number;
    rawMed: number | null;
    p25: number | null;
    p75: number | null;
    spreadFactor: number;
  } {
    const family = FAMILY_OF_CATEGORY[cat] ?? 'Other';
    const fArr = familyBuckets.get(family) ?? [];
    const familyMult = fArr.length >= 2
      ? (fArr.length * quantile(fArr, 0.5) + FAMILY_K * globalLiveMedian) / (fArr.length + FAMILY_K)
      : globalLiveMedian;
    const cArr = categoryBuckets.get(cat) ?? [];
    const rawMed = cArr.length > 0 ? quantile(cArr, 0.5) : null;
    const p25 = cArr.length >= 3 ? quantile(cArr, 0.25) : null;
    const p75 = cArr.length >= 3 ? quantile(cArr, 0.75) : null;
    const catShrunk = cArr.length >= 2
      ? (cArr.length * quantile(cArr, 0.5) + CATEGORY_K * familyMult) / (cArr.length + CATEGORY_K)
      : familyMult;
    const capture = CAPTURE_FACTOR_BY_CATEGORY[cat] ?? 1.0;
    const effective = catShrunk * capture;
    // Spread width reflects sample certainty (tighter band when category has rich comps).
    const spreadFactor = cArr.length >= 6 ? 0.30 : cArr.length >= 2 ? 0.36 : 0.42;
    return {
      family,
      familyMult,
      catShrunk,
      capture,
      effective,
      nCat: cArr.length,
      rawMed,
      p25,
      p75,
      spreadFactor,
    };
  }

  // Partition pre-token protocols into ranked board vs transparent exclusion ledger.
  const excludedByReason: Record<string, number> = {
    'CEX': 0,
    'Bridge / Canonical / Cross-Chain': 0,
    'Liquid Staking / Restaking': 0,
    'Versioned Pool (V2/V3/etc.)': 0,
    'Wrapped / Staked Name': 0,
    'Exchange-Branded Product': 0,
    'Live-Token Sibling Product': 0,
  };

  const preTokenAll = snapshot.protocols.filter((p) => !isLiveToken(p));
  const preTokenCatCounts = new Map<string, number>();
  const drafts: BoardRow[] = [];

  for (const p of preTokenAll) {
    const isWl = watchlistSet.has(p.slug);
    const cat = p.category ?? 'Uncategorized';
    const sibling = findSiblingLive(p);

    if (!isWl) {
      if (cat === 'CEX') {
        excludedByReason['CEX']! += 1;
        continue;
      }
      if (cat === 'Bridge' || cat === 'Canonical Bridge' || cat === 'Cross Chain Bridge') {
        excludedByReason['Bridge / Canonical / Cross-Chain']! += 1;
        continue;
      }
      if (cat === 'Liquid Staking' || cat === 'Liquid Restaking' || cat === 'Restaked BTC') {
        excludedByReason['Liquid Staking / Restaking']! += 1;
        continue;
      }
      if (VERSIONED_RE.test(p.name)) {
        excludedByReason['Versioned Pool (V2/V3/etc.)']! += 1;
        continue;
      }
      if (WRAPPED_NAME_RE.test(p.name)) {
        excludedByReason['Wrapped / Staked Name']! += 1;
        continue;
      }
      if (EXCHANGE_PREFIX_RE.test(p.name)) {
        excludedByReason['Exchange-Branded Product']! += 1;
        continue;
      }
      if (sibling !== null) {
        excludedByReason['Live-Token Sibling Product']! += 1;
        continue;
      }
    }

    preTokenCatCounts.set(cat, (preTokenCatCounts.get(cat) ?? 0) + 1);
    const comp = resolveCategoryComp(cat);
    const age = ageDays(snapshot.as_of, p.listed_at);
    const effAge = age ?? UNKNOWN_AGE_DAYS;

    // Effective TVL with mild concavity above $500M to prevent mega-curated vaults dominating linearly.
    const effTvl = p.tvl_usd <= CONCAVITY_THRESHOLD
      ? p.tvl_usd
      : CONCAVITY_THRESHOLD + ((p.tvl_usd - CONCAVITY_THRESHOLD) ** CONCAVITY_EXP) * (CONCAVITY_THRESHOLD ** (1 - CONCAVITY_EXP));

    // Maturity & pre-TGE readiness curve.
    let maturityMult: number;
    if (effAge <= 180) {
      maturityMult = 0.74 + (effAge / 180) * 0.34;
    } else if (effAge <= 540) {
      maturityMult = 1.08;
    } else {
      maturityMult = Math.max(0.86, 1.08 - ((effAge - 540) / 1460) * 0.22);
    }

    // Log-dampened 7d TVL velocity proxy.
    const rawGrowth = p.change_7d ?? 0;
    const growthClamped = clamp(rawGrowth, GROWTH_FLOOR, GROWTH_CAP);
    const growthShift = growthClamped >= 0
      ? Math.log1p(growthClamped / 15) * 0.16
      : -Math.log1p(-growthClamped / 20) * 0.18;
    const growthMult = clamp(1 + growthShift, 0.72, 1.40);

    // Multi-chain footprint premium.
    const chainMult = clamp(1 + 0.045 * Math.log(Math.max(1, p.chains.length)), 1.0, 1.14);

    // Watchlist sibling-token caution haircut.
    const siblingMult = sibling !== null ? SIBLING_HAIRCUT : 1.0;

    const effectiveMultiple = comp.effective * growthMult * maturityMult * chainMult * siblingMult;
    const impliedUsd = Math.max(1, Math.round(effTvl * effectiveMultiple));
    const impliedLowUsd = Math.max(1, Math.round(impliedUsd * (1 - comp.spreadFactor)));
    const impliedHighUsd = Math.max(impliedUsd, Math.round(impliedUsd * (1 + comp.spreadFactor * 1.15)));

    // Transparent 5-factor 0-100 Radar Score.
    const scaleScore = Math.round(
      clamp(((Math.log10(Math.max(5_000_000, p.tvl_usd)) - Math.log10(5_000_000)) / (Math.log10(2_500_000_000) - Math.log10(5_000_000))) * 100, 8, 100),
    );
    const growthSub = clamp(50 + growthShift * 125, 8, 96);
    const chainSub = clamp(32 + Math.log(Math.max(1, p.chains.length)) * 26, 32, 95);
    const momentumScore = Math.round(growthSub * 0.72 + chainSub * 0.28);
    const sectorScore = Math.round(clamp(Math.log1p(comp.effective * 3.8) / Math.log1p(1.6 * 3.8) * 100, 18, 98));
    let maturityScoreRaw: number;
    if (age === null) {
      maturityScoreRaw = 56;
    } else if (age < 45) {
      maturityScoreRaw = 30 + (age / 45) * 28;
    } else if (age <= 180) {
      maturityScoreRaw = 58 + ((age - 45) / 135) * 32;
    } else if (age <= 650) {
      maturityScoreRaw = 90 + Math.min(8, ((age - 180) / 470) * 8);
    } else {
      maturityScoreRaw = Math.max(52, 96 - ((age - 650) / 1200) * 38);
    }
    const maturityScore = Math.round(clamp(maturityScoreRaw, 25, 98));

    let readinessRaw = 52;
    if (isWl) readinessRaw += 18;
    else if (p.tvl_usd >= 25_000_000) readinessRaw += 10;
    if (sibling !== null) readinessRaw -= 28;
    if (comp.capture >= 0.9) readinessRaw += 12;
    else if (comp.capture <= 0.55) readinessRaw -= 6;
    if (age !== null && age >= 120 && age <= 730) readinessRaw += 10;
    else if (age !== null && age > 1200) readinessRaw -= 8;
    if (p.change_7d !== null && p.change_7d > 0) readinessRaw += 8;
    else if (p.change_7d !== null && p.change_7d < -15) readinessRaw -= 10;
    if (KYC_COUNTERPARTY_CATS.has(cat)) readinessRaw -= 8;
    const readinessScore = Math.round(clamp(readinessRaw, 18, 98));

    const radarScore = Math.round(
      scaleScore * 0.25 +
      momentumScore * 0.20 +
      sectorScore * 0.20 +
      maturityScore * 0.15 +
      readinessScore * 0.20,
    );

    // Risk classification & itemized warnings.
    const riskFlags: string[] = [];
    let riskPoints = 0;
    if (sibling !== null) {
      riskPoints += 2;
      riskFlags.push(`Sibling live token detected: ${sibling.slug}${sibling.symbol ? ` (${sibling.symbol})` : ''} — separate launch may never occur`);
    }
    if (p.change_7d !== null && p.change_7d <= -15) {
      riskPoints += 2;
      riskFlags.push(`Sharp 7d TVL outflow (${p.change_7d.toFixed(1)}%) — verify liquidity and exit queues`);
    } else if (p.change_7d !== null && p.change_7d <= -8) {
      riskPoints += 1;
      riskFlags.push(`Moderate 7d TVL drawdown (${p.change_7d.toFixed(1)}%)`);
    }
    if (p.change_7d !== null && p.change_7d >= 100) {
      riskPoints += 1;
      riskFlags.push(`Hyper-rapid 7d inflow (+${p.change_7d.toFixed(0)}%) — early mercenary TVL volatility risk`);
    }
    if (age !== null && age < 90) {
      riskPoints += 2;
      riskFlags.push(`Young deployment (${age}d tracked) — elevated unaudited/smart-contract risk`);
    } else if (age === null) {
      riskPoints += 1;
      riskFlags.push('Listing date unreported in DefiLlama snapshot — maturity estimated at 365d baseline');
    }
    if (HIGH_PROTOCOL_RISK_CATS.has(cat)) {
      riskPoints += 1;
      riskFlags.push(`${cat} mechanics carry liquidation, funding, or basis-spread exposure`);
    }
    if (KYC_COUNTERPARTY_CATS.has(cat)) {
      riskPoints += 1;
      riskFlags.push(`${cat} model may impose KYC, jurisdiction gates, or issuer counterparty risk`);
    }
    if (comp.capture <= 0.55) {
      riskFlags.push(`Pass-through ${cat} TVL carries a ${Math.round(comp.capture * 100)}% capture haircut vs native protocols`);
    }
    if (riskFlags.length === 0) {
      riskFlags.push('Standard DeFi smart-contract, gas, and non-issuance risk (no token launch guaranteed)');
    }

    const riskTier: RiskLevel = riskPoints >= 3 ? 'HIGH' : riskPoints >= 1 ? 'MED' : 'LOW';

    // Farm Status label.
    const farmStatus: FarmStatus = (
      sibling !== null ||
      (p.change_7d !== null && p.change_7d <= -12) ||
      (age !== null && age < 45) ||
      cat === 'CeDeFi' ||
      cat === 'Crypto Card Issuer'
    )
      ? 'Cautious'
      : (isWl || (p.tvl_usd >= 25_000_000 && radarScore >= 60))
        ? 'Ready Now'
        : 'Early Watch';

    // Concise scannable primary signal.
    let primarySignal: string;
    if (sibling !== null) {
      primarySignal = `Sibling Caution · ${sibling.symbol ?? sibling.slug}`;
    } else if (p.change_7d !== null && p.change_7d >= 10) {
      primarySignal = `7d Surge +${p.change_7d >= 100 ? Math.round(p.change_7d) : p.change_7d.toFixed(1)}% · ${p.chains.length}ch`;
    } else if (comp.effective >= 0.85) {
      primarySignal = `High Sector Comps · ${(effectiveMultiple * 100).toFixed(0)}% TVL`;
    } else if (isWl && p.chains.length >= 8) {
      primarySignal = `Watchlist · ${p.chains.length}-Chain Footprint`;
    } else if (isWl) {
      primarySignal = `Watchlist >=$50M · ${age !== null ? `${age}d Live` : 'Core Pre-Token'}`;
    } else if (age !== null && age >= 180 && age <= 540) {
      primarySignal = `Early Sweet-Spot · ${age}d Live`;
    } else if (p.change_7d !== null && p.change_7d <= -12) {
      primarySignal = `Outflow Alert ${p.change_7d.toFixed(1)}%`;
    } else {
      primarySignal = `Early Discovery · ${formatUsdCompact(p.tvl_usd)} TVL`;
    }

    // Evidence-backed "Why Watch" thesis bullets.
    const tierDesc = isWl
      ? 'clears the sealed $50M watchlist floor'
      : p.tvl_usd >= snapshot.floor_usd
        ? 'exceeds $50M TVL (outside house watchlist due to upstream DefiLlama parent grouping)'
        : 'early-stage pre-token protocol below the $50M watchlist floor';
    const whyWatch: string[] = [
      `Scale & Status: Holds ${formatUsdCompact(p.tvl_usd)} TVL across ${p.chains.length} chain${p.chains.length === 1 ? '' : 's'} (${p.chains.slice(0, 3).join(', ')}${p.chains.length > 3 ? ` +${p.chains.length - 3}` : ''}); ${tierDesc} with no token recorded in DefiLlama.`,
      `Empirical Comps Valuation: ${cat} (${comp.family}) calibrates to ${(comp.catShrunk * 100).toFixed(1)}% shrunk MCap/TVL from ${comp.nCat} direct live comp${comp.nCat === 1 ? '' : 's'} and ${(comp.capture * 100).toFixed(0)}% capture efficiency, yielding ${formatUsdCompact(impliedUsd)} base implied value (${formatUsdCompact(impliedLowUsd)}-${formatUsdCompact(impliedHighUsd)} band).`,
      `Traction & Maturity Proxy: ${p.change_7d !== null ? `7d TVL change is ${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(2)}% (growth mult ${growthMult.toFixed(2)}x)` : '7d TVL change is unreported (neutral 1.00x)'}; ${age !== null ? `tracked for ${age} days since ${p.listed_at} (maturity mult ${maturityMult.toFixed(2)}x)` : 'listing date unreported (neutral 365d maturity baseline)'}.`,
    ];
    if (sibling !== null) {
      whyWatch.push(`Dilution Watch: Algorithmic slug check matched live-token sibling ${sibling.slug}${sibling.symbol ? ` (${sibling.symbol})` : ''}; a 28% sibling haircut is applied and separate token issuance is uncertain.`);
    }

    const { plan, steps, nextAction } = buildFarmPlan(
      p,
      cat,
      age,
      sibling ? `${sibling.slug}${sibling.symbol ? ` (${sibling.symbol})` : ''}` : null,
      isWl,
      riskTier,
    );

    drafts.push({
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: cat,
      sector_family: comp.family,
      chains: [...p.chains],
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      age_days: age,
      is_watchlist: isWl,
      token_record: 'no-token-recorded',
      sibling_live_token: sibling ? `${sibling.slug}${sibling.symbol ? ` (${sibling.symbol})` : ''}` : null,
      implied_value_usd: impliedUsd,
      implied_low_usd: impliedLowUsd,
      implied_high_usd: impliedHighUsd,
      radar_score: radarScore,
      score_factors: {
        scale: scaleScore,
        momentum: momentumScore,
        sector: sectorScore,
        maturity: maturityScore,
        readiness: readinessScore,
      },
      risk_tier: riskTier,
      risk_flags: riskFlags,
      farm_status: farmStatus,
      primary_signal: primarySignal,
      next_action: nextAction,
      why_watch: whyWatch,
      valuation: {
        effective_tvl_usd: Math.round(effTvl),
        category_family: comp.family,
        family_multiple: roundTo(comp.familyMult, 4),
        category_multiple: roundTo(comp.catShrunk, 4),
        category_comp_count: comp.nCat,
        capture_factor: roundTo(comp.capture, 3),
        growth_pct_clamped: roundTo(growthClamped, 2),
        growth_multiplier: roundTo(growthMult, 4),
        maturity_multiplier: roundTo(maturityMult, 4),
        chain_multiplier: roundTo(chainMult, 4),
        sibling_multiplier: roundTo(siblingMult, 3),
        effective_multiple: roundTo(effectiveMultiple, 4),
      },
      farm_plan: plan,
      farm_steps: steps,
    });
  }

  // Deterministic ranking strictly by implied_value_usd descending (required by sorted_by_value gate).
  drafts.sort((a, b) =>
    (b.implied_value_usd - a.implied_value_usd) ||
    (b.radar_score - a.radar_score) ||
    (b.tvl_usd - a.tvl_usd) ||
    cmpStr(a.slug, b.slug),
  );
  for (let i = 0; i < drafts.length; i++) {
    drafts[i]!.rank = i + 1;
  }

  // Build category comps benchmark summary for the dashboard's Live Comps & Methodology views.
  const allCategoryNames = new Set<string>([
    ...preTokenCatCounts.keys(),
    ...categoryBuckets.keys(),
  ]);
  const categoryComps: CategoryCompSummary[] = [...allCategoryNames]
    .sort(cmpStr)
    .map((cat) => {
      const comp = resolveCategoryComp(cat);
      return {
        category: cat,
        family: comp.family,
        live_count: comp.nCat,
        raw_median: comp.rawMed !== null ? roundTo(comp.rawMed, 4) : null,
        p25: comp.p25 !== null ? roundTo(comp.p25, 4) : null,
        p75: comp.p75 !== null ? roundTo(comp.p75, 4) : null,
        shrunk_multiple: roundTo(comp.catShrunk, 4),
        capture_factor: roundTo(comp.capture, 3),
        effective_multiple: roundTo(comp.effective, 4),
        pre_token_count: preTokenCatCounts.get(cat) ?? 0,
      };
    })
    .sort((a, b) => (b.pre_token_count - a.pre_token_count) || (b.live_count - a.live_count) || cmpStr(a.category, b.category));

  // Strictly separated live-token comps universe (sorted by market cap descending).
  const liveComps: LiveCompRow[] = [...liveWithMcap]
    .sort((a, b) => (b.mcap_usd! - a.mcap_usd!) || (b.tvl_usd - a.tvl_usd) || cmpStr(a.slug, b.slug))
    .map((p) => {
      const cat = p.category ?? 'Uncategorized';
      return {
        slug: p.slug,
        name: p.name,
        category: cat,
        family: FAMILY_OF_CATEGORY[cat] ?? 'Other',
        symbol: p.symbol,
        chains: [...p.chains],
        tvl_usd: p.tvl_usd,
        mcap_usd: p.mcap_usd!,
        mcap_tvl_ratio: roundTo(p.mcap_usd! / p.tvl_usd, 4),
        change_7d: p.change_7d,
      };
    });

  const watchlistCovered = drafts.filter((r) => r.is_watchlist).length;
  const excludedTotal = preTokenAll.length - drafts.length;

  const payload: RadarPayload = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model: {
      version: MODEL_VERSION,
      winsor_min: WINSOR_MIN,
      winsor_max: WINSOR_MAX,
      global_live_median: roundTo(globalLiveMedian, 4),
      family_shrinkage_k: FAMILY_K,
      category_shrinkage_k: CATEGORY_K,
      tvl_concavity_threshold_usd: CONCAVITY_THRESHOLD,
      tvl_concavity_exponent: CONCAVITY_EXP,
      growth_floor_pct: GROWTH_FLOOR,
      growth_cap_pct: GROWTH_CAP,
      unknown_age_days: UNKNOWN_AGE_DAYS,
      sibling_haircut: SIBLING_HAIRCUT,
      score_weights: {
        scale: 0.25,
        momentum: 0.20,
        sector: 0.20,
        maturity: 0.15,
        readiness: 0.20,
      },
      data_limitations: [
        'DefiLlama record absence (gecko_id, symbol, mcap_usd all null) indicates no token recorded in this snapshot, not absolute proof no token exists or will launch.',
        'The sealed snapshot carries TVL, 7d TVL change, chains, category, and listing date; protocol fees, revenue, active users, and trading volume are absent and proxied via 7d TVL velocity and multi-chain breadth.',
        'Implied launch value is a comps-calibrated model estimate, not a price target, investment advice, or airdrop guarantee.',
      ],
    },
    audit: {
      total_protocols: snapshot.protocols.length,
      live_token_total: liveAll.length,
      live_token_with_mcap: liveWithMcap.length,
      pre_token_total: preTokenAll.length,
      ranked_total: drafts.length,
      watchlist_total: snapshot.watchlist.length,
      watchlist_covered: watchlistCovered,
      early_total: drafts.length - watchlistCovered,
      excluded_total: excludedTotal,
      excluded_by_reason: excludedByReason,
    },
    category_comps: categoryComps,
    rows: drafts,
    live_comps: liveComps,
  };

  return { board: drafts, payload };
}

/** Validate every board.json rule enforced by the bounty's sealed gate scorer. */
export function validateBoard(board: readonly BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) {
    return `board has ${board.length} rows; gate requires 100..4000`;
  }
  const snapshotSlugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seenSlugs = new Set<string>();
  const seenRanks = new Set<number>();
  const distinctImplied = new Set<number>();

  const byRank = [...board].sort((a, b) => a.rank - b.rank);
  for (let i = 0; i < byRank.length; i++) {
    const r = byRank[i]!;
    if (typeof r.slug !== 'string' || r.slug.length < 1 || r.slug.length > 128 || /\s/.test(r.slug)) {
      return `invalid slug at index ${i}`;
    }
    if (!snapshotSlugs.has(r.slug)) {
      return `slug ${r.slug} is not in snapshot.protocols`;
    }
    if (seenSlugs.has(r.slug)) {
      return `duplicate slug ${r.slug}`;
    }
    seenSlugs.add(r.slug);

    if (typeof r.name !== 'string' || r.name.trim().length === 0) {
      return `empty name for ${r.slug}`;
    }
    if (!Number.isSafeInteger(r.rank) || r.rank !== i + 1 || seenRanks.has(r.rank)) {
      return `ranks must be 1..${byRank.length} once each; got ${r.rank} at index ${i}`;
    }
    seenRanks.add(r.rank);

    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd < 1 || r.implied_value_usd > 100_000_000_000_000) {
      return `invalid implied_value_usd (${r.implied_value_usd}) for ${r.slug}`;
    }
    if (i > 0 && r.implied_value_usd > byRank[i - 1]!.implied_value_usd) {
      return `implied_value_usd rises at rank ${r.rank} (${r.slug})`;
    }
    distinctImplied.add(r.implied_value_usd);

    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) {
      return `${r.slug} must have 3..12 farm_steps`;
    }
    for (let j = 0; j < r.farm_steps.length; j++) {
      const s = r.farm_steps[j]!.trim();
      if (s.length < 20 || s.length > 600) {
        return `${r.slug} farm_steps[${j}] length ${s.length} outside 20..600`;
      }
    }
  }

  if (board.length >= 2 && distinctImplied.size < 2) {
    return 'all implied_value_usd values are identical';
  }
  for (const slug of snapshot.watchlist) {
    if (!seenSlugs.has(slug)) {
      return `watchlist slug ${slug} missing from board`;
    }
  }
  return null;
}

/** Serialize radar payload as an offline browser script (window.__RADAR_DATA__). */
export function serializeDataScript(payload: RadarPayload): string {
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  return `window.__RADAR_DATA__=${safeJson};\n`;
}
