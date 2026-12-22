import type { Asset } from '../types';
import { computeHoldingPnl } from './investmentPnl';

/** A stock the person wants to buy once it comes down to `buyPrice` (shown as "Target price"). */
export interface BuyNote {
  id: string;
  symbol: string;
  name: string;
  market: 'IN' | 'US';
  buyPrice: number;
  /** What each unit originally cost, before it was sold. */
  boughtPrice?: number;
  /** What the person sold it at, when this is a "buy it back cheaper" note. */
  sellPrice?: number;
  /** Units they plan to buy back. */
  quantity?: number;
  createdAt: number;
}

export const buyNoteKey = (n: Pick<BuyNote, 'symbol' | 'market'>) => `${n.market}:${n.symbol.toUpperCase()}`;

/** How far today's price is from the noted buy price. `reached` once it is at or below it. */
export function buyStatus(current: number, buyPrice: number) {
  const gap = Math.round((current - buyPrice) * 100) / 100;
  return { reached: gap <= 0, gap: Math.abs(gap), percent: current > 0 ? (Math.abs(gap) / current) * 100 : 0 };
}

const bare = (s: string) => s.trim().toUpperCase().replace(/\.(NS|BO)$/, '');

export interface PastSale {
  symbol: string;
  name: string;
  market: 'IN' | 'US';
  date: string;
  price: number;
  quantity: number;
}

/** The latest recorded sale of every stock, newest first. Same-day sales are combined (average price). */
export function latestSales(assets: Asset[]): PastSale[] {
  const bySymbol = new Map<string, PastSale>();
  for (const a of assets) {
    if (!a.symbol || /^\d+$/.test(a.symbol)) continue;
    const market = a.currency === 'USD' ? 'US' : 'IN';
    const key = `${market}:${bare(a.symbol)}`;
    for (const s of a.saleLots ?? []) {
      if (!s.date || !(s.quantity > 0) || !(s.price > 0)) continue;
      const cur = bySymbol.get(key);
      if (!cur || s.date > cur.date) {
        bySymbol.set(key, { symbol: a.symbol, name: a.name, market, date: s.date, price: s.price, quantity: s.quantity });
      } else if (s.date === cur.date) {
        const quantity = cur.quantity + s.quantity;
        cur.price = Math.round(((cur.price * cur.quantity + s.price * s.quantity) / quantity) * 100) / 100;
        cur.quantity = quantity;
      }
    }
  }
  return [...bySymbol.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export const sameStock = (a: { symbol: string; market: string }, b: { symbol: string; market: string }) =>
  a.market === b.market && bare(a.symbol) === bare(b.symbol);

/** Average cost per unit of the units sold in `sale`, if a purchase price was recorded. */
export function boughtPriceOf(assets: Asset[], sale: PastSale): number | undefined {
  let cost = 0;
  let units = 0;
  for (const a of assets) {
    if (!a.symbol || !sameStock({ symbol: a.symbol, market: a.currency === 'USD' ? 'US' : 'IN' }, sale)) continue;
    for (const s of computeHoldingPnl(a, undefined, false).sales) {
      if (s.date !== sale.date || !(s.costBasis > 0)) continue;
      cost += s.costBasis * s.quantity;
      units += s.quantity;
    }
  }
  return units > 0 ? Math.round((cost / units) * 100) / 100 : undefined;
}

/** What buying back at `buyPrice` gains over having kept the sale money at `sellPrice`. */
export function rebuyGain(sellPrice: number, buyPrice: number, quantity = 1) {
  return { amount: Math.round((sellPrice - buyPrice) * quantity * 100) / 100, percent: ((sellPrice - buyPrice) / sellPrice) * 100 };
}

/** How far (0 to 100) the price has fallen from the sell price towards the buy price. */
export function fallProgress(current: number, sellPrice: number, buyPrice: number) {
  if (!(sellPrice > buyPrice)) return null;
  return Math.min(100, Math.max(0, ((sellPrice - current) / (sellPrice - buyPrice)) * 100));
}

/** Keeps only well-formed rows from storage. */
export function cleanBuyNotes(raw: unknown): BuyNote[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (n): n is BuyNote =>
      !!n && typeof n.id === 'string' && typeof n.symbol === 'string' && typeof n.name === 'string' &&
      (n.market === 'IN' || n.market === 'US') && typeof n.buyPrice === 'number' && n.buyPrice > 0
  );
}
