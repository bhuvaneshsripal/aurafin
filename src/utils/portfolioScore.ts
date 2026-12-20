import type { Asset } from '../types';
import {
  buildCapAllocation,
  buildSectorAllocation,
  classifyAsset,
  isSectorAsset,
  type SectorDef,
  type SectorProfile,
} from './sectors';
import type { TargetRange } from '../store/sectorTargetsStore';
import type { HoldingPnl } from './investmentPnl';
import { isUnknownHolding } from './holdingKnown';
import { addToReach, planBuckets, planStockCaps } from './rebalanceMath';

/**
 * Portfolio score (0-100) for your stocks & ETFs, built from seven checks
 * (points: single stock 20, basic sectors 10, major sectors 10, other sectors 10,
 * capital allocation 10, community stocks 20, potential stocks 20).
 * Everything is computed from your own holdings at current value; nothing is
 * invented. A check with nothing to measure (e.g. no stocks, no sector targets
 * in that group) is left out and the rest are scaled back up to 100.
 */

export const SINGLE_STOCK_LIMIT_PCT = 5;
/** Single stock: this many points of total excess (above the 5% limit) take the score to zero. */
const SINGLE_EXCESS_FOR_ZERO = 52;
/** Community stocks: this % of your stocks in non-community (Unknown) stocks takes the score to zero. */
const NON_COMMUNITY_FOR_ZERO = 52;
/** Sector / size-band checks: points lost when ONE sector is completely off its range. */
const SECTOR_PENALTY_POINTS = 1.58;
/** Sectors outside Basic / Major have no minimum; above this share a sector is listed as "More". */
export const OTHER_SECTOR_RANGE: TargetRange = { min: 0, max: 5 };
/** ...but points are only lost for an Other sector above this share (a "More" one under it is a flag, not a deduction). */
const OTHER_SECTOR_SCORE_MAX = 45;
/** Potential stocks: share of your stocks' value lost to holdings below cost that takes the score to zero. */
const LOSS_DEPTH_FOR_ZERO = 0.25;
export const WEAK_LOSS_PCT = 50; // a holding this far below cost counts as "weak"
/** Only holdings at least this far below cost count as "less potential" (small dips cost nothing and are not listed). */
export const LESS_POTENTIAL_LOSS_PCT = 30;
export const CAP_TARGETS: Record<'large' | 'mid' | 'small', TargetRange> = {
  large: { min: 20, max: 40 },
  mid: { min: 20, max: 40 },
  small: { min: 20, max: 40 },
};
const BASIC_SECTORS = ['banking', 'financial', 'capmarket'];
const MAJOR_SECTORS = ['auto', 'it', 'capgoods', 'defence', 'pharma', 'power'];

export type Band = 'less' | 'adequate' | 'more';
export interface Finding {
  label: string;
  /** What to show next to the label, e.g. "5.2%" */
  detail: string;
  /** Shown after the closing bracket, e.g. " [20%-40%]". */
  suffix?: string;
  band?: Band;
  /** What to do about it, with the rupee amount in the portfolio's currency. */
  action?: { kind: 'add' | 'trim' | 'review'; amount: number; /** Worked out for this one group on its own (not part of the all-together plan). */ alone?: boolean };
  /** Red/green hint for the row. */
  tone?: 'good' | 'bad' | 'neutral';
}
export interface Criterion {
  key: string;
  title: string;
  /** Points earned and available (before the scale-up to 100). */
  score: number;
  max: number;
  summary: string;
  findings: Finding[];
  how: string;
  /** Words put in front of an un-grouped list of findings, e.g. "More in". */
  listPrefix?: string;
}
export interface PortfolioScore {
  /** 0-100, whole number. */
  total: number;
  rating: { label: string; tone: 'bad' | 'warn' | 'ok' | 'good' | 'great' };
  criteria: Criterion[];
  hasData: boolean;
}

export function ratingFor(score: number): PortfolioScore['rating'] {
  if (score < 30) return { label: 'Very poor', tone: 'bad' };
  if (score < 60) return { label: 'Poor', tone: 'warn' };
  if (score < 80) return { label: 'Average', tone: 'ok' };
  if (score < 90) return { label: 'Good', tone: 'good' };
  return { label: 'Excellent', tone: 'great' };
}

/** 3.59 -> "3.59%", 19.5 -> "19.5%", 12 -> "12%". */
const pct1 = (p: number) => `${Number(p.toFixed(2))}%`;

