/** IPO allotment outcomes applied to a saved asset. Pure functions: callers save the returned asset. */
import type { Asset } from '../types';
import { newId } from './id';
import { computeHoldingPnl } from './investmentPnl';
import { toIsoDate } from './date';

/** Id prefix of the purchase lot created by an allotment, so a later correction replaces it. */
const LOT_PREFIX = 'ipo-';

/** True once the allotment date has arrived and the bid is still waiting for its outcome. */
export function isAllotmentDue(asset: Asset, todayIso: string): boolean {
  const ipo = asset.ipo;
  return !!ipo && ipo.stage === 'applied' && !!ipo.allotmentDate && ipo.allotmentDate.slice(0, 10) <= todayIso;
}

/** "Allotted": records shares + issue price, adds them as a purchase so they count in Wealth. */
export function applyIpoAllotment(asset: Asset, input: { shares: number; price: number; date?: string }): Asset {
  const { shares, price } = input;
  const date = (input.date || asset.ipo?.allotmentDate || toIsoDate()).slice(0, 10);
  const lots = [
    ...(asset.shareLots ?? []).filter((l) => !l.id.startsWith(LOT_PREFIX)),
    { id: `${LOT_PREFIX}${newId()}`, date, quantity: shares, price },
  ];
  const pnl = computeHoldingPnl({ ...asset, shareLots: lots }, undefined, false);
  const value = Math.round(pnl.remainingQty * price * 100) / 100;
  return {
    ...asset,
    ipo: { ...(asset.ipo ?? { stage: 'allotted' }), stage: 'allotted', sharesAllotted: shares, issuePrice: price },
    shareLots: lots,
    quantity: pnl.remainingQty,
    avgCost: pnl.avgBuyCost,
    investedValue: pnl.investedValue,
    value,
    pnl: 0,
    pnlPercent: 0,
    updatedAt: Date.now(),
  };
}

/** "Not allotted": the money is unblocked, nothing is held. */
export function markIpoNotAllotted(asset: Asset): Asset {
  return {
    ...asset,
    ipo: { ...(asset.ipo ?? { stage: 'not_allotted' }), stage: 'not_allotted' },
    updatedAt: Date.now(),
  };
}
