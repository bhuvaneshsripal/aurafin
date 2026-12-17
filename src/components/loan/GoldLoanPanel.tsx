import { useMemo } from 'react';
import CustomSelect from '../CustomSelect';
import { inputClasses } from '../ui';
import { useLivePricesStore } from '../../store/livePricesStore';
import { buildSchedule, goldRepaymentPlan, goldValue, rbiGoldLtvCap } from '../../utils/loanMath';
import { Field, NumInput, RefinanceSection, Section, Stat, duration, monthYear, type PanelCtx } from './loanUi';

const KARATS = [24, 22, 21, 20, 18];

/** 24K rate per gram: the person's own figure, else today's live rate (rupee loans only). */
function useGoldPrice(ctx: PanelCtx): { price: number; live: number | null } {
  const liveRaw = useLivePricesStore((s) => s.goldPricePerGram);
  const live = ctx.currency === 'INR' && liveRaw && liveRaw > 0 ? liveRaw : null;
  const own = ctx.details.goldPricePerGram && ctx.details.goldPricePerGram > 0 ? ctx.details.goldPricePerGram : 0;
  return { price: own || live || 0, live };
}

export function GoldFields({ ctx }: { ctx: PanelCtx }) {
  const { details, set, money, currency, P } = ctx;
  const { live } = useGoldPrice(ctx);
  const mode = details.goldRepayMode ?? 'emi';
  const defaultCap = currency === 'INR' ? rbiGoldLtvCap(details.originalAmount || P) : 75;
  return (
    <>
      <p className="col-span-2 text-xs font-semibold text-ink mt-1">Pledged gold</p>
      <Field label="Gold weight (grams)" hint="Net weight of the gold you pledged">
        <NumInput value={details.goldGrams} onChange={(v) => set({ goldGrams: v })} />
      </Field>
      <Field label="Purity">
        <CustomSelect
          value={String(details.goldKarat ?? 22)}
          onChange={(v) => set({ goldKarat: Number(v) })}
          className={inputClasses}
          options={KARATS.map((k) => ({ value: String(k), label: `${k}K` }))}
        />
      </Field>
      <Field label="Gold price per gram (24K)" hint={live ? `Leave empty to use today's rate, ${money(live)}` : 'Needed to value your gold'}>
        <NumInput value={details.goldPricePerGram} onChange={(v) => set({ goldPricePerGram: v })} placeholder={live ? String(Math.round(live)) : '0'} />
      </Field>
      <Field label="Highest LTV allowed (%)" hint={currency === 'INR' ? 'RBI: 85% up to 2.5 lakh, 80% up to 5 lakh, 75% above' : 'Ask your lender'}>
        <NumInput value={details.maxLtvPct} onChange={(v) => set({ maxLtvPct: v })} placeholder={String(defaultCap)} />
      </Field>
      <Field label="Auction-risk LTV (%)" hint="Lender may ask for a top-up or auction above this. Often about 90%">
        <NumInput value={details.marginCallLtvPct} onChange={(v) => set({ marginCallLtvPct: v })} placeholder="90" />
      </Field>

      <p className="col-span-2 text-xs font-semibold text-ink mt-1">How you repay</p>
      <Field label="Repayment type" hint={mode === 'interest_only' ? 'Interest every month, principal at the end' : mode === 'bullet' ? 'Principal and interest together at the end' : undefined}>
        <CustomSelect
          value={mode}
          onChange={(v) => set({ goldRepayMode: v as 'emi' | 'interest_only' | 'bullet' })}
          className={inputClasses}
          options={[
            { value: 'emi', label: 'Monthly EMI' },
            { value: 'interest_only', label: 'Interest only' },
            { value: 'bullet', label: 'Bullet (all at end)' },
          ]}
        />
      </Field>
      {mode === 'bullet' && (
        <Field label="Interest is">
          <CustomSelect
            value={details.goldCompounding ?? 'monthly'}
            onChange={(v) => set({ goldCompounding: v as 'simple' | 'monthly' })}
            className={inputClasses}
            options={[
              { value: 'monthly', label: 'Compounded monthly' },
              { value: 'simple', label: 'Simple' },
            ]}
          />
        </Field>
      )}
    </>
  );
}

