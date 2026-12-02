/** X/2 · X/3 valuation: pure calculation + fundamentals fetch. */

/** NSE / BSE are Indian listings (₹); US is any US-listed share ($). */
export type Exchange = 'NSE' | 'BSE' | 'US';

export interface FundamentalsResponse {
  symbol: string;
  market?: 'IN' | 'US';
  /** Currency the price is quoted in, and the one the company reports EPS in (they can differ for ADRs). */
  currency?: string;
  financialCurrency?: string | null;
  name: string | null;
  price: number | null;
  ttmEps: number | null;
  forwardEps: number | null;
  growth: {
    nextYear: number | null; next5y: number | null;
    /** Company-reported signals (%), used only when there is no analyst estimate. Optional: older cached responses lack them. */
    earningsYoy?: number | null; revenueYoy?: number | null; roe?: number | null; payout?: number | null;
  };
  epsHistory: { date: string; eps: number }[];
  lowestPe: { value: number; avg?: number; median?: number; date: string; from: string; to: string; points: number; spanYears: number; method: string } | null;
  priceHistoryYears: number | null;
  source: string;
  asOf: string;
}

export async function fetchFundamentals(symbol: string, exchange: Exchange): Promise<FundamentalsResponse> {
  const res = await fetch(`/api/market/valuation?symbol=${encodeURIComponent(symbol)}&exchange=${exchange}`);
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try { msg = (await res.json())?.error ?? msg; } catch { /* keep default */ }
    throw new Error(msg);
  }
  return res.json();
}

/** Auto-filled EPS growth is capped here; a raw 3-4 year CAGR from a tiny base can be 50%+. */
export const GROWTH_CAP = 25;
/** Last-resort EPS growth (%) when a stock has no analyst, EPS-history, earnings, revenue or ROE data. */
export const DEFAULT_GROWTH = 10;

/** Growth between the two latest annual EPS figures, or null if either is a loss or missing. */
function lastYearEpsGrowth(points: { date: string; eps: number }[]): number | null {
  const s = points.filter((p) => p && p.date && Number.isFinite(p.eps)).sort((a, b) => a.date.localeCompare(b.date));
  if (s.length < 2) return null;
  const a = s[s.length - 2].eps, b = s[s.length - 1].eps;
  return a > 0 && b > 0 ? (b / a - 1) * 100 : null;
}

export interface AutoInputs {
  price: number | null;
  eps: number | null;
  /** Rounded to 2 decimals, exactly as the Assumptions field shows it. */
  growth: number | null;
  growthNote: string;
  /** Set when the growth rate is a rough stand-in rather than an analyst or earnings-based figure. */
  growthWeakReason?: string;
  /** The P/E driving X (average by default, else lowest), rounded to 2 decimals. */
  pe: number | null;
  /** Which P/E `pe` actually is (the average falls back to the lowest when it is unavailable). */
  peBasis: PeBasis;
  lookback: number;
  cyclical: boolean;
  earnings: EpsAnalysis | null;
}

/** Which P/E drives X: the average over the look-back (default, as in the video) or the lowest. */
export type PeBasis = 'avg' | 'low';

/** The P/E to use for a basis. Falls back to the lowest when the average is unavailable. */
export function pickPe(d: FundamentalsResponse, basis: PeBasis): { value: number; basis: PeBasis } | null {
  const l = d.lowestPe;
  if (!l) return null;
  if (basis === 'avg' && l.avg !== undefined && l.avg > 0) return { value: l.avg, basis: 'avg' };
  return { value: l.value, basis: 'low' };
}

/** The assumptions the Valuation page auto-fills from a fundamentals response. One place for it, so
 *  a stock opened on the page and the same stock refreshed in the watchlist get identical numbers. */
