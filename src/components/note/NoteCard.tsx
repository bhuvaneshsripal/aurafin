import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Trash2 } from 'lucide-react';
import { Badge, Button, cn } from '../ui';
import LoadingDots from '../LoadingDots';
import NumberBox from './NumberBox';
import { formatCurrency } from '../../utils/currency';
import { buyStatus, fallProgress, rebuyGain, type BuyNote } from '../../utils/buyNotes';

/** Same badge and text colours as the Valuation watchlist cards. */
const TONE = {
  reached: {
    label: 'Price reached',
    badge: '!bg-emerald-100 !text-emerald-700 dark:!bg-emerald-400/15 dark:!text-emerald-300',
    text: 'text-emerald-700 dark:text-emerald-300',
    bar: 'bg-emerald-500',
  },
  near: {
    label: 'Near target',
    badge: '!bg-amber-100 !text-amber-700 dark:!bg-amber-400/15 dark:!text-amber-300',
    text: 'text-amber-700 dark:text-amber-300',
    bar: 'bg-amber-500',
  },
  waiting: {
    label: 'Waiting',
    badge: '!bg-red-100 !text-red-700 dark:!bg-red-400/15 dark:!text-red-300',
    text: 'text-red-600 dark:text-red-400',
    bar: 'bg-red-400',
  },
};
/** A stock this close (in %) to its target shows as "Near target". */
const NEAR_PERCENT = 10;

const optional = (text: string) => (Number(text) > 0 ? Number(text) : undefined);

interface Props {
  note: BuyNote;
  /** Today's price, once it has arrived. */
  now: number | undefined;
  loading: boolean;
  onSave: (note: BuyNote) => void;
  onDelete: () => void;
}