export function GoldInsights({ ctx }: { ctx: PanelCtx }) {
  const { P, R, details, money, currency, monthsToDue, usedEmi, baseMonths } = ctx;
  const { price } = useGoldPrice(ctx);
  const karat = details.goldKarat ?? 22;
  const grams = details.goldGrams ?? 0;
  const value = goldValue(grams, karat, price);
  const cap = details.maxLtvPct ?? (currency === 'INR' ? rbiGoldLtvCap(details.originalAmount || P) : 75);
  const callLtv = details.marginCallLtvPct ?? 90;
  const mode = details.goldRepayMode ?? 'emi';
  const compounding = details.goldCompounding ?? 'monthly';
  const months = monthsToDue > 0 ? monthsToDue : details.tenureMonths && details.tenureMonths > 0 ? details.tenureMonths : 12;

  const planFor = (rate: number) =>
    mode === 'emi' ? null : goldRepaymentPlan({ principal: P, annualRate: rate, months, mode, compounding, fee: details.processingFee ?? 0 });
  const plan = useMemo(
    () =>
      mode === 'emi'
        ? null
        : goldRepaymentPlan({ principal: P, annualRate: R, months, mode, compounding, fee: details.processingFee ?? 0 }),
    [mode, P, R, months, compounding, details.processingFee]
  );

  const ltv = value > 0 ? (P / value) * 100 : null;
  const maxLoan = (value * cap) / 100;
  const room = maxLoan - P;
  const unitValue = grams > 0 ? value / grams : 0;
  const gramsNeeded = unitValue > 0 && cap > 0 ? P / ((cap / 100) * unitValue) : 0;
  const spare = grams - gramsNeeded;
  const callPrice = ltv !== null && callLtv > 0 ? price * (ltv / callLtv) : 0;
  const fallToCall = ltv !== null && callLtv > 0 ? (1 - ltv / callLtv) * 100 : 0;
  const endLtv = value > 0 && mode === 'bullet' && plan ? (plan.payAtEnd / value) * 100 : null;

  const scenarios = [10, 0, -10, -20, -30].map((d) => {
    const v = value * (1 + d / 100);
    const l = v > 0 ? (P / v) * 100 : 0;
    return { d, v, l, status: l > callLtv ? 'Auction risk' : l > cap ? 'Above limit' : 'Safe' };
  });

  const interestAt = (rate: number) => {
    if (mode === 'emi') return usedEmi > 0 ? buildSchedule({ principal: P, annualRate: rate, emi: usedEmi }).totalInterest : 0;
    return planFor(rate)?.totalInterest ?? 0;
  };
  const monthsLeft = mode === 'emi' ? baseMonths : months;
  const needsEmiHint = mode === 'emi' && usedEmi <= 0 ? 'Enter the monthly EMI or a maturity date above so the saving can be worked out.' : undefined;

  return (
    <>
      <Section title="Gold loan insights">
        {value <= 0 ? (
          <p className="text-sm text-muted">
            Enter the gold weight{price <= 0 ? ' and the gold price' : ''} in More loan details to see your loan-to-value, how much more you could borrow and how far gold can fall.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <Stat label="Gold value today" value={money(value)} sub={`${grams} g of ${karat}K at ${money(price)} per gram (24K)`} />
              <Stat
                label="Loan-to-value now"
                value={`${(ltv ?? 0).toFixed(1)}%`}
                sub={`Limit ${cap}%`}
                tone={(ltv ?? 0) > callLtv || (ltv ?? 0) > cap ? 'bad' : 'good'}
              />
              <Stat label="Most you could borrow" value={money(maxLoan)} sub={`at ${cap}% of the gold value`} />
              {room >= 0 ? (
                <Stat label="Room to borrow more" value={money(room)} sub="Top-up on the same gold" tone="good" />
              ) : (
                <Stat label="Over the limit by" value={money(-room)} sub="Lender may ask you to part-pay" tone="bad" />
              )}
              <Stat
                label="Gold you could take back"
                value={spare > 0 ? `${spare.toFixed(1)} g` : '0 g'}
                sub={`${gramsNeeded.toFixed(1)} g is enough to secure this loan`}
              />
              {ltv !== null && ltv < callLtv && callPrice > 0 && (
                <Stat
                  label="Auction-risk price"
                  value={money(callPrice)}
                  sub={`24K per gram. Gold falling ${fallToCall.toFixed(0)}% reaches ${callLtv}% LTV`}
                  tone={fallToCall < 15 ? 'bad' : undefined}
                />
              )}
              {endLtv !== null && <Stat label="LTV at maturity" value={`${endLtv.toFixed(1)}%`} sub="Principal plus all interest" tone={endLtv > cap ? 'bad' : 'good'} />}
            </div>
            {ltv !== null && ltv > cap && (
              <p className="text-xs text-red-500">Your loan is above the {cap}% limit, so the lender can ask for a part-payment or more gold.</p>
            )}
          </>
        )}
      </Section>

      {value > 0 && (
        <Section title="If the gold price moves" defaultOpen={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-muted text-left">
                  <th className="py-1 pr-2 font-medium">Gold price</th>
                  <th className="py-1 pr-2 font-medium text-right">Gold value</th>
                  <th className="py-1 pr-2 font-medium text-right">LTV</th>
                  <th className="py-1 pr-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {scenarios.map((s) => (
                  <tr key={s.d} className="border-t border-line-soft">
                    <td className="py-1 pr-2">{s.d === 0 ? 'Today' : `${s.d > 0 ? '+' : ''}${s.d}%`}</td>
                    <td className="py-1 pr-2 text-right">{money(s.v)}</td>
                    <td className="py-1 pr-2 text-right">{s.l.toFixed(1)}%</td>
                    <td className={`py-1 pr-2 text-right ${s.status === 'Safe' ? 'text-emerald-600' : s.status === 'Above limit' ? 'text-amber-600' : 'text-red-500'}`}>{s.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">Shown against the current outstanding. Interest that keeps adding to the loan pushes LTV up even when gold holds steady.</p>
        </Section>
      )}

      {plan && P > 0 && (
        <Section title={mode === 'bullet' ? 'Bullet loan cost' : 'Interest-only loan cost'}>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {mode === 'interest_only' ? (
              <>
                <Stat label="Interest every month" value={money(plan.monthlyInterest)} tone="brand" />
                <Stat label="Interest until the end" value={money(plan.totalInterest)} sub={`${duration(plan.months)}, ends ${monthYear(plan.months)}`} tone="bad" />
                <Stat label="Principal due at the end" value={money(plan.payAtEnd)} />
              </>
            ) : (
              <>
                <Stat label="Pay at maturity" value={money(plan.payAtEnd)} sub={`Ends ${monthYear(plan.months)}`} tone="brand" />
                <Stat label="Interest until the end" value={money(plan.totalInterest)} sub={duration(plan.months)} tone="bad" />
              </>
            )}
            <Stat
              label="Real yearly cost"
              value={`${plan.apr.toFixed(2)}%`}
              sub={(details.processingFee ?? 0) > 0 ? `Includes the fee. ${plan.ear.toFixed(2)}% with compounding` : `${plan.ear.toFixed(2)}% with compounding`}
              tone={plan.apr > R + 0.2 ? 'bad' : undefined}
            />
          </div>
          {currency === 'INR' && mode === 'bullet' && months > 12 && (
            <p className="text-xs text-amber-600">
              RBI's gold-loan rules (from April 2026) expect a bullet loan to be fully repaid, principal and interest, within 12 months. Yours is set to {duration(months)}.
            </p>
          )}
          {!(monthsToDue > 0) && (
            <p className="text-xs text-muted">Using the loan tenure ({duration(months)}) because no maturity date is set.</p>
          )}
        </Section>
      )}

      <RefinanceSection ctx={ctx} monthsLeft={monthsLeft} interestAt={interestAt} needsEmiHint={needsEmiHint} />
    </>
  );
}
