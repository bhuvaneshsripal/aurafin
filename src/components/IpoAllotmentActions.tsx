import { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import Modal from './Modal';
import { inputClasses } from './ui/Input';
import { confirmAction } from '../store/confirmStore';
import { toast } from '../store/toastStore';
import type { Asset } from '../types';
import { applyIpoAllotment, markIpoNotAllotted } from '../utils/ipoActions';
import { formatPreciseCurrency } from '../utils/privateFormat';

/**
 * "Allotted" / "Not allotted" buttons for an IPO bid that is waiting for its result.
 * Allotted asks for the number of shares and the price, then saves them as a holding (so the
 * stock shows up in Wealth). Used in the allotment-day notification and on the asset's detail page.
 */
export default function IpoAllotmentActions({
  asset,
  onSave,
  className = '',
}: {
  asset: Asset;
  onSave: (a: Asset) => void | Promise<void>;
  className?: string;
}) {
  const ipo = asset.ipo;
  const [open, setOpen] = useState(false);
  const [shares, setShares] = useState('');
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  if (!ipo || ipo.stage !== 'applied') return null;

  const openModal = () => {
    setShares(String(ipo.sharesAllotted ?? ipo.lotSize ?? ''));
    setPrice(String(ipo.issuePrice ?? ipo.priceBandHigh ?? ''));
    setOpen(true);
  };
  const sharesN = Number(shares);
  const priceN = Number(price);
  const valid = Number.isFinite(sharesN) && sharesN > 0 && Number.isFinite(priceN) && priceN > 0;
  const currency = asset.currency || 'INR';

  const confirmAllotted = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      await onSave(applyIpoAllotment(asset, { shares: Math.floor(sharesN), price: priceN }));
      toast.success(`${asset.name || 'IPO'} added to your holdings`);
      setOpen(false);
    } catch {
      toast.error('Could not save this. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  const notAllotted = async () => {
    if (busy) return;
    if (!(await confirmAction({ title: `Mark ${asset.name || 'this IPO'} as not allotted?`, confirmLabel: 'Not allotted' }))) return;
    setBusy(true);
    try {
      await onSave(markIpoNotAllotted(asset));
      toast.success('Marked as not allotted');
    } catch {
      toast.error('Could not save this. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className={`flex flex-wrap gap-2 ${className}`}>
        <button type="button" onClick={(e) => { e.stopPropagation(); openModal(); }} disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
          <CheckCircle2 size={15} /> Allotted
        </button>
        <button type="button" onClick={(e) => { e.stopPropagation(); void notAllotted(); }} disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-surface-hover disabled:opacity-60">
          <XCircle size={15} /> Not allotted
        </button>
      </div>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={`${asset.name || 'IPO'} allotted`}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} disabled={busy}
              className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-slate-600 hover:bg-surface-hover">Cancel</button>
            <button type="button" onClick={confirmAllotted} disabled={!valid || busy}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
              {busy ? 'Saving…' : 'Add to holdings'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Congrats! Enter what you actually got. It will be added to your holdings in Wealth.</p>
          <label className="block">
            <span className="block text-sm font-medium text-slate-500">Number of shares allotted</span>
            <input type="number" inputMode="numeric" min={1} step={1} value={shares} onChange={(e) => setShares(e.target.value)}
              className={`mt-1 ${inputClasses}`} placeholder="e.g. 1153" autoFocus />
            {ipo.lotSize ? <span className="mt-1 block text-xs text-slate-500">1 lot = {ipo.lotSize} shares</span> : null}
          </label>
          <label className="block">
            <span className="block text-sm font-medium text-slate-500">Price per share</span>
            <input type="number" inputMode="decimal" min={0} step="any" value={price} onChange={(e) => setPrice(e.target.value)}
              className={`mt-1 ${inputClasses}`} placeholder="e.g. 13" />
            <span className="mt-1 block text-xs text-slate-500">The final issue price{ipo.priceBandHigh ? ` (band ends at ${ipo.priceBandHigh})` : ''}.</span>
          </label>
          {valid && (
            <div className="flex items-center justify-between rounded-lg bg-surface-muted p-3 text-sm">
              <span className="text-slate-600">Invested</span>
              <span className="font-semibold text-ink">{formatPreciseCurrency(Math.floor(sharesN) * priceN, currency)}</span>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
