import type { KeyboardEvent, MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Asset } from '../types';
import { useAssetsStore } from '../store/assetsStore';
import { stockAlertUrl } from '../utils/alertLinks';
import { MARKET_SELECTABLE_CLASSES } from '../utils/taxonomy';

interface Props {
  /** A holding, or just its id... */
  asset?: Asset;
  assetId?: string;
  /** ...or a bare stock (watchlists, weekly figures). */
  symbol?: string;
  market?: string;
  exchange?: string;
  name?: string;
}

/**
 * A stock's name that opens its analysis page (/stock). Plain text when there is no listed symbol
 * (gold, deposits, mutual funds...). It is a span with role="link", not an <a>, because many names sit
 * inside rows and cards that are themselves buttons; the click stops here so the row doesn't also open.
 */
export default function StockNameLink({ asset, assetId, symbol, market, exchange, name }: Props) {
  const navigate = useNavigate();
  const found = useAssetsStore((s) => (assetId ? s.assets.find((a) => a.id === assetId) : undefined));
  const holding = asset ?? found;
  const sym = (holding ? holding.symbol : symbol)?.trim();
  const label = name ?? holding?.name ?? sym ?? '';
  const listed = !!sym && !/^\d+$/.test(sym) && (!holding || MARKET_SELECTABLE_CLASSES.has(holding.assetClass));
  if (!listed) return <>{label}</>;

  const us = holding ? (holding.market ?? (holding.currency === 'USD' ? 'US' : 'IN')) === 'US' : market === 'US';
  const open = (e: MouseEvent | KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    navigate(stockAlertUrl(sym, us ? 'US' : 'IN', label, exchange));
  };
  return (
    <span
      role="link"
      tabIndex={0}
      title="Open stock page"
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter') open(e);
      }}
      className="relative z-10 cursor-pointer rounded-sm hover:text-primary-ink hover:underline"
    >
      {label}
    </span>
  );
}
