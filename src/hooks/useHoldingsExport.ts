import { useMemo } from 'react';
import { useAssetsStore } from '../store/assetsStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { useLivePricesStore } from '../store/livePricesStore';
import { toast } from '../store/toastStore';
import { useSectorProfiles } from './useSectorProfiles';
import { useDisplayName } from './useDisplayName';
import { ASSET_CLASS_LABELS } from '../utils/taxonomy';
import { resolveAssetValues } from '../utils/assetValues';
import { computeHoldingPnl, isFullySold } from '../utils/investmentPnl';
import { combineAcrossProfiles } from '../utils/mergeHoldings';
import { isSectorAsset } from '../utils/sectors';
import { capLabelForExport, round2, sortAssetsForExport } from '../utils/exportOrder';
import { safeFilename } from '../utils/exportCsv';
import { exportHoldingsXlsx } from '../utils/exportHoldingsXlsx';

/**
 * The holdings Excel file (Active holdings + Sold stocks), shared by Wealth → Export and
 * Reports so both always download exactly the same file.
 */
export function useHoldingsExport() {
  const allAssets = useAssetsStore((s) => s.assets);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const livePrices = useLivePricesStore((s) => s.prices);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const liveGoldPricePerGram = useLivePricesStore((s) => s.goldPricePerGram);
  const displayName = useDisplayName();

  // Same view the Wealth list shows: one profile, or every profile combined.
  const viewAssets = useMemo(
    () => (activeProfileId ? allAssets.filter((a) => a.profileId === activeProfileId) : combineAcrossProfiles(allAssets)),
    [allAssets, activeProfileId]
  );
  const { profiles: sectorProfiles, loading: sectorsLoading } = useSectorProfiles(useMemo(() => viewAssets.filter(isSectorAsset), [viewAssets]));

  // File is named Aurafin_<username> (an email falls back to the part before the @).
  const fileName = `Aurafin_${safeFilename(displayName.split('@')[0], 'user').replace(/\s+/g, '_')}`;

  const exportHoldings = async (): Promise<boolean> => {
    // Market cap comes from a live company lookup; wait for it so no stock is labelled before its size is known.
    if (sectorsLoading) {
      toast.info('Still looking up company sizes — try again in a few seconds.');
      return false;
    }
    const sorted = sortAssetsForExport(viewAssets);
    // Fully sold-out holdings go in their own "Sold stocks" table, apart from what is still held.
    const active = sorted
      .filter((a) => !isFullySold(a))
      .map((a) => {
        const { invested, currentPrice, value, pnl, pnlPercent } = resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram);
        return {
          Name: a.name,
          Symbol: a.symbol ?? '',
          Quantity: a.quantity ?? '',
          'Avg. Cost': round2(a.avgCost),
          'Asset Class': ASSET_CLASS_LABELS[a.assetClass],
          'Market Cap': capLabelForExport(a, sectorProfiles),
          Invested: invested ?? '',
          'Current Price': currentPrice ?? '',
          'Current Value': value,
          'P&L': pnl ?? '',
          'P&L %': pnlPercent !== undefined ? round2(pnlPercent) : '',
          Currency: a.currency,
        };
      });
    const sold = sorted
      .filter((a) => isFullySold(a))
      .map((a) => {
        const h = computeHoldingPnl(a, undefined, false);
        const lastSale = h.sales.map((x) => x.date).filter((d): d is string => !!d).sort().pop() ?? '';
        return {
          Name: a.name,
          Symbol: a.symbol ?? '',
          'Qty Sold': round2(h.totalSoldQty),
          'Avg. Buy Price': round2(h.lifetimeAvgBuyCost),
          'Avg. Sell Price': h.totalSoldQty > 0 ? round2(h.totalSaleProceeds / h.totalSoldQty) : '',
          'Asset Class': ASSET_CLASS_LABELS[a.assetClass],
          Invested: round2(h.totalCostOfSold),
          'Sale Value': round2(h.totalSaleProceeds),
          'Realised P&L': round2(h.realizedPnl),
          'P&L %': round2(h.realizedPnlPercent),
          'Last Sold On': lastSale,
          Currency: a.currency,
        };
      });
    try {
      await exportHoldingsXlsx(fileName, active, sold);
      return true;
    } catch (err) {
      console.error('Export failed', err);
      toast.error('Could not create the Excel file. Please try again.');
      return false;
    }
  };

  return { exportHoldings, fileName, hasAssets: allAssets.length > 0 };
}
