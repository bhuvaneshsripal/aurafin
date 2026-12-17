import { cardEmiConversion, cardPayoff, daysBetween, emiFor, todayIso } from '../../utils/loanMath';
import { Field, NumInput, Section, Stat, duration, type PanelCtx } from './loanUi';

/** Minimum-due % shown and used: the person's own, else worked out from the minimum due they typed, else 5%. */
function minPctFor(ctx: PanelCtx): number {
  if (ctx.details.minDuePct !== undefined) return ctx.details.minDuePct;
  if (ctx.enteredEmi > 0 && ctx.P > 0) return Math.min(100, Number(((ctx.enteredEmi / ctx.P) * 100).toFixed(1)));
  return 5;
}

export function CardFields({ ctx }: { ctx: PanelCtx }) {
  const { details, set } = ctx;
  return (
    <>
      <p className="col-span-2 text-xs font-semibold text-ink mt-1">Your card</p>
      <Field label="Credit limit">
        <NumInput value={details.creditLimit} onChange={(v) => set({ creditLimit: v })} />
      </Field>
      <Field label="GST on interest (%)">
        <NumInput value={details.gstOnInterestPct} onChange={(v) => set({ gstOnInterestPct: v })} placeholder="18" />
      </Field>
      <Field label="Minimum due (% of balance)" hint="Printed on your statement, usually 3 to 5%">
        <NumInput value={details.minDuePct} onChange={(v) => set({ minDuePct: v })} placeholder={String(minPctFor(ctx))} />
      </Field>
      <Field label="Minimum due never below" hint="Many cards set a floor, such as 200">
        <NumInput value={details.minDueFloor} onChange={(v) => set({ minDueFloor: v })} placeholder="200" />
      </Field>

      <p className="col-span-2 text-xs font-semibold text-ink mt-1">Pay-off plan</p>
      <Field label="What you can pay every month">
        <NumInput value={details.planPayment} onChange={(v) => set({ planPayment: v })} />
      </Field>
      <Field label="Clear it within (months)">
        <NumInput value={details.tenureMonths} onChange={(v) => set({ tenureMonths: v })} placeholder="12" />
      </Field>
      <Field label="Bank EMI offer: rate (% a year)" hint="From the card's 'convert to EMI' option">
        <NumInput value={details.emiConvRate} onChange={(v) => set({ emiConvRate: v })} />
      </Field>
      <Field label="Bank EMI offer: fee (%)">
        <NumInput value={details.emiConvFeePct} onChange={(v) => set({ emiConvFeePct: v })} />
      </Field>
      <Field label="Bank EMI offer: months">
        <NumInput value={details.emiConvMonths} onChange={(v) => set({ emiConvMonths: v })} placeholder="12" />
      </Field>

      <p className="col-span-2 text-xs font-semibold text-ink mt-1">Is the card worth keeping?</p>
      <Field label="Annual fee">
        <NumInput value={details.annualFee} onChange={(v) => set({ annualFee: v })} />
      </Field>
      <Field label="Spend on the card in a year">
        <NumInput value={details.annualSpend} onChange={(v) => set({ annualSpend: v })} />
      </Field>
      <Field label="Rewards earned (% of spend)" hint="Cashback or points, as a share of what you spend">
        <NumInput value={details.rewardPct} onChange={(v) => set({ rewardPct: v })} />
      </Field>
    </>
  );
}