export default function NoteCard({ note: n, now, loading, onSave, onDelete }: Props) {
  const [draft, setDraft] = useState<{ bought: string; sell: string; buy: string; qty: string } | null>(null);
  const money = (v: number) => formatCurrency(v, n.market === 'US' ? 'USD' : 'INR', { fractionDigits: 2 });
  const sign = n.market === 'US' ? '$' : '₹';

  const status = now === undefined ? null : buyStatus(now, n.buyPrice);
  const tone = !status ? null : TONE[status.reached ? 'reached' : status.percent <= NEAR_PERCENT ? 'near' : 'waiting'];
  const gain = n.sellPrice ? rebuyGain(n.sellPrice, n.buyPrice, n.quantity ?? 1) : null;
  const progress = now !== undefined && n.sellPrice ? fallProgress(now, n.sellPrice, n.buyPrice) : null;

  const edit = () => setDraft({ bought: String(n.boughtPrice ?? ''), sell: String(n.sellPrice ?? ''), buy: String(n.buyPrice), qty: String(n.quantity ?? '') });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft || !(Number(draft.buy) > 0)) return;
    const { boughtPrice: _bought, sellPrice: _sell, quantity: _qty, ...rest } = n;
    const boughtPrice = optional(draft.bought);
    const sellPrice = optional(draft.sell);
    const quantity = optional(draft.qty);
    onSave({ ...rest, buyPrice: Number(draft.buy), ...(boughtPrice ? { boughtPrice } : {}), ...(sellPrice ? { sellPrice } : {}), ...(quantity ? { quantity } : {}) });
    setDraft(null);
  };

  const iconButton = 'keep-round relative z-10 flex h-10 w-10 shrink-0 items-center justify-center text-muted hover:bg-surface-hover';

  return (
    <li
      className={cn(
        'relative flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5',
        !draft && 'transition-colors hover:border-brand-200 dark:hover:border-brand-800',
      )}
    >
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          {draft ? (
            <p className="text-[15px] font-semibold text-ink">{n.name}</p>
          ) : (
            /* The link stretches over the whole card, so a tap anywhere opens the stock. */
            <Link
              to={`/stock?symbol=${encodeURIComponent(n.symbol)}&market=${n.market}&name=${encodeURIComponent(n.name)}`}
              className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink after:absolute after:inset-0 after:rounded-2xl"
            >
              {n.name}
            </Link>
          )}
          <p className="mt-0.5 flex gap-2 text-xs uppercase text-muted">
            <span className="truncate">{n.symbol}</span>
            <span>{n.market === 'US' ? 'US' : /\.BO$/i.test(n.symbol) ? 'BSE' : 'NSE'}</span>
          </p>
        </div>
        {!draft && (
          <div className="-mr-2 -mt-2 flex">
            <button type="button" aria-label={`Edit ${n.name}`} onClick={edit} className={cn(iconButton, 'hover:text-ink')}>
              <Pencil size={16} />
            </button>
            <button type="button" aria-label={`Delete ${n.name}`} onClick={onDelete} className={cn(iconButton, 'hover:text-negative')}>
              <Trash2 size={16} />
            </button>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-xs text-muted">Now</p>
          <p className="font-numeric text-2xl font-semibold text-ink">{now !== undefined ? money(now) : loading ? <LoadingDots /> : '—'}</p>
        </div>
        {status && tone && (
          <div className="flex flex-col items-end gap-1">
            <Badge className={cn('!rounded-full px-2.5', tone.badge)}>{tone.label}</Badge>
            <span className={cn('text-xs font-semibold', tone.text)}>
              {status.reached ? 'At or below target' : `${status.percent.toFixed(status.percent < 10 ? 1 : 0)}% to fall`}
            </span>
          </div>
        )}
      </div>

      {draft ? (
        <form onSubmit={submit} onKeyDown={(e) => e.key === 'Escape' && setDraft(null)} className="relative z-10 mt-4 space-y-3 border-t border-line-soft pt-4">
          <NumberBox big autoFocus label="Target price" sign={sign} value={draft.buy} onChange={(buy) => setDraft({ ...draft, buy })} />
          <div className="grid grid-cols-2 gap-3">
            <NumberBox label="Bought at" sign={sign} value={draft.bought} onChange={(bought) => setDraft({ ...draft, bought })} />
            <NumberBox label="Sold at" sign={sign} value={draft.sell} onChange={(sell) => setDraft({ ...draft, sell })} />
            <div className="col-span-2">
              <NumberBox label="Quantity" value={draft.qty} onChange={(qty) => setDraft({ ...draft, qty })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" variant="secondary" className="!h-12" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button type="submit" className="!h-12" disabled={!(Number(draft.buy) > 0)}>
              Save changes
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-auto pt-3">
          {progress !== null && (
            <div
              role="progressbar"
              aria-label={`Fall from sold price towards target for ${n.name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress)}
              className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
            >
              <div className={cn('h-full rounded-full transition-[width] duration-200', tone?.bar)} style={{ width: `${progress}%` }} />
            </div>
          )}
          {/* Reads left to right like the bar: where you sold, where you want to buy. */}
          <dl className={cn('mt-2 flex gap-3 font-numeric', n.sellPrice ? 'justify-between' : 'justify-start')}>
            {n.sellPrice && (
              <div>
                <dt className="text-xs text-muted">Sold at</dt>
                <dd className="text-sm font-semibold text-ink">{money(n.sellPrice)}</dd>
              </div>
            )}
            <div className={cn(n.sellPrice && 'text-right')}>
              <dt className="text-xs text-muted">Target</dt>
              <dd className="text-sm font-semibold text-ink">{money(n.buyPrice)}</dd>
            </div>
          </dl>

          {(!!n.quantity || !!n.boughtPrice || (gain && gain.amount > 0)) && (
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-line-soft pt-3 font-numeric text-xs text-muted">
              {!!n.quantity && <span>Qty {n.quantity}</span>}
              {!!n.boughtPrice && <span>Bought at {money(n.boughtPrice)}</span>}
              {gain && gain.amount > 0 && (
                <span className="ml-auto font-semibold text-positive">
                  Gain {money(gain.amount)}
                  {n.quantity ? '' : ' per share'}
                </span>
              )}
            </p>
          )}
          {!n.sellPrice && (
            <button type="button" onClick={edit} className="relative z-10 mt-2 min-h-9 text-left text-[13px] font-medium text-primary-ink hover:underline">
              Add your sold price to see the gain
            </button>
          )}
        </div>
      )}
    </li>
  );
}
