/**
 * India capital-gains report built from each holding's buy lots and sale
 * records. Tax matching uses FIFO (the rule for listed shares / MF units),
 * so a sale's holding period comes from the lots it actually consumed — the
 * Performance page's moving-average P&L is unaffected.
 *
 * Rates are those in force from 23-Jul-2024 (Budget 2024) and are an
 * ESTIMATE, not tax advice. They're centralised in TAX_RULES so they're
 * easy to update when the law changes.
 */
import type { Asset, AssetClass } from '../types';
import { accountKey, type HoldingPnl } from './investmentPnl';
import { normaliseSymbol, sectorFromSymbol } from './sectors';

export type TaxGroup = 'equity' | 'metalEtf' | 'long24' | 'crypto' | 'slab';

export interface TaxRule {
  group: TaxGroup;
  label: string;
  /** Days held for the gain to count as long-term. */
  ltDays: number;
  /** Short-term rate in %. `null` = taxed at the user's slab rate. */
  stcgRate: number | null;
  ltcgRate: number | null;
  /** Annual LTCG exemption applies to this group. */
  exemption: boolean;
}

export const LTCG_EXEMPTION = 125000;

export const TAX_RULES: Record<TaxGroup, TaxRule> = {
  equity: { group: 'equity', label: 'Listed equity & equity funds', ltDays: 365, stcgRate: 20, ltcgRate: 12.5, exemption: true },
  metalEtf: { group: 'metalEtf', label: 'Gold & silver ETFs', ltDays: 365, stcgRate: null, ltcgRate: 12.5, exemption: false },
  long24: { group: 'long24', label: 'Gold, silver & foreign equity', ltDays: 730, stcgRate: null, ltcgRate: 12.5, exemption: false },
  crypto: { group: 'crypto', label: 'Crypto & NFTs (VDA)', ltDays: Infinity, stcgRate: 30, ltcgRate: 30, exemption: false },
  slab: { group: 'slab', label: 'Other (taxed at slab rate)', ltDays: Infinity, stcgRate: null, ltcgRate: null, exemption: false },
};

const EQUITY_CLASSES = new Set<AssetClass>(['stock', 'etf', 'equity_mutual_fund', 'index_fund', 'hybrid_mutual_fund', 'sip', 'ipo_pre_ipo', 'equity_other']);
const LONG24_CLASSES = new Set<AssetClass>(['international_equity', 'gold', 'silver', 'platinum', 'esop_rsu']);
const CRYPTO_CLASSES = new Set<AssetClass>(['crypto_coin', 'nft']);

/** Exchange-traded classes a gold or silver ETF can be saved under (broker imports often say "stock"). */
const TRADED_CLASSES = new Set<AssetClass>(['etf', 'stock', 'equity_other']);

/** Gold and silver ETFs are listed like shares but aren't equity, so the equity rates don't apply. */
function isMetalEtf(a: Pick<Asset, 'assetClass' | 'name' | 'symbol'>): boolean {
  if (!TRADED_CLASSES.has(a.assetClass)) return false;
  const symbol = normaliseSymbol(a.symbol);
  const sector = sectorFromSymbol(symbol);
  // In the ETF class any gold / silver name counts; a "stock" must say it's an ETF, so that
  // companies such as Goldiam or Sky Gold stay equity.
  const text = `${a.name} ${symbol}`;
  if (/miner|mining|jewel|equity/i.test(text)) return false;
  if (/(gold|silver).*(etf|bees)|(etf|bees).*(gold|silver)/i.test(text)) return true;
  return a.assetClass === 'etf' && (/gold(?!man)|silver/i.test(text) || sector === 'gold' || sector === 'silver');
}

export function taxGroupOf(a: Pick<Asset, 'assetClass' | 'name' | 'symbol' | 'market'>): TaxGroup {
  // A US-listed gold ETF is a foreign asset (24 months), not an Indian-listed one.
  if (isMetalEtf(a)) return a.market === 'US' ? 'long24' : 'metalEtf';
  if (EQUITY_CLASSES.has(a.assetClass)) return 'equity';
  if (LONG24_CLASSES.has(a.assetClass)) return 'long24';
  if (CRYPTO_CLASSES.has(a.assetClass)) return 'crypto';
  return 'slab';
}

