import { toast } from '../store/toastStore';
import LoadingDots from '../components/LoadingDots';
import FadeScrollRow from '../components/FadeScrollRow';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Search, NotebookPen, Pencil, X } from 'lucide-react';
import { Badge, Button, Card, Input, LoadingState, PageHeader, cn, inputClassesFit } from '../components/ui';
import SoldHistory from '../components/SoldHistory';
import { soldLookup } from '../utils/sinceSold';
import type { ActivityEntry } from '../utils/investmentPnl';
import { useBuyNotes } from '../hooks/useBuyNotes';
import { useQuotesStatus } from '../hooks/useQuotes';
import { confirmAction } from '../store/confirmStore';
import { formatCurrency } from '../utils/currency';
import { searchStockSymbols, type StockSearchResult } from '../utils/marketPrices';
import { boughtPriceOf, buyNoteKey, buyStatus, latestSales, rebuyGain, sameStock, type BuyNote, type PastSale } from '../utils/buyNotes';
import { useAssetsStore } from '../store/assetsStore';

type Hit = StockSearchResult & { market: 'IN' | 'US' };
type Filter = 'all' | 'reached' | 'waiting';
interface Draft {
  id: string;
  bought: string;
  sell: string;
  buy: string;
  qty: string;
}

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'reached', label: 'Reached' },
  { key: 'waiting', label: 'Waiting' },
];

