import { confirmAction } from '../store/confirmStore';
import { useMemo, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { Badge, Card, cn } from './ui';
import { money, type Exchange } from '../utils/valuation';
import StockNameLink from './StockNameLink';

/** A saved stock with the numbers from the last time it was valued. */
export type WatchItem = {
  symbol: string;
  name: string;
  exchange: Exchange;
  price: number;
  x2: number;
  x3: number;
  /** When these numbers were last calculated (set on save, then on every refresh). */
  savedAt: number;
  /** The person changed the assumptions by hand. Refreshes then update only the price. */
  manual?: boolean;
};

export const WATCHLIST_KEY = 'aurafin.valuation.watchlist';

/** Keeps only well-formed items (used for both the local copy and what the account sends back). */
export function cleanWatchlist(v: unknown): WatchItem[] {
  return Array.isArray(v)
    ? (v.filter(
        (w) =>
          w &&
          typeof w.symbol === 'string' &&
          (w.exchange === 'NSE' || w.exchange === 'BSE' || w.exchange === 'US') &&
          [w.price, w.x2, w.x3].every((n) => typeof n === 'number' && n > 0),
      ) as WatchItem[])
    : [];
}

export function readWatchlist(): WatchItem[] {
  try {
    return cleanWatchlist(JSON.parse(localStorage.getItem(WATCHLIST_KEY) || '[]'));
  } catch {
    return [];
  }
}

export function writeWatchlist(w: WatchItem[]) {
  try {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(w));
  } catch {
    /* storage unavailable */
  }
}

type Status = 'deep' | 'under' | 'exp';
const STATUS: Record<Status, { label: string; badge: string; text: string }> = {
  deep: {
    label: 'Deep value',
    badge: '!bg-emerald-100 !text-emerald-700 dark:!bg-emerald-400/15 dark:!text-emerald-300',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  under: {
    label: 'Undervalued',
    badge: '!bg-amber-100 !text-amber-700 dark:!bg-amber-400/15 dark:!text-amber-300',
    text: 'text-amber-600 dark:text-amber-300',
  },
  exp: {
    label: 'Expensive',
    badge: '!bg-red-100 !text-red-700 dark:!bg-red-400/15 dark:!text-red-300',
    text: 'text-red-600 dark:text-red-400',
  },
};
const statusOf = (w: WatchItem): Status => (w.price <= w.x3 ? 'deep' : w.price <= w.x2 ? 'under' : 'exp');
/** Negative = below X/2 (cheaper). Used for sorting and the text under the price. */
const vsX2 = (w: WatchItem) => ((w.price - w.x2) / w.x2) * 100;

/** "today, 6:02 pm" for today, otherwise "7 Nov". */
function asOf(ts: number): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  if (d.toDateString() === new Date().toDateString()) {
    return `today, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
  }
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

const FILTERS: { id: 'all' | Status; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'deep', label: 'Deep value' },
  { id: 'under', label: 'Undervalued' },
  { id: 'exp', label: 'Expensive' },
];

export default function ValuationWatchlist({
  items,
  onOpen,
  onRemove,
  onRefresh,
  refreshing = false,
}: {
  items: WatchItem[];
  onOpen: (w: WatchItem) => void;
  onRemove: (w: WatchItem) => void;
  /** Re-values every saved stock now. */
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const [filter, setFilter] = useState<'all' | Status>('all');

  const shown = useMemo(
    () =>
      items
        .filter((w) => filter === 'all' || statusOf(w) === filter)
        // Cheapest against X/2 first.
        .sort((a, b) => vsX2(a) - vsX2(b)),
    [items, filter],
  );

  if (items.length === 0) return null;

  return (
    <section aria-label="Watchlist" className="mb-4 mt-5">
      <div className="mb-2 flex items-center gap-2">
      <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-2.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <h2 className="mr-1.5 shrink-0 text-[13px] font-semibold text-ink sm:text-sm">Watchlist</h2>
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              '!rounded-md inline-flex h-7 shrink-0 items-center border px-2 text-[11px] font-semibold transition-colors sm:h-8 sm:px-3.5 sm:text-xs',
              filter === f.id
                ? 'border-transparent bg-brand-600 text-white dark:bg-brand-500'
                : 'border-line bg-surface text-muted hover:bg-surface-hover',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label={refreshing ? 'Updating watchlist' : 'Update watchlist now'}
            title="Update prices and valuations now"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-muted transition-colors hover:bg-surface-hover disabled:opacity-60 sm:h-8 sm:w-8"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">No saved stocks in this group.</p>
        </Card>
      ) : (
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {shown.map((w: WatchItem) => {
            const st = STATUS[statusOf(w)];
            const d = vsX2(w);
            const note =
              d > 0
                ? d > 100
                  ? `${(w.price / w.x2).toFixed(0)}x above X/2`
                  : `${d.toFixed(0)}% above X/2`
                : w.price >= w.x3
                  ? `${Math.abs(d).toFixed(0)}% below X/2`
                  : `${(((w.x3 - w.price) / w.x3) * 100).toFixed(0)}% below X/3`;
            return (
              <li key={`${w.symbol}-${w.exchange}`} className="relative">
                <button
                  type="button"
                  onClick={() => onOpen(w)}
                  className="h-full w-full rounded-2xl border border-line bg-surface p-4 pr-10 text-left shadow-card transition-colors hover:bg-surface-hover"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-semibold text-ink">
                      <StockNameLink symbol={w.symbol} market={w.exchange === 'US' ? 'US' : 'IN'} exchange={w.exchange} name={w.name || w.symbol} />
                      {w.exchange === 'US' && <span className="ml-1.5 rounded border border-line px-1 py-px align-middle text-[10px] font-semibold text-muted">US</span>}
                    </span>
                    <Badge className={cn('!rounded-full px-2.5 shrink-0', st.badge)}>{st.label}</Badge>
                  </div>
                  <div className="mt-2 flex items-end justify-between gap-2">
                    <span className="text-lg font-semibold text-ink font-numeric">{money(w.price, w.exchange)}</span>
                    <span className={cn('text-xs font-semibold', st.text)}>{note}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-muted font-numeric">
                    X/3 {money(w.x3, w.exchange)} · X/2 {money(w.x2, w.exchange)} · as of {asOf(w.savedAt)}
                  </div>
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${w.symbol} from watchlist`}
                  onClick={async () => {
                    if (await confirmAction({ title: `Remove ${w.symbol}?`, description: 'This removes it from your valuation watchlist.', confirmLabel: 'Remove' })) onRemove(w);
                  }}
                  className="absolute right-1.5 top-1.5 flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-surface-hover hover:text-ink"
                >
                  <X size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
