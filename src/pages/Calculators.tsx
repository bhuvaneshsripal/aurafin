import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  TrendingUp,
  Calendar,
  Coins,
  LineChart as LineChartIcon,
  Landmark,
  Wallet,
  PiggyBank,
  Layers,
  Plus,
  Trash2,
  Target,
  Search,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react';
import { toIsoDate } from '../utils/date';
import { xirr as solveXirr } from '../utils/xirr';
import CustomSelect from '../components/CustomSelect';
import { DateInput, inputClasses, inputClassesFit, PageHeader } from '../components/ui';
import { confirmAction } from '../store/confirmStore';
import { emiFor, type LoanDetails, type LoanKind } from '../utils/loanMath';
import * as calc from '../components/calculators/calcMath';
import { Field, GrowthChart, Layout, NumberField, Panel, SplitBar, Stats, Toggle, YearTable, money } from '../components/calculators/parts';

const LoanInsights = lazy(() => import('../components/loan/LoanInsights'));

type CalcKey = 'xirr' | 'sip' | 'lumpsum' | 'phased' | 'cagr' | 'emi' | 'loanplanner' | 'swp' | 'goal' | 'retirement' | 'fd';

interface CalcDef {
  key: CalcKey;
  label: string;
  description: string;
  icon: LucideIcon;
  soon?: boolean;
}

interface CalcGroup {
  title: string;
  items: CalcDef[];
}

const GROUPS: CalcGroup[] = [
  {
    title: 'Returns',
    items: [
      {
        key: 'xirr',
        label: 'XIRR Calculator',
        description: 'Annualized return on SIPs and irregular investments.',
        icon: LineChartIcon,
      },
      {
        key: 'sip',
        label: 'SIP Calculator',
        description: 'Project the future value of a monthly SIP, with optional step-up.',
        icon: Calendar,
      },
      {
        key: 'lumpsum',
        label: 'Lumpsum Calculator',
        description: 'Growth of a one-time investment over time.',
        icon: Coins,
      },
      {
        key: 'phased',
        label: 'Phased Investment Calculator',
        description: 'One fund where your monthly investment changes across year ranges (e.g. 0–3, 3–13, 13–20).',
        icon: Layers,
      },
      {
        key: 'cagr',
        label: 'CAGR Calculator',
        description: 'Compound annual growth rate between two values.',
        icon: TrendingUp,
      },
    ],
  },
  {
    title: 'Loans',
    items: [
      {
        key: 'emi',
        label: 'EMI Calculator',
        description: 'Monthly instalment, total interest, and principal breakup.',
        icon: Landmark,
      },
      {
        key: 'loanplanner',
        label: 'Loan Planner',
        description: 'Home, vehicle, personal and education loans: payoff date, prepayment savings, tax benefits and more.',
        icon: Landmark,
      },
    ],
  },
  {
    title: 'Planning',
    items: [
      {
        key: 'swp',
        label: 'SWP with Inflation',
        description: 'How long your corpus lasts with inflation-linked withdrawals.',
        icon: Wallet,
      },
      {
        key: 'goal',
        label: 'Goal Planner',
        description: 'The monthly SIP needed to reach a target amount by a chosen year.',
        icon: Target,
      },
      {
        key: 'retirement',
        label: 'Retirement Calculator',
        description: 'The corpus you need and the SIP to reach it.',
        icon: PiggyBank,
      },
      {
        key: 'fd',
        label: 'FD Calculator',
        description: 'Maturity value of a fixed deposit.',
        icon: Coins,
      },
    ],
  },
];

const ALL_CALCS = GROUPS.flatMap((g) => g.items);

const COMPONENTS: Record<CalcKey, () => React.ReactNode> = {
  xirr: XirrCalculator,
  sip: SipCalculator,
  lumpsum: LumpsumCalculator,
  phased: PhasedCalculator,
  cagr: CagrCalculator,
  emi: EmiCalculator,
  loanplanner: LoanPlannerCalculator,
  swp: SwpCalculator,
  goal: GoalCalculator,
  retirement: RetirementCalculator,
  fd: FdCalculator,
};