/** Indian financial year label for an ISO date, e.g. 2026-05-01 -> "FY 2026-27". */
export function financialYearOf(iso: string): string {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  const start = m >= 4 ? y : y - 1;
  return `FY ${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

export function currentFinancialYear(now = new Date()): string {
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  return financialYearOf(iso);
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
  const b = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10));
  return Math.round((b - a) / 86400000);
}

export interface GainSlice {
  assetId: string;
  assetName: string;
  assetClass: AssetClass;
  group: TaxGroup;
  currency: string;
  buyDate: string | undefined;
  sellDate: string | undefined;
  qty: number;
  cost: number;
  proceeds: number;
  gain: number;
  daysHeld: number | undefined;
  term: 'short' | 'long';
  /** Date unknown on a buy or sell lot; term assumed short. */
  assumed: boolean;
  fy: string | undefined;
}

interface OpenLot {
  /** Id of the buy lot this came from (used to tell which purchases were sold). */
  id?: string;
  date: string | undefined;
  qty: number;
  price: number;
}

/**
 * Walks buys/sells in date order with FIFO matching. Returns realised slices
 * (one per sale x consumed lot) and the lots still open.
 */
export function fifoMatch(h: HoldingPnl): { realised: GainSlice[]; open: OpenLot[]; soldByLot: Map<string, number> } {
  const a: Asset = h.asset;
  const group = taxGroupOf(a);
  const rule = TAX_RULES[group];
  type Ev = { id?: string; t: 'buy' | 'sell'; date: string | undefined; sort: string; qty: number; price: number; fees: number; acct: string };
  const evs: Ev[] = [
    ...h.buyLots.map((l, i) => ({ id: l.id, t: 'buy' as const, date: l.date, sort: l.date ?? `0000-${String(i).padStart(4, '0')}`, qty: l.qty, price: l.price, fees: 0, acct: accountKey(l.heldIn) })),
    ...h.sales.map((s, i) => ({ t: 'sell' as const, date: s.date, sort: s.date ?? `9999-${String(i).padStart(4, '0')}`, qty: s.quantity, price: s.sellPrice, fees: s.fees, acct: accountKey(s.heldIn) })),
  ].sort((x, y) => (x.sort === y.sort ? (x.t === 'buy' ? -1 : 1) : x.sort.localeCompare(y.sort)));

  const realised: GainSlice[] = [];
  /** How much of each buy lot (by id) has been sold, FIFO. */
  const soldByLot = new Map<string, number>();

  /** Consumes up to `want` units from one account's open lots, oldest first; returns what is still unmatched. */
  const drainFifo = (lots: OpenLot[], want: number, e: Ev): number => {
    let remaining = want;
    const feePerUnit = e.qty > 0 ? e.fees / e.qty : 0;
    while (remaining > 1e-9 && lots.length > 0) {
      const lot = lots[0];
      const take = Math.min(lot.qty, remaining);
      const days = lot.date && e.date ? daysBetween(lot.date, e.date) : undefined;
      const assumed = days === undefined;
      // ETF units bought from 1-Apr-2023 and sold before 1-Apr-2025 were short-term however long they were held (Sec. 50AA).
      const alwaysShort = group === 'metalEtf' && !!lot.date && !!e.date && lot.date >= '2023-04-01' && e.date < '2025-04-01';
      const term: 'short' | 'long' = !alwaysShort && days !== undefined && days > rule.ltDays ? 'long' : 'short';
      const cost = take * lot.price;
      const proceeds = take * (e.price - feePerUnit);
      realised.push({
        assetId: a.id,
        assetName: a.name,
        assetClass: a.assetClass,
        group,
        currency: a.currency,
        buyDate: lot.date,
        sellDate: e.date,
        qty: take,
        cost,
        proceeds,
        gain: proceeds - cost,
        daysHeld: days,
        term,
        assumed,
        fy: e.date ? financialYearOf(e.date) : undefined,
      });
      if (lot.id) soldByLot.set(lot.id, (soldByLot.get(lot.id) ?? 0) + take);
      lot.qty -= take;
      remaining -= take;
      if (lot.qty <= 1e-9) lots.shift();
    }
    return remaining;
  };

  // FIFO is applied per demat account: a sale only consumes lots bought in the account it was
  // sold from (older lots in another account stay open). If that account doesn't hold enough
  // (e.g. an older sale with no account recorded), the rest spills into the other accounts.
  const queues = new Map<string, OpenLot[]>();
  for (const e of evs) {
    if (e.t === 'buy') {
      const q = queues.get(e.acct) ?? [];
      q.push({ id: e.id, date: e.date, qty: e.qty, price: e.price });
      queues.set(e.acct, q);
      continue;
    }
    let remaining = e.qty;
    for (const acct of [e.acct, ...[...queues.keys()].filter((k) => k !== e.acct)]) {
      const lots = queues.get(acct);
      if (!lots) continue;
      remaining = drainFifo(lots, remaining, e);
      if (remaining <= 1e-9) break;
    }
  }
  const open = [...queues.values()].flat().sort((x, y) => (x.date ?? '').localeCompare(y.date ?? ''));
  return { realised, open, soldByLot };
}

export interface FyGroupSummary {
  group: TaxGroup;
  rule: TaxRule;
  stcg: number;
  ltcg: number;
  /** After set-off of losses (STCL vs LTCG; LTCL only vs LTCG). */
  netStcg: number;
  netLtcg: number;
  exemptionUsed: number;
  taxableStcg: number;
  taxableLtcg: number;
  tax: number;
  /** True when part of the tax uses the user's slab rate. */
  usesSlab: boolean;
}

export interface FySummary {
  fy: string;
  groups: FyGroupSummary[];
  totalGain: number;
  totalTax: number;
  slices: GainSlice[];
}

export function summariseFy(fy: string, slices: GainSlice[], slabRate: number): FySummary {
  const groups: FyGroupSummary[] = [];
  for (const g of Object.keys(TAX_RULES) as TaxGroup[]) {
    const rule = TAX_RULES[g];
    const gs = slices.filter((s) => s.group === g);
    if (gs.length === 0) continue;
    const stcg = gs.filter((s) => s.term === 'short').reduce((a, s) => a + s.gain, 0);
    const ltcg = gs.filter((s) => s.term === 'long').reduce((a, s) => a + s.gain, 0);
    // VDA losses can't be set off against anything.
    const netStcg = g === 'crypto' ? Math.max(0, stcg) : stcg;
    const netLtcg = g === 'crypto' ? Math.max(0, ltcg) : ltcg;
    groups.push({ group: g, rule, stcg, ltcg, netStcg, netLtcg, exemptionUsed: 0, taxableStcg: 0, taxableLtcg: 0, tax: 0, usesSlab: false });
  }

  setOffLosses(groups, slabRate);

  for (const x of groups) {
    x.exemptionUsed = x.rule.exemption ? Math.min(LTCG_EXEMPTION, Math.max(0, x.netLtcg)) : 0;
    x.taxableStcg = Math.max(0, x.netStcg);
    x.taxableLtcg = Math.max(0, x.netLtcg - x.exemptionUsed);
    const stRate = x.rule.stcgRate ?? slabRate;
    const ltRate = x.rule.ltcgRate ?? slabRate;
    x.tax = (x.taxableStcg * stRate) / 100 + (x.taxableLtcg * ltRate) / 100;
    x.usesSlab = (x.rule.stcgRate === null && x.taxableStcg > 0) || (x.rule.ltcgRate === null && x.taxableLtcg > 0);
  }
  return {
    fy,
    groups,
    slices,
    totalGain: slices.reduce((s, x) => s + x.gain, 0),
    totalTax: groups.reduce((s, g) => s + g.tax, 0),
  };
}

/**
 * Sets the year's losses off against gains in every bucket (crypto excluded): long-term losses
 * only against long-term gains, short-term losses against either. The highest-taxed gains are
 * reduced first, and gains already covered by the exemption last.
 */
function setOffLosses(groups: FyGroupSummary[], slabRate: number): void {
  const pool = groups.filter((g) => g.group !== 'crypto');
  type Key = 'netStcg' | 'netLtcg';
  const targets = (keys: Key[]) =>
    pool
      .flatMap((g) =>
        keys.map((key) => ({
          g,
          key,
          rate: (key === 'netStcg' ? g.rule.stcgRate : g.rule.ltcgRate) ?? slabRate,
          /** Part of this gain that carries no tax anyway. */
          free: key === 'netLtcg' && g.rule.exemption ? LTCG_EXEMPTION : 0,
        }))
      )
      .sort((a, b) => b.rate - a.rate);

  const absorb = (from: FyGroupSummary, fromKey: Key, keys: Key[]) => {
    for (const taxedOnly of [true, false]) {
      for (const t of targets(keys)) {
        const room = t.g[t.key] - (taxedOnly ? t.free : 0);
        const off = Math.min(Math.max(0, -from[fromKey]), Math.max(0, room));
        t.g[t.key] -= off;
        from[fromKey] += off;
      }
    }
  };

  // Long-term losses first, because they have fewer places to go.
  for (const g of pool) absorb(g, 'netLtcg', ['netLtcg']);
  for (const g of pool) absorb(g, 'netStcg', ['netStcg', 'netLtcg']);
}

export interface UnrealisedLot {
  asset: Asset;
  group: TaxGroup;
  qty: number;
  buyDate: string | undefined;
  cost: number;
  value: number;
  gain: number;
  term: 'short' | 'long';
  /** Days until a short-term lot turns long-term (undefined if already long / unknown). */
  daysToLong: number | undefined;
}

export function unrealisedLots(h: HoldingPnl, today: string): UnrealisedLot[] {
  if (h.currentPrice === undefined) return [];
  const group = taxGroupOf(h.asset);
  const rule = TAX_RULES[group];
  return fifoMatch(h).open.map((l) => {
    const days = l.date ? daysBetween(l.date, today) : undefined;
    const term: 'short' | 'long' = days !== undefined && days > rule.ltDays ? 'long' : 'short';
    const cost = l.qty * l.price;
    const value = l.qty * (h.currentPrice as number);
    return {
      asset: h.asset,
      group,
      qty: l.qty,
      buyDate: l.date,
      cost,
      value,
      gain: value - cost,
      term,
      daysToLong: days !== undefined && term === 'short' && Number.isFinite(rule.ltDays) ? rule.ltDays + 1 - days : undefined,
    };
  });
}
