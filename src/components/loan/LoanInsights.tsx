import { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { formatCurrency } from '../../utils/currency';
import { inputClasses } from '../ui';
import { Field, NumInput, Stat, Section, duration, monthYear, type PanelCtx } from './loanUi';
import { GoldFields, GoldInsights } from './GoldLoanPanel';
import { BusinessFields, BusinessInsights } from './BusinessLoanPanel';
import { FriendsFields, FriendsInsights } from './FriendsFamilyPanel';
import { CardFields, CardInsights } from './CreditCardPanel';
import { LocFields, LocInsights } from './LineOfCreditPanel';
import { OtherFields, OtherInsights } from './OtherLiabilityPanel';
import {
  TAX,
  buildSchedule,
  effectiveApr,
  emiFor,
  flatToReducingRate,
  monthsBetween,
  moratoriumLoan,
  prepaymentImpact,
  principalForEmi,
  rateScenarios,
  sumFirst,
  type LoanDetails,
  type LoanKind,
} from '../../utils/loanMath';
import { toIsoDate } from '../../utils/date';

interface Props {
  kind: LoanKind;
  /** Current outstanding principal. */
  outstanding: number;
  /** Annual interest rate (%). */
  rate: number;
  /** Current monthly EMI (0 / undefined when not entered). */
  emi?: number;
  startDate?: string;
  dueDate?: string;
  currency: string;
  details: LoanDetails;
  onChange: (d: LoanDetails) => void;
  /** Lets the user push a suggested EMI back into the form. */
  onUseEmi?: (emi: number) => void;
  /** Lets the Friends / Family ledger push what is really owed back into the form. */
  onUseOutstanding?: (amount: number) => void;
  /** Lets the Friends / Family rate converter push a yearly rate back into the form. */
  onUseRate?: (rate: number) => void;
}

const KIND_LABEL: Record<LoanKind, string> = {
  home_loan: 'Home loan',
  car_loan: 'Vehicle loan',
  personal_loan: 'Personal loan',
  education_loan: 'Education loan',
  gold_loan: 'Gold loan',
  business_loan: 'Business loan',
  friends_family: 'Friends / family loan',
  credit_card: 'Credit card',
  line_of_credit: 'Line of credit',
  other_liability: 'Liability',
};

/** Kinds whose inputs are specific to them (no tax slab / income / fee boxes unless listed below). */
const NEW_KINDS: LoanKind[] = ['gold_loan', 'business_loan', 'friends_family', 'credit_card', 'line_of_credit', 'other_liability'];

export default function LoanInsights({ kind, outstanding, rate, emi, startDate, dueDate, currency, details, onChange, onUseEmi, onUseOutstanding, onUseRate }: Props) {
  const set = (patch: Partial<LoanDetails>) => onChange({ ...details, ...patch });
  const money = (v: number) => formatCurrency(Math.round(v), currency);
  const [showAll, setShowAll] = useState(false);

  const P = outstanding > 0 ? outstanding : 0;
  const R = rate > 0 ? rate : 0;
  const enteredEmi = emi && emi > 0 ? emi : 0;

  // Remaining months: from the EMI if given, otherwise from the due date.
  const monthsFromDueDate = dueDate ? Math.max(0, monthsBetween(toIsoDate(), new Date(dueDate))) : 0;
  const suggestedEmi = !enteredEmi && P > 0 && monthsFromDueDate > 0 ? emiFor(P, R, monthsFromDueDate) : 0;
  const usedEmi = enteredEmi || suggestedEmi;

  // The EMI-based payoff and prepayment sections do not describe a credit card, a gold loan repaid as interest / bullet, or an informal loan with no EMI.
  const generic =
    kind !== 'credit_card' &&
    kind !== 'line_of_credit' &&
    !(kind === 'gold_loan' && (details.goldRepayMode ?? 'emi') !== 'emi') &&
    // Informal loans have no fixed EMI unless one was agreed: the payments ledger below is the better guide.
    !(kind === 'friends_family' && enteredEmi <= 0);

  const prepay = useMemo(
    () =>
      generic && usedEmi > 0 && P > 0
        ? prepaymentImpact({
            principal: P,
            annualRate: R,
            emi: usedEmi,
            extraMonthly: details.extraMonthly,
            lumpSum: details.lumpSum,
            lumpSumAfterMonths: details.lumpSumAfterMonths,
          })
        : null,
    [generic, P, R, usedEmi, details.extraMonthly, details.lumpSum, details.lumpSumAfterMonths]
  );

  const base = prepay?.base;
  const withPrepay = prepay?.withPrepay;
  const hasPrepay = (details.extraMonthly ?? 0) > 0 || (details.lumpSum ?? 0) > 0;
  const fcPct = details.foreclosurePct ?? 0;
  const fcCharge = ((details.lumpSum ?? 0) * fcPct) / 100;

  const yearly = useMemo(() => {
    const rows = (withPrepay ?? base)?.rows ?? [];
    const out: { year: number; interest: number; principal: number; closing: number }[] = [];
    for (let i = 0; i < rows.length; i += 12) {
      const slice = rows.slice(i, i + 12);
      out.push({
        year: i / 12 + 1,
        interest: slice.reduce((s, r) => s + r.interest, 0),
        principal: slice.reduce((s, r) => s + r.principal + r.extra, 0),
        closing: slice[slice.length - 1].closing,
      });
    }
    return out;
  }, [base, withPrepay]);

  const chartData = useMemo(() => {
    const d = [{ year: 0, balance: Math.round(P), plain: Math.round(P) }];
    const a = withPrepay?.rows ?? [];
    const b = base?.rows ?? [];
    const years = Math.ceil(Math.max(a.length, b.length) / 12);
    for (let y = 1; y <= years; y++) {
      d.push({
        year: y,
        balance: Math.round(a[Math.min(y * 12, a.length) - 1]?.closing ?? 0),
        plain: Math.round(b[Math.min(y * 12, b.length) - 1]?.closing ?? 0),
      });
    }
    return d;
  }, [P, base, withPrepay]);

  const original = details.originalAmount && details.originalAmount > 0 ? details.originalAmount : 0;
  const repaidPct = original > 0 ? Math.min(100, Math.max(0, ((original - P) / original) * 100)) : null;
  const elapsed = monthsBetween(startDate);
  const income = details.monthlyIncome ?? 0;
  const foir = income > 0 && usedEmi > 0 ? (usedEmi / income) * 100 : null;
  const slab = (details.taxSlab ?? 0) / 100;
  const cess = 1.04;

  // ---- Type specific calculations ----
  const price = details.propertyValue ?? details.vehiclePrice ?? 0;
  const basis = details.originalAmount ?? P;
  const ltv = price > 0 ? (basis / price) * 100 : null;
  const downPayment = details.downPayment ?? (price > 0 && original > 0 ? Math.max(0, price - original) : 0);

  const remainingMonthsBase = base ? base.months : 0;

  const home = useMemo(() => {
    if (kind !== 'home_loan' || !base) return null;
    const first = sumFirst(base.rows, 12);
    const int24 = Math.min(first.interest, TAX.homeInterest24b);
    const pr80 = Math.min(first.principal, TAX.principal80C);
    return {
      firstYearInterest: first.interest,
      firstYearPrincipal: first.principal,
      int24,
      pr80,
      taxSaved: (int24 + pr80) * slab * cess,
      scenarios: rateScenarios(P, R, remainingMonthsBase || 1),
    };
  }, [kind, base, P, R, remainingMonthsBase, slab]);

  const stampDuty = ((details.stampDutyPct ?? 0) / 100) * (details.propertyValue ?? 0);

  const vehicle = useMemo(() => {
    if (kind !== 'car_loan' || !base) return null;
    const months = base.months;
    const ins = ((details.insuranceYearly ?? 0) * months) / 12;
    const run = (details.runningCostMonthly ?? 0) * months;
    const resale = ((details.resalePct ?? 0) / 100) * (details.vehiclePrice ?? 0);
    const outflow = downPayment + base.totalPaid + (details.processingFee ?? 0) + ins + run;
    return { ins, run, resale, outflow, netOfResale: outflow - resale, perMonth: months > 0 ? (outflow - resale) / months : 0 };
  }, [kind, base, details.insuranceYearly, details.runningCostMonthly, details.resalePct, details.vehiclePrice, details.processingFee, downPayment]);

  const personal = useMemo(() => {
    if (kind !== 'personal_loan') return null;
    const principal = original || P;
    const tenure = details.tenureMonths ?? (base?.months ?? 0);
    const fee = details.processingFee ?? 0;
    return {
      apr: effectiveApr(principal, R, tenure, fee),
      reducingFromFlat: details.flatRate ? flatToReducingRate(details.flatRate, tenure) : 0,
      tenure,
      fee,
    };
  }, [kind, original, P, R, details.tenureMonths, details.processingFee, details.flatRate, base]);

  const edu = useMemo(() => {
    if (kind !== 'education_loan') return null;
    const principal = details.disbursed ?? original ?? P;
    const mmonths = (details.courseMonths ?? 0) + (details.moratoriumExtraMonths ?? 6);
    const repay = details.tenureMonths ?? 84;
    if (principal <= 0 || mmonths <= 0) return null;
    const paying = moratoriumLoan({ principal, annualRate: R, moratoriumMonths: mmonths, repayMonths: repay, payInterest: true });
    const cap = moratoriumLoan({ principal, annualRate: R, moratoriumMonths: mmonths, repayMonths: repay, payInterest: false });
    const chosen = details.payInterestInMoratorium ? paying : cap;
    const sch = buildSchedule({ principal: chosen.balanceAtRepayment, annualRate: R, emi: chosen.emiAfter });
    const first8 = sumFirst(sch.rows, TAX.eduInterest80EYears * 12);
    return {
      mmonths,
      repay,
      paying,
      cap,
      chosen,
      principal,
      saveByPaying: cap.totalInterest - paying.totalInterest,
      eightYearInterest: first8.interest,
      taxSaved: first8.interest * slab * cess,
    };
  }, [kind, details.disbursed, details.courseMonths, details.moratoriumExtraMonths, details.tenureMonths, details.payInterestInMoratorium, original, P, R, slab]);

  const eligibleLoan = income > 0 && R >= 0 ? principalForEmi(income * 0.5, R, details.tenureMonths ?? (base?.months || 240)) : 0;

  const panelCtx: PanelCtx = {
    P,
    R,
    currency,
    details,
    set,
    money,
    startDate,
    dueDate,
    enteredEmi,
    usedEmi,
    monthsToDue: monthsFromDueDate,
    baseMonths: base?.months ?? 0,
    baseInterest: base?.totalInterest ?? 0,
    slab,
    onUseOutstanding,
    onUseRate,
  };
  const isNew = NEW_KINDS.includes(kind);
  const showPlainBoxes = kind !== 'credit_card' && kind !== 'friends_family' && kind !== 'line_of_credit' && kind !== 'other_liability';

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-brand-200/60 bg-brand-50/40 dark:bg-brand-900/20 dark:border-brand-700/40 px-4 py-3">
        <p className="text-sm font-semibold text-ink">{KIND_LABEL[kind]} calculator</p>
        <p className="text-xs text-muted mt-0.5">
          Optional details below unlock extra calculations. They are saved with this loan and never change your outstanding amount.
        </p>
      </div>

      {/* ---------- Extra inputs ---------- */}
      <Section title="More loan details" defaultOpen={false}>
        <div className="grid grid-cols-2 gap-3">
          {kind !== 'credit_card' && kind !== 'line_of_credit' && (
            <Field
              label={kind === 'education_loan' ? 'Sanctioned amount' : kind === 'friends_family' ? 'Amount originally borrowed' : kind === 'other_liability' ? 'Original amount owed' : 'Original loan amount'}
              hint={kind === 'friends_family' ? 'Interest is worked out from this on the start date' : undefined}
            >
              <NumInput value={details.originalAmount} onChange={(v) => set({ originalAmount: v })} />
            </Field>
          )}
          {kind !== 'credit_card' && kind !== 'line_of_credit' && (
            <Field
              label={
                kind === 'education_loan'
                  ? 'Repayment tenure (months)'
                  : kind === 'friends_family'
                    ? 'Agreed repayment period (months)'
                    : kind === 'other_liability'
                      ? 'Repayment period (months)'
                    : kind === 'gold_loan'
                      ? 'Loan tenure (months)'
                      : 'Original tenure (months)'
              }
            >
              <NumInput
                value={details.tenureMonths}
                onChange={(v) => set({ tenureMonths: v })}
                placeholder={kind === 'education_loan' ? '84' : kind === 'gold_loan' ? '12' : kind === 'business_loan' ? '60' : kind === 'friends_family' ? '12' : '240'}
              />
            </Field>
          )}
          {showPlainBoxes && (
            <>
              <Field label="Processing fee">
                <NumInput value={details.processingFee} onChange={(v) => set({ processingFee: v })} />
              </Field>
              <Field label="Foreclosure / prepayment charge (%)">
                <NumInput value={details.foreclosurePct} onChange={(v) => set({ foreclosurePct: v })} />
              </Field>
            </>
          )}
          {(!isNew || kind === 'other_liability') && (
            <Field label="Monthly income" hint="Used for EMI-to-income and eligibility">
              <NumInput value={details.monthlyIncome} onChange={(v) => set({ monthlyIncome: v })} />
            </Field>
          )}
          {(!isNew || kind === 'business_loan') && (
            <Field
              label={kind === 'business_loan' ? 'Business tax rate (%)' : 'Tax slab (%)'}
              hint={kind === 'business_loan' ? 'Interest on a business loan is usually a deductible expense' : 'For tax-saving estimates (old regime)'}
            >
              <NumInput value={details.taxSlab} onChange={(v) => set({ taxSlab: v })} placeholder="30" />
            </Field>
          )}

          {kind === 'home_loan' && (
            <>
              <Field label="Property value">
                <NumInput value={details.propertyValue} onChange={(v) => set({ propertyValue: v })} />
              </Field>
              <Field label="Down payment">
                <NumInput value={details.downPayment} onChange={(v) => set({ downPayment: v })} />
              </Field>
              <Field label="Stamp duty + registration (%)">
                <NumInput value={details.stampDutyPct} onChange={(v) => set({ stampDutyPct: v })} placeholder="7" />
              </Field>
              <Field label="Rate type">
                <select
                  value={details.rateType ?? 'floating'}
                  onChange={(e) => set({ rateType: e.target.value as 'floating' | 'fixed' })}
                  className={inputClasses}
                >
                  <option value="floating">Floating</option>
                  <option value="fixed">Fixed</option>
                </select>
              </Field>
            </>
          )}

          {kind === 'car_loan' && (
            <>
              <Field label="Vehicle price (on-road)">
                <NumInput value={details.vehiclePrice} onChange={(v) => set({ vehiclePrice: v })} />
              </Field>
              <Field label="Down payment">
                <NumInput value={details.downPayment} onChange={(v) => set({ downPayment: v })} />
              </Field>
              <Field label="Insurance (per year)">
                <NumInput value={details.insuranceYearly} onChange={(v) => set({ insuranceYearly: v })} />
              </Field>
              <Field label="Fuel + upkeep (per month)">
                <NumInput value={details.runningCostMonthly} onChange={(v) => set({ runningCostMonthly: v })} />
              </Field>
              <Field label="Expected resale value (% of price)">
                <NumInput value={details.resalePct} onChange={(v) => set({ resalePct: v })} placeholder="40" />
              </Field>
            </>
          )}

          {kind === 'personal_loan' && (
            <Field label="Flat rate quoted (%)" hint="If the lender quoted a flat rate, we convert it">
              <NumInput value={details.flatRate} onChange={(v) => set({ flatRate: v })} />
            </Field>
          )}

          {kind === 'education_loan' && (
            <>
              <Field label="Amount disbursed so far">
                <NumInput value={details.disbursed} onChange={(v) => set({ disbursed: v })} />
              </Field>
              <Field label="Course duration (months)">
                <NumInput value={details.courseMonths} onChange={(v) => set({ courseMonths: v })} placeholder="24" />
              </Field>
              <Field label="Extra grace period (months)" hint="Usually 6 to 12 months after the course">
                <NumInput value={details.moratoriumExtraMonths} onChange={(v) => set({ moratoriumExtraMonths: v })} placeholder="6" />
              </Field>
              <Field label="Interest during study">
                <select
                  value={details.payInterestInMoratorium ? 'pay' : 'capitalise'}
                  onChange={(e) => set({ payInterestInMoratorium: e.target.value === 'pay' })}
                  className={inputClasses}
                >
                  <option value="capitalise">Add to loan (capitalise)</option>
                  <option value="pay">Pay monthly</option>
                </select>
              </Field>
            </>
          )}

          {kind === 'gold_loan' && <GoldFields ctx={panelCtx} />}
          {kind === 'business_loan' && <BusinessFields ctx={panelCtx} />}
          {kind === 'friends_family' && <FriendsFields ctx={panelCtx} />}
          {kind === 'credit_card' && <CardFields ctx={panelCtx} />}
          {kind === 'line_of_credit' && <LocFields ctx={panelCtx} />}
          {kind === 'other_liability' && <OtherFields ctx={panelCtx} />}
        </div>
      </Section>

      {P <= 0 ? (
        <p className="text-sm text-muted px-1">Enter the outstanding amount above to see the calculations.</p>
      ) : (
        <>
          {/* ---------- Core insights ---------- */}
          {generic && (
          <Section title="Payoff overview">
            {!usedEmi ? (
              <p className="text-sm text-muted">
                Enter the monthly EMI or a maturity date to see when this loan ends and how much interest is left.
              </p>
            ) : (
              <>
                {suggestedEmi > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200/70 dark:border-amber-700/40 px-3 py-2 text-xs text-ink-2">
                    <span>
                      No EMI entered. To finish by the maturity date you would pay about <strong>{money(suggestedEmi)}</strong> a month.
                    </span>
                    {onUseEmi && (
                      <button
                        type="button"
                        onClick={() => onUseEmi(Math.round(suggestedEmi))}
                        className="ml-auto rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-2.5 py-1 font-medium"
                      >
                        Use this EMI
                      </button>
                    )}
                  </div>
                )}
                {base && !base.clears && (
                  <p className="text-xs text-red-500">
                    This EMI is lower than the monthly interest of {money((P * R) / 1200)}, so the balance would never clear.
                  </p>
                )}
                {base && base.clears && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <Stat label="Time left" value={duration(base.months)} sub={`Ends ${monthYear(base.months)}`} tone="brand" />
                    <Stat label="Interest still to pay" value={money(base.totalInterest)} tone="bad" />
                    <Stat label="Total still payable" value={money(base.totalPaid)} />
                    <Stat label="Monthly interest now" value={money((P * R) / 1200)} sub={`${Math.round(((P * R) / 1200 / usedEmi) * 100)}% of your EMI`} />
                    {repaidPct !== null && <Stat label="Repaid so far" value={`${repaidPct.toFixed(1)}%`} sub={`${money(original - P)} of ${money(original)}`} tone="good" />}
                    {startDate && elapsed > 0 && <Stat label="Running for" value={duration(elapsed)} />}
                  </div>
                )}
                {repaidPct !== null && (
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div className="h-full bg-emerald-500" style={{ width: `${repaidPct}%` }} />
                  </div>
                )}
                {foir !== null && (
                  <p className={`text-xs ${foir > 50 ? 'text-red-500' : foir > 40 ? 'text-amber-600' : 'text-emerald-600'}`}>
                    EMI is {foir.toFixed(0)}% of your monthly income. Lenders prefer total EMIs under 40 to 50%.
                  </p>
                )}
                {eligibleLoan > 0 && (
                  <p className="text-xs text-muted">
                    At 50% of income as EMI, you could service a loan of about {money(eligibleLoan)} at this rate.
                  </p>
                )}
              </>
            )}
          </Section>
          )}

          {/* ---------- Prepayment ---------- */}
          {generic && usedEmi > 0 && (
            <Section title="Prepayment simulator">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="Extra every month">
                  <NumInput value={details.extraMonthly} onChange={(v) => set({ extraMonthly: v })} />
                </Field>
                <Field label="One-time lump sum">
                  <NumInput value={details.lumpSum} onChange={(v) => set({ lumpSum: v })} />
                </Field>
                <Field label="Lump sum after (months)">
                  <NumInput value={details.lumpSumAfterMonths} onChange={(v) => set({ lumpSumAfterMonths: v })} placeholder="1" />
                </Field>
              </div>
              {prepay && hasPrepay && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <Stat label="Interest saved" value={money(prepay.interestSaved)} tone="good" />
                  <Stat label="Time saved" value={duration(prepay.monthsSaved)} tone="good" />
                  <Stat label="New end date" value={monthYear(prepay.withPrepay.months)} sub={duration(prepay.withPrepay.months)} />
                  <Stat
                    label="Net saving"
                    value={money(prepay.interestSaved - fcCharge)}
                    sub={fcCharge > 0 ? `after ${money(fcCharge)} prepayment charge` : 'no prepayment charge'}
                    tone={prepay.interestSaved - fcCharge >= 0 ? 'good' : 'bad'}
                  />
                </div>
              )}
              {prepay && !hasPrepay && <p className="text-xs text-muted">Try an extra monthly amount or a one-time lump sum to see the effect.</p>}
              {fcPct > 0 && P > 0 && <p className="text-xs text-muted">Closing the loan today would cost {money((P * fcPct) / 100)} in foreclosure charges.</p>}
            </Section>
          )}

          {/* ---------- Home ---------- */}
          {kind === 'home_loan' && (
            <Section title="Home loan insights">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ltv !== null && <Stat label="Loan-to-value" value={`${ltv.toFixed(1)}%`} sub={ltv > 80 ? 'Above the usual 80% cap' : 'Within normal limits'} tone={ltv > 80 ? 'bad' : 'good'} />}
                {(details.propertyValue ?? 0) > 0 && (
                  <Stat label="Equity in property" value={money(Math.max(0, (details.propertyValue ?? 0) - P))} sub="Value minus outstanding" tone="good" />
                )}
                {stampDuty > 0 && <Stat label="Stamp duty + registration" value={money(stampDuty)} />}
                {(details.propertyValue ?? 0) > 0 && (
                  <Stat
                    label="Total cost of buying"
                    value={money((details.propertyValue ?? 0) + stampDuty + (details.processingFee ?? 0) + (base?.totalInterest ?? 0))}
                    sub="Price + duties + fee + remaining interest"
                  />
                )}
              </div>
              {home && (
                <>
                  <div className="rounded-xl border border-line bg-surface p-3 text-sm space-y-1">
                    <p className="font-medium text-ink">Tax benefit (next 12 months, old regime)</p>
                    <p className="text-xs text-muted">
                      Interest paid {money(home.firstYearInterest)} (Section 24b counts up to {money(TAX.homeInterest24b)}) and principal repaid {money(home.firstYearPrincipal)} (Section 80C counts up to {money(TAX.principal80C)}, shared with your other 80C items).
                    </p>
                    {slab > 0 ? (
                      <p className="text-emerald-600 dark:text-emerald-400 font-semibold">Estimated tax saved: {money(home.taxSaved)}</p>
                    ) : (
                      <p className="text-xs text-muted">Enter your tax slab above to see the tax saved.</p>
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-ink mb-1">
                      If the rate changes{details.rateType === 'fixed' ? ' (you chose fixed, shown for reference)' : ''}
                    </p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-muted text-left">
                            <th className="py-1 pr-2 font-medium">Rate</th>
                            <th className="py-1 pr-2 font-medium text-right">EMI (same tenure)</th>
                            <th className="py-1 pr-2 font-medium text-right">Tenure (same EMI)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {home.scenarios.map((s) => (
                            <tr key={s.deltaPct} className="border-t border-line-soft">
                              <td className="py-1 pr-2">
                                {s.rate.toFixed(2)}% <span className="text-muted">({s.deltaPct > 0 ? '+' : ''}{s.deltaPct})</span>
                              </td>
                              <td className="py-1 pr-2 text-right">{money(s.newEmiSameTenure)}</td>
                              <td className="py-1 pr-2 text-right">{duration(s.tenureSameEmi)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </Section>
          )}

          {/* ---------- Vehicle ---------- */}
          {kind === 'car_loan' && (
            <Section title="Vehicle loan insights">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ltv !== null && <Stat label="Loan-to-value" value={`${ltv.toFixed(1)}%`} sub={`Down payment ${money(downPayment)}`} />}
                {fcPct > 0 && <Stat label="Close today" value={money(P + (P * fcPct) / 100)} sub={`incl. ${money((P * fcPct) / 100)} charge`} />}
                {vehicle && (
                  <>
                    <Stat label="Total cost to own" value={money(vehicle.outflow)} sub="Down payment + EMIs + fee + insurance + running" />
                    {vehicle.resale > 0 && <Stat label="Net of resale" value={money(vehicle.netOfResale)} sub={`Resale about ${money(vehicle.resale)}`} tone="brand" />}
                    <Stat label="Real cost per month" value={money(vehicle.perMonth)} sub="Over the remaining loan" />
                  </>
                )}
              </div>
              {vehicle && (vehicle.ins > 0 || vehicle.run > 0) && (
                <p className="text-xs text-muted">
                  Insurance {money(vehicle.ins)} and fuel + upkeep {money(vehicle.run)} are counted for the remaining {base ? duration(base.months) : ''} of the loan.
                </p>
              )}
              <p className="text-xs text-muted">Vehicle prices fall quickly. If the outstanding balance is higher than the resale value, closing early can mean paying the gap yourself.</p>
            </Section>
          )}

          {/* ---------- Personal ---------- */}
          {kind === 'personal_loan' && personal && (
            <Section title="Personal loan insights">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {personal.tenure > 0 && (
                  <Stat label="Real cost (APR with fees)" value={`${personal.apr.toFixed(2)}%`} sub={personal.fee > 0 ? `vs ${R.toFixed(2)}% quoted` : 'No processing fee entered'} tone={personal.apr > R + 0.2 ? 'bad' : undefined} />
                )}
                {personal.reducingFromFlat > 0 && (
                  <Stat label="Flat rate in reducing terms" value={`${personal.reducingFromFlat.toFixed(2)}%`} sub={`${details.flatRate}% flat is this much per year`} tone="bad" />
                )}
                {base && (
                  <Stat label="Interest as % of balance" value={`${((base.totalInterest / P) * 100).toFixed(1)}%`} sub="Still to pay over the loan" />
                )}
              </div>
              <p className="text-xs text-muted">
                Credit card debt and personal loans are the most expensive borrowing. If a cheaper loan is available, moving the balance can save interest even after fees.
              </p>
            </Section>
          )}

          {/* ---------- Education ---------- */}
          {kind === 'education_loan' && (
            <Section title="Education loan insights">
              {edu ? (
                <>
                  <p className="text-xs text-muted">
                    Interest runs for {edu.mmonths} months (course plus grace) on {money(edu.principal)} before EMIs begin. Repayment is assumed over {duration(edu.repay)}.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="rounded-xl border border-line bg-surface p-3 text-sm space-y-0.5">
                      <p className="font-medium text-ink">Add interest to the loan</p>
                      <p className="text-xs text-muted">Balance at repayment {money(edu.cap.balanceAtRepayment)}</p>
                      <p>EMI <strong>{money(edu.cap.emiAfter)}</strong></p>
                      <p className="text-xs text-muted">Total interest {money(edu.cap.totalInterest)}</p>
                    </div>
                    <div className="rounded-xl border border-line bg-surface p-3 text-sm space-y-0.5">
                      <p className="font-medium text-ink">Pay interest during study</p>
                      <p className="text-xs text-muted">{money(edu.paying.monthlyInterestDuring)} a month while studying</p>
                      <p>EMI <strong>{money(edu.paying.emiAfter)}</strong></p>
                      <p className="text-xs text-muted">Total interest {money(edu.paying.totalInterest)}</p>
                    </div>
                  </div>
                  <p className="text-sm text-emerald-600 dark:text-emerald-400 font-medium">
                    Paying interest during study saves {money(edu.saveByPaying)} over the life of the loan.
                  </p>
                  <div className="rounded-xl border border-line bg-surface p-3 text-sm space-y-1">
                    <p className="font-medium text-ink">Section 80E tax benefit</p>
                    <p className="text-xs text-muted">
                      The whole interest (no upper limit) is deductible for the first {TAX.eduInterest80EYears} years of repayment: {money(edu.eightYearInterest)} on your chosen plan. Principal is not deductible.
                    </p>
                    {slab > 0 ? (
                      <p className="text-emerald-600 dark:text-emerald-400 font-semibold">Estimated tax saved: {money(edu.taxSaved)}</p>
                    ) : (
                      <p className="text-xs text-muted">Enter your tax slab above to see the tax saved.</p>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted">Enter the course duration (and the amount disbursed if different from the outstanding) to see the moratorium plan.</p>
              )}
            </Section>
          )}

          {/* ---------- Gold, Business, Friends / Family and Credit Card ---------- */}
          {kind === 'gold_loan' && <GoldInsights ctx={panelCtx} />}
          {kind === 'business_loan' && <BusinessInsights ctx={panelCtx} />}
          {kind === 'friends_family' && <FriendsInsights ctx={panelCtx} />}
          {kind === 'credit_card' && <CardInsights ctx={panelCtx} />}
          {kind === 'line_of_credit' && <LocInsights ctx={panelCtx} />}
          {kind === 'other_liability' && <OtherInsights ctx={panelCtx} />}

          {/* ---------- Schedule ---------- */}
          {generic && yearly.length > 0 && (
            <Section title="Repayment schedule" defaultOpen={false}>
              <div className="h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} width={64} tickFormatter={(v) => (v >= 1e7 ? `${(v / 1e7).toFixed(1)}Cr` : v >= 1e5 ? `${(v / 1e5).toFixed(1)}L` : `${Math.round(v / 1000)}k`)} />
                    <Tooltip formatter={(v) => money(Number(v))} labelFormatter={(l) => `Year ${l}`} />
                    <Line type="monotone" dataKey="plain" name="Current plan" stroke="#94a3b8" strokeWidth={2} dot={false} isAnimationActive={false} />
                    {hasPrepay && <Line type="monotone" dataKey="balance" name="With prepayment" stroke="#16a35d" strokeWidth={2} dot={false} isAnimationActive={false} />}
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-muted text-left">
                      <th className="py-1 pr-2 font-medium">Year</th>
                      <th className="py-1 pr-2 font-medium text-right">Principal</th>
                      <th className="py-1 pr-2 font-medium text-right">Interest</th>
                      <th className="py-1 pr-2 font-medium text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(showAll ? yearly : yearly.slice(0, 5)).map((y) => (
                      <tr key={y.year} className="border-t border-line-soft">
                        <td className="py-1 pr-2">{y.year}</td>
                        <td className="py-1 pr-2 text-right">{money(y.principal)}</td>
                        <td className="py-1 pr-2 text-right">{money(y.interest)}</td>
                        <td className="py-1 pr-2 text-right">{money(y.closing)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {yearly.length > 5 && (
                <button type="button" onClick={() => setShowAll((s) => !s)} className="text-xs text-brand-600 hover:underline">
                  {showAll ? 'Show fewer years' : `Show all ${yearly.length} years`}
                </button>
              )}
            </Section>
          )}
        </>
      )}
      <p className="text-[11px] text-muted px-1">Estimates for planning only. Your lender's statement is the final word, and tax rules change.</p>
    </div>
  );
}