export function deriveAutoInputs(d: FundamentalsResponse, basis: PeBasis = 'avg'): AutoInputs {
  const pePick = pickPe(d, basis);
  const cagr = epsCagr(d.epsHistory);
  const earnings = analyseEps(d.epsHistory);
  let g: number | null = null;
  let note = '';
  if (d.growth.next5y !== null) { g = d.growth.next5y; note = 'Analyst 5-year EPS growth estimate (Yahoo Finance)'; }
  else if (d.growth.nextYear !== null) { g = d.growth.nextYear; note = 'Analyst next-year EPS growth estimate (Yahoo Finance), applied to every year because no 5-year estimate is available. A one-year jump can overstate five years of growth.'; }
  else if (cagr !== null) {
    g = cagr.pct;
    note = `EPS CAGR over ${cagr.years.toFixed(1)} reported years (historical, not a forecast)${earnings?.cyclical ? '. Earnings are volatile, so this depends heavily on which years the history starts and ends on.' : ''}`;
  }
  else if (d.forwardEps && d.forwardEps > 0 && d.ttmEps && d.ttmEps > 0) {
    g = (d.forwardEps / d.ttmEps - 1) * 100;
    note = 'Growth implied by forward EPS vs trailing EPS (Yahoo Finance), applied to every year. No analyst growth or EPS history available yet.';
  }
  // No analyst numbers and a short or loss-making EPS history: fall back through the company's own
  // reported figures so the valuation still works for small caps and new listings. Each step is
  // labelled and flagged as a weaker basis than analyst estimates.
  let weak: string | undefined;
  const gr = d.growth;
  const yoy = lastYearEpsGrowth(d.epsHistory);
  if (g === null && yoy !== null) {
    g = yoy; weak = 'Growth is a single year-on-year EPS move, which can over- or understate steady growth.';
    note = 'Latest annual EPS growth vs the year before (reported, not a forecast)';
  }
  if (g === null && gr.earningsYoy != null) {
    g = gr.earningsYoy; weak = 'Growth is the latest quarter\'s earnings change versus a year earlier, one quarter only.';
    note = 'Latest quarterly earnings growth, year on year (Yahoo Finance; not a forecast)';
  }
  if (g === null && gr.revenueYoy != null) {
    g = gr.revenueYoy; weak = 'Growth is revenue growth used as a stand-in for EPS growth.';
    note = 'Revenue growth, year on year (Yahoo Finance), used because no EPS growth data exists';
  }
  if (g === null && gr.roe != null && gr.roe > 0) {
    const retain = gr.payout != null ? Math.min(1, Math.max(0, 1 - gr.payout / 100)) : 1;
    g = gr.roe * retain; weak = 'Growth is estimated as return on equity × share of profit retained (sustainable growth), not a forecast.';
    note = `Sustainable growth: return on equity ${gr.roe.toFixed(1)}% × profit retained ${(retain * 100).toFixed(0)}%`;
  }
  if (g === null) {
    g = DEFAULT_GROWTH; weak = `No growth data exists for this stock, so a neutral ${DEFAULT_GROWTH}% placeholder is used. Replace it with your own estimate.`;
    note = `No analyst or reported growth available; placeholder of ${DEFAULT_GROWTH}% a year (about long-run nominal GDP growth). Edit it with your own view.`;
  }
  // A negative stand-in below -15% would make X collapse on one bad quarter.
  if (weak && g < -15) { note += `; floored at -15% (raw value ${g.toFixed(1)}%)`; g = -15; }
  // Compounding a 50%+ rate for 5 years wildly inflates X, so the auto-filled value stops at the cap.
  if (g !== null && g > GROWTH_CAP) { note += `; capped at ${GROWTH_CAP}% (raw value ${g.toFixed(1)}%)`; g = GROWTH_CAP; }
  return {
    price: d.price,
    eps: d.ttmEps,
    growth: g !== null ? Number(g.toFixed(2)) : null,
    growthNote: note,
    growthWeakReason: weak,
    pe: pePick ? Number(pePick.value.toFixed(2)) : null,
    peBasis: pePick?.basis ?? basis,
    lookback: d.lowestPe ? Math.max(0.1, Math.round(d.lowestPe.spanYears * 10) / 10) : 10,
    cyclical: earnings?.cyclical ?? false,
    earnings,
  };
}

/** Price, X/2 and X/3 for a stock using only the auto-filled assumptions (5 years, no edits).
 *  Null when the data cannot produce a valuation (no EPS, no P/E, loss-making...). */
export function autoWatchNumbers(d: FundamentalsResponse): { price: number; x2: number; x3: number } | null {
  const a = deriveAutoInputs(d);
  if (!(a.price !== null && a.price > 0)) return null;
  const r = computeValuation({
    price: a.price, eps: a.eps ?? NaN, exceptional: 0, growthPct: a.growth ?? NaN, dilutionPct: 0,
    lowestPe: a.pe ?? NaN, years: 5, lookbackYears: a.lookback, requiredReturnPct: 15,
    roundEps: false, cyclical: a.cyclical, weakPe: false, userProvided: false,
  });
  const x2 = r.levels.find((l) => l.key === 'X/2')?.target;
  const x3 = r.levels.find((l) => l.key === 'X/3')?.target;
  return r.errors.length === 0 && x2 && x3 && x2 > 0 && x3 > 0 ? { price: a.price, x2, x3 } : null;
}

