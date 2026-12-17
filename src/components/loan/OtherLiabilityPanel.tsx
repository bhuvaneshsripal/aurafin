import CustomSelect from '../CustomSelect';
import { inputClasses } from '../ui';
import { buildSchedule, daysBetween, emiFor, overdueCost, payOrInvest, todayIso } from '../../utils/loanMath';
import { Field, NumInput, Section, Stat, duration, type PanelCtx } from './loanUi';

export function OtherFields({ ctx }: { ctx: PanelCtx }) {
  const { details, set } = ctx;
  return (
    <>
      <p className="col-span-2 text-xs font-semibold text-ink mt-1">Paying it off</p>
      <Field label="What you can pay every month">
        <NumInput value={details.planPayment} onChange={(v) => set({ planPayment: v })} />
      </Field>
      <Field label="Interest type" hint="Simple: on the amount owed only. Compound: interest on interest">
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

      <p className="col-span-2 text-xs font-semibold text-ink mt-1">If you pay late</p>
      <Field label="Late fee (% a month)" hint="Charged on the amount owed for every month it is overdue">
        <NumInput value={details.lateFeePct} onChange={(v) => set({ lateFeePct: v })} />
      </Field>
      <Field label="One-time penalty" hint="A fixed charge once you miss the due date">
        <NumInput value={details.lateFixedFee} onChange={(v) => set({ lateFixedFee: v })} />
      </Field>

      <p className="col-span-2 text-xs font-semibold text-ink mt-1">Settle it early</p>
      <Field label="Settlement offer" hint="A one-time amount the creditor would accept to close it">
        <NumInput value={details.settlementOffer} onChange={(v) => set({ settlementOffer: v })} />
      </Field>
      <Field label="Cash you have available">
        <NumInput value={details.idleCash} onChange={(v) => set({ idleCash: v })} />
      </Field>
      <Field label="What spare money could earn (% a year)" hint="To compare paying now with investing it instead">
        <NumInput value={details.expectedRoiPct} onChange={(v) => set({ expectedRoiPct: v })} placeholder="7" />
      </Field>
    </>
  );
}

