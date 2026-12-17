import { buildSchedule, effectiveApr, rateScenarios } from '../../utils/loanMath';
import { Field, NumInput, RefinanceSection, Section, Stat, duration, type PanelCtx } from './loanUi';

export function BusinessFields({ ctx }: { ctx: PanelCtx }) {
  const { details, set } = ctx;
  return (
    <>
      <p className="col-span-2 text-xs font-semibold text-ink mt-1">Your business numbers</p>
      <Field label="Monthly revenue">
        <NumInput value={details.monthlyRevenue} onChange={(v) => set({ monthlyRevenue: v })} />
      </Field>
      <Field label="Monthly operating profit" hint="Cash the business earns before any loan payment">
        <NumInput value={details.monthlyOperatingProfit} onChange={(v) => set({ monthlyOperatingProfit: v })} />
      </Field>
      <Field label="Other loan payments (per month)" hint="EMIs of the business's other loans">
        <NumInput value={details.otherDebtService} onChange={(v) => set({ otherDebtService: v })} />
      </Field>
      <Field label="Collateral value" hint="Property, machinery or stock pledged. Leave empty if none">
        <NumInput value={details.collateralValue} onChange={(v) => set({ collateralValue: v })} />
      </Field>
      <Field label="Return on this money (% a year)" hint="What the borrowed money earns in the business">
        <NumInput value={details.expectedRoiPct} onChange={(v) => set({ expectedRoiPct: v })} />
      </Field>
      <Field label="GST on processing fee (%)">
        <NumInput value={details.gstOnFeePct} onChange={(v) => set({ gstOnFeePct: v })} placeholder="18" />
      </Field>
    </>
  );
}