/** Same badge and text colours as the Valuation watchlist cards. */
const TONE = {
  reached: {
    label: 'Price reached',
    badge: '!bg-emerald-100 !text-emerald-700 dark:!bg-emerald-400/15 dark:!text-emerald-300',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  near: {
    label: 'Near target',
    badge: '!bg-amber-100 !text-amber-700 dark:!bg-amber-400/15 dark:!text-amber-300',
    text: 'text-amber-600 dark:text-amber-300',
  },
  waiting: {
    label: 'Waiting',
    badge: '!bg-red-100 !text-red-700 dark:!bg-red-400/15 dark:!text-red-300',
    text: 'text-red-600 dark:text-red-400',
  },
};
/** A stock this close (in %) to its target shows as "Near target". */
const NEAR_PERCENT = 10;

const optional = (text: string) => (Number(text) > 0 ? Number(text) : undefined);

export default function Note() {
  const { notes, failed, save } = useBuyNotes();
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<Hit | null>(null);
  const [price, setPrice] = useState('');
  const [bought, setBought] = useState('');
  const [sell, setSell] = useState('');
  const [qty, setQty] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<Draft | null>(null);
  const assets = useAssetsStore((s) => s.assets);
  const sales = latestSales(assets);

  // Search NSE/BSE and US as the person types.
  useEffect(() => {
    const q = query.trim();
    setHits(null);
    const wanted = !picked && q.length >= 3;
    setSearching(wanted);
    if (!wanted) return;
    let stopped = false;
    const t = window.setTimeout(async () => {
      const [inRes, usRes] = await Promise.all([searchStockSymbols(q, 'IN'), searchStockSymbols(q, 'US')]);
      if (stopped) return;
      const indian: Hit[] = (inRes ?? []).slice(0, 6).map((r) => ({ ...r, symbol: r.symbol.replace(/\.NS$/i, ''), market: 'IN' }));
      const known = new Set(indian.map((r) => r.symbol.toUpperCase()));
      const us: Hit[] = (usRes ?? [])
        .filter((r) => !/\.(NS|BO)$/i.test(r.symbol) && !known.has(r.symbol.toUpperCase()))
        .slice(0, 3)
        .map((r) => ({ ...r, market: 'US' }));
      setHits([...indian, ...us]);
      setSearching(false);
    }, 250);
    return () => {
      stopped = true;
      window.clearTimeout(t);
    };
  }, [query, picked]);

  const list = notes ?? [];
  const { prices, loading: quotesLoading } = useQuotesStatus([
    ...list.map((n) => ({ key: buyNoteKey(n), market: n.market, symbol: n.symbol })),
    ...(picked ? [{ key: buyNoteKey(picked), market: picked.market, symbol: picked.symbol }] : []),
  ]);
  const money = (n: number, market: 'IN' | 'US') => formatCurrency(n, market === 'US' ? 'USD' : 'INR', { fractionDigits: 2 });

  const duplicate = picked ? list.some((n) => buyNoteKey(n) === buyNoteKey(picked)) : false;
  const canAdd = notes !== null && picked !== null && !duplicate && Number(price) > 0;

  /** Picks a stock and fills in the prices and quantity from its latest recorded sale. */
  const choose = (hit: Hit) => {
    const sale = sales.find((x) => sameStock(x, hit));
    setPicked(hit);
    setQuery(hit.name);
    setPrice('');
    setBought(String((sale && boughtPriceOf(assets, sale)) ?? ''));
    setSell(sale ? String(sale.price) : '');
    setQty(sale ? String(sale.quantity) : '');
  };
  const chooseSale = (x: PastSale) => choose({ symbol: x.symbol.replace(/\.NS$/i, ''), name: x.name, market: x.market });

  /** Fills the form from one row of the sold history. */
  const noteSale = (t: ActivityEntry) => {
    const lookup = soldLookup(t.asset);
    if (!lookup) return;
    choose({ symbol: lookup.key.replace(/\.NS$/i, ''), name: t.asset.name, market: lookup.market ?? 'IN' });
    setBought(t.costBasis ? String(Math.round(t.costBasis * 100) / 100) : '');
    setSell(String(t.price));
    setQty(String(t.quantity));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const clear = () => {
    setPicked(null);
    setQuery('');
    setPrice('');
    setBought('');
    setSell('');
    setQty('');
  };

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!canAdd || !picked) return;
    const boughtPrice = optional(bought);
    const sellPrice = optional(sell);
    const quantity = optional(qty);
    save([
      {
        id: crypto.randomUUID(),
        symbol: picked.symbol,
        name: picked.name,
        market: picked.market,
        buyPrice: Number(price),
        ...(boughtPrice ? { boughtPrice } : {}),
        ...(sellPrice ? { sellPrice } : {}),
        ...(quantity ? { quantity } : {}),
        createdAt: Date.now(),
      },
      ...list,
    ]);
    // Ask for phone / desktop pop-ups from this tap.
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission();
    clear();
  };

  const saveEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !(Number(editing.buy) > 0)) return;
    save(
      list.map((n) => {
        if (n.id !== editing.id) return n;
        const { boughtPrice: _bought, sellPrice: _sell, quantity: _qty, ...rest } = n;
        const boughtPrice = optional(editing.bought);
        const sellPrice = optional(editing.sell);
        const quantity = optional(editing.qty);
        return { ...rest, buyPrice: Number(editing.buy), ...(boughtPrice ? { boughtPrice } : {}), ...(sellPrice ? { sellPrice } : {}), ...(quantity ? { quantity } : {}) };
      })
    );
    setEditing(null);
  };

  const remove = async (n: BuyNote) => {
    if (await confirmAction({ title: `Delete the note for ${n.name}?`, confirmLabel: 'Delete' })) { save(list.filter((x) => x.id !== n.id)); toast.undo(`Note for ${n.name} deleted`, () => save(list)); }
  };

  // Stocks that have reached their price come first, then the ones closest to it.
  const distance = (n: BuyNote) => {
    const now = prices[buyNoteKey(n)];
    return now === undefined ? Infinity : (now - n.buyPrice) / now;
  };
  const rows = [...list].sort((a, b) => distance(a) - distance(b));
  const pickedNow = picked ? prices[buyNoteKey(picked)] : undefined;

  const reached = rows.filter((n) => {
    const now = prices[buyNoteKey(n)];
    return now !== undefined && buyStatus(now, n.buyPrice).reached;
  });
  const shown = filter === 'all' ? rows : rows.filter((n) => reached.includes(n) === (filter === 'reached'));
  // Recently sold stocks that have no note yet, for one-tap adding.
  const suggestions = sales.filter((x) => !list.some((n) => sameStock(n, x))).slice(0, 6);
  // Extra money the plan makes if every rupee note with a sell price and quantity fills.
  const planned = list.reduce(
    (sum, n) => (n.market === 'IN' && n.sellPrice && n.quantity ? sum + rebuyGain(n.sellPrice, n.buyPrice, n.quantity).amount : sum),
    0
  );
  const preview = Number(sell) > 0 && Number(price) > 0 ? rebuyGain(Number(sell), Number(price), optional(qty) ?? 1) : null;
  const sign = (picked?.market ?? 'IN') === 'US' ? '$' : '₹';
  const field = (label: string, value: string, set: (v: string) => void, money = true, main = false) => (
    <label className="min-w-0">
      <span className={cn('mb-1 block font-medium', main ? 'text-sm text-primary-ink' : 'text-xs text-muted')}>{label}</span>
      <span className="relative block">
        {money && <span aria-hidden className={cn('pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-muted', main ? 'text-xl' : 'text-sm')}>{sign}</span>}
        <Input
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          placeholder={money ? '0.00' : '0'}
          value={value}
          onChange={(e) => set(e.target.value)}
          className={cn(
            'tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
            money && '!pl-7',
            !main && '!h-11',
            main && '!h-14 lg:!h-11 !pl-9 !text-2xl lg:!text-lg font-semibold !border-brand-600/50',
          )}
        />
      </span>
    </label>
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Note" />

      <div className="grid grid-cols-1 items-start gap-5">
      <Card padding="md" className="min-w-0">
        <form onSubmit={add} className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <label htmlFor="note-stock-name" className="mb-1 block text-xs font-medium text-muted">Name</label>
            <div className="relative">
              <Search size={17} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-muted" />
              <Input
                id="note-stock-name"
                aria-busy={searching}
                placeholder="Search a stock"
                autoCapitalize="characters"
                autoComplete="off"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPicked(null);
                }}
                className="!h-12 lg:!h-11 !pl-10 pr-16 uppercase placeholder:normal-case"
              />
              {searching && (
                <span role="status" aria-label="Searching" className="pointer-events-none absolute right-10 top-1/2 -translate-y-1/2 text-primary-ink">
                  <Loader2 size={16} className="animate-spin" />
                </span>
              )}
              {query && (
                <button
                  type="button"
                  aria-label="Clear stock"
                  onClick={clear}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-muted hover:bg-surface-hover hover:text-ink"
                >
                  <X size={16} />
                </button>
              )}
            </div>
            {hits && (
              <ul className="mt-1.5 max-h-64 overflow-y-auto rounded-lg border border-line divide-y divide-line-soft">
                {hits.length === 0 && <li className="px-3 py-2 text-sm text-muted">No stock found.</li>}
                {hits.map((h) => (
                  <li key={buyNoteKey(h)}>
                    <button
                      type="button"
                      className="w-full px-3 py-2 text-left hover:bg-surface-hover"
                      onClick={() => choose(h)}
                    >
                      <span className="block truncate text-sm font-medium uppercase text-ink">{h.name}</span>
                      <span className="block text-xs uppercase text-muted">
                        {h.symbol} · {h.market === 'US' ? 'US' : /\.BO$/i.test(h.symbol) ? 'BSE' : 'NSE'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {picked && (
              <p className="mt-1.5 text-xs text-muted">
                {duplicate ? 'Already in your notes.' : `${picked.symbol}${pickedNow !== undefined ? ` · now ${money(pickedNow, picked.market)}` : ''}`}
                {!duplicate && pickedNow !== undefined && Number(price) >= pickedNow && ' · Already at or below your target, so you will be notified right away.'}
              </p>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {field('Bought at', bought, setBought)}
            {field('Sold at', sell, setSell)}
            {field('Quantity', qty, setQty, false)}
          </div>

          <div className="rounded-2xl bg-primary-soft p-3 lg:rounded-none lg:bg-transparent lg:p-0">
            {field('Target price', price, setPrice, true, true)}
            <div aria-live="polite" className="mt-2 px-1 empty:mt-0">
              {!preview ? null : preview.amount > 0 ? (
                <>
                  <p className="text-lg font-semibold tabular-nums text-positive">
                    You gain {money(preview.amount, picked?.market ?? 'IN')}
                    {optional(qty) ? '' : ' per share'}
                  </p>
                  <p className="text-xs text-muted">Buying back {preview.percent.toFixed(2)}% cheaper, before charges and tax.</p>
                </>
              ) : (
                <p className="text-sm font-medium text-negative">Your target price is not below your sell price.</p>
              )}
            </div>
          </div>

          <Button type="submit" disabled={!canAdd} className="!h-12 w-full justify-center lg:mt-5 lg:!h-11 lg:self-start xl:w-auto xl:px-6">
            Add note
          </Button>
        </form>

        {!picked && suggestions.length > 0 && (
          <div className="mt-4 border-t border-line-soft pt-3">
            <p className="mb-2 text-xs text-muted">Recently sold</p>
            <FadeScrollRow>
            {suggestions.map((x) => (
              <button
                key={buyNoteKey(x)}
                type="button"
                onClick={() => chooseSale(x)}
                className="flex shrink-0 flex-col items-start gap-0.5 whitespace-nowrap rounded-xl border border-line px-3 py-2 text-xs font-medium uppercase text-ink transition-colors hover:border-brand-600 hover:bg-primary-soft lg:flex-row lg:items-center lg:gap-3"
              >
                <span className="max-w-[12rem] truncate">{x.name}</span>
                <span className="tabular-nums text-muted">{money(x.price, x.market)}</span>
              </button>
            ))}
            </FadeScrollRow>
          </div>
        )}
      </Card>

      <div className="min-w-0 space-y-4">
      {list.length > 0 && (
        <>
          <Card padding="md">
            <dl className="grid grid-cols-3 divide-x divide-line-soft text-center font-numeric">
              {[
                ['Watching', `${list.length}`],
                ['Price reached', quotesLoading ? <LoadingDots key="r" /> : `${reached.length}`],
                ['Planned gain', planned !== 0 ? money(planned, 'IN') : '—'],
              ].map(([label, value]) => (
                <div key={label as string} className="min-w-0 px-2">
                  <dt className="text-xs text-muted">{label as string}</dt>
                  <dd className="truncate text-lg font-semibold text-ink sm:text-2xl">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <div className="flex flex-nowrap items-center gap-2.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <h2 className="mr-1.5 shrink-0 text-[13px] font-semibold text-ink sm:text-sm">Notes</h2>
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className={cn(
                  '!rounded-md inline-flex h-7 shrink-0 items-center border px-2 text-[11px] font-semibold transition-colors sm:h-8 sm:px-3.5 sm:text-xs',
                  filter === f.key
                    ? 'border-transparent bg-brand-600 text-white dark:bg-brand-500'
                    : 'border-line bg-surface text-muted hover:bg-surface-hover',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </>
      )}

      {failed ? (
        <Card padding="lg">
          <p className="text-sm text-negative">Your notes could not be loaded. Check your connection and reload.</p>
        </Card>
      ) : notes === null ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-line bg-surface px-4 py-4 lg:flex-col lg:justify-center lg:py-16 lg:text-center">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-ink">
            <NotebookPen size={18} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">No notes yet</p>
            <p className="text-[13px] text-muted">Search a stock and set your target price.</p>
          </div>
        </div>
      ) : shown.length === 0 ? (
        <Card padding="md">
          <p className="text-sm text-muted">No stocks in this view.</p>
        </Card>
      ) : (
        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {shown.map((n) => {
            const now = prices[buyNoteKey(n)];
            const status = now === undefined ? null : buyStatus(now, n.buyPrice);
            const tone = !status ? null : TONE[status.reached ? 'reached' : status.percent <= NEAR_PERCENT ? 'near' : 'waiting'];
            const gain = n.sellPrice ? rebuyGain(n.sellPrice, n.buyPrice, n.quantity ?? 1) : null;
            const details = [
              `Target ${money(n.buyPrice, n.market)}`,
              n.sellPrice ? `Sold ${money(n.sellPrice, n.market)}` : '',
              n.boughtPrice ? `Bought ${money(n.boughtPrice, n.market)}` : '',
              n.quantity ? `${n.quantity} qty` : '',
            ].filter(Boolean).join(' · ');
            return (
              <li key={n.id} className="relative min-w-0">
                <div className="h-full rounded-2xl border border-line bg-surface p-4 shadow-card transition-colors hover:bg-surface-hover sm:pr-[4.5rem]">
                  <div className="flex items-center justify-between gap-2 pr-14 sm:pr-0">
                    {/* The link stretches over the whole card, so a tap anywhere opens the stock. */}
                    <Link
                      to={`/stock?symbol=${encodeURIComponent(n.symbol)}&market=${n.market}&name=${encodeURIComponent(n.name)}`}
                      className="min-w-0 truncate text-sm font-semibold text-ink after:absolute after:inset-0 after:rounded-2xl"
                    >
                      {n.name}
                      {n.market === 'US' && <span className="ml-1.5 rounded border border-line px-1 py-px align-middle text-[10px] font-semibold text-muted">US</span>}
                    </Link>
                    {tone && <Badge className={cn('!rounded-full px-2.5 shrink-0', tone.badge)}>{tone.label}</Badge>}
                  </div>
                  <div className="mt-2 flex items-end justify-between gap-2">
                    <span className="text-lg font-semibold text-ink font-numeric">
                      {now !== undefined ? money(now, n.market) : quotesLoading ? <LoadingDots /> : '—'}
                    </span>
                    {status && tone && (
                      <span className={cn('text-xs font-semibold', tone.text)}>
                        {status.reached ? 'At or below target' : `${status.percent.toFixed(status.percent < 10 ? 1 : 0)}% to fall`}
                      </span>
                    )}
                  </div>
                  {editing?.id === n.id ? (
              <form onSubmit={saveEdit} className="relative z-10 mt-3 flex flex-wrap items-center gap-2">
                {(
                  [
                    ['bought', 'Bought at'],
                    ['sell', 'Sold at'],
                    ['buy', 'Target price'],
                    ['qty', 'Qty'],
                  ] as const
                ).map(([key, label]) => (
                  <input
                    key={key}
                    autoFocus={key === 'buy'}
                    aria-label={`${label} for ${n.name}`}
                    placeholder={label}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={editing[key]}
                    onChange={(e) => setEditing({ ...editing, [key]: e.target.value })}
                    className={cn(inputClassesFit, 'w-24')}
                  />
                ))}
                <Button type="submit" size="sm">
                  Save
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
              </form>
                  ) : (
                    <div className="mt-1 text-[11px] text-muted font-numeric">
                      {details}
                      {gain && gain.amount > 0 && (
                        <span className="font-semibold text-positive">
                          {' · '}Gain {money(gain.amount, n.market)}
                          {n.quantity ? '' : ' per share'}
                        </span>
                      )}
                      {!n.sellPrice && ' · Add a sold price to see your gain'}
                    </div>
                  )}
                </div>
                <div className="absolute right-1.5 top-1.5 z-10 flex">
                  <button
                    type="button"
                    aria-label={`Edit ${n.name}`}
                    onClick={() => setEditing({ id: n.id, bought: String(n.boughtPrice ?? ''), sell: String(n.sellPrice ?? ''), buy: String(n.buyPrice), qty: String(n.quantity ?? '') })}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-surface-hover hover:text-ink"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${n.name}`}
                    onClick={() => remove(n)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-surface-hover hover:text-ink"
                  >
                    <X size={14} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      </div>
      </div>

      <SoldHistory onNote={noteSale} />
    </div>
  );
}
