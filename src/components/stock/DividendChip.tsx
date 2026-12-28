import { useEffect, useState } from 'react';
import { Coins } from 'lucide-react';
import { cn } from '../ui';
import Modal from '../Modal';
import DividendDetails from './DividendDetails';
import { fetchDividends, summarizeDividends, type DividendData } from '../../utils/dividends';
import { currencySymbol, fmtNum, type Exchange, type Market } from '../../utils/stockDetail';

/** "Dividend" button for the stock page header: says at a glance whether the stock pays one,
 *  and opens the months and amounts paid. Sits right after the Valuation button. */
export default function DividendChip({
  symbol,
  market,
  exchange,
  price,
}: {
  symbol: string;
  market: Market;
  exchange: Exchange;
  price: number | null;
}) {
  const [data, setData] = useState<DividendData | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setState('loading');
    setData(null);
    setOpen(false);
    fetchDividends(symbol, market, exchange)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setState('ready');
      })
      .catch(() => !cancelled && setState('failed'));
    return () => {
      cancelled = true;
    };
  }, [symbol, market, exchange]);

  if (state === 'failed') return null;
  if (state === 'loading' || !data) {
    return <span className="inline-flex h-10 w-32 shrink-0 animate-pulse rounded-lg border border-line bg-surface-muted" aria-hidden />;
  }

  const sum = summarizeDividends(data, price);
  const cur = currencySymbol(market);
  const label = sum.paysNow ? `${cur}${fmtNum(sum.ttmPerShare, market)}` : sum.everPaid ? 'None this year' : 'No dividend';

  return (
    <div className="shrink-0">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        title="Dividends paid by this company"
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface px-4 text-[14px] font-semibold text-ink-2 transition-colors hover:bg-surface-hover"
      >
        <Coins size={18} />
        Dividend
        <span
          className={cn(
            'rounded-md px-1.5 py-0.5 text-xs font-semibold font-numeric',
            sum.paysNow ? 'bg-positive-soft text-positive' : 'bg-surface-muted text-muted'
          )}
        >
          {label}
          {sum.paysNow && sum.yieldPct !== null && ` · ${sum.yieldPct.toFixed(1)}%`}
        </span>
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title={`Dividend · ${symbol}`} widthClassName="max-w-md">
        <DividendDetails data={data} summary={sum} market={market} />
      </Modal>
    </div>
  );
}