export interface EpsPoint { date: string; eps: number }

const YEAR_MS = 365.25 * 86_400_000;
const byDate = (pts: EpsPoint[]) =>
  pts.filter((p) => p && p.date && Number.isFinite(p.eps)).sort((a, b) => a.date.localeCompare(b.date));

/** CAGR between the first and last reported annual EPS. The exponent is the real time between
 *  the two dates (not "number of points − 1"), so a year Yahoo skipped no longer inflates the
 *  growth, and the order of the list no longer matters. Null when either end is a loss or when
 *  the two ends are under 2 years apart (a single year-on-year move is not a CAGR). */
export function epsCagr(points: EpsPoint[]): { pct: number; years: number } | null {
  const s = byDate(points);
  if (s.length < 2) return null;
  const a = s[0], b = s[s.length - 1];
  if (!(a.eps > 0) || !(b.eps > 0)) return null;
  const raw = (new Date(b.date).getTime() - new Date(a.date).getTime()) / YEAR_MS;
  // Fiscal year-ends are whole years apart; leap days must not nudge 5.00 to 4.9993.
  const years = Math.abs(raw - Math.round(raw)) < 0.05 ? Math.round(raw) : raw;
  if (!(years >= 1.9)) return null;
  return { pct: (Math.pow(b.eps / a.eps, 1 / years) - 1) * 100, years };
}

export interface EpsAnalysis {
  /** Reported annual EPS values looked at (latest 10 at most). */
  years: number;
  lossYears: number;
  /** Year-on-year EPS falls of 25% or more. */
  bigDrops: number;
  peak: number;
  low: number;
  /** Plain average of the reported years: a rough "mid-cycle" EPS. */
  midCycleEps: number;
  /** Loss-making years, or repeated sharp falls: the earnings follow a cycle, not a steady trend. */
  cyclical: boolean;
}

/** Looks at reported annual EPS and says whether earnings are cyclical or volatile. The X/2 · X/3
 *  method assumes a steady EPS trend; on cyclical earnings the lowest P/E lands on a crash or a
 *  peak-earnings year and the result stops meaning much. Null with fewer than 4 reported years. */
export function analyseEps(points: EpsPoint[]): EpsAnalysis | null {
  const e = byDate(points).slice(-10).map((p) => p.eps);
  if (e.length < 4) return null;
  const lossYears = e.filter((v) => v <= 0).length;
  let bigDrops = 0;
  for (let k = 1; k < e.length; k++) if (e[k - 1] > 0 && e[k] < e[k - 1] * 0.75) bigDrops++;
  return {
    years: e.length, lossYears, bigDrops,
    peak: Math.max(...e), low: Math.min(...e),
    midCycleEps: e.reduce((s, v) => s + v, 0) / e.length,
    cyclical: lossYears > 0 || bigDrops >= 2,
  };
}

export interface ValuationInput {
  price: number;
  eps: number;
  exceptional: number;
  growthPct: number;
  dilutionPct: number;
  lowestPe: number;
  years: number;
  lookbackYears: number;
  requiredReturnPct: number;
  roundEps: boolean;
  manualEps?: number[];
  /** Optional 5th-year (final-year) EPS entered directly, e.g. an analyst estimate. Overrides growth. */
  finalYearEps?: number;
  cyclical: boolean;
  weakPe: boolean;
  userProvided: boolean;
  /** Whether `lowestPe` holds the average or the lowest P/E; only changes the wording of messages. */
  peBasis?: PeBasis;
  /** Number of P/E readings / years of history behind the lowest P/E (when auto-filled). */
  peReadings?: number;
  peSpanYears?: number;
  growthNote?: string;
  /** Symbol used in messages; ₹ unless the stock is US-listed. */
  currencySymbol?: string;
  /** Extra "do not trust the numbers" reasons found outside the maths (e.g. a currency mismatch). */
  extraReasons?: string[];
  /** Result of analyseEps(); only used to make the cyclical message specific. */
  earnings?: EpsAnalysis | null;
}

