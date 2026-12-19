import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, TrendingDown, TrendingUp } from 'lucide-react';
import { Card, CardHeader, EmptyState, Skeleton } from './ui';
import CompanyLogo from './CompanyLogo';
import { fetchLiveQuotes, type LiveQuoteDetail } from '../utils/marketPrices';
import { readSavedStocks, WATCHLIST_CHANGED_EVENT, type SavedStock } from '../utils/savedStocks';
import { WATCHLIST_REMOTE_EVENT } from '../utils/watchlistSync';
import { quoteKey, skey, watchlistQuoteCache, bare } from '../utils/appWarmup';
import { fmtPrice } from '../utils/stockDetail';
import { visibleInterval } from '../utils/visibleInterval';

interface Mover {
  stock: SavedStock;
  price: number;
  pct: number;
}

function Row({ m, onOpen }: { m: Mover; onOpen: (s: SavedStock) => void }) {
  const up = m.pct >= 0;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(m.stock)}
        className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-surface-muted"
      >
        <CompanyLogo symbol={m.stock.symbol} name={m.stock.name} market={m.stock.market} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-ink">{m.stock.name || bare(m.stock.symbol)}</span>
          <span className="block text-[12px] text-muted">{fmtPrice(m.price, m.stock.market)}</span>
        </span>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 font-numeric text-[13px] font-semibold ${
            up ? 'bg-emerald-50 text-positive dark:bg-emerald-900/25' : 'bg-red-50 text-negative dark:bg-red-900/25'
          }`}
        >
          {up ? '+' : '−'}
          {Math.abs(m.pct).toFixed(2)}%
        </span>
      </button>
    </li>
  );
}

function Group({ title, icon, tone, rows, onOpen }: { title: string; icon: React.ReactNode; tone: string; rows: Mover[]; onOpen: (s: SavedStock) => void }) {
  if (!rows.length) return null;
  return (
    <div>
      <p className={`mb-1 flex items-center gap-1.5 px-2 text-[11.5px] font-bold uppercase tracking-wide ${tone}`}>
        {icon}
        {title}
      </p>
      <ul>{rows.map((m) => <Row key={skey(m.stock)} m={m} onOpen={onOpen} />)}</ul>
    </div>
  );
}

/** Overview: today's 2 best and 2 worst movers across the whole saved watchlist. */
export default function WatchlistMoversCard() {
  const navigate = useNavigate();
  const [stocks, setStocks] = useState<SavedStock[]>(() => readSavedStocks());
  const [quotes, setQuotes] = useState<Map<string, LiveQuoteDetail>>(() => new Map(watchlistQuoteCache));
  const [loading, setLoading] = useState(true);

  // Re-read the list when it changes on this device or arrives from another one.
  useEffect(() => {
    const reread = () => setStocks(readSavedStocks());
    window.addEventListener(WATCHLIST_CHANGED_EVENT, reread);
    window.addEventListener(WATCHLIST_REMOTE_EVENT, reread);
    return () => {
      window.removeEventListener(WATCHLIST_CHANGED_EVENT, reread);
      window.removeEventListener(WATCHLIST_REMOTE_EVENT, reread);
    };
  }, []);

  const lookups = useMemo(() => stocks.map((s) => ({ key: quoteKey(s), market: s.market })), [stocks]);
  const load = useCallback(() => {
    if (lookups.length === 0) {
      setLoading(false);
      return () => {};
    }
    let cancelled = false;
    fetchLiveQuotes(lookups)
      .then((got) => {
        got.forEach((v, k) => watchlistQuoteCache.set(k, v));
        if (!cancelled) setQuotes((prev) => new Map([...prev, ...got]));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lookups]);
  useEffect(() => {
    let stop = load();
    const stopPoll = visibleInterval(() => {
      stop();
      stop = load();
    }, 60_000);
    return () => {
      stop();
      stopPoll();
    };
  }, [load]);

  const { best, worst, counted } = useMemo(() => {
    const all: Mover[] = [];
    for (const stock of stocks) {
      const q = quotes.get(quoteKey(stock));
      if (q?.previousClose && q.price > 0) all.push({ stock, price: q.price, pct: ((q.price - q.previousClose) / q.previousClose) * 100 });
    }
    all.sort((a, b) => b.pct - a.pct);
    const best = all.slice(0, 2);
    const worst = all.slice(Math.max(best.length, all.length - 2)).reverse(); // never repeats a stock from "best"
    return { best, worst, counted: all.length };
  }, [stocks, quotes]);

  const open = (s: SavedStock) =>
    navigate(
      `/stock?symbol=${encodeURIComponent(s.symbol)}&market=${s.market}&name=${encodeURIComponent(s.name)}&ex=${encodeURIComponent(
        s.market === 'US' ? 'US market' : s.exchange || 'NSE'
      )}`
    );

  return (
    <Card padding="lg" className="h-full">
      <CardHeader
        title="Watchlist movers"
        description="Today, across your whole watchlist"
        actions={
          <Link to="/watchlist" className="text-[13px] font-medium text-primary-ink hover:underline">
            Watchlist
          </Link>
        }
      />
      {loading && counted === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : stocks.length === 0 ? (
        <EmptyState
          compact
          icon={<Bookmark size={18} />}
          title="No stocks on your watchlist"
          description="Save stocks with the bookmark on a stock page and today's best and worst performers show up here."
        />
      ) : counted === 0 ? (
        <p className="text-[13px] text-muted">Prices are not available right now. Check back in a moment.</p>
      ) : (
        <div className="space-y-4">
          <Group title="Best performers" icon={<TrendingUp size={13} aria-hidden />} tone="text-positive" rows={best} onOpen={open} />
          <Group title="Worst performers" icon={<TrendingDown size={13} aria-hidden />} tone="text-negative" rows={worst} onOpen={open} />
          <p className="px-2 text-[11.5px] text-muted">Change since yesterday's close · {counted} stock{counted === 1 ? '' : 's'} checked</p>
        </div>
      )}
    </Card>
  );
}
