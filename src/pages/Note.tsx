import { toast } from '../store/toastStore';
import LoadingDots from '../components/LoadingDots';
import FadeScrollRow from '../components/FadeScrollRow';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { Loader2, Search, NotebookPen, X } from 'lucide-react';
import { Button, Card, LoadingState, PageHeader, SegmentedControl, cn } from '../components/ui';
import SoldHistory from '../components/SoldHistory';
import NoteCard from '../components/note/NoteCard';
import NumberBox from '../components/note/NumberBox';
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

/** One-tap target prices: this many percent below the sold (or current) price. */
const QUICK_DROPS = [5, 10, 15];

const optional = (text: string) => (Number(text) > 0 ? Number(text) : undefined);
const exchangeOf = (h: { symbol: string; market: 'IN' | 'US' }) => (h.market === 'US' ? 'US' : /\.BO$/i.test(h.symbol) ? 'BSE' : 'NSE');

export default function Note() {
  const { notes, failed, save } = useBuyNotes();
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [active, setActive] = useState(0);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<Hit | null>(null);
  const [price, setPrice] = useState('');
  const [bought, setBought] = useState('');
  const [sell, setSell] = useState('');
  const [qty, setQty] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const searchRef = useRef<HTMLInputElement>(null);
  const targetRef = useRef<HTMLInputElement>(null);
  const assets = useAssetsStore((s) => s.assets);
  const sales = latestSales(assets);

  // Search NSE/BSE and US as the person types.
  useEffect(() => {
    const q = query.trim();
    setHits(null);
    setActive(0);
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
  const pickedNow = picked ? prices[buyNoteKey(picked)] : undefined;

  /** Picks a stock, fills in its latest recorded sale and moves on to the target price. */
  const choose = (hit: Hit) => {
    const sale = sales.find((x) => sameStock(x, hit));
    setPicked(hit);
    setQuery('');
    setPrice('');
    setBought(String((sale && boughtPriceOf(assets, sale)) ?? ''));
    setSell(sale ? String(sale.price) : '');
    setQty(sale ? String(sale.quantity) : '');
    // Called from the tap itself, so phones open the number keypad.
    targetRef.current?.focus({ preventScroll: true });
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

  const changeStock = () => {
    flushSync(clear);
    searchRef.current?.focus();
  };

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') return setQuery('');
    if (e.key === 'Enter') {
      e.preventDefault();
      if (hits?.[active]) choose(hits[active]);
    } else if (hits?.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length);
    }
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
    toast.success(`Note added for ${picked.name}`);
    (document.activeElement as HTMLElement | null)?.blur();
    clear();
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
  const market = picked?.market ?? 'IN';
  const sign = market === 'US' ? '$' : '₹';
  const base = optional(sell) ?? pickedNow;
  // Says what is still missing while the button is off.
  const missing = !picked ? 'Pick a stock to continue.' : duplicate ? 'This stock is already in your notes.' : !(Number(price) > 0) ? 'Enter a target price.' : '';
  // Reached / Waiting need live prices, so their counts wait for them.
  const counted = (label: string, count: number) => (quotesLoading ? label : `${label} (${count})`);

  return (
    <div className="space-y-5">
      <PageHeader title="Note" description="Set the price you want to buy at. A stock that gets there is marked here." />

      {/* The layout follows the width of this box (not the screen), so the sidebar never squeezes it:
        stacked on phones, two rows in between, one horizontal row on a laptop. */}
      <Card padding="md" className="@container min-w-0">
        <form
          onSubmit={add}
          aria-label="New note"
          className="grid grid-cols-1 gap-5 @min-[640px]:grid-cols-6 @min-[640px]:gap-x-3 @min-[640px]:gap-y-4 @min-[880px]:grid-cols-[minmax(0,1.7fr)_minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] @min-[880px]:items-start"
        >
          <div className="relative min-w-0 @min-[640px]:col-span-3 @min-[880px]:col-span-1">
            {picked ? (
              <>
                <p className="mb-1.5 text-sm font-medium text-ink @min-[640px]:text-[13px] @min-[640px]:leading-normal">Stock</p>
                <div className="flex items-center gap-2 rounded-xl bg-primary-soft py-2.5 pl-4 pr-2 @min-[640px]:h-14 @min-[640px]:py-0">
                  <div className="min-w-0 flex-1">
                    <p title={picked.name} className="line-clamp-2 text-[15px] font-semibold uppercase leading-snug text-ink @min-[640px]:line-clamp-1 @min-[640px]:text-sm">{picked.name}</p>
                    <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted @min-[640px]:flex-nowrap @min-[640px]:overflow-hidden @min-[640px]:whitespace-nowrap">
                      <span className="uppercase @min-[880px]:hidden">{picked.symbol}</span>
                      <span className="@min-[880px]:hidden">{exchangeOf(picked)}</span>
                      {pickedNow !== undefined && <span className="font-numeric font-medium text-ink-2">Now {money(pickedNow, picked.market)}</span>}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Change stock"
                    onClick={changeStock}
                    className="keep-round flex h-10 w-10 shrink-0 items-center justify-center text-muted hover:bg-surface hover:text-ink"
                  >
                    <X size={18} />
                  </button>
                </div>
              </>
            ) : (
              <>
                <label htmlFor="note-stock-name" className="mb-1.5 block text-sm font-medium text-ink @min-[640px]:text-[13px] @min-[640px]:leading-normal">
                  Stock
                </label>
                <div className="relative">
                  <Search size={20} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    ref={searchRef}
                    id="note-stock-name"
                    type="text"
                    role="combobox"
                    aria-expanded={!!hits?.length}
                    aria-controls="note-stock-results"
                    aria-activedescendant={hits?.[active] ? `note-hit-${active}` : undefined}
                    aria-busy={searching}
                    enterKeyHint="search"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Search a stock"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={onSearchKey}
                    className={cn(
                        'h-14 w-full min-w-0 scroll-mb-32 scroll-mt-28 border border-line bg-surface pl-12 text-lg uppercase text-ink transition-colors @min-[640px]:text-base',
                        'placeholder:normal-case placeholder:text-faint hover:border-slate-300 dark:hover:border-slate-700',
                        // Room for the clear button only once there is something to clear.
                        query ? 'pr-12' : 'pr-2',
                      )}
                  />
                  {searching ? (
                    <span role="status" aria-label="Searching" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-primary-ink">
                      <Loader2 size={18} className="animate-spin" />
                    </span>
                  ) : (
                    query && (
                      <button
                        type="button"
                        aria-label="Clear search"
                        onClick={() => {
                          setQuery('');
                          searchRef.current?.focus();
                        }}
                        className="keep-round absolute right-2 top-2 flex h-10 w-10 items-center justify-center text-muted hover:bg-surface-hover hover:text-ink"
                      >
                        <X size={18} />
                      </button>
                    )
                  )}
                </div>
                {query.trim().length > 0 && query.trim().length < 3 && <p className="mt-1.5 text-xs text-muted">Type at least 3 letters.</p>}
                {hits && (
                  <ul id="note-stock-results" role="listbox" aria-label="Stocks found" className="mt-2 max-h-72 divide-y divide-line-soft overflow-y-auto overscroll-contain rounded-xl border border-line @min-[640px]:absolute @min-[640px]:left-0 @min-[640px]:top-full @min-[640px]:z-30 @min-[640px]:w-full @min-[640px]:min-w-80 @min-[640px]:bg-surface @min-[640px]:shadow-lg">
                    {hits.length === 0 && <li className="px-4 py-3 text-sm text-muted">No stock found. Check the spelling or try the symbol.</li>}
                    {hits.map((h, i) => (
                      <li key={buyNoteKey(h)} id={`note-hit-${i}`} role="option" aria-selected={i === active}>
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => choose(h)}
                          onMouseEnter={() => setActive(i)}
                          className={cn('w-full !rounded-none px-4 py-3 text-left', i === active && 'bg-surface-hover')}
                        >
                          <span className="block truncate text-sm font-semibold uppercase text-ink">{h.name}</span>
                          <span className="mt-0.5 flex gap-3 text-xs uppercase text-muted">
                            <span>{h.symbol}</span>
                            <span>{exchangeOf(h)}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>

          {!picked && !query && suggestions.length > 0 && (
            <div className="-mt-2 min-w-0 @min-[640px]:order-1 @min-[640px]:col-span-full @min-[640px]:mt-0 @min-[640px]:flex @min-[640px]:items-center @min-[640px]:gap-3">
              <p className="mb-2 shrink-0 text-xs text-muted @min-[640px]:mb-0">Or tap one you sold recently</p>
              <div className="min-w-0 @min-[640px]:flex-1">
                <FadeScrollRow>
                  {suggestions.map((x) => (
                    <button
                      key={buyNoteKey(x)}
                      type="button"
                      onClick={() => chooseSale(x)}
                      className="flex min-h-12 shrink-0 flex-col items-start justify-center whitespace-nowrap border border-line px-3.5 py-1.5 text-xs font-semibold uppercase text-ink transition-colors hover:border-brand-600 hover:bg-primary-soft @min-[640px]:min-h-10 @min-[640px]:flex-row @min-[640px]:items-center @min-[640px]:gap-3"
                    >
                      <span className="max-w-[11rem] truncate">{x.name}</span>
                      <span className="font-numeric font-medium text-muted">{money(x.price, x.market)}</span>
                    </button>
                  ))}
                </FadeScrollRow>
              </div>
            </div>
          )}

          <div className="min-w-0 @min-[640px]:col-span-3 @min-[880px]:col-span-1">
            <NumberBox big ref={targetRef} label="Target price" sign={sign} value={price} onChange={setPrice} />
          </div>

          {/* Helpers for the target: under it on phones, along the bottom of the box on a laptop. */}
          <div
            aria-live="polite"
            className="-mt-2 space-y-3 empty:hidden @min-[640px]:order-1 @min-[640px]:col-span-full @min-[640px]:mt-0 @min-[640px]:flex @min-[640px]:flex-wrap @min-[640px]:items-center @min-[640px]:gap-x-5 @min-[640px]:gap-y-2 @min-[640px]:space-y-0"
          >
            {base !== undefined && (
              <div className="@min-[640px]:flex @min-[640px]:items-center @min-[640px]:gap-3">
                <p className="mb-1.5 text-xs text-muted @min-[640px]:mb-0">Set below the {optional(sell) ? 'sold' : 'current'} price</p>
                <div className="grid grid-cols-3 gap-2">
                  {QUICK_DROPS.map((drop) => {
                    const value = (base * (1 - drop / 100)).toFixed(2);
                    return (
                      <button
                        key={drop}
                        type="button"
                        aria-pressed={price === value}
                        onClick={() => setPrice(value)}
                        className={cn(
                          'h-10 border text-[13px] font-semibold transition-colors @min-[640px]:px-3',
                          price === value ? 'border-brand-600 bg-primary-soft text-primary-ink' : 'border-line text-ink-2 hover:bg-surface-hover',
                        )}
                      >
                        {drop}% lower
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {preview && preview.amount > 0 && (
              <div className="rounded-xl bg-positive-soft px-4 py-3 @min-[640px]:flex @min-[640px]:flex-wrap @min-[640px]:items-baseline @min-[640px]:gap-x-3 @min-[640px]:py-2">
                <p className="font-numeric text-lg font-semibold text-positive @min-[640px]:text-base">
                  You gain {money(preview.amount, market)}
                  {optional(qty) ? '' : ' per share'}
                </p>
                <p className="text-xs text-muted">Buying back {preview.percent.toFixed(2)}% cheaper, before charges and tax.</p>
              </div>
            )}
            {preview && preview.amount <= 0 && <p className="text-sm font-medium text-negative">Your target price is not below your sold price.</p>}
            {!duplicate && pickedNow !== undefined && Number(price) >= pickedNow && (
              <p className="text-xs text-warning">The price is already at or below this target, so you will be notified right away.</p>
            )}
            {duplicate && <p className="hidden text-xs font-medium text-warning @min-[640px]:block">{missing}</p>}
          </div>

          <div role="group" aria-label="Your last trade (optional)" className="grid min-w-0 grid-cols-2 gap-3 border-t border-line-soft pt-4 @min-[640px]:contents">
            <p aria-hidden className="col-span-2 text-sm font-medium text-ink @min-[640px]:hidden">
              Your last trade <span className="font-normal text-muted">(optional)</span>
            </p>
            <div className="min-w-0 @min-[640px]:col-span-2 @min-[880px]:col-span-1">
              <NumberBox label="Bought at" sign={sign} value={bought} onChange={setBought} />
            </div>
            <div className="min-w-0 @min-[640px]:col-span-2 @min-[880px]:col-span-1">
              <NumberBox label="Sold at" sign={sign} value={sell} onChange={setSell} />
            </div>
            <div className="col-span-2 min-w-0 @min-[880px]:col-span-1">
              <NumberBox label="Quantity" value={qty} onChange={setQty} />
            </div>
          </div>

          <div className="@min-[640px]:order-2 @min-[640px]:col-span-6 @min-[880px]:order-none @min-[880px]:col-span-1">
            {/* Same height as a field label, so the button lines up with the boxes. */}
            <span aria-hidden className="invisible mb-1.5 hidden text-[13px] font-medium @min-[880px]:block">
              Add
            </span>
            <Button type="submit" disabled={!canAdd} className="!h-14 w-full !text-base @min-[880px]:px-6">
              Add note
            </Button>
            {missing && <p className="mt-2 text-center text-xs text-muted @min-[640px]:hidden">{missing}</p>}
          </div>
        </form>
      </Card>

      <section className="min-w-0 space-y-4" aria-label="Your notes">
        {list.length > 0 && (
          <>
            <Card padding="sm">
              <dl className="flex flex-wrap justify-between gap-x-4 gap-y-3 sm:px-2">
                {[
                  ['Watching', `${list.length}`],
                  ['Price reached', quotesLoading ? <LoadingDots key="r" /> : `${reached.length}`],
                  ['Planned gain', planned !== 0 ? money(planned, 'IN') : '—'],
                ].map(([label, value]) => (
                  <div key={label as string} className="last:text-right">
                    <dt className="text-xs text-muted">{label as string}</dt>
                    <dd className="font-numeric text-xl font-semibold text-ink sm:text-2xl">{value}</dd>
                  </div>
                ))}
              </dl>
            </Card>
            <SegmentedControl<Filter>
              value={filter}
              onChange={setFilter}
              items={[
                { key: 'all', label: `All (${rows.length})` },
                { key: 'reached', label: counted('Reached', reached.length) },
                { key: 'waiting', label: counted('Waiting', rows.length - reached.length) },
              ]}
              className="flex w-full sm:inline-flex sm:w-auto [&>button]:!h-10 [&>button]:flex-1 sm:[&>button]:!h-9 sm:[&>button]:flex-none sm:[&>button]:px-5"
            />
          </>
        )}

        {failed ? (
          <Card padding="lg">
            <p className="text-sm text-negative">Your notes could not be loaded. Check your connection and reload.</p>
          </Card>
        ) : notes === null ? (
          <LoadingState />
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-surface px-5 py-8 text-center lg:py-12">
            <span className="keep-round flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary-ink">
              <NotebookPen size={20} />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink">No notes yet</p>
            <p className="mt-1 max-w-xs text-[13px] text-muted">Sold a stock and waiting for it to fall? Search it and set your target price.</p>
          </div>
        ) : shown.length === 0 ? (
          <Card padding="md">
            <p className="text-sm text-muted">{filter === 'reached' ? 'No stock has reached its target yet.' : 'No stock is waiting. All have reached their target.'}</p>
          </Card>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-3">
            {shown.map((n) => (
              <NoteCard
                key={n.id}
                note={n}
                now={prices[buyNoteKey(n)]}
                loading={quotesLoading}
                onSave={(next) => save(list.map((x) => (x.id === next.id ? next : x)))}
                onDelete={() => remove(n)}
              />
            ))}
          </ul>
        )}
      </section>

      <SoldHistory onNote={noteSale} />
    </div>
  );
}
