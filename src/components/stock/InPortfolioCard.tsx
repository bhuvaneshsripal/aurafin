import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Wallet } from 'lucide-react';
import { useAssetsStore } from '../../store/assetsStore';
import { useHouseholdProfilesStore } from '../../store/householdProfilesStore';
import { useLivePricesStore } from '../../store/livePricesStore';
import { resolveAssetValues } from '../../utils/assetValues';
import { isFullySold } from '../../utils/investmentPnl';
import { MARKET_SELECTABLE_CLASSES } from '../../utils/taxonomy';
import { formatPercentMagnitude, formatPreciseCurrency, formatSignedCurrency, hideNumber } from '../../utils/privateFormat';
import { cn } from '../ui';

const bareSymbol = (s: string) => s.replace(/\.(NS|BO)$/i, '').toUpperCase();

/**
 * "In your portfolio" on a stock's page: how many shares you hold, what you paid on average and your profit / loss,
 * with a tap-through to that holding's Holding details (which in turn links back here). Renders nothing for a stock
 * you don't own.
 */
export default function InPortfolioCard({ symbol, market, className }: { symbol: string; market: 'IN' | 'US'; className?: string }) {
  const navigate = useNavigate();
  const assets = useAssetsStore((s) => s.assets);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const livePrices = useLivePricesStore((s) => s.prices);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const goldPerGram = useLivePricesStore((s) => s.goldPricePerGram);

  const holding = useMemo(() => {
    const want = bareSymbol(symbol);
    const matches = (activeProfileId ? assets.filter((a) => a.profileId === activeProfileId) : assets).filter(
      (a) =>
        MARKET_SELECTABLE_CLASSES.has(a.assetClass) &&
        !!a.symbol &&
        bareSymbol(a.symbol) === want &&
        (a.market ?? 'IN') === market &&
        (a.quantity ?? 0) > 0 &&
        !isFullySold(a)
    );
    // The same stock held twice (two brokers): show the bigger position.
    return matches.sort((x, y) => (y.quantity ?? 0) - (x.quantity ?? 0))[0];
  }, [assets, activeProfileId, symbol, market]);

  if (!holding) return null;

  const { invested, pnl } = resolveAssetValues(holding, livePrices, sipValues, goldPerGram);
  const qty = holding.quantity ?? 0;
  const avg = holding.avgCost ?? (invested !== undefined && qty > 0 ? invested / qty : undefined);
  const up = (pnl ?? 0) >= 0;

  const open = () => navigate(`/wealth?tab=assets&holding=${encodeURIComponent(holding.id)}`);
  return (
    <button
      type="button"
      onClick={open}
      aria-label={`In your portfolio: ${holding.name}. Open holding details`}
      className={cn(
        'flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-left transition-colors hover:bg-surface-hover active:opacity-80 sm:bg-surface-muted',
        className
      )}
    >
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600/10 text-brand-600 dark:text-brand-400">
        <Wallet size={17} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-ink">In your portfolio</span>
        <span className="mt-0.5 block text-xs text-muted font-numeric">
          {hideNumber(qty)} qty
          {avg !== undefined && <> · avg {formatPreciseCurrency(avg, holding.currency)}</>}
          {pnl !== undefined && (
            <span className={cn('font-medium', up ? 'text-emerald-600' : 'text-red-500')}>
              {' · '}
              {formatSignedCurrency(pnl, holding.currency)}
              {invested ? ` (${formatPercentMagnitude(Math.abs((pnl / invested) * 100))})` : ''}
            </span>
          )}
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
    </button>
  );
}
