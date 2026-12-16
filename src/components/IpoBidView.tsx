import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, BadgeCheck, ChevronRight, Plus, TrendingUp, X } from 'lucide-react';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { inputClasses } from './ui/Input';
import { ipoDateRange, type IpoCatalogEntry } from '../utils/ipoCatalog';
import { RETAIL_APPLICATION_LIMIT } from '../utils/ipo';
import { bidAmount, formatRupees, MAX_IPO_BIDS, type IpoBid } from '../utils/ipoBid';
import type { IpoCategory } from '../types';

interface Props {
  entry: IpoCatalogEntry;
  investor: IpoCategory;
  /** Bids to start from (coming back from the tracker form). */
  initialBids?: IpoBid[];
  /** Slide to submit finished with valid bids: continue to the tracker form. */
  onSubmit: (bids: IpoBid[]) => void;
  onBack: () => void;
}

interface Row {
  qty: string;
  price: string;
}

const digits = (v: string) => v.replace(/\D+/g, '');
const decimal = (v: string) => v.replace(/[^\d.]/g, '').replace(/(\..*?)\./g, '$1');

/** Bid screen opened by Apply: quantity in lots, price inside the band, up to 3 bids, amount payable and slide-to-submit. */
export default function IpoBidView({ entry, investor, initialBids, onSubmit, onBack }: Props) {
  const profileName = useHouseholdProfilesStore((s) => s.profiles.find((p) => p.id === s.activeProfileId)?.name);
  const lot = entry.lotSize;
  const lo = entry.priceBandLow ?? entry.priceBandHigh;
  const hi = entry.priceBandHigh ?? entry.priceBandLow;
  const bandText = lo === undefined || hi === undefined ? 'Price band awaited' : lo === hi ? `₹${hi}` : `₹${lo} - ₹${hi}`;

  const blank = (): Row => ({
    qty: lot ? String(lot * (entry.board === 'sme' ? 2 : 1)) : '',
    price: hi !== undefined ? String(hi) : '',
  });
  const [rows, setRows] = useState<Row[]>(() =>
    initialBids?.length ? initialBids.map((b) => ({ qty: String(b.qty), price: String(b.price) })) : [blank()],
  );
  const [infoOpen, setInfoOpen] = useState(false);

  const checks = useMemo(
    () =>
      rows.map((r) => {
        const qty = Number(r.qty);
        const price = Number(r.price);
        let qtyError: string | undefined;
        let priceError: string | undefined;
        if (!(qty > 0)) qtyError = 'Enter quantity';
        else if (lot && qty % lot !== 0) qtyError = `Multiples of ${lot}`;
        if (!(price > 0)) priceError = 'Enter price';
        else if (lo !== undefined && hi !== undefined && (price < lo || price > hi)) priceError = `Within ${bandText}`;
        return { qty, price, qtyError, priceError, ok: !qtyError && !priceError };
      }),
    [rows, lot, lo, hi, bandText],
  );

  const allValid = checks.every((c) => c.ok);
  const bids: IpoBid[] = checks.filter((c) => c.ok).map((c) => ({ qty: c.qty, price: c.price }));
  // The exchange blocks money for the biggest bid only.
  const payable = bids.reduce((m, b) => Math.max(m, bidAmount(b)), 0);
  const overLimit = entry.board === 'mainboard' && investor === 'retail' && payable > RETAIL_APPLICATION_LIMIT;
  const canSubmit = allValid && bids.length > 0 && !overLimit;

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const field = (err?: string) => `mt-2 ${inputClasses} text-lg ${err ? '!border-negative' : ''}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start gap-3">
        <button type="button" onClick={onBack} aria-label="Back to IPO details" className="mt-1 text-slate-500 hover:text-brand-600">
          <ArrowLeft size={20} />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-xl text-ink tracking-tight">{entry.symbol}</h3>
            {entry.board === 'sme' && <span className="text-sm font-medium text-brand-600">SME</span>}
          </div>
          <div className="text-sm text-ink">{entry.name}</div>
          <div className="text-sm text-slate-500">
            {ipoDateRange(entry)}
            {entry.openDate ? `, ${entry.openDate.slice(0, 4)}` : ''}
          </div>
        </div>
      </div>

      {profileName && (
        <div className="flex items-center gap-2 text-sm uppercase tracking-wide text-slate-500">
          {profileName} <BadgeCheck size={16} className="text-positive" aria-label="Verified" />
        </div>
      )}

      {(lot === undefined || lo === undefined) && (
        <p className="rounded-lg bg-slate-50 dark:bg-slate-800/50 px-3 py-2 text-xs text-slate-500">
          {lot === undefined ? 'Lot size' : 'Price band'} isn't announced yet. Enter what you plan to bid; you can edit it later in the tracker.
        </p>
      )}

      {/* Bids */}
      {rows.map((r, i) => {
        const c = checks[i];
        const lots = lot && c.qty > 0 && c.qty % lot === 0 ? c.qty / lot : undefined;
        return (
          <section key={i} aria-label={`Bid ${i + 1}`} className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-semibold text-ink">Bid ({i + 1}/{MAX_IPO_BIDS})</h4>
              {rows.length > 1 && (
                <button type="button" onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))} aria-label={`Remove bid ${i + 1}`} className="text-slate-400 hover:text-negative">
                  <X size={18} />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <label className="block">
                <span className="flex items-baseline justify-between text-ink">
                  Quantity
                  {lots !== undefined && <span className="text-sm text-slate-400">{lots} lot{lots === 1 ? '' : 's'}</span>}
                </span>
                <input
                  value={r.qty}
                  onChange={(e) => update(i, { qty: digits(e.target.value) })}
                  inputMode="numeric"
                  aria-invalid={!!c.qtyError}
                  className={field(c.qtyError)}
                />
                {c.qtyError && <span className="mt-1 block text-xs text-negative">{c.qtyError}</span>}
              </label>
              <label className="block">
                <span className="flex items-baseline justify-between text-ink">
                  Price
                  <span className="text-sm text-slate-400">{bandText}</span>
                </span>
                <input
                  value={r.price}
                  onChange={(e) => update(i, { price: decimal(e.target.value) })}
                  inputMode="decimal"
                  aria-invalid={!!c.priceError}
                  className={field(c.priceError)}
                />
                {c.priceError && <span className="mt-1 block text-xs text-negative">{c.priceError}</span>}
              </label>
            </div>
          </section>
        );
      })}

      {rows.length < MAX_IPO_BIDS && (
        <div className="text-center">
          <button type="button" onClick={() => setRows((rs) => [...rs, blank()])} className="inline-flex items-center gap-1 text-brand-600 font-medium hover:text-brand-700">
            <Plus size={16} /> Add
          </button>
        </div>
      )}

      {overLimit && (
        <p className="flex items-start gap-1.5 text-xs text-negative">
          <AlertTriangle size={14} className="mt-px shrink-0" />
          Retail bids can't exceed ₹2,00,000. Lower the quantity or choose another investor type.
        </p>
      )}

      {/* Footer: amount payable + slide to submit */}
      <div className="sticky bottom-0 -mx-4 sm:-mx-5 mt-8 border-t border-line bg-surface">
        <div className="bg-slate-50 dark:bg-slate-800/50 px-4 sm:px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-ink">Amount payable:</span>
            <span className="text-lg font-medium text-positive">{formatRupees(payable)}</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Aurafin tracks your application. Place the actual bid with your broker or UPI app.
          </p>
        </div>
        <div className="relative flex items-center gap-3 px-4 sm:px-5 py-4">
          {infoOpen && (
            <div role="status" className="absolute bottom-full right-4 sm:right-5 mb-2 w-64 rounded-xl border border-line bg-surface p-3 text-sm shadow-lg">
              {entry.gmp !== undefined && hi !== undefined ? (
                <>
                  <div className="text-ink">GMP ₹{entry.gmp}{entry.gmpAsOf ? ` (${entry.gmpAsOf})` : ''}</div>
                  <div className="mt-0.5 text-slate-500">
                    Implies a listing near ₹{(hi + entry.gmp).toFixed(2)} ({((entry.gmp / hi) * 100).toFixed(1)}%). Unofficial and changes daily.
                  </div>
                </>
              ) : (
                <div className="text-slate-500">No grey-market premium data for this IPO yet.</div>
              )}
            </div>
          )}
          <SlideToSubmit disabled={!canSubmit} onComplete={() => onSubmit(bids)} />
          <button
            type="button"
            onClick={() => setInfoOpen((v) => !v)}
            aria-label="Grey market premium"
            aria-expanded={infoOpen}
            className="h-12 w-12 shrink-0 !rounded-full border border-line bg-surface text-ink shadow-sm flex items-center justify-center hover:text-brand-600"
          >
            <TrendingUp size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}

const HANDLE = 48;

/** Drag the handle to the end to confirm. Enter / Space on the handle also confirms, for keyboard users. */
function SlideToSubmit({ disabled, onComplete }: { disabled: boolean; onComplete: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startX: number; base: number } | null>(null);
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);

  const max = () => Math.max(0, (track.current?.clientWidth ?? 0) - HANDLE - 8);
  useEffect(() => {
    if (disabled) setX(0);
  }, [disabled]);

  const finish = () => {
    onComplete();
    setX(0);
  };

  return (
    <div
      ref={track}
      className={`relative h-14 flex-1 overflow-hidden rounded-full bg-brand-600 select-none ${disabled ? 'opacity-50' : ''}`}
      aria-disabled={disabled}
    >
      <span
        className="absolute inset-0 flex items-center justify-center pl-10 text-sm tracking-[0.2em] text-white font-medium"
        style={{ opacity: Math.max(0.25, 1 - x / Math.max(1, max())) }}
      >
        SUBMIT
      </span>
      <button
        type="button"
        disabled={disabled}
        aria-label="Slide to submit"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            finish();
          }
        }}
        onPointerDown={(e) => {
          if (disabled) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { startX: e.clientX, base: x };
          setDragging(true);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          setX(Math.min(max(), Math.max(0, drag.current.base + e.clientX - drag.current.startX)));
        }}
        onPointerUp={() => {
          if (!drag.current) return;
          drag.current = null;
          setDragging(false);
          if (x >= max() * 0.9) finish();
          else setX(0);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
          setX(0);
        }}
        className="absolute left-1 top-1 flex h-12 w-12 touch-none items-center justify-center !rounded-full border-2 border-brand-600 bg-white text-brand-600"
        style={{ transform: `translateX(${x}px)`, transition: dragging ? 'none' : 'transform 200ms ease-out' }}
      >
        <ChevronRight size={22} />
      </button>
    </div>
  );
}