/** discountPct: how far CMP sits below the level, (level − price) ÷ level × 100.
 *  Positive = CMP trades at a discount to the level; negative = a premium.
 *  upsidePct is the other way round: (level − price) ÷ price × 100. */
export interface Level { key: 'X' | 'X/2' | 'X/3'; target: number; diff: number; upsidePct: number; discountPct: number }
export interface Adequate { target: number; diff: number; upsidePct: number; discountPct: number; factor: number }
export interface ValuationResult {
  errors: string[];
  /** Cautions worth knowing about; the headline numbers still stand. */
  warnings: string[];
  /** Why the headline numbers should not be trusted (empty = no known reason). Non-empty means lowConfidence. */
  reasons: string[];
  baseEps: number;
  projected: number[];
  x: number;
  levels: Level[];
  adequate: Adequate | null;
  currentPe: number | null;
  /** True when the inputs are too thin to trust the headline numbers. */
  lowConfidence: boolean;
  /** Growth rate the projection actually used (equals the input unless a final-year EPS was entered). */
  usedGrowthPct: number;
}

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export function computeValuation(i: ValuationInput): ValuationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const reasons: string[] = [];
  const years = Math.round(i.years);
  const baseEps = i.eps - i.exceptional;
  const empty: ValuationResult = { errors, warnings, reasons, baseEps, projected: [], x: NaN, levels: [], adequate: null, currentPe: null, lowConfidence: false, usedGrowthPct: NaN };

  if (!(years >= 1 && years <= 10)) errors.push('Projection years must be a whole number from 1 to 10.');
  if (!Number.isFinite(i.eps)) errors.push('Enter the current (TTM) EPS.');
  else if (i.eps <= 0) errors.push('EPS is zero or negative, so a P/E-based projection does not apply to this company.');
  else if (!(baseEps > 0)) errors.push('EPS after removing exceptional items is not positive. Enter a normalised positive EPS.');
  if (!Number.isFinite(i.lowestPe)) errors.push('Enter the lowest historical P/E.');
  else if (i.lowestPe <= 0) errors.push('Lowest P/E must be positive. Negative or zero P/E values are not valid.');
  if (!(i.requiredReturnPct >= 0)) errors.push('Enter a required annual return of 0% or more (the video uses 15%).');
  const override = i.finalYearEps !== undefined && Number.isFinite(i.finalYearEps);
  if (override && !((i.finalYearEps as number) > 0)) errors.push('Final-year EPS must be positive.');
  if (!i.manualEps && !override && !Number.isFinite(i.growthPct)) errors.push('Enter the expected EPS growth rate, or the final-year EPS.');
  if (i.manualEps && i.manualEps.slice(0, years).some((v) => !(v > 0))) errors.push('Enter a positive EPS estimate for every year.');
  if (errors.length) return empty;

  const projected: number[] = [];
  let prev = baseEps;
  // A final-year EPS entered by the person wins: spread it evenly (constant implied growth).
  const implied = override ? (Math.pow((i.finalYearEps as number) / baseEps, 1 / years) - 1) * 100 : NaN;
  const usedGrowthPct = override ? implied : i.growthPct;
  for (let n = 0; n < years; n++) {
    let v = i.manualEps
      ? i.manualEps[n]
      : override
        ? n === years - 1 ? (i.finalYearEps as number) : baseEps * Math.pow(1 + implied / 100, n + 1)
        : (prev * (1 + i.growthPct / 100)) / (1 + i.dilutionPct / 100);
    if (i.roundEps) v = r2(v);
    projected.push(v);
    prev = v;
  }
  const x = projected[years - 1] * i.lowestPe;
  const levels = (['X', 'X/2', 'X/3'] as const).map((key, idx) => {
    const target = x / [1, 2, 3][idx];
    return { key, target, diff: target - i.price, upsidePct: i.price > 0 ? ((target - i.price) / i.price) * 100 : NaN, discountPct: i.price > 0 ? ((target - i.price) / target) * 100 : NaN };
  });
  // Adequate buying price = X ÷ (1 + required return)^years: the price today that would
  // grow to X in N years at the required return. The video's example (15% over 5 years)
  // gives a factor of 2.011 and treats it as X/2 (Target), so when the factor is within
  // 0.05 of 2 it is used as exactly 2. That keeps this number identical to the X/2 level
  // instead of showing two slightly different figures for the same thing.
  const rawFactor = Math.pow(1 + i.requiredReturnPct / 100, years);
  const factor = Math.abs(rawFactor - 2) < 0.05 ? 2 : rawFactor;
  const at = x / factor;
  const adequate: Adequate = { target: at, factor, diff: at - i.price, upsidePct: i.price > 0 ? ((at - i.price) / i.price) * 100 : NaN, discountPct: i.price > 0 ? ((at - i.price) / at) * 100 : NaN };
  const currentPe = i.price > 0 ? i.price / i.eps : null;

  if (override) warnings.push(`Year-${years} EPS (${(i.finalYearEps as number).toFixed(2)}) was entered by you; it implies ${implied.toFixed(1)}% EPS growth a year from ${baseEps.toFixed(2)}.`);
  if (!i.manualEps && !override && i.growthPct > 30) warnings.push('Growth above 30% a year is rarely sustained for long. The result is optimistic.');
  if (!i.manualEps && !override && i.growthPct < 0) warnings.push('Negative growth is assumed, so projected EPS falls each year.');
  if (i.lowestPe < 6) warnings.push('The P/E is very low (below 6). It may reflect peak earnings, distress or bad data.');
  // Reasons the headline numbers should not be trusted. Any one of them marks the result "unreliable".
  if (i.peReadings !== undefined && (i.peReadings < 12 || (i.peSpanYears ?? 0) < 2)) {
    reasons.push(i.peBasis === 'avg'
      ? `The average P/E (${i.lowestPe.toFixed(2)}) rests on only ${i.peReadings} reading${i.peReadings === 1 ? '' : 's'} over ${(i.peSpanYears ?? 0).toFixed(1)} years, so it may not reflect a full market cycle.`
      : `The lowest P/E (${i.lowestPe.toFixed(2)}) rests on only ${i.peReadings} reading${i.peReadings === 1 ? '' : 's'} over ${(i.peSpanYears ?? 0).toFixed(1)} years. The real lowest P/E may be lower, which would make X lower too.`);
  } else if (i.lookbackYears < 5) warnings.push('The P/E history covers under 5 years, so a full cycle may be missing. 5–10 years is preferred.');
  if (i.cyclical) {
    const e = i.earnings;
    const cs = i.currencySymbol ?? '₹';
    const rs = (v: number) => `${v < 0 ? '−' : ''}${cs}${Math.abs(v).toFixed(2)}`;
    reasons.push(e
      ? `Earnings are cyclical or volatile (${e.years} reported years: best ${rs(e.peak)}, worst ${rs(e.low)}${e.lossYears ? `, ${e.lossYears} loss year${e.lossYears === 1 ? '' : 's'}` : ''}). The lowest P/E usually falls at a crash or at peak earnings, so X/2 and X/3 come out far below the price. Read them as a very conservative floor, not a fair value. Average EPS over those years (a rough mid-cycle EPS): ${rs(e.midCycleEps)}.`
      : 'Cyclical business: current EPS may be at a peak or trough, and the lowest P/E usually falls at a crash or at peak earnings. Read X/2 and X/3 as a very conservative floor, not a fair value.');
  }
  if (i.weakPe) reasons.push('The lowest P/E is flagged as based on unusually weak earnings, so X may be unreliable.');
  if (i.extraReasons) reasons.push(...i.extraReasons);
  const lowConfidence = reasons.length > 0;
  if (i.exceptional !== 0) warnings.push('Base EPS excludes exceptional items you entered.');
  if (i.dilutionPct > 0) warnings.push(`Share dilution of ${i.dilutionPct}% a year is applied to EPS growth.`);
  if (!(i.price > 0)) warnings.push('Enter a current price to see upside or downside.');
  return { errors, warnings, reasons, baseEps, projected, x, levels, adequate, currentPe, lowConfidence, usedGrowthPct };
}

export const inr = (n: number) =>
  Number.isFinite(n)
    ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)
    : '—';
export const usd = (n: number) =>
  Number.isFinite(n)
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)
    : '—';
/** Formats an amount in the currency of the exchange: $ for US, ₹ otherwise. */
export const money = (n: number, exchange: Exchange = 'NSE') => (exchange === 'US' ? usd(n) : inr(n));
export const currencySymbol = (exchange: Exchange = 'NSE') => (exchange === 'US' ? '$' : '₹');
export const signedPct = (n: number) => (Number.isFinite(n) ? `${n >= 0 ? '+' : ''}${n.toFixed(1)}%` : '—');