export function CardInsights({ ctx }: { ctx: PanelCtx }) {
  const { P, R, details, money, dueDate } = ctx;
  const gst = details.gstOnInterestPct ?? 18;
  const minPct = minPctFor(ctx);
  const minFloor = details.minDueFloor ?? 200;
  const limit = details.creditLimit ?? 0;
  const monthlyRate = (R / 1200) * (1 + gst / 100);

  // ----- Limit use
  const util = limit > 0 ? (P / limit) * 100 : null;
  const toThirty = limit > 0 ? Math.max(0, P - limit * 0.3) : 0;

  // ----- Carrying cost
  const monthInterest = P * monthlyRate;
  const dueDays = dueDate ? daysBetween(todayIso(), dueDate) : null;

  // ----- Pay-off options
  const minOnly = P > 0 && R > 0 ? cardPayoff({ balance: P, annualRate: R, gstPct: gst, mode: 'minimum', minPct, minFloor, payment: 0 }) : null;
  const plan = details.planPayment ?? 0;
  const fixed = P > 0 && plan > 0 ? cardPayoff({ balance: P, annualRate: R, gstPct: gst, mode: 'fixed', minPct, minFloor, payment: plan }) : null;
  const targetMonths = details.tenureMonths && details.tenureMonths > 0 ? Math.round(details.tenureMonths) : 12;
  const targetPay = P > 0 ? emiFor(P, R * (1 + gst / 100), targetMonths) : 0;
  const targetInterest = Math.max(0, targetPay * targetMonths - P);
  const conv =
    P > 0 && (details.emiConvRate ?? 0) > 0
      ? cardEmiConversion({ balance: P, annualRate: details.emiConvRate ?? 0, months: details.emiConvMonths ?? 12, feePct: details.emiConvFeePct ?? 0, gstPct: gst })
      : null;

  interface Row {
    key: string;
    label: string;
    monthly: string;
    time: string;
    cost: number | null;
    note?: string;
  }
  const rows: Row[] = [];
  if (minOnly) {
    rows.push({
      key: 'min',
      label: 'Only the minimum due',
      monthly: `${money(minOnly.firstPayment)}, then falling`,
      time: minOnly.clears ? duration(minOnly.months) : 'Over 50 years',
      cost: minOnly.clears ? minOnly.totalInterest : null,
    });
  }
  if (fixed) {
    rows.push({
      key: 'fixed',
      label: 'Your monthly amount',
      monthly: money(plan),
      time: fixed.clears ? duration(fixed.months) : 'Never',
      cost: fixed.clears ? fixed.totalInterest : null,
      note: fixed.clears ? undefined : `${money(plan)} is below the ${money(monthInterest)} interest charged every month`,
    });
  }
  if (P > 0 && R > 0) {
    rows.push({ key: 'target', label: `Clear in ${duration(targetMonths)}`, monthly: money(targetPay), time: duration(targetMonths), cost: targetInterest });
  }
  if (conv) {
    rows.push({
      key: 'emi',
      label: 'Convert to bank EMI',
      monthly: money(conv.monthly),
      time: duration(conv.months),
      cost: conv.totalCost,
      note: `Interest ${money(conv.interest)} + fee ${money(conv.fee)}, GST included`,
    });
  }
  const finite = rows.filter((r) => r.cost !== null);
  const cheapest = finite.length > 1 ? finite.reduce((a, b) => ((a.cost as number) <= (b.cost as number) ? a : b)).key : null;

  // ----- Rewards against the fee
  const fee = details.annualFee ?? 0;
  const spend = details.annualSpend ?? 0;
  const rewardPct = details.rewardPct ?? 0;
  const rewards = (spend * rewardPct) / 100;
  const net = rewards - fee;
  const breakEven = fee > 0 && rewardPct > 0 ? fee / (rewardPct / 100) : null;
  const yearInterest = monthInterest * 12;

  return (
    <>
      <Section title="Card insights">
        {P <= 0 ? null : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {util !== null && (
                <Stat
                  label="Limit used"
                  value={`${util.toFixed(0)}%`}
                  sub={`${money(Math.max(0, limit - P))} still available`}
                  tone={util <= 30 ? 'good' : util > 50 ? 'bad' : undefined}
                />
              )}
              {R > 0 && <Stat label="Interest if you carry it a month" value={money(monthInterest)} sub={`About ${money(monthInterest / 30)} a day, ${gst}% GST included`} tone="bad" />}
              {R > 0 && <Stat label="Interest over a year" value={money(yearInterest)} sub="If the balance stays as it is" />}
              {dueDays !== null && (
                <Stat
                  label="Next payment due"
                  value={dueDays < 0 ? `${Math.abs(dueDays)} days late` : dueDays === 0 ? 'Today' : `In ${dueDays} days`}
                  tone={dueDays < 0 ? 'bad' : dueDays <= 3 ? 'bad' : undefined}
                />
              )}
            </div>
            {util !== null && (
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div className={`h-full ${util <= 30 ? 'bg-emerald-500' : util <= 50 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${Math.min(100, util)}%` }} />
              </div>
            )}
            {util !== null && toThirty > 0 && (
              <p className="text-xs text-muted">
                Credit scores generally do better when you use under about 30% of the limit. Paying {money(toThirty)} brings you there.
              </p>
            )}
            {util === null && <p className="text-xs text-muted">Enter the credit limit in More loan details to see how much of it you use.</p>}
            {R > 0 && <p className="text-xs text-muted">Paying the full statement balance by the due date usually avoids this interest completely.</p>}
          </>
        )}
        {P > 0 && R <= 0 && <p className="text-xs text-muted">Enter the card's interest rate (often 36 to 45% a year) to see what carrying a balance costs.</p>}
      </Section>

      {rows.length > 0 && (
        <Section title="Ways to pay it off">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-muted text-left">
                  <th className="py-1 pr-2 font-medium">Option</th>
                  <th className="py-1 pr-2 font-medium text-right">Monthly</th>
                  <th className="py-1 pr-2 font-medium text-right">Time</th>
                  <th className="py-1 pr-2 font-medium text-right">Interest and fees</th>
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
          {minOnly && minOnly.clears && P > 0 && (
            <p className="text-xs text-red-500">
              Paying only the minimum keeps you in debt for {duration(minOnly.months)} and costs {money(minOnly.totalInterest)} in interest, {(minOnly.totalInterest / P).toFixed(1)} times the balance.
            </p>
          )}
          {minOnly && !minOnly.clears && (
            <p className="text-xs text-red-500">At a {minPct}% minimum the balance would take more than 50 years to clear, and most of every payment goes to interest.</p>
          )}
          <p className="text-[11px] text-muted">Assumes no new spends and interest charged monthly. Your statement may count interest from the purchase date.</p>
        </Section>
      )}

      {(fee > 0 || rewards > 0) && (
        <Section title="Rewards against the fee" defaultOpen={false}>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {rewards > 0 && <Stat label="Rewards in a year" value={money(rewards)} sub={`${rewardPct}% of ${money(spend)}`} tone="good" />}
            {(fee > 0 || rewards > 0) && <Stat label="Net after the annual fee" value={money(net)} sub={fee > 0 ? `Fee ${money(fee)}` : 'No fee'} tone={net >= 0 ? 'good' : 'bad'} />}
            {breakEven !== null && <Stat label="Spend needed to cover the fee" value={money(breakEven)} sub="Rewards equal the fee at this spend" />}
          </div>
          {rewards > 0 && yearInterest > 0 && (
            <p className={`text-xs ${yearInterest > rewards ? 'text-red-500' : 'text-muted'}`}>
              A year of interest on the current balance ({money(yearInterest)}) is {(yearInterest / rewards).toFixed(1)} times the rewards you earn. Rewards only pay off when the bill is cleared in full every month.
            </p>
          )}
        </Section>
      )}
    </>
  );
}
