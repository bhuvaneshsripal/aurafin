import type { Asset } from '../types';
import { MARKET_SELECTABLE_CLASSES } from './taxonomy';

/**
 * "Known / Unknown" marker on market holdings (stock, ETF, international equity).
 *
 * `boughtWithoutAnalysis === true`  → Unknown (red warning icon)
 * `boughtWithoutAnalysis === false` → Known   (green tick icon)
 * `undefined`                       → never chosen. Treated as Known so a newly added
 *                                     stock never shows an empty marker.
 */
export function supportsKnownFlag(a: Pick<Asset, 'assetClass' | 'symbol'>): boolean {
  return Boolean(a.symbol) && MARKET_SELECTABLE_CLASSES.has(a.assetClass);
}

/** True when the holding should show the red "Unknown" marker. */
export function isUnknownHolding(a: Pick<Asset, 'boughtWithoutAnalysis'>): boolean {
  return a.boughtWithoutAnalysis === true;
}

/** True when the holding should show the green "Known" marker (explicitly Known, or not chosen yet). */
export function isKnownHolding(a: Pick<Asset, 'assetClass' | 'symbol' | 'boughtWithoutAnalysis'>): boolean {
  return supportsKnownFlag(a) && a.boughtWithoutAnalysis !== true;
}

/** Stamps a brand-new market holding as Known unless a choice was already made. */
export function withDefaultKnown<T extends Asset>(a: T): T {
  if (a.boughtWithoutAnalysis !== undefined || !supportsKnownFlag(a)) return a;
  return { ...a, boughtWithoutAnalysis: false };
}
