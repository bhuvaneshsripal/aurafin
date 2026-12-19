import type { Asset } from '../types';
import { ASSET_CLASS_LABELS } from './taxonomy';
import { capBucket, CAP_META, profileKey, type SectorProfile } from './sectors';

/**
 * Order asset classes appear in the Excel/CSV export:
 * Direct Stock, ETF, SIP, Commodities (gold, silver…), Cash & Savings, then
 * everything else. Inside each class the holdings run A–Z by name.
 */
const COMMODITY_CLASSES = new Set(['gold', 'silver', 'platinum', 'other_commodity']);

function classRank(assetClass: string): number {
  if (assetClass === 'stock') return 0;
  if (assetClass === 'etf') return 1;
  if (assetClass === 'sip') return 2;
  if (COMMODITY_CLASSES.has(assetClass)) return 3;
  if (assetClass === 'cash') return 4;
  return 5;
}

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

export function sortAssetsForExport<T extends Asset>(assets: T[]): T[] {
  return [...assets].sort(
    (a, b) =>
      classRank(a.assetClass) - classRank(b.assetClass) ||
      collator.compare(ASSET_CLASS_LABELS[a.assetClass] ?? a.assetClass, ASSET_CLASS_LABELS[b.assetClass] ?? b.assetClass) ||
      collator.compare(a.name ?? '', b.name ?? '')
  );
}

/** "Large Cap" / "Mid Cap" / "Small Cap" for single stocks; blank for ETFs, funds, cash, gold etc. */
export function capLabelForExport(asset: Asset, profiles: Record<string, SectorProfile | null | undefined>): string {
  if (asset.assetClass !== 'stock' && asset.assetClass !== 'international_equity' && asset.assetClass !== 'ipo_pre_ipo' && asset.assetClass !== 'equity_other') return '';
  const key = capBucket(asset, asset.symbol ? profiles[profileKey(asset)] : undefined);
  if (key !== 'large' && key !== 'mid' && key !== 'small') return '';
  return CAP_META[key].label.replace(/ cap$/, ' Cap');
}

/** Rounds to 2 decimals (kept as a number so Excel can still calculate with it). */
export const round2 = (v: number | undefined | null): number | '' =>
  v === undefined || v === null || !Number.isFinite(v) ? '' : Math.round(v * 100) / 100;
