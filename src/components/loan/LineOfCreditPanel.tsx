import { useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import CustomSelect from '../CustomSelect';
import { inputClasses } from '../ui';
import {
  buildSchedule,
  daysBetween,
  drawingPower,
  emiFor,
  locProjection,
  locYearlyCost,
  todayIso,
} from '../../utils/loanMath';
import { Field, NumInput, Section, Stat, duration, type PanelCtx } from './loanUi';

const compact = (v: number) => (v >= 1e7 ? `${(v / 1e7).toFixed(1)}Cr` : v >= 1e5 ? `${(v / 1e5).toFixed(1)}L` : `${Math.round(v / 1000)}k`);

/** Payment the person plans, else the one typed in the form. */
function planFor(ctx: PanelCtx): number {
  return ctx.details.planPayment && ctx.details.planPayment > 0 ? ctx.details.planPayment : ctx.enteredEmi;
}

export function LocFields({ ctx }: { ctx: PanelCtx }) {
  const { details, set } = ctx;
  return (
    <>
      <p className="col-span-2 text-xs font-semibold text-ink mt-1">Your credit line</p>
      <Field label="Sanctioned limit">
        <NumInput value={details.creditLimit} onChange={(v) => set({ creditLimit: v })} />
      </Field>
      <Field label="Rate type" hint="Floating rates move with the bank's benchmark">
        <CustomSelect
          value={details.rateType ?? 'floating'}
          onChange={(v) => set({ rateType: v as 'floating' | 'fixed' })}
          className={inputClasses}
          options={[
            { value: 'floating', label: 'Floating' },
            { value: 'fixed', label: 'Fixed' },
          ]}
        />
      </Field>
      <Field label="Annual / renewal fee" hint="Charged once a year to keep the line open">
        <NumInput value={details.annualFee} onChange={(v) => set({ annualFee: v })} />
      </Field>
      <Field label="Fee on unused limit (% a year)" hint="Some lenders charge this on the part you have not drawn">
        <NumInput value={details.unusedFeePct} onChange={(v) => set({ unusedFeePct: v })} />
      </Field>

      <p className="col-span-2 text-xs font-semibold text-ink mt-1">Security (if the line is secured)</p>
      <Field label="Value of what is pledged" hint="Fixed deposit, shares, property or other security">
        <NumInput value={details.collateralValue} onChange={(v) => set({ collateralValue: v })} />
      </Field>
      <Field label="Most the lender lets you draw (%)" hint="Share of the security's value, for example 90 for a deposit">
        <NumInput value={details.maxLtvPct} onChange={(v) => set({ maxLtvPct: v })} placeholder="75" />
      </Field>

      <p className="col-span-2 text-xs font-semibold text-ink mt-1">How you use it</p>
      <Field label="What you pay every month" hint="Total paid in, interest included">
        <NumInput value={details.planPayment} onChange={(v) => set({ planPayment: v })} />
      </Field>
      <Field label="New money you draw every month">
        <NumInput value={details.locMonthlyDraw} onChange={(v) => set({ locMonthlyDraw: v })} />
      </Field>
      <Field label="Clear it within (months)" hint="For the pay-off comparison below">
        <NumInput value={details.tenureMonths} onChange={(v) => set({ tenureMonths: v })} placeholder="12" />
      </Field>
      <Field label="Term loan rate to compare (% a year)" hint="What a normal loan would charge you">
        <NumInput value={details.benchmarkRate} onChange={(v) => set({ benchmarkRate: v })} />
      </Field>
      <Field label="Idle cash you could use">
        <NumInput value={details.idleCash} onChange={(v) => set({ idleCash: v })} />
      </Field>
      <Field label="Deposit rate on that cash (%)" hint="What the cash earns while it sits there">
        <NumInput value={details.depositRate} onChange={(v) => set({ depositRate: v })} placeholder="7" />
      </Field>
    </>
  );
}

export function LocInsights({ ctx }: { ctx: PanelCtx }) {
  const { P, R, details, money, dueDate } = ctx;
  const limit = details.creditLimit ?? 0;
  const plan = planFor(ctx);
  const draw = details.locMonthlyDraw ?? 0;
  const monthlyRate = R / 1200;
  const monthInterest = P * monthlyRate;

  // ----- Limit and headroom
  const util = limit > 0 ? (P / limit) * 100 : null;
  const headroom = limit > 0 ? Math.max(0, limit - P) : null;
  const collateral = details.collateralValue ?? 0;
  const ltv = details.maxLtvPct ?? 75;
  const power = collateral > 0 ? drawingPower(collateral, ltv, limit) : null;
  const powerLeft = power !== null ? Math.max(0, power - P) : null;
  const cover = collateral > 0 && P > 0 ? collateral / P : null;
  const dueDays = dueDate ? daysBetween(todayIso(), dueDate) : null;

  // ----- Cost
  const cost = locYearlyCost({ drawn: P, limit, annualRate: R, unusedFeePct: details.unusedFeePct ?? 0, annualFee: details.annualFee ?? 0 });
  const floating = (details.rateType ?? 'floating') === 'floating';
  const bumps = [1, 2, 3];

  // ----- Projection (24 months)
  const proj = useMemo(
    () => locProjection({ balance: P, limit, annualRate: R, monthlyDraw: draw, monthlyPayment: plan, months: 24 }),
    [P, limit, R, draw, plan]
  );
  const showProjection = P > 0 && (plan > 0 || draw > 0);
  const m12 = proj.rows[11];
  const growing = P > 0 && plan > 0 && draw === 0 && plan <= monthInterest + 0.01 && R > 0;
  const chartData = useMemo(
    () => [{ month: 0, balance: Math.round(P) }, ...proj.rows.map((r) => ({ month: r.month, balance: Math.round(r.closing) }))],
    [P, proj]
  );

  // ----- Ways to pay it off
  const targetMonths = details.tenureMonths && details.tenureMonths > 0 ? Math.round(details.tenureMonths) : 12;
  const fixed = plan > 0 && P > 0 ? buildSchedule({ principal: P, annualRate: R, emi: plan }) : null;
  const targetPay = P > 0 ? emiFor(P, R, targetMonths) : 0;
  const targetInterest = Math.max(0, targetPay * targetMonths - P);
  const bench = details.benchmarkRate ?? 0;
  const termPay = P > 0 && bench > 0 ? emiFor(P, bench, targetMonths) : 0;
  const termInterest = Math.max(0, termPay * targetMonths - P);

  interface Row {
    key: string;
    label: string;
    monthly: string;
    time: string;
    cost: number | null;
    note?: string;
  }
  const rows: Row[] = [];
  if (P > 0 && R > 0) {
    rows.push({
      key: 'io',
      label: 'Pay only the interest',
      monthly: money(monthInterest),
      time: 'Balance stays put',
      cost: null,
      note: `${money(cost.interest)} a year and the ${money(P)} is still owed`,
    });
  }
  if (fixed) {
    rows.push({
      key: 'fixed',
      label: 'Your monthly payment',
      monthly: money(plan),
      time: fixed.clears ? duration(fixed.months) : 'Never',
      cost: fixed.clears ? fixed.totalInterest : null,
      note: fixed.clears ? undefined : `${money(plan)} is below the ${money(monthInterest)} interest added every month`,
    });
  }
  if (P > 0) {
    rows.push({ key: 'target', label: `Clear in ${duration(targetMonths)}`, monthly: money(targetPay), time: duration(targetMonths), cost: targetInterest });
  }
  if (termPay > 0) {
    rows.push({
      key: 'term',
      label: 'Move it to a term loan',
      monthly: money(termPay),
      time: duration(targetMonths),
      cost: termInterest,
      note: `At ${bench}% a year, same ${duration(targetMonths)}`,
    });
  }
  const finite = rows.filter((r) => r.cost !== null);
  const cheapest = finite.length > 1 ? finite.reduce((a, b) => ((a.cost as number) <= (b.cost as number) ? a : b)).key : null;

  // ----- Idle cash
  const idle = details.idleCash ?? 0;
  const deposit = details.depositRate ?? 0;
  const paydown = Math.min(idle, P);
  const spread = R - deposit;
  const yearSaved = (paydown * spread) / 100;

  return (
    <>
      <Section title="Your limit">
        {P <= 0 ? null : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {util !== null && (
                <Stat
                  label="Limit used"
                  value={`${util.toFixed(0)}%`}
                  sub={`${money(P)} of ${money(limit)}`}
                  tone={util <= 50 ? 'good' : util > 80 ? 'bad' : undefined}
                />
              )}
              {headroom !== null && <Stat label="Still available" value={money(headroom)} sub="Undrawn part of the limit" />}
              {power !== null && (
                <Stat
                  label="Drawing power"
                  value={money(power)}
                  sub={powerLeft !== null && powerLeft > 0 ? `${money(powerLeft)} more can be drawn` : 'Fully drawn against the security'}
                  tone={powerLeft !== null && powerLeft <= 0 ? 'bad' : undefined}
                />
              )}
              {cover !== null && <Stat label="Security cover" value={`${cover.toFixed(2)}x`} sub={`${money(collateral)} pledged`} tone={cover >= 1.25 ? 'good' : cover < 1 ? 'bad' : undefined} />}
              {dueDays !== null && (
                <Stat
                  label="Limit expires / reviewed"
                  value={dueDays < 0 ? `${Math.abs(dueDays)} days ago` : dueDays === 0 ? 'Today' : `In ${dueDays} days`}
                  sub={dueDays >= 0 && dueDays <= 60 ? 'Ask the bank about renewal' : undefined}
                  tone={dueDays < 0 ? 'bad' : dueDays <= 30 ? 'bad' : undefined}
                />
              )}
            </div>
            {util !== null && (
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div className={`h-full ${util <= 50 ? 'bg-emerald-500' : util <= 80 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${Math.min(100, util)}%` }} />
              </div>
            )}
            {util !== null && util > 80 && (
              <p className="text-xs text-red-500">You are using most of the line. Little room is left for an emergency, and a high use can weigh on your credit score.</p>
            )}
            {util === null && <p className="text-xs text-muted">Enter the sanctioned limit in More loan details to see how much of it you use.</p>}
          </>
        )}
      </Section>

      {P > 0 && (
        <Section title="What this line costs">
          {R <= 0 ? (
            <p className="text-sm text-muted">Enter the interest rate above to see what carrying this balance costs.</p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <Stat label="Interest every month" value={money(monthInterest)} sub={`About ${money(monthInterest / 30)} a day`} tone="bad" />
                <Stat label="Interest over a year" value={money(cost.interest)} sub="If the balance stays as it is" />
                {cost.unusedFee > 0 && <Stat label="Fee on unused limit" value={money(cost.unusedFee)} sub={`On ${money(cost.undrawn)} not drawn`} />}
                {cost.fee > 0 && <Stat label="Annual fee" value={money(cost.fee)} />}
                {(cost.unusedFee > 0 || cost.fee > 0) && (
                  <Stat
                    label="Real yearly cost"
                    value={`${cost.effectivePct.toFixed(2)}%`}
                    sub={`${money(cost.total)} a year against ${R.toFixed(2)}% quoted`}
                    tone={cost.effectivePct > R + 0.2 ? 'bad' : undefined}
                  />
                )}
              </div>
              {floating && (
                <div className="overflow-x-auto">
                  <p className="text-xs text-muted mb-1">If the bank raises its rate</p>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-muted text-left">
                        <th className="py-1 pr-2 font-medium">Rate</th>
                        <th className="py-1 pr-2 font-medium text-right">Interest a month</th>
                        <th className="py-1 pr-2 font-medium text-right">Extra in a year</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bumps.map((b) => {
                        const rate = R + b;
                        return (
                          <tr key={b} className="border-t border-line-soft">
                            <td className="py-1 pr-2">
                              {rate.toFixed(2)}% <span className="text-muted">(+{b})</span>
                            </td>
                            <td className="py-1 pr-2 text-right">{money((P * rate) / 1200)}</td>
                            <td className="py-1 pr-2 text-right">{money((P * b) / 100)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-[11px] text-muted">Interest is charged only on what you have drawn, usually day by day, so repaying early in the month saves money.</p>
            </>
          )}
        </Section>
      )}

      {showProjection && (
        <Section title="Where this is heading">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {m12 && <Stat label="Balance in 12 months" value={money(m12.closing)} sub={m12.closing > P ? `${money(m12.closing - P)} higher than now` : `${money(P - m12.closing)} lower than now`} tone={m12.closing > P ? 'bad' : 'good'} />}
            <Stat label="Balance in 2 years" value={money(proj.endBalance)} />
            <Stat label="Interest over 2 years" value={money(proj.totalInterest)} tone="bad" />
            {proj.clearMonth !== null && proj.clearMonth > 0 && <Stat label="Fully repaid in" value={duration(proj.clearMonth)} tone="good" />}
            {proj.limitHitMonth !== null && <Stat label="Limit is full in" value={duration(proj.limitHitMonth)} sub="No room left to draw" tone="bad" />}
          </div>
          {growing && (
            <p className="text-xs text-red-500">
              {money(plan)} a month is below the {money(monthInterest)} interest added every month, so the balance keeps growing.
            </p>
          )}
          {proj.unfunded > 0 && (
            <p className="text-xs text-red-500">
              The line fills up, and about {money(proj.unfunded)} of the money you plan to draw over 2 years cannot be funded from it.
            </p>
          )}
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={64} tickFormatter={compact} domain={[0, limit > 0 ? Math.max(limit, P) : 'auto']} />
                <Tooltip formatter={(v) => money(Number(v))} labelFormatter={(l) => `Month ${l}`} />
                {limit > 0 && <ReferenceLine y={limit} stroke="#ef4444" strokeDasharray="4 4" />}
                <Line type="monotone" dataKey="balance" name="Balance" stroke="#16a35d" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-muted">
            Interest is added to the balance each month. Each month you pay {money(plan)}
            {draw > 0 ? ` and draw ${money(draw)} more` : ''}. The dashed line is your limit.
          </p>
        </Section>
      )}

      {rows.length > 0 && (
        <Section title="Ways to pay it off">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-muted text-left">
                  <th className="py-1 pr-2 font-medium">Option</th>
                  <th className="py-1 pr-2 font-medium text-right">Monthly</th>
                  <th className="py-1 pr-2 font-medium text-right">Time</th>
                  <th className="py-1 pr-2 font-medium text-right">Interest</th>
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
                    <td className="py-1.5 pr-2 text-right">{r.cost === null ? (r.key === 'io' ? 'Never ends' : 'Not clearing') : money(r.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {termPay > 0 && R > bench && (
            <p className="text-xs text-emerald-600">
              A term loan at {bench}% would cost {money(Math.max(0, targetInterest - termInterest))} less in interest than clearing the line in the same time at {R}%.
            </p>
          )}
          {termPay > 0 && R <= bench && <p className="text-xs text-muted">The line is already cheaper than that term loan, so keeping it makes sense.</p>}
          <p className="text-[11px] text-muted">Assumes no new draws and a rate that does not change.</p>
        </Section>
      )}

      {idle > 0 && P > 0 && (
        <Section title="Use idle cash to pay it down" defaultOpen={false}>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <Stat label="Could pay down" value={money(paydown)} sub={idle >= P ? 'Enough to clear the line' : `${((paydown / P) * 100).toFixed(0)}% of the balance`} />
            {R > 0 && (
              <Stat
                label={spread > 0 ? 'You save a year' : 'Net a year'}
                value={money(Math.abs(yearSaved))}
                sub={spread > 0 ? `${R}% saved against ${deposit}% earned` : 'The cash earns more than the line costs'}
                tone={spread > 0 ? 'good' : 'bad'}
              />
            )}
          </div>
          {R > 0 && spread > 0 && (
            <p className="text-xs text-muted">
              Because the line costs {spread.toFixed(1)} points more than the cash earns, paying it down raises your return. You can draw the money again later, so you lose no access to it.
            </p>
          )}
          {R > 0 && spread <= 0 && <p className="text-xs text-muted">The cash earns at least what the line costs, so keeping it invested and the line open is the cheaper choice.</p>}
        </Section>
      )}
    </>
  );
}
