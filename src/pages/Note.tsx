import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, NotebookPen, Pencil, Trash2 } from 'lucide-react';
import { Badge, Button, Card, EmptyState, IconButton, Input, LoadingState, PageHeader, SegmentedControl, StatCard, cn, inputClassesFit } from '../components/ui';
import { useBuyNotes } from '../hooks/useBuyNotes';
import { useQuotes } from '../hooks/useQuotes';
import { confirmAction } from '../store/confirmStore';
import { formatCurrency } from '../utils/currency';
import { searchStockSymbols, type StockSearchResult } from '../utils/marketPrices';
import { buyNoteKey, buyStatus, fallProgress, latestSales, rebuyGain, sameStock, type BuyNote, type PastSale } from '../utils/buyNotes';
import { useAssetsStore } from '../store/assetsStore';
import { useBuyAlerts } from '../hooks/useBuyAlerts';

type Hit = StockSearchResult & { market: 'IN' | 'US' };
type Filter = 'all' | 'reached' | 'waiting';
interface Draft {
  id: string;
  sell: string;
  buy: string;
  qty: string;
}

const optional = (text: string) => (Number(text) > 0 ? Number(text) : undefined);

export default function Note() {
  const { notes, failed, save } = useBuyNotes();
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<Hit | null>(null);
  const [price, setPrice] = useState('');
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
  const prices = useQuotes([
    ...list.map((n) => ({ key: buyNoteKey(n), market: n.market, symbol: n.symbol })),
    ...(picked ? [{ key: buyNoteKey(picked), market: picked.market, symbol: picked.symbol }] : []),
  ]);
  const money = (n: number, market: 'IN' | 'US') => formatCurrency(n, market === 'US' ? 'USD' : 'INR', { fractionDigits: 2 });

  const duplicate = picked ? list.some((n) => buyNoteKey(n) === buyNoteKey(picked)) : false;
  const canAdd = notes !== null && picked !== null && !duplicate && Number(price) > 0;

  /** Picks a stock and fills in the sell price and quantity from its latest recorded sale. */
  const choose = (hit: Hit) => {
    const sale = sales.find((x) => sameStock(x, hit));
    setPicked(hit);
    setQuery(hit.name);
    setSell(sale ? String(sale.price) : '');
    setQty(sale ? String(sale.quantity) : '');
  };
  const chooseSale = (x: PastSale) => choose({ symbol: x.symbol.replace(/\.NS$/i, ''), name: x.name, market: x.market });

  const clear = () => {
    setPicked(null);
    setQuery('');
    setPrice('');
    setSell('');
    setQty('');
  };

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!canAdd || !picked) return;
    const sellPrice = optional(sell);
    const quantity = optional(qty);
    save([
      {
        id: crypto.randomUUID(),
        symbol: picked.symbol,
        name: picked.name,
        market: picked.market,
        buyPrice: Number(price),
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
        const { sellPrice: _sell, quantity: _qty, ...rest } = n;
        const sellPrice = optional(editing.sell);
        const quantity = optional(editing.qty);
        return { ...rest, buyPrice: Number(editing.buy), ...(sellPrice ? { sellPrice } : {}), ...(quantity ? { quantity } : {}) };
      })
    );
    setEditing(null);
  };

  const remove = async (n: BuyNote) => {
    if (await confirmAction({ title: `Delete the note for ${n.name}?`, confirmLabel: 'Delete' })) save(list.filter((x) => x.id !== n.id));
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
  useBuyAlerts(reached);
  const shown = filter === 'all' ? rows : rows.filter((n) => reached.includes(n) === (filter === 'reached'));
  // Recently sold stocks that have no note yet, for one-tap adding.
  const suggestions = sales.filter((x) => !list.some((n) => sameStock(n, x))).slice(0, 6);
  // Extra money the plan makes if every rupee note with a sell price and quantity fills.
  const planned = list.reduce(
    (sum, n) => (n.market === 'IN' && n.sellPrice && n.quantity ? sum + rebuyGain(n.sellPrice, n.buyPrice, n.quantity).amount : sum),
    0
  );
  const preview = Number(sell) > 0 && Number(price) > 0 ? rebuyGain(Number(sell), Number(price), optional(qty) ?? 1) : null;
  const field = (label: string, value: string, set: (v: string) => void, width: string) => (
    <div className={cn('min-w-0', width)}>
      <Input aria-label={label} type="number" inputMode="decimal" min={0} step="any" placeholder={label} value={value} onChange={(e) => set(e.target.value)} />
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Note" description="Sold a stock and want it back cheaper? Note both prices and watch it fall." />

      <Card padding="md">
        <form onSubmit={add} className="flex flex-col gap-3 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1">
            <div className="relative">
              <Input
                aria-label="Stock"
                aria-busy={searching}
                placeholder="Search a stock (3 letters or more)"
                autoCapitalize="characters"
                autoComplete="off"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPicked(null);
                }}
                className="uppercase placeholder:normal-case pr-10"
              />
              {searching && (
                <span role="status" aria-label="Searching" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-primary-ink">
                  <Loader2 size={16} className="animate-spin" />
                </span>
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
              </p>
            )}
          </div>
          <div className="grid grid-cols-3 gap-3 lg:flex lg:shrink-0">
            {field('Sold at', sell, setSell, 'lg:w-36')}
            {field('Buy at', price, setPrice, 'lg:w-36')}
            {field('Qty', qty, setQty, 'lg:w-24')}
          </div>
          <Button type="submit" disabled={!canAdd}>
            Add note
          </Button>
        </form>

        {preview && (
          <p className={cn('mt-2 text-xs font-medium', preview.amount > 0 ? 'text-positive' : 'text-negative')}>
            {preview.amount > 0
              ? `Buying back gains ${money(preview.amount, picked?.market ?? 'IN')}${optional(qty) ? '' : ' per share'} (${preview.percent.toFixed(2)}% cheaper), before charges and tax.`
              : 'Your buy price is not below your sell price.'}
          </p>
        )}

        {!picked && suggestions.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">Recently sold:</span>
            {suggestions.map((x) => (
              <button
                key={buyNoteKey(x)}
                type="button"
                onClick={() => chooseSale(x)}
                className="rounded-full border border-line px-3 py-1 text-xs font-medium uppercase text-ink hover:bg-surface-hover"
              >
                {x.name} · {money(x.price, x.market)}
              </button>
            ))}
          </div>
        )}
      </Card>

      {list.length > 0 && (
        <>
          <div className="grid grid-cols-3 gap-3">
            <StatCard dense label="Watching" value={`${list.length}`} />
            <StatCard dense label="Price reached" tone={reached.length > 0 ? 'positive' : 'default'} value={`${reached.length}`} />
            <StatCard dense label="Planned gain" value={planned !== 0 ? money(planned, 'IN') : '—'} />
          </div>
          <SegmentedControl<Filter>
            size="sm"
            value={filter}
            onChange={setFilter}
            items={[
              { key: 'all', label: 'All' },
              { key: 'reached', label: 'Reached' },
              { key: 'waiting', label: 'Waiting' },
            ]}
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
        <Card padding="lg">
          <EmptyState icon={<NotebookPen size={22} />} title="No notes yet" description="Search a stock above and write the price you want to buy it at." />
        </Card>
      ) : shown.length === 0 ? (
        <Card padding="md">
          <p className="text-sm text-muted">No stocks in this view.</p>
        </Card>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <ul className="divide-y divide-line-soft px-5">
            {shown.map((n) => {
              const now = prices[buyNoteKey(n)];
              const status = now === undefined ? null : buyStatus(now, n.buyPrice);
              const gain = n.sellPrice ? rebuyGain(n.sellPrice, n.buyPrice, n.quantity ?? 1) : null;
              const progress = now !== undefined && n.sellPrice ? fallProgress(now, n.sellPrice, n.buyPrice) : null;
              return (
                <li key={n.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                  <Link
                    to={`/stock?symbol=${encodeURIComponent(n.symbol)}&market=${n.market}&name=${encodeURIComponent(n.name)}`}
                    className="min-w-0 flex-1 basis-40"
                  >
                    <p className="truncate text-sm font-semibold uppercase text-ink">{n.name}</p>
                    <p className="font-numeric text-xs text-muted">
                      {n.symbol} · Now {now === undefined ? '—' : money(now, n.market)}
                    </p>
                    {n.sellPrice && (
                      <p className="font-numeric text-xs text-muted">
                        Sold at {money(n.sellPrice, n.market)}
                        {n.quantity ? ` · ${n.quantity} qty` : ''}
                        {gain && gain.amount > 0 && (
                          <span className="text-positive">
                            {' '}
                            · gain {money(gain.amount, n.market)}
                            {n.quantity ? '' : ' per share'}
                          </span>
                        )}
                      </p>
                    )}
                  </Link>

                  {editing?.id === n.id ? (
                    <form onSubmit={saveEdit} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                      {(
                        [
                          ['sell', 'Sold at'],
                          ['buy', 'Buy at'],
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
                    <>
                      <div className="text-right font-numeric">
                        <p className="text-sm font-semibold text-ink">Buy at {money(n.buyPrice, n.market)}</p>
                        {status?.reached ? (
                          <Badge variant="success">Price reached</Badge>
                        ) : (
                          status && (
                            <p className="text-xs text-muted">
                              {money(status.gap, n.market)} ({status.percent.toFixed(2)}%) to fall
                            </p>
                          )
                        )}
                      </div>
                      <div className="flex items-center">
                        <IconButton label={`Edit ${n.name}`} onClick={() => setEditing({ id: n.id, sell: String(n.sellPrice ?? ''), buy: String(n.buyPrice), qty: String(n.quantity ?? '') })}>
                          <Pencil size={15} />
                        </IconButton>
                        <IconButton label={`Delete ${n.name}`} onClick={() => remove(n)}>
                          <Trash2 size={15} />
                        </IconButton>
                      </div>
                    </>
                  )}
                  {progress !== null && (
                    <div className="w-full">
                      <div
                        className="h-1.5 overflow-hidden rounded-full bg-surface-hover"
                        role="progressbar"
                        aria-label={`Fall towards the buy price of ${n.name}`}
                        aria-valuenow={Math.round(progress)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div className="h-full rounded-full bg-brand-600 transition-[width] duration-700" style={{ width: `${progress}%` }} />
                      </div>
                      <p className="mt-1 text-[11px] text-muted">{Math.round(progress)}% of the way from your sell price to your buy price</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