/** 0 inside [min,max]; otherwise how far outside it is, as a share of the nearest limit (max 1). */
export function rangePenalty(pct: number, r: TargetRange): number {
  if (pct >= r.min && pct <= r.max) return 0;
  if (pct < r.min) return r.min > 0 ? Math.min(1, (r.min - pct) / r.min) : 0;
  return Math.min(1, (pct - r.max) / Math.max(1, r.max));
}
/** Score out of 10 for a group of sectors / size bands against their ranges. */
export function rangeGroupScore(rows: { pct: number; range: TargetRange }[]): number {
  const lost = rows.reduce((s, r) => s + rangePenalty(r.pct, r.range), 0) * SECTOR_PENALTY_POINTS;
  return Math.max(0, 10 - lost);
}
const bandOf = (pct: number, r: TargetRange): Band => (pct < r.min ? 'less' : pct > r.max ? 'more' : 'adequate');

export function computePortfolioScore(input: {
  items: { asset: Asset; value: number }[];
  profiles: Record<string, SectorProfile | null | undefined>;
  targets: Record<string, TargetRange>;
  customs: SectorDef[];
  holdings: HoldingPnl[];
}): PortfolioScore {
  const { profiles, targets, customs, holdings } = input;
  const eligible = input.items.filter((i) => isSectorAsset(i.asset) && i.value > 0);
  const total = eligible.reduce((s, i) => s + i.value, 0);
  if (total <= 0) return { total: 0, rating: ratingFor(0), criteria: [], hasData: false };

  const criteria: Criterion[] = [];

  // 1 ── Single stock max 5% ------------------------------------------------
  // Same rule as the holding page: single stocks only (ETFs are funds), at CURRENT value, and every
  // stock over the limit is cut together to 5% of the NEW total (selling shrinks the total).
  const stocks = eligible.filter((i) => i.asset.assetClass !== 'etf');
  const stockTotal = stocks.reduce((s, i) => s + i.value, 0);
  if (stockTotal > 0) {
    const capPlan = planStockCaps(stocks.map((i) => ({ id: i.asset.id, label: i.asset.name, value: i.value })), SINGLE_STOCK_LIMIT_PCT);
    const rows = capPlan.rows;
    const over = rows.filter((r) => r.pct > SINGLE_STOCK_LIMIT_PCT);
    const excess = over.reduce((s, r) => s + (r.pct - SINGLE_STOCK_LIMIT_PCT), 0);
    const credit = Math.max(0, 1 - excess / SINGLE_EXCESS_FOR_ZERO);
    criteria.push({
      key: 'single',
      title: `Single stock max ${SINGLE_STOCK_LIMIT_PCT}%`,
      max: 20,
      score: 20 * credit,
      summary: over.length ? `${over.length} stock${over.length === 1 ? ' is' : 's are'} above the limit` : 'No stock is above the limit',
      listPrefix: 'More in',
      findings: over.map((r) => ({
        label: r.label,
        detail: pct1(r.pct),
        tone: 'bad' as const,
        action: { kind: 'trim' as const, amount: r.trim, alone: !capPlan.feasible },
      })),
      how: `Keep each stock at or below ${SINGLE_STOCK_LIMIT_PCT}% of your stocks (ETFs left out), at current value. Sell the amount shown and the stock lands on ${SINGLE_STOCK_LIMIT_PCT}% of what is left: all the trims are worked out together, because selling shrinks the total. Each extra point above the limit costs score (${SINGLE_EXCESS_FOR_ZERO} points of excess = zero).`,
    });
  }

  // Sector shares (stocks + ETFs) ------------------------------------------
  const trackedKeys = Object.keys(targets);
  const { rows: sectorRows } = buildSectorAllocation(eligible, profiles, trackedKeys, customs);
  // The SAME all-together plan the Sector allocation card shows, so both screens give identical amounts.
  const sectorPlan = planBuckets(sectorRows.map((r) => ({ key: r.key, label: r.label, value: r.value, range: targets[r.key] })));
  const sectorGroup = (
    key: string,
    title: string,
    group: { key: string; label: string; pct: number; value: number }[],
    rangeOf: (k: string) => TargetRange,
    how: string,
    scoreRangeOf: (k: string) => TargetRange = rangeOf
  ) => {
    if (group.length === 0) return;
    const findings: Finding[] = group.map((r) => {
      const range = rangeOf(r.key);
      const band = bandOf(r.pct, range);
      const planned = targets[r.key] ? sectorPlan.byKey.get(r.key) : undefined;
      let action: Finding['action'];
      if (planned && planned.kind !== 'none') {
        // Part of the all-together plan: same figure as the Sector allocation card.
        action = { kind: planned.kind, amount: planned.amount };
      } else if (band === 'less') {
        // Slightly under its minimum ("Medium" on the Sector card, so not in the plan): money needed on its own.
        action = { kind: 'add', amount: addToReach(r.value, total, range.min), alone: true };
      } else if (band === 'more') {
        action = { kind: 'trim', amount: Math.max(0, (r.value - (range.max / 100) * total) / (1 - range.max / 100)), alone: true };
      }
      return { label: r.label, detail: pct1(r.pct), band, tone: band === 'adequate' ? 'good' : 'bad', action };
    });
    criteria.push({
      key,
      title,
      max: 10,
      score: rangeGroupScore(group.map((r) => ({ pct: r.pct, range: scoreRangeOf(r.key) }))),
      summary: `${findings.filter((f) => f.band === 'adequate').length} of ${group.length} sectors inside their target`,
      findings,
      how: `${how} Add / trim amounts come from the same all-together plan as the Sector allocation card (selling shrinks your total, adding grows it).`,
    });
  };
  const trackedRows = (keys: string[]) => sectorRows.filter((r) => keys.includes(r.key) && targets[r.key]);
  sectorGroup('basic', 'Basic Sectors (Financial Investments)', trackedRows(BASIC_SECTORS), (k) => targets[k], 'Banking, finance and capital markets should each sit inside their target range. Change the ranges from Sector allocation → targets.');
  sectorGroup('major', 'Major Sectors', trackedRows(MAJOR_SECTORS), (k) => targets[k], 'Auto, IT, capital goods, defence, pharma and power: bring each one inside its target range.');
  // Every other sector you actually hold (any sector outside Basic / Major), each allowed up to OTHER_SECTOR_RANGE.max.
  const otherRows = sectorRows.filter((r) => !BASIC_SECTORS.includes(r.key) && !MAJOR_SECTORS.includes(r.key) && r.value > 0);
  sectorGroup(
    'other',
    'Other Sectors',
    otherRows,
    () => OTHER_SECTOR_RANGE,
    `Every sector outside the groups above should stay at or under ${OTHER_SECTOR_RANGE.max}% of your stocks and ETFs; a bigger share is listed as "More". Points are only lost when one sector grows past ${OTHER_SECTOR_SCORE_MAX}%.`,
    () => ({ min: 0, max: OTHER_SECTOR_SCORE_MAX })
  );

  // 5 ── Capital allocation ---------------------------------------------------
  const cap = buildCapAllocation(eligible, profiles);
  const sized = (['large', 'mid', 'small'] as const).map((k) => ({ k, row: cap.rows.find((r) => r.key === k) }));
  const sizedTotal = sized.reduce((s, x) => s + (x.row?.value ?? 0), 0);
  if (sizedTotal > 0) {
    const capRows: { pct: number; range: TargetRange }[] = [];
    const findings: Finding[] = sized.map(({ k, row }) => {
      const p = ((row?.value ?? 0) / sizedTotal) * 100;
      const r = CAP_TARGETS[k];
      capRows.push({ pct: p, range: r });
      const band = bandOf(p, r);
      const v = row?.value ?? 0;
      return {
        label: row?.label ?? k,
        // Number of stocks in the band, then its share: "Large Cap (10 - 19.19%)".
        detail: `${row?.holdings.length ?? 0} - ${pct1(p)}`,
        suffix: ` [${r.min}%-${r.max}%]`,
        band,
        action:
          band === 'less'
            ? { kind: 'add' as const, amount: Math.max(0, (r.min / 100) * sizedTotal - v) }
            : band === 'more'
              ? { kind: 'trim' as const, amount: Math.max(0, v - (r.max / 100) * sizedTotal) }
              : undefined,
        tone: band === 'adequate' ? 'good' : 'bad',
      };
    });
    criteria.push({
      key: 'cap',
      title: 'Capital allocation',
      max: 10,
      score: rangeGroupScore(capRows),
      summary: `${findings.filter((f) => f.band === 'adequate').length} of 3 size bands inside range`,
      findings,
      how: 'Aim for 20–40% in each of large, mid and small cap (ETFs are left out of this mix). Here the money is moved between the three size bands (sold from the big band, put into the small one), so the total stays the same: amount = limit% × total − what you hold.',
    });
  }

  // 6 ── Community stocks must be 100% ---------------------------------------
  // A stock marked Known (green tick) counts as a community stock; Unknown (red warning) does not.
  if (stockTotal > 0) {
    const outside = stocks
      .filter((i) => isUnknownHolding(i.asset))
      .map((i) => ({ name: i.asset.name, pct: (i.value / stockTotal) * 100, value: i.value }))
      .sort((x, y) => y.pct - x.pct);
    const share = outside.reduce((s2, r) => s2 + r.pct, 0);
    criteria.push({
      key: 'community',
      title: 'Community stocks must be 100%',
      max: 20,
      score: 20 * Math.max(0, 1 - share / NON_COMMUNITY_FOR_ZERO),
      summary: outside.length
        ? `${outside.length} stock${outside.length === 1 ? ' is' : 's are'} not community stocks`
        : 'All your stocks are community stocks',
      findings: outside.map((r) => ({
        label: r.name,
        detail: pct1(r.pct),
        tone: 'bad' as const,
        action: { kind: 'review' as const, amount: r.value },
      })),
      how: `All your stocks should be community stocks (marked Known). Score drops as the share of money in Unknown stocks rises (${NON_COMMUNITY_FOR_ZERO}% = zero).`,
    });
  }

  // 7 ── Potential stocks (losers) -------------------------------------------
  {
    const byId = new Map(stocks.map((i) => [i.asset.id, i.value]));
    const rows = holdings
      .filter((h) => byId.has(h.asset.id) && h.remainingQty > 0 && h.unrealizedPnlPercent !== undefined)
      .map((h) => ({ h, value: byId.get(h.asset.id) ?? 0, pnl: h.unrealizedPnlPercent as number }));
    if (rows.length > 0) {
      const base = rows.reduce((s, r) => s + r.value, 0);
      const weak = rows.filter((r) => r.pnl <= -WEAK_LOSS_PCT);
      const weakShare = base > 0 ? weak.reduce((s, r) => s + r.value, 0) / base : 0;
      // Money in holdings far below cost costs the most; every loss also costs a little, deeper ones more:
      // each stock's share of your stocks x how far it is below cost.
      const lossDepth = base > 0 ? rows.reduce((s, r) => s + (r.pnl <= -LESS_POTENTIAL_LOSS_PCT ? (r.value / base) * (-r.pnl / 100) : 0), 0) : 0;
      const credit = Math.max(0, 1 - weakShare / 0.4 - lossDepth / LOSS_DEPTH_FOR_ZERO);
      const losers = rows.filter((r) => r.pnl <= -LESS_POTENTIAL_LOSS_PCT).sort((a, b) => a.pnl - b.pnl);
      criteria.push({
        key: 'potential',
        title: 'Potential stocks',
        max: 20,
        score: 20 * credit,
        summary: weak.length
          ? `${weak.length} holding${weak.length === 1 ? ' is' : 's are'} down ${WEAK_LOSS_PCT}%+ from your cost`
          : losers.length
            ? `${losers.length} holding${losers.length === 1 ? ' is' : 's are'} down ${LESS_POTENTIAL_LOSS_PCT}%+ from your cost`
            : `None down ${LESS_POTENTIAL_LOSS_PCT}%+ from your cost`,
        listPrefix: 'Less potential stocks:',
        findings: losers.map((r) => ({
          label: r.h.asset.name,
          detail: `${r.h.asset.symbol ? `${r.h.asset.symbol}, ` : ''}${r.pnl.toFixed(0)}%${r.h.currentPrice ? `, CMP ${r.h.currentPrice.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : ''}, Qty ${r.h.remainingQty}`,
          tone: r.pnl <= -WEAK_LOSS_PCT ? ('bad' as const) : ('neutral' as const),
          action: { kind: 'review' as const, amount: r.value },
        })),
        how: `Review stocks trading ${LESS_POTENTIAL_LOSS_PCT}% or more below your average cost; smaller dips are ignored. Score drops as the share of money in holdings more than ${WEAK_LOSS_PCT}% below cost rises (40% of the portfolio = zero), and a little for each ${LESS_POTENTIAL_LOSS_PCT}%+ loss, more the deeper it is.`,
      });
    }
  }

  const max = criteria.reduce((s, c) => s + c.max, 0);
  const got = criteria.reduce((s, c) => s + c.score, 0);
  const totalScore = max > 0 ? Math.round((got / max) * 100) : 0;
  return { total: totalScore, rating: ratingFor(totalScore), criteria, hasData: true };
}

// re-export for convenience in the card
export { classifyAsset };