export function OtherInsights({ ctx }: { ctx: PanelCtx }) {
  const { P, R, details, money, dueDate, usedEmi, enteredEmi, baseMonths } = ctx;
  const compound = details.interestBasis === 'compound';
  const lateFeePct = details.lateFeePct ?? 0;
  const lateFixed = details.lateFixedFee ?? 0;
  const plan = details.planPayment && details.planPayment > 0 ? details.planPayment : enteredEmi;
  const income = details.monthlyIncome ?? 0;
  const cash = details.idleCash ?? 0;
  const today = todayIso();
  const dueDays = dueDate ? daysBetween(today, dueDate) : null;
  const overdue = dueDays !== null && dueDays < 0;
  const hasLatePenalty = R > 0 || lateFeePct > 0 || lateFixed > 0;

  const late = (months: number) =>
    overdueCost({ outstanding: P, annualRate: R, lateFeePct, lateFixedFee: lateFixed, months, compound });
  const overdueNow = overdue ? late(Math.abs(dueDays as number) / 30) : null;
  const toSettleToday = P + (overdueNow?.extra ?? 0);

  // ----- Affordability
  const burden = income > 0 ? (plan > 0 ? plan : usedEmi) : 0;
  const burdenPct = income > 0 && burden > 0 ? (burden / income) * 100 : null;
  const cashCover = cash > 0 ? (cash / toSettleToday) * 100 : null;
  const cashLeft = cash - toSettleToday;

  // ----- Pay-off options
  const targetMonths = details.tenureMonths && details.tenureMonths > 0 ? Math.round(details.tenureMonths) : 0;
  const fixed = plan > 0 ? buildSchedule({ principal: P, annualRate: R, emi: plan }) : null;
  const targetPay = targetMonths > 0 ? emiFor(P, R, targetMonths) : 0;
  const targetInterest = Math.max(0, targetPay * targetMonths - P);

  // ----- Settlement
  const offer = details.settlementOffer ?? 0;
  const offerSaving = offer > 0 ? toSettleToday - offer : 0;
  const offerPct = offer > 0 && toSettleToday > 0 ? (offerSaving / toSettleToday) * 100 : 0;
  // What the current plan would cost over its life, for comparison.
  const planInterest = fixed && fixed.clears ? fixed.totalInterest : targetMonths > 0 ? targetInterest : 0;

  // ----- Pay now or invest
  const roi = details.expectedRoiPct ?? 0;
  const horizon = fixed && fixed.clears ? fixed.months : targetMonths > 0 ? targetMonths : baseMonths > 0 ? baseMonths : 12;
  const pi = R > 0 && roi > 0 ? payOrInvest({ amount: P, debtRate: R, returnRate: roi, months: horizon }) : null;

  interface Row {
    key: string;
    label: string;
    monthly: string;
    time: string;
    cost: number | null;
    note?: string;
  }
  const rows: Row[] = [];
  rows.push({ key: 'now', label: 'Pay it all today', monthly: money(toSettleToday), time: 'Now', cost: overdueNow?.extra ?? 0, note: overdueNow ? 'Includes what is already overdue' : undefined });
  if (fixed) {
    rows.push({
      key: 'fixed',
      label: 'Your monthly amount',
      monthly: money(plan),
      time: fixed.clears ? duration(fixed.months) : 'Never',
      cost: fixed.clears ? fixed.totalInterest : null,
      note: fixed.clears ? undefined : `${money(plan)} is below the ${money((P * R) / 1200)} interest added every month`,
    });
  }
  if (targetMonths > 0) {
    rows.push({ key: 'target', label: `Clear in ${duration(targetMonths)}`, monthly: money(targetPay), time: duration(targetMonths), cost: targetInterest });
  }
  if (offer > 0) {
    rows.push({ key: 'settle', label: 'Take the settlement offer', monthly: money(offer), time: 'Now', cost: offer - P, note: offerSaving > 0 ? `Saves ${money(offerSaving)}` : undefined });
  }
  const finite = rows.filter((r) => r.cost !== null);
  const cheapest = finite.length > 1 ? finite.reduce((a, b) => ((a.cost as number) <= (b.cost as number) ? a : b)).key : null;

  return (
    <>
      <Section title="Where this stands">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {dueDays !== null && (
            <Stat
              label="Due date"
              value={overdue ? `${Math.abs(dueDays)} days overdue` : dueDays === 0 ? 'Today' : `In ${dueDays} days`}
              sub={overdue ? 'Pay soon to stop extra charges' : undefined}
              tone={overdue || dueDays <= 7 ? 'bad' : undefined}
            />
          )}
          {overdueNow && overdueNow.extra > 0 && <Stat label="Extra charges so far" value={money(overdueNow.extra)} sub="Interest, late fee and penalty" tone="bad" />}
          <Stat label="To clear it today" value={money(toSettleToday)} sub={overdueNow ? 'Amount owed plus overdue charges' : 'Amount owed'} />
          {R > 0 && <Stat label="Interest every month" value={money((P * R) / 1200)} sub={`${R}% a year`} />}
          {burdenPct !== null && (
            <Stat
              label="Share of monthly income"
              value={`${burdenPct.toFixed(0)}%`}
              sub={`${money(burden)} a month`}
              tone={burdenPct > 30 ? 'bad' : burdenPct <= 15 ? 'good' : undefined}
            />
          )}
          {cashCover !== null && (
            <Stat
              label="Cash against it"
              value={`${Math.min(999, cashCover).toFixed(0)}%`}
              sub={cashLeft >= 0 ? `${money(cashLeft)} would be left after paying` : `${money(-cashLeft)} short`}
              tone={cashLeft >= 0 ? 'good' : undefined}
            />
          )}
        </div>
        {dueDays === null && <p className="text-xs text-muted">Enter a due date above to see how many days are left and what being late would cost.</p>}
      </Section>

      {hasLatePenalty && (
        <Section title="What delay costs" defaultOpen={dueDays !== null && dueDays <= 30}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-muted text-left">
                  <th className="py-1 pr-2 font-medium">If paid</th>
                  <th className="py-1 pr-2 font-medium text-right">Extra cost</th>
                  <th className="py-1 pr-2 font-medium text-right">Total payable</th>
                </tr>
              </thead>
              <tbody>
                {[1, 3, 6, 12].map((m) => {
                  const c = late(m);
                  return (
                    <tr key={m} className="border-t border-line-soft">
                      <td className="py-1 pr-2">{m} {m === 1 ? 'month' : 'months'} late</td>
                      <td className="py-1 pr-2 text-right text-red-500">{money(c.extra)}</td>
                      <td className="py-1 pr-2 text-right">{money(c.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {lateFeePct > 0 && <p className="text-xs text-muted">Late fee of {lateFeePct}% a month is {money((P * lateFeePct) / 100)} for every month overdue.</p>}
        </Section>
      )}

      {rows.length > 1 && (
        <Section title="Ways to clear it">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-muted text-left">
                  <th className="py-1 pr-2 font-medium">Option</th>
                  <th className="py-1 pr-2 font-medium text-right">Monthly</th>
                  <th className="py-1 pr-2 font-medium text-right">Time</th>
                  <th className="py-1 pr-2 font-medium text-right">Extra cost</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-t border-line-soft align-top">
                    <td className="py-1.5 pr-2">
                      {r.label}
                      {cheapest === r.key && <span className="ml-1.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 text-[10px] font-medium">Cheapest</span>}
                      {r.note && <span className="block text-[11px] text-muted">{r.note}</span>}
                    </td>
                    <td className="py-1.5 pr-2 text-right">{r.monthly}</td>
                    <td className="py-1.5 pr-2 text-right">{r.time}</td>
                    <td className="py-1.5 pr-2 text-right">{r.cost === null ? 'Not clearing' : money(r.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted">Extra cost is the interest and charges on top of the amount owed.</p>
        </Section>
      )}
      {rows.length <= 1 && (
        <Section title="Ways to clear it" defaultOpen={false}>
          <p className="text-sm text-muted">Enter what you can pay every month, or a repayment period, to compare ways of clearing this.</p>
        </Section>
      )}

      {offer > 0 && (
        <Section title="Settlement offer">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <Stat label="You would pay" value={money(offer)} />
            <Stat label={offerSaving >= 0 ? 'You save' : 'You overpay'} value={money(Math.abs(offerSaving))} sub={`${Math.abs(offerPct).toFixed(1)}% of what is owed`} tone={offerSaving >= 0 ? 'good' : 'bad'} />
            {planInterest > 0 && <Stat label="Interest the plan would cost" value={money(planInterest)} sub="Avoided if you settle now" />}
            {cash > 0 && <Stat label="Can you afford it" value={cash >= offer ? 'Yes' : 'Not yet'} sub={cash >= offer ? `${money(cash - offer)} left over` : `${money(offer - cash)} more needed`} tone={cash >= offer ? 'good' : undefined} />}
          </div>
          {offerSaving < 0 && <p className="text-xs text-amber-600">The offer is more than what you owe today, so settling would cost more than paying it normally.</p>}
          {offerSaving > 0 && <p className="text-xs text-muted">Ask for the settlement in writing and check that the account is shown as closed, not just settled, if a credit record matters to you.</p>}
        </Section>
      )}

      {pi && (
        <Section title="Pay it off, or invest the money?" defaultOpen={false}>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <Stat label="This debt costs" value={`${R}%`} sub="A year" />
            <Stat label="Spare money could earn" value={`${roi}%`} sub="A year, before tax" />
            <Stat
              label={pi.spreadPct > 0 ? 'Investing could add' : 'Paying off saves'}
              value={money(Math.abs(pi.yearlyGap))}
              sub="In a year on this amount"
              tone={pi.spreadPct > 0 ? undefined : 'good'}
            />
          </div>
          <p className="text-xs text-muted">
            {pi.spreadPct > 0
              ? `Over ${duration(horizon)}, keeping the money invested could end ${money(pi.netAfterHorizon)} ahead, but only if the return is steady. Paying the debt is a sure saving of ${R}%.`
              : `The debt costs more than the money would earn, so clearing it first is the better use of spare cash.`}
          </p>
        </Section>
      )}
    </>
  );
}