export default function Calculators() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlCalc = searchParams.get('calc');
  const activeCalc = ALL_CALCS.find((c) => c.key === urlCalc);
  const [query, setQuery] = useState('');
  const [resetCount, setResetCount] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(activeCalc?.key);

  // The URL (?calc=) is the only record of which calculator is open, so Back/Forward and
  // refresh just work.
  const setActive = (key: CalcKey | null) => {
    const next = new URLSearchParams(searchParams);
    if (key) next.set('calc', key);
    else next.delete('calc');
    setSearchParams(next);
  };

  // Opening or closing a calculator starts at the top, not wherever the list was scrolled.
  useEffect(() => {
    if (shown.current !== activeCalc?.key) top.current?.scrollIntoView({ block: 'end' });
    shown.current = activeCalc?.key;
  }, [activeCalc?.key]);

  if (activeCalc) {
    const Active = COMPONENTS[activeCalc.key];
    return (
      <div className="w-full">
        <div ref={top} />
        <PageHeader
          title={activeCalc.label}
          description={activeCalc.description}
          onBack={() => setActive(null)}
          backLabel="All calculators"
          actionsInline
          actions={
            <button
              type="button"
              onClick={() => setResetCount((n) => n + 1)}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium text-muted hover:text-ink"
            >
              <RotateCcw size={14} /> Reset
            </button>
          }
        />
        <Active key={`${activeCalc.key}-${resetCount}`} />
      </div>
    );
  }

  const q = query.trim().toLowerCase();
  const groups = GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((c) => `${c.label} ${c.description}`.toLowerCase().includes(q)),
  })).filter((g) => g.items.length);

  return (
    <div className="w-full space-y-10">
      <div ref={top} />
      <PageHeader
        title="Calculators"
        description="Plan investments, loans and retirement. Figures update as you type."
        actions={
          <div className="relative w-full sm:w-72">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search calculators"
              aria-label="Search calculators"
              className={`${inputClasses} pl-9`}
            />
          </div>
        }
      />

      {!groups.length && <p className="text-sm text-muted">No calculator matches “{query}”.</p>}

      {groups.map((group) => (
        <div key={group.title} className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{group.title}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {group.items.map((c) => {
              const Icon = c.icon;
              return (
                <button
                  key={c.key}
                  onClick={() => setActive(c.key)}
                  className="group text-left bg-surface rounded-2xl border border-line p-5 flex flex-col gap-3 transition-[transform,border-color,box-shadow] hover:-translate-y-0.5 hover:border-brand-400 hover:shadow-md dark:hover:border-brand-600"
                >
                  <span className="flex items-center justify-between">
                    <span className="h-11 w-11 rounded-xl bg-brand-50 dark:bg-brand-900/30 flex items-center justify-center text-brand-600 dark:text-brand-300 group-hover:bg-brand-600 group-hover:text-white transition-colors">
                      <Icon size={20} />
                    </span>
                    <span aria-hidden className="text-muted group-hover:text-brand-600 group-hover:translate-x-1 transition-transform">→</span>
                  </span>
                  <span className="block">
                    <span className="block font-semibold text-ink">{c.label}</span>
                    <span className="block text-sm text-muted mt-0.5">{c.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

const START_LABEL = 'Invest at the start of each month (as Groww and most SIP calculators do)';

function SipCalculator() {
  const [monthly, setMonthly] = useState('10000');
  const [rate, setRate] = useState('12');
  const [yrs, setYrs] = useState('10');
  const [stepUp, setStepUp] = useState('0');
  const [inflation, setInflation] = useState('6');
  const [atStart, setAtStart] = useState(true);

  const r = useMemo(
    () => calc.sip(calc.num(monthly), calc.pct(rate), calc.years(yrs), calc.pct(stepUp), atStart),
    [monthly, rate, yrs, stepUp, atStart],
  );
  const rows = useDeferredValue(r.rows);
  const today = r.value / Math.pow(1 + calc.pct(inflation), calc.years(yrs));

  return (
    <Layout
      inputs={
        <Panel title="SIP details">
          <NumberField label="Monthly investment" required rupees value={monthly} onChange={setMonthly} min={500} max={200000} step={500} />
          <NumberField label="Expected annual return (%)" required value={rate} onChange={setRate} min={1} max={30} step={0.5} />
          <NumberField label="Duration (years)" required value={yrs} onChange={setYrs} min={1} max={40} />
          <NumberField label="Yearly step-up (%)" value={stepUp} onChange={setStepUp} min={0} max={25} />
          <NumberField label="Inflation (%)" value={inflation} onChange={setInflation} />
          <Toggle checked={atStart} onChange={setAtStart} label={START_LABEL} />
        </Panel>
      }
    >
      <Stats
        items={[
          { label: 'Maturity value', value: money(r.value), accent: true, hint: `In today's money: ${money(today)}` },
          { label: 'Invested', value: money(r.invested) },
          { label: 'Estimated returns', value: money(r.value - r.invested) },
        ]}
      />
      <Panel>
        <SplitBar a={{ label: 'Invested', value: r.invested }} b={{ label: 'Returns', value: r.value - r.invested }} />
        <GrowthChart x={rows.map((d) => d.year)} series={[{ label: 'Value', values: rows.map((d) => d.value) }, { label: 'Invested', values: rows.map((d) => d.invested), dashed: true }]} />
      </Panel>
      <YearTable fileName="sip" head={['Year', 'Invested', 'Value']} rows={rows.slice(1).map((d) => [d.year, d.invested, d.value])} />
    </Layout>
  );
}

/** Shared results for the two single-deposit calculators (lumpsum and FD). */
function DepositResult({ principal, value, rows, gainLabel, extra, fileName }: {
  principal: number;
  value: number;
  rows: calc.Row[];
  gainLabel: string;
  extra?: string;
  fileName: string;
}) {
  return (
    <>
      <Stats
        items={[
          { label: 'Maturity value', value: money(value), accent: true, hint: extra },
          { label: 'Invested', value: money(principal) },
          { label: gainLabel, value: money(value - principal) },
        ]}
      />
      <Panel>
        <SplitBar a={{ label: 'Invested', value: principal }} b={{ label: gainLabel, value: value - principal }} />
        <GrowthChart x={rows.map((d) => d.year)} series={[{ label: 'Value', values: rows.map((d) => d.value) }, { label: 'Invested', values: rows.map((d) => d.invested), dashed: true }]} />
      </Panel>
      <YearTable fileName={fileName} head={['Year', 'Invested', 'Value']} rows={rows.slice(1).map((d) => [d.year, d.invested, d.value])} />
    </>
  );
}

function LumpsumCalculator() {
  const [principal, setPrincipal] = useState('100000');
  const [rate, setRate] = useState('12');
  const [yrs, setYrs] = useState('10');
  const [inflation, setInflation] = useState('6');
  const P = calc.num(principal);
  const r = useMemo(() => calc.compound(P, calc.pct(rate), calc.years(yrs), 1), [P, rate, yrs]);
  const today = r.value / Math.pow(1 + calc.pct(inflation), calc.years(yrs));

  return (
    <Layout
      inputs={
        <Panel title="Lumpsum details">
          <NumberField label="Investment amount" required rupees value={principal} onChange={setPrincipal} min={5000} max={10000000} step={5000} />
          <NumberField label="Expected annual return (%)" required value={rate} onChange={setRate} min={1} max={30} step={0.5} />
          <NumberField label="Duration (years)" required value={yrs} onChange={setYrs} min={1} max={40} />
          <NumberField label="Inflation (%)" value={inflation} onChange={setInflation} />
        </Panel>
      }
    >
      <DepositResult fileName="lumpsum" principal={P} value={r.value} rows={r.rows} gainLabel="Estimated returns" extra={`In today's money: ${money(today)}`} />
    </Layout>
  );
}

function FdCalculator() {
  const [principal, setPrincipal] = useState('100000');
  const [rate, setRate] = useState('7');
  const [yrs, setYrs] = useState('5');
  const [compounding, setCompounding] = useState('4');
  const P = calc.num(principal);
  const c = Number(compounding);
  const r = useMemo(() => calc.compound(P, calc.pct(rate), calc.years(yrs), c), [P, rate, yrs, c]);
  const effective = (Math.pow(1 + calc.pct(rate) / c, c) - 1) * 100;

  return (
    <Layout
      inputs={
        <Panel title="Fixed deposit details">
          <NumberField label="Deposit amount" required rupees value={principal} onChange={setPrincipal} min={5000} max={5000000} step={5000} />
          <NumberField label="Interest rate (% p.a.)" required value={rate} onChange={setRate} min={1} max={12} step={0.05} />
          <NumberField label="Tenure (years)" required value={yrs} onChange={setYrs} min={1} max={10} step={0.5} />
          <Field label="Compounding">
            <CustomSelect
              value={compounding}
              onChange={setCompounding}
              className={inputClasses}
              options={[
                { value: '1', label: 'Annually' },
                { value: '2', label: 'Half-Yearly' },
                { value: '4', label: 'Quarterly' },
                { value: '12', label: 'Monthly' },
              ]}
            />
          </Field>
        </Panel>
      }
    >
      <DepositResult fileName="fd" principal={P} value={r.value} rows={r.rows} gainLabel="Interest" extra={`Effective yield ${effective.toFixed(2)}% a year`} />
    </Layout>
  );
}

interface PhaseInput {
  id: number;
  amount: string;
  from: string;
  to: string;
}

function PhasedCalculator() {
  const [phases, setPhases] = useState<PhaseInput[]>([
    { id: 1, amount: '1000', from: '0', to: '3' },
    { id: 2, amount: '5000', from: '3', to: '13' },
    { id: 3, amount: '10000', from: '13', to: '20' },
  ]);
  const [rate, setRate] = useState('12');
  const [atStart, setAtStart] = useState(true);

  const addPhase = () =>
    setPhases((prev) => [
      ...prev,
      { id: Math.max(0, ...prev.map((p) => p.id)) + 1, amount: '', from: prev[prev.length - 1]?.to ?? '0', to: '' },
    ]);
  const updatePhase = (id: number, field: 'amount' | 'from' | 'to', value: string) =>
    setPhases((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));

  const r = useMemo(
    () => calc.phased(phases.map((p) => ({ amount: calc.num(p.amount), from: calc.years(p.from), to: calc.years(p.to) })), calc.pct(rate), atStart),
    [phases, rate, atStart],
  );
  const rows = useDeferredValue(r.rows);
  const totalYears = Number(r.totalYears.toFixed(2));

  return (
    <Layout
      inputs={
        <Panel title="Investment phases">
          <p className="text-xs text-muted -mt-2">
            Years are counted from today: 0 to 3 is the first three years, 3 to 13 the next ten. Everything compounds in one fund.
          </p>
          <div className="space-y-2">
            {phases.map((p, i) => (
              <div key={p.id} className="flex items-end gap-2">
                <div className="flex-1 min-w-0">
                  <Field label={i === 0 ? 'Monthly amount' : ''}>
                    <input type="number" placeholder="Amount" value={p.amount} onChange={(e) => updatePhase(p.id, 'amount', e.target.value)} className={inputClasses} />
                  </Field>
                </div>
                <Field label={i === 0 ? 'From' : ''}>
                  <input type="number" placeholder="From" value={p.from} onChange={(e) => updatePhase(p.id, 'from', e.target.value)} className={`${inputClassesFit} w-16`} />
                </Field>
                <Field label={i === 0 ? 'To' : ''}>
                  <input type="number" placeholder="To" value={p.to} onChange={(e) => updatePhase(p.id, 'to', e.target.value)} className={`${inputClassesFit} w-16`} />
                </Field>
                <button
                  type="button"
                  onClick={() => {
                    void confirmAction({ title: 'Remove this phase?', confirmLabel: 'Remove' }).then((ok) => {
                      if (ok) setPhases((prev) => prev.filter((x) => x.id !== p.id));
                    });
                  }}
                  disabled={phases.length <= 1}
                  className="h-10 sm:h-9 w-9 shrink-0 rounded-lg border border-line flex items-center justify-center text-red-500 hover:border-red-300 disabled:opacity-30"
                  aria-label="Remove phase"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
          <button type="button" onClick={addPhase} className="flex items-center gap-1.5 text-sm font-medium text-brand-600 dark:text-brand-300">
            <Plus size={16} /> Add another phase
          </button>
          {r.overlap && <p className="text-xs text-red-500">Some phases overlap. In those months only the phase listed first is counted.</p>}
          {r.idle > 0 && <p className="text-xs text-amber-600">{r.idle} months fall in no phase, so nothing is invested then.</p>}
          <NumberField label="Expected annual return (%)" required value={rate} onChange={setRate} min={1} max={30} step={0.5} />
          <Toggle checked={atStart} onChange={setAtStart} label={START_LABEL} />
        </Panel>
      }
    >
      <Stats
        items={[
          { label: `Value after ${totalYears} years`, value: money(r.value), accent: true },
          { label: 'Total invested', value: money(r.invested) },
          { label: 'Estimated gain', value: money(r.value - r.invested) },
        ]}
      />
      <Panel>
        <SplitBar a={{ label: 'Invested', value: r.invested }} b={{ label: 'Gain', value: r.value - r.invested }} />
        <GrowthChart x={rows.map((d) => d.year)} series={[{ label: 'Value', values: rows.map((d) => d.value) }, { label: 'Invested', values: rows.map((d) => d.invested), dashed: true }]} />
        {r.phases.map((p, i) => (
          <div key={i} className="flex flex-wrap items-center justify-between gap-2 text-sm border-t border-line-soft pt-2">
            <span className="text-muted">Year {p.from}–{p.to}: {money(p.amount)}/mo</span>
            <span className="font-medium text-ink">{money(p.amount * p.months)} invested</span>
          </div>
        ))}
      </Panel>
      <YearTable fileName="phased" head={['Year', 'Invested', 'Value']} rows={rows.slice(1).map((d) => [d.year, d.invested, d.value])} />
    </Layout>
  );
}

function CagrCalculator() {
  const [initial, setInitial] = useState('100000');
  const [final, setFinal] = useState('200000');
  const [yrs, setYrs] = useState('5');
  const I = calc.num(initial);
  const F = calc.num(final);
  const n = calc.years(yrs);
  const rate = I > 0 && n > 0 && final !== '' ? Math.pow(F / I, 1 / n) - 1 : null;
  const rows = useMemo(() => (rate === null ? [] : calc.compound(I, rate, n, 1).rows), [I, n, rate]);

  return (
    <Layout
      inputs={
        <Panel title="CAGR details">
          <NumberField label="Initial value" required rupees value={initial} onChange={setInitial} />
          <NumberField label="Final value" required rupees value={final} onChange={setFinal} />
          <NumberField label="Duration (years)" required value={yrs} onChange={setYrs} min={1} max={30} step={0.5} />
        </Panel>
      }
    >
      <Stats
        items={[
          { label: 'CAGR', value: rate === null ? '—' : `${(rate * 100).toFixed(2)}%`, accent: true, hint: rate === null ? 'Enter a starting value and duration' : undefined },
          { label: 'Total return', value: I > 0 ? `${(((F - I) / I) * 100).toFixed(2)}%` : '—' },
          { label: 'Gain', value: money(F - I) },
        ]}
      />
      {rows.length > 1 && (
        <Panel>
          <GrowthChart x={rows.map((d) => d.year)} series={[{ label: 'Value', values: rows.map((d) => d.value) }]} />
        </Panel>
      )}
    </Layout>
  );
}

function EmiCalculator() {
  const [principal, setPrincipal] = useState('2500000');
  const [rate, setRate] = useState('9');
  const [yrs, setYrs] = useState('20');
  const P = calc.num(principal);
  const r = useMemo(() => calc.emiSchedule(P, calc.pct(rate), calc.years(yrs) * 12), [P, rate, yrs]);
  const rows = useDeferredValue(r.rows);

  return (
    <Layout
      inputs={
        <Panel title="Loan details">
          <NumberField label="Loan amount" required rupees value={principal} onChange={setPrincipal} min={50000} max={20000000} step={50000} />
          <NumberField label="Interest rate (% p.a.)" required value={rate} onChange={setRate} min={0} max={24} step={0.05} />
          <NumberField label="Tenure (years)" required value={yrs} onChange={setYrs} min={1} max={30} />
          <p className="text-xs text-muted">
            EMI = P × r × (1 + r)<sup>n</sup> ÷ ((1 + r)<sup>n</sup> − 1), with r = annual rate ÷ 12 and n = months.
          </p>
        </Panel>
      }
    >
      <Stats
        items={[
          { label: 'Monthly EMI', value: money(r.emi), accent: true },
          { label: 'Total interest', value: money(r.totalInterest) },
          { label: 'Total payment', value: money(r.totalPayment) },
        ]}
      />
      {rows.length > 1 && (
        <Panel>
          <SplitBar a={{ label: 'Principal', value: P }} b={{ label: 'Interest', value: r.totalInterest }} />
          <GrowthChart x={rows.map((d) => d.year)} series={[{ label: 'Loan balance', values: rows.map((d) => d.balance) }]} />
        </Panel>
      )}
      <YearTable fileName="emi" head={['Year', 'Principal paid', 'Interest paid', 'Balance']} rows={rows.slice(1).map((d) => [d.year, d.principalPaid, d.interestPaid, d.balance])} />
    </Layout>
  );
}

const PLANNER_TYPES: { key: LoanKind; label: string; amount: string; rate: string; years: string }[] = [
  { key: 'home_loan', label: 'Home Loan', amount: '5000000', rate: '8.5', years: '20' },
  { key: 'car_loan', label: 'Vehicle Loan', amount: '800000', rate: '9', years: '5' },
  { key: 'personal_loan', label: 'Personal Loan', amount: '300000', rate: '13', years: '3' },
  { key: 'education_loan', label: 'Education Loan', amount: '1500000', rate: '10', years: '7' },
  { key: 'gold_loan', label: 'Gold Loan', amount: '300000', rate: '11', years: '1' },
  { key: 'business_loan', label: 'Business Loan', amount: '1000000', rate: '14', years: '5' },
  { key: 'friends_family', label: 'Friends / Family', amount: '100000', rate: '12', years: '1' },
  { key: 'credit_card', label: 'Credit Card', amount: '100000', rate: '42', years: '1' },
  { key: 'line_of_credit', label: 'Line of Credit', amount: '200000', rate: '12', years: '1' },
  { key: 'other_liability', label: 'Other Liability', amount: '100000', rate: '0', years: '1' },
];

function LoanPlannerCalculator() {
  const [kind, setKind] = useState<LoanKind>('home_loan');
  const preset = PLANNER_TYPES.find((t) => t.key === kind)!;
  const [amount, setAmount] = useState(preset.amount);
  const [rate, setRate] = useState(preset.rate);
  const [years, setYears] = useState(preset.years);
  const [details, setDetails] = useState<LoanDetails>({ taxSlab: 30 });

  const pick = (k: LoanKind) => {
    const t = PLANNER_TYPES.find((x) => x.key === k)!;
    setKind(k);
    setAmount(t.amount);
    setRate(t.rate);
    setYears(t.years);
    setDetails(k === 'education_loan' ? { courseMonths: 24, taxSlab: 30 } : { taxSlab: 30 });
  };

  const months = Math.round((Number(years) || 0) * 12);
  const emi = emiFor(Number(amount) || 0, Number(rate) || 0, months);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {PLANNER_TYPES.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => pick(t.key)}
            className={`rounded-xl border px-3 py-2.5 text-sm font-medium text-left transition-colors ${
              kind === t.key ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-900/30 text-ink' : 'border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="bg-surface rounded-2xl border border-line p-5 sm:p-7 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Loan Amount" required>
            <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClasses} />
          </Field>
          <Field label="Interest Rate (% p.a.)" required>
            <input type="number" value={rate} onChange={(e) => setRate(e.target.value)} className={inputClasses} />
          </Field>
          <Field label="Tenure (Years)" required>
            <input type="number" value={years} onChange={(e) => setYears(e.target.value)} className={inputClasses} />
          </Field>
        </div>
        <p className="text-sm text-muted">
          {kind === 'credit_card' || kind === 'line_of_credit' ? 'Monthly payment to clear it' : 'Monthly EMI'}: <span className="font-semibold text-brand-600 dark:text-brand-300">{money(emi)}</span>
        </p>
        <Suspense fallback={<p className="text-sm text-muted">Loading loan details…</p>}>
        <LoanInsights
          kind={kind}
          outstanding={Number(amount) || 0}
          rate={Number(rate) || 0}
          emi={kind === 'credit_card' || kind === 'line_of_credit' ? undefined : emi}
          currency="INR"
          details={{ tenureMonths: months, ...details }}
          onChange={setDetails}
        />
        </Suspense>
      </div>
    </div>
  );
}

interface Cashflow {
  id: number;
  date: string;
  amount: string;
}

/** The same day `months` months before today (yyyy-mm-dd). */
function monthsAgo(months: number): string {
  const d = new Date();
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() - months);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return toIsoDate(d);
}

function XirrCalculator() {
  const [flows, setFlows] = useState<Cashflow[]>(() => [{ id: 1, date: monthsAgo(12), amount: '-100000' }]);
  const [currentValue, setCurrentValue] = useState('130000');
  const [currentDate, setCurrentDate] = useState(() => toIsoDate());

  const nextId = (list: Cashflow[]) => Math.max(0, ...list.map((f) => f.id)) + 1;
  const addFlow = () => setFlows((prev) => [...prev, { id: nextId(prev), date: toIsoDate(), amount: '-10000' }]);
  const addMonthly = () =>
    setFlows((prev) => {
      const first = nextId(prev);
      return [...prev, ...Array.from({ length: 12 }, (_, i) => ({ id: first + i, date: monthsAgo(12 - i), amount: '-10000' }))];
    });
  const updateFlow = (id: number, patch: Partial<Cashflow>) =>
    setFlows((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));

  const used = flows.filter((f) => f.date && Number(f.amount));
  // Same solver as every other XIRR in the app. The date strings go in as they are (local days).
  const rate = solveXirr([
    ...used.map((f) => ({ date: f.date, amount: Number(f.amount) })),
    { date: currentDate, amount: Number(currentValue) || 0 },
  ]);
  const invested = used.reduce((s, f) => s + Math.max(0, -Number(f.amount)), 0);
  const received = used.reduce((s, f) => s + Math.max(0, Number(f.amount)), 0) + (Number(currentValue) || 0);

  return (
    <Layout
      inputs={
        <Panel title="Cash flows">
          <p className="text-xs text-muted -mt-2">Money you invested is negative. Money you took out is positive.</p>
          <div className="space-y-2 max-h-80 overflow-y-auto p-0.5">
            {flows.map((f) => (
              <div key={f.id} className="flex items-center gap-2">
                <DateInput value={f.date} onChange={(v) => updateFlow(f.id, { date: v })} className={inputClasses} />
                <input type="number" value={f.amount} onChange={(e) => updateFlow(f.id, { amount: e.target.value })} className={inputClasses} placeholder="Amount" />
                <button
                  type="button"
                  aria-label="Remove cash flow"
                  onClick={async () => {
                    if (await confirmAction({ title: 'Remove this item?', confirmLabel: 'Remove' })) setFlows((prev) => prev.filter((x) => x.id !== f.id));
                  }}
                  disabled={flows.length === 1}
                  className="text-muted hover:text-red-500 disabled:opacity-30 shrink-0 text-sm px-1"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-4 text-sm font-medium text-brand-600 dark:text-brand-300">
            <button type="button" onClick={addFlow}>+ Add cash flow</button>
            <button type="button" onClick={addMonthly}>+ Add 12 monthly SIPs</button>
          </div>
          <div className="pt-3 border-t border-line-soft space-y-3">
            <NumberField label="Current value (positive)" required rupees value={currentValue} onChange={setCurrentValue} />
            <Field label="As of date" required>
              <DateInput value={currentDate} onChange={setCurrentDate} className={inputClasses} />
            </Field>
          </div>
        </Panel>
      }
    >
      <Stats
        items={[
          { label: 'XIRR (a year)', value: rate !== null ? `${(rate * 100).toFixed(2)}%` : '—', accent: true, hint: rate === null ? 'Needs money in and money back on different dates' : undefined },
          { label: 'Invested', value: money(invested) },
          { label: 'Gain', value: money(received - invested), hint: invested > 0 ? `${(((received - invested) / invested) * 100).toFixed(2)}% overall` : undefined },
        ]}
      />
      <p className="text-xs text-muted">Worked out the same way as XIRR in Excel and Google Sheets (actual days ÷ 365).</p>
    </Layout>
  );
}

function SwpCalculator() {
  const [corpus, setCorpus] = useState('5000000');
  const [withdrawal, setWithdrawal] = useState('30000');
  const [returnRate, setReturnRate] = useState('8');
  const [inflation, setInflation] = useState('6');
  const [target, setTarget] = useState('25');

  const r = useMemo(
    () => calc.swp(calc.num(corpus), calc.num(withdrawal), calc.pct(returnRate), calc.pct(inflation)),
    [corpus, withdrawal, returnRate, inflation],
  );
  const rows = useDeferredValue(r.rows);
  const goalYears = Math.round(Math.min(50, calc.num(target)));
  const safe = calc.swpMaxWithdrawal(calc.num(corpus), calc.pct(returnRate), calc.pct(inflation), goalYears);

  return (
    <Layout
      inputs={
        <Panel title="Withdrawal plan">
          <NumberField label="Starting corpus" required rupees value={corpus} onChange={setCorpus} min={100000} max={50000000} step={100000} />
          <NumberField label="Monthly withdrawal (first year)" required rupees value={withdrawal} onChange={setWithdrawal} min={1000} max={500000} step={1000} />
          <NumberField label="Expected annual return (%)" required value={returnRate} onChange={setReturnRate} min={1} max={20} step={0.5} />
          <NumberField label="Inflation (%, withdrawal rises yearly)" value={inflation} onChange={setInflation} min={0} max={12} step={0.5} />
          <NumberField label="I want it to last (years)" value={target} onChange={setTarget} min={5} max={50} />
        </Panel>
      }
    >
      <Stats
        items={[
          r.depleted
            ? { label: 'Corpus lasts', value: `${Math.floor(r.lasted)} yr ${Math.round((r.lasted % 1) * 12)} mo`, accent: true }
            : { label: 'Balance after 50 years', value: money(r.balance), accent: true, hint: 'Outlasts the 50-year window' },
          { label: 'Total withdrawn', value: money(r.total) },
          { label: `Withdraw up to (${goalYears} years)`, value: goalYears ? `${money(safe)}/mo` : '—' },
        ]}
      />
      <Panel>
        <GrowthChart x={rows.map((d) => d.year)} series={[{ label: 'Balance', values: rows.map((d) => d.value) }]} />
      </Panel>
      <YearTable fileName="swp" head={['Year', 'Total withdrawn', 'Balance']} rows={rows.slice(1).map((d) => [d.year, d.withdrawn, d.value])} />
    </Layout>
  );
}

function GoalCalculator() {
  const [target, setTarget] = useState('10000000');
  const [yrs, setYrs] = useState('15');
  const [rate, setRate] = useState('12');
  const [savings, setSavings] = useState('0');
  const [stepUp, setStepUp] = useState('0');
  const [inflation, setInflation] = useState('0');
  const [atStart, setAtStart] = useState(true);

  const n = calc.years(yrs);
  const goal = calc.num(target) * Math.pow(1 + calc.pct(inflation), n);
  const grown = calc.compound(calc.num(savings), calc.pct(rate), n, 1).value;
  const shortfall = Math.max(0, goal - grown);
  const factor = calc.sip(1, calc.pct(rate), n, calc.pct(stepUp), atStart).value;
  const monthly = factor > 0 ? shortfall / factor : 0;
  const plan = calc.sip(monthly, calc.pct(rate), n, calc.pct(stepUp), atStart);
  const rows = plan.rows.map((d) => ({ ...d, value: d.value + calc.compound(calc.num(savings), calc.pct(rate), d.year, 1).value, invested: d.invested + calc.num(savings) }));

  return (
    <Layout
      inputs={
        <Panel title="Your goal">
          <NumberField label="Target amount" required rupees value={target} onChange={setTarget} min={100000} max={100000000} step={100000} />
          <NumberField label="Years to reach it" required value={yrs} onChange={setYrs} min={1} max={40} />
          <NumberField label="Expected annual return (%)" required value={rate} onChange={setRate} min={1} max={30} step={0.5} />
          <NumberField label="Already saved for this" rupees value={savings} onChange={setSavings} />
          <NumberField label="Yearly SIP step-up (%)" value={stepUp} onChange={setStepUp} />
          <NumberField label="Inflation on the target (%)" value={inflation} onChange={setInflation} />
          <Toggle checked={atStart} onChange={setAtStart} label={START_LABEL} />
        </Panel>
      }
    >
      <Stats
        items={[
          { label: stepUp && Number(stepUp) ? 'SIP needed (first year)' : 'Monthly SIP needed', value: money(monthly), accent: true },
          { label: 'Target at the end', value: money(goal) },
          { label: 'Or invest once today', value: money(Math.max(0, goal / Math.pow(1 + calc.pct(rate), n) - calc.num(savings))) },
        ]}
      />
      {n <= 0 && <p className="text-sm text-red-500">Enter how many years you have.</p>}
      <Panel>
        <GrowthChart x={rows.map((d) => d.year)} series={[{ label: 'Value', values: rows.map((d) => d.value) }, { label: 'Invested', values: rows.map((d) => d.invested), dashed: true }]} />
      </Panel>
      <YearTable fileName="goal" head={['Year', 'Invested', 'Value']} rows={rows.slice(1).map((d) => [d.year, d.invested, d.value])} />
    </Layout>
  );
}

function RetirementCalculator() {
  const [v, setV] = useState({
    age: '30', retireAge: '60', life: '85', monthlyExpense: '50000',
    inflation: '6', preReturn: '12', postReturn: '7', savings: '500000',
  });
  const set = (k: keyof typeof v) => (value: string) => setV((prev) => ({ ...prev, [k]: value }));
  const [atStart, setAtStart] = useState(true);

  const r = useMemo(
    () =>
      calc.retirement({
        age: calc.num(v.age),
        retireAge: calc.num(v.retireAge),
        life: calc.num(v.life),
        monthlyExpense: calc.num(v.monthlyExpense),
        inflation: calc.pct(v.inflation),
        preReturn: calc.pct(v.preReturn),
        postReturn: calc.pct(v.postReturn),
        savings: calc.num(v.savings),
        atStart,
      }),
    [v, atStart],
  );
  const rows = useDeferredValue(r.rows);

  return (
    <Layout
      inputs={
        <Panel title="Your plan">
          <div className="grid grid-cols-3 gap-3">
            <NumberField label="Age now" required value={v.age} onChange={set('age')} />
            <NumberField label="Retire at" required value={v.retireAge} onChange={set('retireAge')} />
            <NumberField label="Live to" required value={v.life} onChange={set('life')} />
          </div>
          <NumberField label="Current monthly expense" required rupees value={v.monthlyExpense} onChange={set('monthlyExpense')} min={10000} max={500000} step={5000} />
          <NumberField label="Current retirement savings" rupees value={v.savings} onChange={set('savings')} />
          <NumberField label="Inflation (%)" value={v.inflation} onChange={set('inflation')} />
          <NumberField label="Return before retirement (%)" value={v.preReturn} onChange={set('preReturn')} />
          <NumberField label="Return after retirement (%)" value={v.postReturn} onChange={set('postReturn')} />
          <Toggle checked={atStart} onChange={setAtStart} label={START_LABEL} />
        </Panel>
      }
    >
      {r.retired <= 0 && <p className="text-sm text-red-500">“Live to” must be higher than the retirement age.</p>}
      {r.toGo <= 0 && r.shortfall > 0 && (
        <p className="text-sm text-red-500">No years left to invest: you need {money(r.shortfall)} more today.</p>
      )}
      <Stats
        items={[
          { label: 'Corpus needed', value: money(r.corpus), accent: true },
          { label: 'Monthly SIP needed', value: r.toGo > 0 ? money(r.monthlySip) : '—' },
          { label: 'Monthly expense at retirement', value: money(r.expense), hint: `Savings grow to ${money(r.savingsAtRetirement)}` },
        ]}
      />
      <Panel>
        <p className="text-xs text-muted">Corpus left through retirement, with expenses rising with inflation.</p>
        <GrowthChart x={rows.map((d) => d.year)} series={[{ label: 'Corpus', values: rows.map((d) => d.value) }]} />
      </Panel>
      <YearTable fileName="retirement" head={['Year', 'Corpus left']} rows={rows.slice(1).map((d) => [d.year, d.value])} />
    </Layout>
  );
}