export function BusinessInsights({ ctx }: { ctx: PanelCtx }) {
  const { P, R, details, money, usedEmi, baseMonths, baseInterest, slab } = ctx;
  const profit = details.monthlyOperatingProfit ?? 0;
  const revenue = details.monthlyRevenue ?? 0;
  const other = details.otherDebtService ?? 0;
  const service = usedEmi + other;
  const monthlyInterest = (P * R) / 1200;

  const dscr = profit > 0 && service > 0 ? profit / service : null;
  const icr = profit > 0 && monthlyInterest > 0 ? profit / monthlyInterest : null;
  const cashLeft = profit - service;
  const servicePctRevenue = revenue > 0 && service > 0 ? (service / revenue) * 100 : null;
  const margin = revenue > 0 && profit > 0 ? (profit / revenue) * 100 : null;
  const cushion = profit > 0 && service > 0 ? (1 - service / profit) * 100 : null;
  const revenueNeeded = margin && service > 0 ? service / (margin / 100) : null;

  const gst = details.gstOnFeePct ?? 18;
  const fee = details.processingFee ?? 0;
  const feeWithGst = fee * (1 + gst / 100);
  const principal = details.originalAmount && details.originalAmount > 0 ? details.originalAmount : P;
  const tenure = details.tenureMonths && details.tenureMonths > 0 ? details.tenureMonths : baseMonths;
  const apr = fee > 0 && tenure > 0 && principal > 0 ? effectiveApr(principal, R, tenure, feeWithGst) : 0;

  const postTaxRate = R * (1 - slab);
  const taxSaved = baseInterest * slab;
  const roi = details.expectedRoiPct ?? 0;
  const spread = roi > 0 ? roi - postTaxRate : null;
  const collateral = details.collateralValue ?? 0;
  const cover = collateral > 0 && P > 0 ? collateral / P : null;

  const scenarios = P > 0 && baseMonths > 0 ? rateScenarios(P, R, baseMonths) : [];
  const interestAt = (rate: number) => (usedEmi > 0 ? buildSchedule({ principal: P, annualRate: rate, emi: usedEmi }).totalInterest : 0);

  return (
    <>
      <Section title="Can the business afford it?">
        {profit <= 0 ? (
          <p className="text-sm text-muted">Enter the monthly operating profit in More loan details to see the debt service cover and what is left after loan payments.</p>
        ) : service <= 0 ? (
          <p className="text-sm text-muted">Enter the monthly EMI or a maturity date above to compare the loan payment with the business's earnings.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {dscr !== null && (
                <Stat
                  label="Debt service cover (DSCR)"
                  value={`${dscr.toFixed(2)}x`}
                  sub="Profit divided by all loan payments"
                  tone={dscr >= 1.25 ? 'good' : dscr < 1 ? 'bad' : undefined}
                />
              )}
              {icr !== null && <Stat label="Interest cover" value={`${icr.toFixed(1)}x`} sub="Profit divided by monthly interest" />}
              <Stat label="Left after loan payments" value={money(cashLeft)} sub={`${money(service)} a month goes to loans`} tone={cashLeft >= 0 ? 'good' : 'bad'} />
              {servicePctRevenue !== null && <Stat label="Loan payments vs revenue" value={`${servicePctRevenue.toFixed(1)}%`} />}
              {cushion !== null && cushion > 0 && (
                <Stat label="Profit can fall by" value={`${cushion.toFixed(0)}%`} sub="before you cannot cover the payments" />
              )}
              {revenueNeeded !== null && <Stat label="Revenue needed to cover loans" value={money(revenueNeeded)} sub={`At your ${margin?.toFixed(0)}% profit margin`} />}
            </div>
            {dscr !== null && (
              <p className={`text-xs ${dscr >= 1.25 ? 'text-emerald-600' : dscr >= 1 ? 'text-amber-600' : 'text-red-500'}`}>
                {dscr >= 1.25
                  ? 'Lenders usually look for a DSCR of 1.25 or more, so this looks comfortable.'
                  : dscr >= 1
                    ? 'The business covers the payments, but with little room. Lenders usually look for 1.25 or more.'
                    : 'Profit does not cover the loan payments. You would be paying part of them from savings or new borrowing.'}
              </p>
            )}
          </>
        )}
      </Section>

      <Section title="True cost of this loan">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {apr > 0 && (
            <Stat
              label="Yearly cost with fees"
              value={`${apr.toFixed(2)}%`}
              sub={`vs ${R.toFixed(2)}% quoted. Fee ${money(fee)} + ${gst}% GST`}
              tone={apr > R + 0.2 ? 'bad' : undefined}
            />
          )}
          {slab > 0 && R > 0 && <Stat label="Rate after tax relief" value={`${postTaxRate.toFixed(2)}%`} sub="Interest is a business expense" tone="good" />}
          {slab > 0 && taxSaved > 0 && <Stat label="Tax saved on remaining interest" value={money(taxSaved)} sub="Estimate at your tax rate" tone="good" />}
          {baseInterest > 0 && <Stat label="Interest still to pay" value={money(baseInterest)} sub={duration(baseMonths)} tone="bad" />}
          {cover !== null && <Stat label="Collateral cover" value={`${cover.toFixed(2)}x`} sub={`${money(collateral)} pledged`} tone={cover >= 1.25 ? 'good' : undefined} />}
        </div>
        {spread !== null && (
          <p className={`text-xs ${spread >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
            {spread >= 0
              ? `If the money earns ${roi}%, you keep about ${spread.toFixed(1)} points over the after-tax cost, roughly ${money((P * spread) / 100)} a year on this balance.`
              : `If the money earns ${roi}%, it falls ${Math.abs(spread).toFixed(1)} points short of the after-tax cost of the loan.`}
          </p>
        )}
        {slab <= 0 && <p className="text-[11px] text-muted">Enter your business tax rate in More loan details to see the after-tax cost.</p>}
      </Section>

      {scenarios.length > 0 && (
        <Section title="If the rate changes" defaultOpen={false}>
          <p className="text-xs text-muted">Useful when the loan is linked to a bank's benchmark rate and can move up or down.</p>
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
                {scenarios.map((s) => (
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
        </Section>
      )}

      <RefinanceSection
        ctx={ctx}
        monthsLeft={baseMonths}
        interestAt={interestAt}
        needsEmiHint={usedEmi <= 0 ? 'Enter the monthly EMI or a maturity date above so the saving can be worked out.' : undefined}
      />
    </>
  );
}
