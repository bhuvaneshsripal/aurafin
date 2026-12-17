import type { ReactNode } from 'react';
import { inputClasses } from '../ui';
import { addMonths, type LoanDetails } from '../../utils/loanMath';

const num = (v: string): number | undefined => (v === '' || Number.isNaN(Number(v)) ? undefined : Number(v));

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-muted mb-1 block">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-muted mt-1 block">{hint}</span>}
    </label>
  );
}

export function NumInput({
  value,
  onChange,
  placeholder,
  step,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  placeholder?: string;
  step?: string;
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      step={step ?? 'any'}
      min={0}
      value={value ?? ''}
      onChange={(e) => onChange(num(e.target.value))}
      className={inputClasses}
      placeholder={placeholder ?? '0'}
    />
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' | 'brand' }) {
  const color =
    tone === 'good' ? 'text-emerald-600 dark:text-emerald-400' : tone === 'bad' ? 'text-red-500' : tone === 'brand' ? 'text-brand-600 dark:text-brand-300' : 'text-ink';
  return (
    <div className="rounded-xl border border-line bg-surface p-3 min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className={`text-base font-semibold mt-0.5 break-words ${color}`}>{value}</p>
      {sub && <p className="text-[11px] text-muted mt-0.5">{sub}</p>}
    </div>
  );
}

export function Section({ title, children, defaultOpen = true }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group rounded-2xl border border-line bg-surface-muted/40 [&_summary::-webkit-details-marker]:hidden">
      <summary className="cursor-pointer select-none list-none flex items-center justify-between px-4 py-3 text-sm font-semibold text-ink">
        {title}
        <span className="text-muted text-xs transition-transform group-open:rotate-180">▼</span>
      </summary>
      <div className="px-4 pb-4 space-y-3">{children}</div>
    </details>
  );
}

export function duration(months: number): string {
  if (!Number.isFinite(months)) return 'Never (EMI too low)';
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m} mo`;
  return m === 0 ? `${y} yr` : `${y} yr ${m} mo`;
}

export function monthYear(monthsFromNow: number): string {
  return addMonths(new Date(), monthsFromNow).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}


/** Everything a kind-specific panel needs from LoanInsights. */
export interface PanelCtx {
  /** Current outstanding principal. */
  P: number;
  /** Annual interest rate (%). */
  R: number;
  currency: string;
  details: LoanDetails;
  set: (patch: Partial<LoanDetails>) => void;
  money: (v: number) => string;
  startDate?: string;
  dueDate?: string;
  /** EMI typed into the form (0 when empty). */
  enteredEmi: number;
  /** EMI typed in, or worked out from the maturity date. */
  usedEmi: number;
  /** Whole months from today to the maturity date (0 when not set). */
  monthsToDue: number;
  /** Months the current plan still runs (from the EMI schedule). */
  baseMonths: number;
  /** Interest still to pay on the current EMI plan. */
  baseInterest: number;
  /** Tax slab as a fraction (0.30 = 30%). */
  slab: number;
  onUseOutstanding?: (v: number) => void;
  onUseRate?: (v: number) => void;
}

/**
 * "Would a cheaper lender help?" block shared by the Gold and Business loan panels.
 * `interestAt(rate)` gives the total interest left to pay if the same plan ran at that rate.
 */
export function RefinanceSection({
  ctx,
  monthsLeft,
  interestAt,
  needsEmiHint,
}: {
  ctx: PanelCtx;
  monthsLeft: number;
  interestAt: (rate: number) => number;
  /** Shown instead of results when the plan can't be worked out yet. */
  needsEmiHint?: string;
}) {
  const { P, R, details, set, money } = ctx;
  const alt = details.altRate ?? 0;
  const fee = details.altFee ?? 0;
  const ready = !needsEmiHint && alt > 0 && P > 0;
  const current = ready ? interestAt(R) : 0;
  const cheaper = ready ? interestAt(alt) : 0;
  const gross = current - cheaper;
  const net = gross - fee;
  const monthlySaving = (P * (R - alt)) / 1200;
  const breakEven = fee > 0 && monthlySaving > 0 ? Math.ceil(fee / monthlySaving) : 0;
  return (
    <Section title="Switch to a cheaper lender?" defaultOpen={false}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Other lender's rate (%)">
          <NumInput value={details.altRate} onChange={(v) => set({ altRate: v })} />
        </Field>
        <Field label="Charges to switch" hint="Processing fee, foreclosure charge, valuation">
          <NumInput value={details.altFee} onChange={(v) => set({ altFee: v })} />
        </Field>
      </div>
      {needsEmiHint && <p className="text-xs text-muted">{needsEmiHint}</p>}
      {ready && alt >= R && <p className="text-xs text-amber-600">That rate is not lower than your current {R.toFixed(2)}%, so switching would not save interest.</p>}
      {ready && alt < R && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <Stat label="Interest saved" value={money(gross)} sub={`over the next ${duration(monthsLeft)}`} tone="good" />
            <Stat label="After switching charges" value={money(net)} tone={net >= 0 ? 'good' : 'bad'} sub={net >= 0 ? 'Worth switching' : 'Charges cost more than you save'} />
            {breakEven > 0 && <Stat label="Pays for itself in" value={duration(breakEven)} sub={`saves about ${money(monthlySaving)} a month`} />}
          </div>
        </>
      )}
    </Section>
  );
}
