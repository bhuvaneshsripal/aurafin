/** IPO bid screen helpers: bids travel between the bid screen and the tracker form in the URL (`bid=2400@118,1200@112`). */

export const MAX_IPO_BIDS = 3;

export interface IpoBid {
  qty: number;
  price: number;
}

export const bidAmount = (b: IpoBid) => b.qty * b.price;

export function encodeBids(bids: IpoBid[]): string {
  return bids.map((b) => `${b.qty}@${b.price}`).join(',');
}

export function parseBids(raw: string | null | undefined): IpoBid[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((p) => p.split('@'))
    .map(([q, pr]) => ({ qty: Number(q), price: Number(pr) }))
    .filter((b) => Number.isFinite(b.qty) && Number.isFinite(b.price) && b.qty > 0 && b.price > 0)
    .slice(0, MAX_IPO_BIDS);
}

/** The exchange blocks money for the largest bid, so that is the one the tracker records. */
export function topBid(bids: IpoBid[]): IpoBid | undefined {
  return bids.reduce<IpoBid | undefined>((best, b) => (!best || bidAmount(b) > bidAmount(best) ? b : best), undefined);
}

/** "₹2,83,200.00" */
export const formatRupees = (n: number) =>
  `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
