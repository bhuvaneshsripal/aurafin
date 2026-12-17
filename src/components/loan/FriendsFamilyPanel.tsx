import { Plus, X } from 'lucide-react';
import CustomSelect from '../CustomSelect';
import { DateInput, inputClasses } from '../ui';
import { newId } from '../../utils/id';
import { daysBetween, emiFor, ledgerBalance, todayIso, type LoanPayment } from '../../utils/loanMath';
import { Field, NumInput, Section, Stat, duration, type PanelCtx } from './loanUi';

/** Rate people quote ("2 rupees per 100 per month") as a yearly rate. */
function yearlyFromMonthly(monthlyPct: number, compound: boolean): number {
  return compound ? (Math.pow(1 + monthlyPct / 100, 12) - 1) * 100 : monthlyPct * 12;
}

export function FriendsFields({ ctx }: { ctx: PanelCtx }) {
  const { details, set } = ctx;
  const compound = details.interestBasis === 'compound';
  const m = details.ratePerMonth ?? 0;
  return (
    <>
      <p className="col-span-2 text-xs font-semibold text-ink mt-1">Interest and comparison</p>
      <Field label="Interest type" hint="Simple: on the principal only. Compound: interest on interest">
        <CustomSelect
          value={details.interestBasis ?? 'simple'}
          onChange={(v) => set({ interestBasis: v as 'simple' | 'compound' })}
          className={inputClasses}
          options={[
            { value: 'simple', label: 'Simple' },
            { value: 'compound', label: 'Compound' },
          ]}
        />
      </Field>
      <Field
        label="Rate quoted per month (%)"
        hint={m > 0 ? `That is ${yearlyFromMonthly(m, compound).toFixed(2)}% a year` : 'For example 2 means 2 rupees per 100 each month'}
      >
        <NumInput value={details.ratePerMonth} onChange={(v) => set({ ratePerMonth: v })} />
      </Field>
      <Field label="Bank loan rate to compare (%)" hint="What a bank personal loan would cost you">
        <NumInput value={details.benchmarkRate} onChange={(v) => set({ benchmarkRate: v })} placeholder="12" />
      </Field>
      <Field label="Bank deposit rate (%)" hint="What they could earn by keeping the money in a deposit">
        <NumInput value={details.depositRate} onChange={(v) => set({ depositRate: v })} placeholder="7" />
      </Field>
    </>
  );
}

