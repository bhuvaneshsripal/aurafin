import { useState } from 'react';
import { ArrowLeft, Check, ChevronRight, Info } from 'lucide-react';
import {
  ipoDateRange, ipoIssueSize, ipoListStatus, ipoPriceBand, ipoTimeline,
  type IpoCatalogEntry, type IpoListStatus,
} from '../utils/ipoCatalog';
import { IPO_INVESTOR_TYPES } from '../utils/ipo';
import type { IpoCategory } from '../types';
import IpoInvestorTypeModal from './IpoInvestorTypeModal';

interface Props {
  entry: IpoCatalogEntry;
  investor: IpoCategory;
  onInvestorChange: (c: IpoCategory) => void;
  /** Apply / Pre-apply pressed: continue to the tracker form. */
  onContinue: () => void;
  onBack: () => void;
}

const CTA: Record<IpoListStatus, string> = {
  open: 'Apply',
  pre_apply: 'Pre-apply',
  upcoming: 'Track IPO',
  closed: 'Add to tracker',
};

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Details screen after the investor-type popup: key terms, the Apply / Pre-apply button and the IPO status timeline. */
export default function IpoDetailView({ entry, investor, onInvestorChange, onContinue, onBack }: Props) {
  const [typeOpen, setTypeOpen] = useState(false);
  const [openInfo, setOpenInfo] = useState<string | null>(null);

  const status = ipoListStatus(entry) ?? 'closed';
  const investorLabel = IPO_INVESTOR_TYPES.find((t) => t.key === investor)?.label ?? 'Individual investor';
  const steps = ipoTimeline(entry);
  const today = todayIso();
  const hasEstimate = steps.some((s) => s.estimated);
  // Shown when the offer document / IPO calendars haven't published a value yet.
  const dash = 'Not announced';

  const rows: { label: string; value: string; onClick?: () => void }[] = [
    { label: 'Investor type', value: investorLabel, onClick: () => setTypeOpen(true) },
    { label: 'Issue size', value: ipoIssueSize(entry) ?? dash },
    { label: 'Discount', value: entry.discount ?? dash },
    { label: 'Lot size', value: entry.lotSize !== undefined ? entry.lotSize.toLocaleString('en-IN') : dash },
  ];

  const dateFull = ipoDateRange(entry);
  const year = entry.closeDate?.slice(0, 4) ?? entry.openDate?.slice(0, 4);

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-brand-600">
        <ArrowLeft size={16} /> Back to IPO list
      </button>

      <div>
        <div className="text-sm text-slate-500">{entry.name}</div>
        <div className="mt-1 flex items-center gap-2">
          <h3 className="text-2xl text-ink tracking-tight">{entry.symbol}</h3>
          {entry.board === 'sme' && <span className="text-sm text-brand-600 font-medium">SME</span>}
        </div>
      </div>

      {/* Key terms */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-4">
        <div>
          <div className="text-sm text-slate-500">Min qty.</div>
          <div className="mt-1 text-lg text-ink">{entry.lotSize !== undefined ? entry.lotSize.toLocaleString('en-IN') : dash}</div>
        </div>
        <div>
          <div className="text-sm text-slate-500">Price</div>
          <div className="mt-1 text-lg text-ink">{ipoPriceBand(entry)}</div>
        </div>
        <div className="col-span-2">
          <div className="text-sm text-slate-500">Dates</div>
          <div className="mt-1 text-lg text-ink">{entry.openDate ? `${dateFull}${year ? `, ${year}` : ''}` : dateFull}</div>
        </div>
      </div>

      <div className="border-t border-line" />

      <dl className="-mx-4 sm:-mx-5">
        {rows.map((r, i) => (
          <div
            key={r.label}
            className={`flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 ${i % 2 === 1 ? 'bg-slate-50 dark:bg-slate-800/50' : ''}`}
          >
            <dt className="text-slate-500">{r.label}</dt>
            <dd className="text-ink text-right">
              {r.onClick ? (
                <button type="button" onClick={r.onClick} className="inline-flex items-center gap-1 hover:text-brand-600" aria-label="Change investor type">
                  {r.value} <ChevronRight size={16} className="text-slate-400" />
                </button>
              ) : (
                r.value
              )}
            </dd>
          </div>
        ))}
      </dl>

      <div className="space-y-2">
        <button
          type="button"
          onClick={onContinue}
          className="w-full h-12 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-base font-semibold transition-colors"
        >
          {CTA[status]}
        </button>
        <p className="text-xs text-slate-500 text-center">
          Place your bid with your broker or UPI app. This keeps track of your application in Aurafin.
        </p>
      </div>

      {/* IPO status timeline */}
      <section aria-label="IPO status" className="pt-1">
        <h4 className="text-base font-semibold text-ink">IPO status</h4>
        <ol className="mt-4">
          {steps.map((st, i) => {
            const done = !!st.date && st.date <= today;
            const last = i === steps.length - 1;
            return (
              <li key={st.key} className="relative flex gap-4 pb-7 last:pb-0">
                {!last && <span aria-hidden className={`absolute left-[11px] top-6 bottom-0 w-0.5 ${done ? 'bg-brand-600' : 'bg-slate-200 dark:bg-slate-700'}`} />}
                <span
                  aria-hidden
                  className={`relative z-[1] mt-0.5 h-6 w-6 shrink-0 rounded-full border-2 flex items-center justify-center ${
                    done ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 dark:border-slate-600 bg-surface'
                  }`}
                >
                  {done && <Check size={13} strokeWidth={3} />}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-ink">
                    {st.label}
                    {st.info && (
                      <button
                        type="button"
                        aria-label={`About ${st.label}`}
                        aria-expanded={openInfo === st.key}
                        onClick={() => setOpenInfo((k) => (k === st.key ? null : st.key))}
                        className="text-brand-600"
                      >
                        <Info size={16} />
                      </button>
                    )}
                  </div>
                  <div className="mt-0.5 text-sm text-slate-500">
                    {st.date ?? 'To be announced'}
                    {st.estimated && <span className="ml-1.5 text-xs">(est.)</span>}
                  </div>
                  {st.info && openInfo === st.key && <p className="mt-1 text-xs text-slate-500 max-w-xs">{st.info}</p>}
                </div>
              </li>
            );
          })}
        </ol>
        {hasEstimate && (
          <p className="mt-4 text-xs text-slate-500">
            est. = worked out from the standard listing timetable (allotment 1 working day after the offer ends, listing 2 working days after that). The registrar's dates can differ.
          </p>
        )}
      </section>

      <IpoInvestorTypeModal
        open={typeOpen}
        onClose={() => setTypeOpen(false)}
        selected={investor}
        onSelect={(c) => {
          onInvestorChange(c);
          setTypeOpen(false);
        }}
      />
    </div>
  );
}