export function FriendsInsights({ ctx }: { ctx: PanelCtx }) {
  const { P, R, details, set, money, currency, startDate, dueDate, onUseOutstanding, onUseRate } = ctx;
  const compound = details.interestBasis === 'compound';
  const payments = details.payments ?? [];
  const today = todayIso();
  const principal = details.originalAmount && details.originalAmount > 0 ? details.originalAmount : P;

  const result = startDate ? ledgerBalance({ principal, annualRate: R, startDate, payments, compound, asOf: today }) : null;
  const atDue =
    startDate && dueDate && dueDate > today ? ledgerBalance({ principal, annualRate: R, startDate, payments, compound, asOf: dueDate }) : null;

  const updatePayment = (id: string, patch: Partial<LoanPayment>) =>
    set({ payments: payments.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  const removePayment = (id: string) => set({ payments: payments.filter((p) => p.id !== id) });
  const addPayment = () => set({ payments: [...payments, { id: newId(), date: today, amount: 0 }] });

  const m = details.ratePerMonth ?? 0;
  const yearlyFromQuote = m > 0 ? yearlyFromMonthly(m, compound) : 0;

  const bench = details.benchmarkRate ?? 12;
  const deposit = details.depositRate ?? 7;
  const vsBank = (P * (bench - R)) / 100;
  const giveUp = R < deposit ? (P * (deposit - R)) / 100 : 0;

  const months = details.tenureMonths && details.tenureMonths > 0 ? Math.round(details.tenureMonths) : 0;
  const monthly = months > 0 && P > 0 ? (R > 0 ? emiFor(P, R, months) : P / months) : 0;
  const planInterest = monthly > 0 ? monthly * months - P : 0;

  const bigLoan = currency === 'INR' && Math.max(P, principal) >= 20000;
  const dueInDays = dueDate ? daysBetween(today, dueDate) : null;

  return (
    <>
      <Section title="Payments made and what you owe">
        <p className="text-xs text-muted">
          Add each repayment. Interest builds up day by day from the start date, and every payment first clears the interest and then the principal.
          Starts from the original amount, or the outstanding if that is empty.
        </p>

        {payments.length > 0 && (
          <div className="space-y-2">
            {payments.map((p) => (
              <div key={p.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <DateInput value={p.date} onChange={(v) => updatePayment(p.id, { date: v })} className={inputClasses} aria-label="Payment date" />
                </div>
                <div className="min-w-0 flex-1">
                  <NumInput value={p.amount > 0 ? p.amount : undefined} onChange={(v) => updatePayment(p.id, { amount: v ?? 0 })} placeholder="Amount" />
                </div>
                <button
                  type="button"
                  onClick={() => removePayment(p.id)}
                  aria-label="Remove payment"
                  className="h-9 w-9 shrink-0 flex items-center justify-center rounded-lg border border-line text-muted hover:text-red-500"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
        <button type="button" onClick={addPayment} className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600 hover:underline">
          <Plus size={14} /> Add a payment
        </button>

        {!startDate && <p className="text-xs text-muted">Add the start date above to see how much interest has built up.</p>}
        {result && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <Stat label="Total due today" value={money(result.totalDue)} sub="Principal left plus unpaid interest" tone="brand" />
              <Stat label="Principal left" value={money(result.principalLeft)} />
              <Stat label="Unpaid interest" value={money(result.interestDue)} tone={result.interestDue > 0.5 ? 'bad' : undefined} />
              <Stat label="Interest built up so far" value={money(result.interestAccrued)} sub={`Over ${duration(Math.floor(result.days / 30.4375))}`} />
              <Stat label="Paid so far" value={money(result.totalPaid)} sub={`${money(result.interestPaid)} interest, ${money(result.principalPaid)} principal`} tone="good" />
              {R > 0 && <Stat label="Interest each day" value={money(((result.principalLeft + (compound ? result.interestDue : 0)) * R) / 36500)} sub="At today's balance" />}
              {atDue && <Stat label="Due by the end date" value={money(atDue.totalDue)} sub="If nothing more is paid" />}
            </div>
            {result.overpaid > 0.5 && <p className="text-xs text-amber-600">You have paid {money(result.overpaid)} more than is owed. The extra is not counted against the loan.</p>}
            {onUseOutstanding && Math.abs(result.totalDue - P) >= 1 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200/70 dark:border-amber-700/40 px-3 py-2 text-xs text-ink-2">
                <span>
                  The outstanding above is {money(P)}, but the payments and interest add up to <strong>{money(result.totalDue)}</strong>.
                </span>
                <button
                  type="button"
                  onClick={() => onUseOutstanding(Math.round(result.totalDue))}
                  className="ml-auto rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-2.5 py-1 font-medium"
                >
                  Use this amount
                </button>
              </div>
            )}
          </>
        )}
        {dueInDays !== null && (
          <p className={`text-xs ${dueInDays < 0 ? 'text-red-500' : dueInDays <= 15 ? 'text-amber-600' : 'text-muted'}`}>
            {dueInDays < 0 ? `The agreed date passed ${Math.abs(dueInDays)} days ago.` : dueInDays === 0 ? 'The agreed repayment date is today.' : `${dueInDays} days until the agreed repayment date.`}
          </p>
        )}
      </Section>

      <Section title="Rate, plan and fairness">
        {yearlyFromQuote > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink-2">
            <span>
              {m}% a month is <strong>{yearlyFromQuote.toFixed(2)}% a year</strong> ({compound ? 'compounded monthly' : 'simple'}).
            </span>
            {onUseRate && Math.abs(yearlyFromQuote - R) > 0.005 && (
              <button
                type="button"
                onClick={() => onUseRate(Number(yearlyFromQuote.toFixed(2)))}
                className="ml-auto rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-2.5 py-1 font-medium"
              >
                Use as interest rate
              </button>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {P > 0 && (
            <Stat
              label={vsBank >= 0 ? 'Saved a year vs a bank loan' : 'Costs more a year than a bank loan'}
              value={money(Math.abs(vsBank))}
              sub={`Bank loan at ${bench}%, yours at ${R.toFixed(2)}%`}
              tone={vsBank >= 0 ? 'good' : 'bad'}
            />
          )}
          {giveUp > 0 && <Stat label="What they give up each year" value={money(giveUp)} sub={`A deposit at ${deposit}% would have earned this`} />}
          {monthly > 0 && <Stat label={`Pay every month for ${duration(months)}`} value={money(monthly)} sub={planInterest > 0 ? `${money(planInterest)} interest in total` : 'No interest'} tone="brand" />}
        </div>
        {R <= 0 && P > 0 && <p className="text-xs text-muted">An interest-free loan still has a cost for the lender, the interest they could have earned. Repaying on time and in full is the best way to say thanks.</p>}
        {R > bench && <p className="text-xs text-amber-600">This rate is higher than a typical bank personal loan. A bank loan could clear this debt for less.</p>}
        {bigLoan && (
          <p className="text-xs text-muted">
            Under Sections 269SS and 269T of the Income Tax Act, taking or repaying a loan of 20,000 rupees or more in cash can attract a penalty. Use a bank transfer or UPI and keep a record.
          </p>
        )}
      </Section>
    </>
  );
}
