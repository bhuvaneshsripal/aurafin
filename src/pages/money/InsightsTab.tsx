import { exportSheet } from '../../utils/exportSheet';
import { useMemo, useState } from 'react';
import { hideNumber } from '../../utils/privateFormat';
import {
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Sparkles,
  X,
  Download,
  Repeat,
  Zap,
  Info,
  Plus,
  Copy,
  Wallet,
  PiggyBank,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Modal from '../../components/Modal';
import { TransactionForm } from '../../components/QuickAddMenu';
import { toast } from '../../store/toastStore';
import { isViewOnly } from '../../utils/viewOnly';
import { notifyViewOnly } from '../../utils/viewOnlyNotice';
import {
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { useTransactionsStore } from '../../store/transactionsStore';
import { budgetKey } from '../../utils/budgetCategories';
import { useBudgetStore } from '../../store/budgetStore';
import { useSyncStatusStore } from '../../store/syncStatusStore';
import { useHouseholdProfilesStore } from '../../store/householdProfilesStore';
import { useUiStore } from '../../store/uiStore';
import { maskAmount, PRIVACY_DOTS } from '../../utils/currency';
import { formatDate, formatLocaleDate, toIsoMonth } from '../../utils/date';
import { savingsRateStatus, RISK_STYLES } from '../../utils/financialHealth';
import {
  buildPeriod,
  trendMonths,
  inRange,
  sumType,
  pctChange,
  shiftMonth,
  weekdayPattern,
  detectRecurring,
  detectUnusual,
  parseIso,
  addDays,
  type PeriodMode,
} from '../../utils/spendingInsights';
import Amount from '../../components/Amount';
import LoadingDots from '../../components/LoadingDots';
import { chart } from '../../components/ui/chartTheme';
import { cn } from '../../components/ui/cn';
import ConcentricRings from '../../components/ui/ConcentricRings';
import type { Transaction, TransactionType } from '../../types';

const COLORS = ['#16a35d', '#3b82f6', '#f5b942', '#f97316', '#8b5cf6', '#ef4444', '#4ade93', '#94a3b8', '#0ea5e9', '#64748b'];
const ORANGE = '#f97316';

const MODE_ITEMS: { key: PeriodMode; label: string }[] = [
  { key: 'month', label: 'This Month' },
  { key: '3m', label: 'Last 3 Months' },
  { key: '6m', label: 'Last 6 Months' },
  { key: '12m', label: 'Last 12 Months' },
  { key: 'fy', label: 'Financial Year' },
  { key: 'ytd', label: 'Year to Date' },
  { key: 'custom', label: 'Custom Dates' },
];

type Section = 'overview' | 'categories' | 'trends' | 'bills';
const SECTIONS: { key: Section; label: string }[] = [
  { key: 'overview', label: 'Money Overview' },
  { key: 'categories', label: 'Spending Categories' },
  { key: 'trends', label: 'Charts & Trends' },
  { key: 'bills', label: 'Bills & Big Spends' },
];

const GOALS = [10, 20, 30, 50];
const GOAL_KEY = 'aurafin.insights.savingsGoal';
const readGoal = () => {
  try {
    const v = Number(localStorage.getItem(GOAL_KEY));
    return GOALS.includes(v) ? v : 20;
  } catch {
    return 20;
  }
};

/** Same filled buttons as the Note and Valuation filters. */
function Chips<T extends string | number>({ items, value, onChange, label }: { items: { key: T; label: string }[]; value: T; onChange: (k: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full items-center gap-2 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          aria-pressed={value === it.key}
          onClick={() => onChange(it.key)}
          className={cn(
            '!rounded-md inline-flex h-8 shrink-0 items-center border px-3.5 text-xs font-semibold transition-colors',
            value === it.key ? 'border-transparent bg-brand-600 text-white dark:bg-brand-500' : 'border-line bg-surface text-muted hover:bg-surface-hover',
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

const actionCls =
  'tap-scale inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-center text-xs leading-tight sm:min-h-10 sm:text-sm [&>svg]:shrink-0 font-semibold text-ink shadow-card transition-colors hover:bg-surface-hover disabled:opacity-40';

function monthLabel(month: string, short = false) {
  const [y, m] = month.split('-').map(Number);
  return formatLocaleDate(new Date(y, m - 1, 1), 'en-IN', short ? { month: 'short' } : { month: 'long', year: 'numeric' });
}

function rangeLabel(start: string, end: string) {
  return `${formatDate(start)} – ${formatDate(end)}`;
}

const catKey = (c: string) => budgetKey(c);
const isInr = (t: { currency?: string }) => !t.currency || t.currency === 'INR';
const compact = (n: number) =>
  Math.abs(n) >= 1e7 ? `${(n / 1e7).toFixed(1)}Cr` : Math.abs(n) >= 1e5 ? `${(n / 1e5).toFixed(1)}L` : Math.abs(n) >= 1e3 ? `${(n / 1e3).toFixed(0)}k` : String(Math.round(n));

const pctText = (n: number) => (Math.abs(n) > 999 ? '>999%' : `${Math.abs(n).toFixed(0)}%`);

function Delta({ pct, goodWhenDown, label }: { pct: number | undefined; goodWhenDown?: boolean; label: string }) {
  if (pct === undefined || !Number.isFinite(pct)) return <p className="text-xs text-muted">No data {label}</p>;
  const up = pct >= 0;
  const good = Math.abs(pct) < 0.5 ? true : goodWhenDown ? !up : up;
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-xs font-medium', good ? 'text-positive' : 'text-negative')}>
      {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
      {hideNumber(pctText(pct))} vs {label}
    </span>
  );
}

function groupByCategory(list: Transaction[], type: TransactionType) {
  const map = new Map<string, { name: string; value: number; count: number }>();
  for (const t of list) {
    if (t.type !== type) continue;
    const k = catKey(t.category);
    const e = map.get(k);
    if (e) {
      e.value += t.amount;
      e.count += 1;
    } else map.set(k, { name: t.category, value: t.amount, count: 1 });
  }
  return map;
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('bg-surface rounded-2xl border border-line p-4 shadow-card sm:p-5', className)}>{children}</div>;
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="text-sm font-semibold text-ink font-numeric">{value}</p>
      {sub && <p className="text-[11px] text-muted">{sub}</p>}
    </div>
  );
}

export default function InsightsTab() {
  const allTransactions = useTransactionsStore((s) => s.transactions);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const budgetItems = useBudgetStore((s) => s.items);
  // Totals come from saved entries, not live prices, so show them as soon as the first
  // snapshot (cache or server) has arrived instead of flashing ₹0 while loading.
  const dataKnown = useSyncStatusStore((s) => !!s.loadedCollections['transactions']);
  const privacyMode = useUiStore((s) => s.privacyMode);

  const thisMonth = toIsoMonth();
  const [mode, setMode] = useState<PeriodMode>('month');
  const [anchor, setAnchor] = useState(thisMonth);
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [flow, setFlow] = useState<TransactionType>('expense');
  const [drill, setDrill] = useState<string | null>(null);
  const [showAllCats, setShowAllCats] = useState(false);

  const [section, setSection] = useState<Section>('overview');
  const [goal, setGoal] = useState(readGoal);
  const [adding, setAdding] = useState<TransactionType | null>(null);
  const navigate = useNavigate();

  const money = (v: number) => maskAmount(v, 'INR', privacyMode);

  const profileTx = useMemo(
    () => (activeProfileId ? allTransactions.filter((t) => t.profileId === activeProfileId) : allTransactions),
    [allTransactions, activeProfileId]
  );
  // The app keeps no exchange rates, so adding e.g. USD to INR would give a wrong total.
  // Only rupee entries are counted; the rest are flagged below.
  const transactions = useMemo(() => profileTx.filter(isInr), [profileTx]);

  const period = useMemo(
    () => buildPeriod(mode, anchor, customFrom, customTo),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, anchor, customFrom, customTo, thisMonth]
  );
  const single = mode === 'month';
  const cmpLabel = period.prevName;

  const periodTx = useMemo(() => transactions.filter((t) => inRange(t, period.start, period.end)), [transactions, period]);
  const prevTx = useMemo(() => transactions.filter((t) => inRange(t, period.prevStart, period.prevEnd)), [transactions, period]);
  const periodExpenses = useMemo(() => periodTx.filter((t) => t.type === 'expense'), [periodTx]);
  const otherCurrencyCount = useMemo(
    () => profileTx.filter((t) => !isInr(t) && inRange(t, period.start, period.end)).length,
    [profileTx, period]
  );

  const income = sumType(periodTx, 'income');
  const expense = sumType(periodTx, 'expense');
  const net = income - expense;
  const prevIncome = sumType(prevTx, 'income');
  const prevExpense = sumType(prevTx, 'expense');
  const prevNet = prevIncome - prevExpense;
  const hasSpending = expense > 0;
  const savingsRate = income > 0 && hasSpending ? (net / income) * 100 : undefined;
  const monthsEquiv = Math.max(1, period.elapsed / 30.4375);

  // Budget: months of the period that have started (a budget for next month is not "planned" yet).
  const budgetMonths = useMemo(() => new Set(period.months.filter((m) => m <= thisMonth)), [period, thisMonth]);
  const budgetByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of budgetItems) {
      if (!budgetMonths.has(b.month) || (b.currency && b.currency !== 'INR')) continue;
      map.set(catKey(b.category), (map.get(catKey(b.category)) ?? 0) + b.amount);
    }
    return map;
  }, [budgetItems, budgetMonths]);
  const planned = useMemo(() => [...budgetByCat.values()].reduce((s, v) => s + v, 0), [budgetByCat]);
  const budgetUsedPct = planned > 0 ? (expense / planned) * 100 : undefined;

  // --- pace / forecast ------------------------------------------------------
  const avgPerDay = period.elapsed > 0 ? expense / period.elapsed : 0;
  const daysLeft = Math.max(0, period.totalDays - period.elapsed);
  const projected = single && period.partial && period.elapsed > 0 && hasSpending ? avgPerDay * period.totalDays : undefined;
  const safePerDay = single && period.partial && planned > 0 && daysLeft > 0 ? Math.max(0, planned - expense) / daysLeft : undefined;

  const daily = useMemo(() => {
    const arr = Array.from({ length: period.totalDays }, (_, i) => ({ day: i + 1, date: addDays(period.start, i), spent: 0 }));
    for (const t of periodExpenses) {
      const i = Math.round((parseIso(t.date).getTime() - parseIso(period.start).getTime()) / 86400000);
      if (arr[i]) arr[i].spent += t.amount;
    }
    return arr;
  }, [periodExpenses, period]);
  const elapsedDays = daily.slice(0, period.elapsed);
  const noSpendDays = hasSpending ? elapsedDays.filter((d) => d.spent === 0).length : 0;
  const peakDay = elapsedDays.reduce((a, b) => (b.spent > a.spent ? b : a), { day: 0, date: '', spent: 0 });
  const maxDaily = Math.max(0, ...daily.map((d) => d.spent));

  // --- trend ----------------------------------------------------------------
  const trend = useMemo(() => {
    const months = trendMonths(period);
    return months.map((m) => {
      const list = transactions.filter((t) => t.date.startsWith(m));
      const inc = sumType(list, 'income');
      const exp = sumType(list, 'expense');
      const budget = budgetItems.filter((b) => b.month === m && (!b.currency || b.currency === 'INR')).reduce((s, b) => s + b.amount, 0);
      return { month: m, label: monthLabel(m, true), income: inc, expense: exp, net: inc - exp, budget };
    });
  }, [transactions, budgetItems, period]);
  const trendHasData = trend.some((t) => t.income > 0 || t.expense > 0);
  const budgetedMonths = trend.filter((t) => t.budget > 0 && t.month <= thisMonth && (t.expense > 0 || t.month < thisMonth));
  const monthsUnderBudget = budgetedMonths.filter((t) => t.expense <= t.budget).length;

  // --- categories -----------------------------------------------------------
  const prevByCat = useMemo(() => groupByCategory(prevTx, flow), [prevTx, flow]);
  const byCategory = useMemo(() => {
    const cur = groupByCategory(periodTx, flow);
    const total = [...cur.values()].reduce((s, c) => s + c.value, 0);
    return [...cur.entries()]
      .map(([key, c]) => ({
        key,
        ...c,
        share: total > 0 ? (c.value / total) * 100 : 0,
        prev: prevByCat.get(key)?.value ?? 0,
        change: pctChange(c.value, prevByCat.get(key)?.value ?? 0),
        budget: flow === 'expense' ? budgetByCat.get(key) : undefined,
      }))
      .sort((a, b) => b.value - a.value);
  }, [periodTx, flow, prevByCat, budgetByCat]);
  const flowTotal = flow === 'expense' ? expense : income;
  const overBudget = byCategory.filter((c) => c.budget !== undefined && c.value > c.budget);
  const visibleCats = showAllCats ? byCategory : byCategory.slice(0, 8);

  // Biggest ₹ swings against the comparison period (spending only).
  const movers = useMemo(() => {
    const cur = groupByCategory(periodTx, 'expense');
    const prev = groupByCategory(prevTx, 'expense');
    const keys = new Set([...cur.keys(), ...prev.keys()]);
    const rows = [...keys].map((k) => {
      const c = cur.get(k);
      const p = prev.get(k);
      return { key: k, name: (c ?? p)!.name, cur: c?.value ?? 0, prev: p?.value ?? 0, diff: (c?.value ?? 0) - (p?.value ?? 0) };
    });
    return {
      up: rows.filter((r) => r.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 3),
      down: rows.filter((r) => r.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 3),
    };
  }, [periodTx, prevTx]);

  const drillTx = useMemo(
    () =>
      drill
        ? periodTx.filter((t) => t.type === flow && catKey(t.category) === drill).sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [drill, periodTx, flow]
  );

  const topExpenses = useMemo(() => [...periodExpenses].sort((a, b) => b.amount - a.amount).slice(0, 5), [periodExpenses]);

  // --- patterns -------------------------------------------------------------
  const weekdays = useMemo(() => weekdayPattern(periodExpenses, period.start, period.effEnd), [periodExpenses, period]);
  const maxWeekdayAvg = Math.max(0, ...weekdays.map((w) => w.avg));
  const weekendShare = expense > 0 ? ((weekdays[5].total + weekdays[6].total) / expense) * 100 : 0;
  const priciestWeekday = weekdays.reduce((a, b) => (b.avg > a.avg ? b : a), weekdays[0]);

  const allExpenses = useMemo(() => transactions.filter((t) => t.type === 'expense'), [transactions]);
  const recurring = useMemo(() => detectRecurring(allExpenses), [allExpenses]);
  const activeRecurring = recurring.filter((r) => r.active);
  const recurringMonthly = activeRecurring.reduce((s, r) => s + r.monthly, 0);
  const monthlyIncomeAvg = income / monthsEquiv;
  const unusual = useMemo(
    () => detectUnusual(periodExpenses, allExpenses.filter((t) => t.date.slice(0, 10) < period.start)),
    [periodExpenses, allExpenses, period.start]
  );

  // Heatmap (single-month view): Monday-first grid.
  const heatOffset = (parseIso(period.start).getDay() + 6) % 7;

  // Latest month that has anything logged, for the "nothing here" shortcut.
  const latestDataMonth = useMemo(() => {
    let best = '';
    for (const t of transactions) {
      const m = t.date.slice(0, 7);
      if (m <= thisMonth && m > best) best = m;
    }
    return best;
  }, [transactions, thisMonth]);

  // --- plain-language highlights -------------------------------------------
  const highlights = useMemo(() => {
    const out: { tone: 'good' | 'warn' | 'info'; text: string }[] = [];
    if (hasSpending && byCategory.length && flow === 'expense') {
      const top = byCategory[0];
      out.push({ tone: 'info', text: `${top.name} is your biggest expense — ${hideNumber(`${top.share.toFixed(0)}%`)} of spending in this period.` });
    }
    const riser = movers.up.find((r) => r.prev > 0 && r.diff >= 500 && r.diff / r.prev >= 0.25);
    if (riser) out.push({ tone: 'warn', text: `${riser.name} is up ${money(riser.diff)} (${hideNumber(pctText((riser.diff / riser.prev) * 100))}) compared with ${cmpLabel}.` });
    const faller = movers.down.find((r) => r.prev > 0 && -r.diff >= 500 && -r.diff / r.prev >= 0.25);
    if (faller) out.push({ tone: 'good', text: `You spent ${money(-faller.diff)} less on ${faller.name} than ${cmpLabel}.` });
    if (overBudget.length) {
      out.push({ tone: 'warn', text: `Over budget in ${overBudget.length} ${overBudget.length === 1 ? 'category' : 'categories'}: ${overBudget.slice(0, 3).map((c) => c.name).join(', ')}.` });
    }
    if (projected !== undefined && planned > 0) {
      out.push(
        projected > planned
          ? { tone: 'warn', text: `At this pace you'll spend about ${money(projected)} by month end — ${money(projected - planned)} over your ${money(planned)} budget.` }
          : { tone: 'good', text: `On track: about ${money(projected)} projected against a ${money(planned)} budget.` }
      );
    }
    if (savingsRate !== undefined) {
      out.push(
        savingsRate >= 20
          ? { tone: 'good', text: `You're saving ${hideNumber(`${savingsRate.toFixed(0)}%`)} of your income in this period.` }
          : savingsRate < 0
            ? { tone: 'warn', text: `Spending is ${money(-net)} more than income in this period.` }
            : { tone: 'info', text: `Savings rate is ${hideNumber(`${savingsRate.toFixed(0)}%`)} — the common target is 20% or more.` }
      );
    } else if (income > 0 && !hasSpending) {
      out.push({ tone: 'info', text: 'Income is logged but no spending yet, so a savings rate can’t be worked out. Add your expenses to see it.' });
    }
    if (period.elapsed >= 7 && noSpendDays >= 3) out.push({ tone: 'good', text: `${noSpendDays} no-spend days so far.` });
    if (recurringMonthly > 0 && monthlyIncomeAvg > 0) {
      out.push({ tone: 'info', text: `Recurring bills come to about ${money(recurringMonthly)} a month — ${hideNumber(`${((recurringMonthly / monthlyIncomeAvg) * 100).toFixed(0)}%`)} of your income.` });
    }
    if (unusual.length) out.push({ tone: 'warn', text: `${unusual.length} ${unusual.length === 1 ? 'expense is' : 'expenses are'} much larger than usual for ${unusual.length === 1 ? 'its category' : 'their categories'}.` });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byCategory, movers, overBudget, projected, planned, savingsRate, net, noSpendDays, period, income, hasSpending, recurringMonthly, monthlyIncomeAvg, unusual, flow, cmpLabel, privacyMode]);

  const tooltipMoney = (v: unknown) => money(Number(v) || 0);

  const onPickMonth = (m: string) => {
    setMode('month');
    setAnchor(m);
    setDrill(null);
  };

  const exportSummary = async () => {
    const rows: Record<string, unknown>[] = [
      ...byCategory.map((c) => ({
        Period: rangeLabel(period.start, period.end),
        Type: flow === 'expense' ? 'Spending' : 'Income',
        Category: c.name,
        Amount: Math.round(c.value * 100) / 100,
        'Share %': Math.round(c.share * 10) / 10,
        Entries: c.count,
        'Previous period': Math.round(c.prev * 100) / 100,
        Budget: c.budget ?? '',
      })),
    ];
    await exportSheet(`insights-${period.start}-to-${period.end}`, rows);
  };

  // Savings goal: the most you can spend and still keep `goal`% of this period's income.
  const spendLimit = income * (1 - goal / 100);
  const goalLeft = spendLimit - expense;

  const pickGoal = (g: number) => {
    setGoal(g);
    try {
      localStorage.setItem(GOAL_KEY, String(g));
    } catch {
      /* storage unavailable */
    }
  };

  const addEntry = (type: TransactionType) => (isViewOnly() ? notifyViewOnly('Adding entries') : setAdding(type));

  const copySummary = async () => {
    const lines = [
      `Money summary: ${rangeLabel(period.start, period.end)}`,
      `Income: ${money(income)}`,
      `Spent: ${money(expense)}`,
      `Net saved: ${net < 0 ? '−' : ''}${money(Math.abs(net))}`,
      ...(savingsRate !== undefined ? [`Savings rate: ${hideNumber(`${savingsRate.toFixed(0)}%`)}`] : []),
      ...highlights.map((h) => `- ${h.text}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success('Summary copied');
    } catch {
      toast.error('Could not copy the summary.');
    }
  };

  const exportEntries = async () => {
    await exportSheet(
      `entries-${period.start}-to-${period.end}`,
      [...periodTx]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((t) => ({ Date: formatDate(t.date), Type: t.type, Category: t.category, Amount: t.amount, Note: t.note ?? '' }))
    );
  };

  const noTransactionsAtAll = dataKnown && transactions.length === 0;
  const periodEmpty = dataKnown && periodTx.length === 0;

  return (
    <div className="space-y-4">
      {/* Main actions */}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        <button type="button" onClick={() => addEntry('expense')} className={cn(actionCls, '!border-transparent !bg-brand-600 !text-white dark:!bg-brand-500')}>
          <Plus size={16} /> Add New Expense
        </button>
        <button type="button" onClick={() => addEntry('income')} className={actionCls}>
          <Plus size={16} /> Add New Income
        </button>
        <button type="button" onClick={() => navigate('/transactions?tab=budget')} className={actionCls}>
          <Wallet size={16} /> {planned > 0 ? 'Edit My Budget' : 'Set My Budget'}
        </button>
        <button type="button" onClick={copySummary} disabled={periodTx.length === 0} className={actionCls}>
          <Copy size={16} /> Copy Summary
        </button>
        <button type="button" onClick={exportSummary} disabled={byCategory.length === 0} className={actionCls}>
          <Download size={16} /> Download Category Report
        </button>
        <button type="button" onClick={exportEntries} disabled={periodTx.length === 0} className={actionCls}>
          <Download size={16} /> Download All Entries
        </button>
      </div>

      {/* Period controls */}
      <div className="flex flex-col gap-3">
        <Chips
          label="Time period"
          items={MODE_ITEMS}
          value={mode}
          onChange={(k) => {
            setMode(k);
            setDrill(null);
            if (k === 'month') setAnchor(thisMonth);
          }}
        />

        {single ? (
          <div className="flex items-center justify-center gap-4">
            <button
              onClick={() => { setAnchor((m) => shiftMonth(m, -1)); setDrill(null); }}
              aria-label="Previous month"
              className="tap-scale h-8 w-8 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronLeft size={18} />
            </button>
            <button type="button" onClick={() => { setAnchor(thisMonth); setDrill(null); }} title="Jump to this month" className="font-semibold text-ink text-lg">
              {monthLabel(anchor)}
            </button>
            <button
              onClick={() => { setAnchor((m) => shiftMonth(m, 1)); setDrill(null); }}
              disabled={anchor >= thisMonth}
              aria-label="Next month"
              className="tap-scale h-8 w-8 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        ) : mode === 'custom' ? (
          <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
            <input
              type="date"
              value={customFrom || period.start}
              max={customTo || undefined}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="border border-line bg-surface text-ink rounded-lg px-2 py-1.5 text-sm"
              aria-label="From date"
            />
            <span className="text-muted">to</span>
            <input
              type="date"
              value={customTo || period.end}
              min={customFrom || undefined}
              onChange={(e) => setCustomTo(e.target.value)}
              className="border border-line bg-surface text-ink rounded-lg px-2 py-1.5 text-sm"
              aria-label="To date"
            />
          </div>
        ) : (
          <p className="text-center font-semibold text-ink">
            {rangeLabel(period.start, period.end)}
            {period.partial && <span className="ml-2 text-xs font-normal text-muted">· {period.elapsed} of {period.totalDays} days so far</span>}
          </p>
        )}
      </div>

      {otherCurrencyCount > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-hover/50 px-3 py-2 text-xs text-muted">
          <Info size={14} className="mt-0.5 shrink-0" />
          <span>
            {otherCurrencyCount} {otherCurrencyCount === 1 ? 'entry is' : 'entries are'} in another currency and not counted here — Insights adds up rupee entries only, so totals stay accurate.
          </span>
        </div>
      )}

      {noTransactionsAtAll ? (
        <Card>
          <div className="text-center py-8">
            <p className="font-semibold text-ink">No transactions yet</p>
            <p className="text-sm text-muted mt-1">Add income and expenses in the Transactions tab (or import them) and your insights will appear here.</p>
          </div>
        </Card>
      ) : (
        <>
          {periodEmpty && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
              <span className="text-muted">Nothing is logged for this period.</span>
              {latestDataMonth && !(single && anchor === latestDataMonth) && (
                <button type="button" onClick={() => onPickMonth(latestDataMonth)} className="font-medium text-brand-600 hover:underline">
                  Go to latest entries: {monthLabel(latestDataMonth)}
                </button>
              )}
            </div>
          )}

          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-surface rounded-2xl border border-line p-4 shadow-card">
              <p className="text-sm text-muted">Income</p>
              <p className="text-xl font-bold text-brand-600 dark:text-brand-300">{dataKnown ? <Amount value={income} /> : <LoadingDots />}</p>
              <Delta pct={pctChange(income, prevIncome)} label={cmpLabel} />
            </div>
            <div className="bg-surface rounded-2xl border border-line p-4 shadow-card">
              <p className="text-sm text-muted">Spent</p>
              <p className="text-xl font-bold text-orange-500">{dataKnown ? <Amount value={expense} /> : <LoadingDots />}</p>
              <Delta pct={pctChange(expense, prevExpense)} goodWhenDown label={cmpLabel} />
            </div>
            <div className="bg-surface rounded-2xl border border-line p-4 shadow-card">
              <p className="text-sm text-muted">Net saved</p>
              <p className={cn('text-xl font-bold', net >= 0 ? 'text-ink' : 'text-negative')}>
                {dataKnown ? (
                  <>
                    {net < 0 && '−'}
                    <Amount value={Math.abs(net)} />
                  </>
                ) : (
                  <LoadingDots />
                )}
              </p>
              {savingsRate !== undefined ? (
                <p className="text-xs text-muted">Savings rate {hideNumber(`${savingsRate.toFixed(0)}%`)}</p>
              ) : (
                <p className="text-xs text-muted">{hasSpending ? 'No income logged' : 'No spending logged yet'}</p>
              )}
              {prevNet !== 0 && prevTx.length > 0 && (
                <p className="text-[11px] text-muted">
                  {cmpLabel.startsWith('the ') ? 'Before' : 'Was'}: {prevNet < 0 && '−'}
                  {money(Math.abs(prevNet))}
                </p>
              )}
            </div>
            <div className="bg-surface rounded-2xl border border-line p-4 shadow-card">
              <p className="text-sm text-muted">Budget</p>
              <p className="text-xl font-bold text-ink">{planned > 0 ? <Amount value={planned} /> : '—'}</p>
              {budgetUsedPct !== undefined ? (
                <div className="mt-1.5">
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={cn('h-full rounded-full', budgetUsedPct > 100 ? 'bg-negative' : budgetUsedPct > 80 ? 'bg-amber-500' : 'bg-brand-600')}
                      style={{ width: `${Math.min(100, budgetUsedPct)}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted mt-1">
                    {hideNumber(`${budgetUsedPct.toFixed(0)}%`)} used ·{' '}
                    {expense <= planned ? (
                      <>
                        <Amount value={planned - expense} /> left
                      </>
                    ) : (
                      <>
                        <Amount value={expense - planned} /> over
                      </>
                    )}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-muted">Set one in the Budget tab</p>
              )}
            </div>
          </div>

          <div className="border-t border-line-soft pt-4">
            <Chips label="Section" items={SECTIONS} value={section} onChange={setSection} />
          </div>

          {section === 'overview' && (
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-semibold text-ink">
                  <PiggyBank size={16} className="text-brand-600" /> My savings goal
                </h2>
                <Chips label="Savings goal" items={GOALS.map((g) => ({ key: g, label: `Save ${g}%` }))} value={goal} onChange={pickGoal} />
              </div>
              {income <= 0 ? (
                <p className="mt-3 text-sm text-muted">Add your income for this period to see how much you can spend.</p>
              ) : (
                <>
                  <p className={cn('mt-3 text-lg font-semibold font-numeric', goalLeft >= 0 ? 'text-positive' : 'text-negative')}>
                    {goalLeft >= 0 ? `You can still spend ${money(goalLeft)}` : `You are ${money(-goalLeft)} over your limit`}
                  </p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-hover">
                    <div className={cn('h-full rounded-full', goalLeft >= 0 ? 'bg-brand-600' : 'bg-negative')} style={{ width: `${Math.min(100, (expense / spendLimit) * 100)}%` }} />
                  </div>
                  <p className="mt-2 text-xs text-muted font-numeric">
                    Spent {money(expense)} of a {money(spendLimit)} limit · keeps {money(income - spendLimit)} saved
                    {single && period.partial && daysLeft > 0 && goalLeft > 0 ? ` · about ${money(goalLeft / daysLeft)} a day` : ''}
                  </p>
                </>
              )}
            </Card>
          )}

          {/* Pace & forecast */}
          {section === 'overview' && hasSpending && (
            <Card>
              <h2 className="font-semibold text-ink mb-3">Pace &amp; forecast</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <Stat label="Average / day" value={money(avgPerDay)} sub={`over ${period.elapsed} ${period.elapsed === 1 ? 'day' : 'days'}`} />
                {!single && <Stat label="Average / month" value={money(expense / monthsEquiv)} />}
                {single && (
                  <Stat
                    label="Highest day"
                    value={peakDay.spent > 0 ? money(peakDay.spent) : '—'}
                    sub={peakDay.spent > 0 ? formatDate(peakDay.date) : undefined}
                  />
                )}
                {projected !== undefined ? (
                  <Stat label="Projected month-end" value={money(projected)} sub={planned > 0 ? (projected > planned ? `${money(projected - planned)} over budget` : `${money(planned - projected)} under budget`) : undefined} />
                ) : (
                  <Stat label="Largest expense" value={topExpenses[0] ? money(topExpenses[0].amount) : '—'} sub={topExpenses[0]?.category} />
                )}
                {safePerDay !== undefined ? (
                  <Stat label="Safe to spend / day" value={money(safePerDay)} sub={`${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left in budget`} />
                ) : (
                  <Stat label="No-spend days" value={String(noSpendDays)} sub={`of ${period.elapsed}`} />
                )}
              </div>
            </Card>
          )}

          {/* Highlights */}
          {section === 'overview' && highlights.length > 0 && (
            <Card className="sm:p-5">
              <h2 className="font-semibold text-ink mb-3 flex items-center gap-2">
                <Sparkles size={16} className="text-brand-600" /> Highlights
              </h2>
              <ul className="space-y-2">
                {highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-ink-2">
                    {h.tone === 'warn' ? (
                      <AlertTriangle size={15} className="text-amber-500 mt-0.5 shrink-0" />
                    ) : h.tone === 'good' ? (
                      <TrendingUp size={15} className="text-positive mt-0.5 shrink-0" />
                    ) : (
                      <Sparkles size={15} className="text-muted mt-0.5 shrink-0" />
                    )}
                    <span>{h.text}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Money health */}
          {section === 'overview' && (savingsRate !== undefined || budgetedMonths.length > 0) && (
            <Card>
              <h2 className="font-semibold text-ink mb-3">Money health</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {savingsRate !== undefined && (
                  <HealthRow
                    label="Savings rate"
                    value={hideNumber(`${savingsRate.toFixed(0)}%`)}
                    status={savingsRateStatus(Math.max(0, savingsRate) / 100)}
                    hint="Share of income left after spending. 20%+ is healthy."
                  />
                )}
                {income > 0 && hasSpending && (
                  <HealthRow
                    label="Spend vs income"
                    value={hideNumber(`${((expense / income) * 100).toFixed(0)}%`)}
                    status={expense / income > 0.9 ? 'risky' : expense / income > 0.8 ? 'good' : 'perfect'}
                    hint="Lower is better. Above 90% leaves almost nothing to save."
                  />
                )}
                {budgetedMonths.length > 0 && (
                  <HealthRow
                    label="Budget discipline"
                    value={`${monthsUnderBudget} of ${budgetedMonths.length} months`}
                    status={monthsUnderBudget / budgetedMonths.length >= 0.75 ? 'perfect' : monthsUnderBudget / budgetedMonths.length >= 0.5 ? 'good' : 'risky'}
                    hint="Months you stayed within your planned budget (chart range)."
                  />
                )}
              </div>
            </Card>
          )}

          {/* Cash-flow trend */}
          {section === 'trends' && (
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="font-semibold text-ink">Income vs spending · {trend.length} months</h2>
              <div className="flex items-center gap-3 text-xs text-muted">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: chart.primary }} />Income</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: ORANGE }} />Spent</span>
                <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 bg-slate-500" />Net</span>
              </div>
            </div>
            {!trendHasData ? (
              <div className="text-center text-muted text-sm py-10">Nothing logged in these months yet.</div>
            ) : (
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={trend}
                    barGap={4}
                    onClick={(s) => {
                      const m = (s as { activePayload?: { payload?: { month?: string } }[] } | null)?.activePayload?.[0]?.payload?.month;
                      if (m) onPickMonth(m);
                    }}
                  >
                    <CartesianGrid vertical={false} stroke={chart.grid} />
                    <XAxis dataKey="label" tick={chart.tick} axisLine={false} tickLine={false} />
                    <YAxis tick={chart.tick} axisLine={false} tickLine={false} width={44} tickFormatter={(v) => (privacyMode ? PRIVACY_DOTS : compact(Number(v)))} />
                    <Tooltip formatter={tooltipMoney} {...chart.tooltip} cursor={{ fill: 'var(--color-surface-hover)' }} />
                    <Bar dataKey="income" isAnimationActive={false} name="Income" fill={chart.primary} radius={[4, 4, 0, 0]} maxBarSize={26} />
                    <Bar dataKey="expense" isAnimationActive={false} name="Spent" fill={ORANGE} radius={[4, 4, 0, 0]} maxBarSize={26} />
                    <Line dataKey="net" isAnimationActive={false} name="Net" type="monotone" stroke="#64748b" strokeWidth={2} dot={{ r: 3 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="text-xs text-muted mt-2">Tap a month to open it.</p>
          </Card>
          )}

          {/* Category breakdown */}
          {section === 'categories' && (
          <Card>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-ink">{flow === 'expense' ? 'Spending' : 'Income'} by category</h2>
              <div className="flex gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/60">
                {(['expense', 'income'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => { setFlow(k); setDrill(null); setShowAllCats(false); }}
                    className={cn('px-3 py-1 text-xs font-medium rounded-md transition-colors', flow === k ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}
                  >
                    {k === 'expense' ? 'Show Spending' : 'Show Income'}
                  </button>
                ))}
              </div>
            </div>
            {byCategory.length === 0 ? (
              <div className="text-center text-muted text-sm py-10">No {flow === 'expense' ? 'expenses' : 'income'} logged for this period.</div>
            ) : (
              <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
                <div className="w-full sm:w-56 shrink-0">
                  <ConcentricRings
                    items={byCategory.map((c, i) => ({ key: c.key, label: c.name, value: c.value, color: COLORS[i % COLORS.length] }))}
                    size={224}
                    selectedKey={drill}
                    onSelect={(k) => setDrill((d) => (d === k ? null : k))}
                    formatPercent={(p) => hideNumber(`${p >= 10 ? p.toFixed(0) : p.toFixed(1)}%`)}
                    centerExtra={(r) => money(r.value)}
                  />
                  <p className="mt-2 text-center text-xs text-muted">
                    Total <span className="font-numeric font-semibold text-ink">{money(flowTotal)}</span>
                  </p>
                </div>
                <div className="flex-1 w-full space-y-1">
                  {visibleCats.map((c) => {
                    const i = byCategory.indexOf(c);
                    const budgetPct = c.budget && c.budget > 0 ? (c.value / c.budget) * 100 : undefined;
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setDrill((d) => (d === c.key ? null : c.key))}
                        className={cn('w-full text-left rounded-lg px-2 py-2 transition-colors hover:bg-surface-hover', drill === c.key && 'bg-surface-hover')}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                          <span className="flex-1 text-sm text-slate-600 dark:text-slate-300 break-words min-w-0">{c.name}</span>
                          {c.change !== undefined && Math.abs(c.change) >= 5 && (
                            <span className={cn('text-[11px] font-medium', (flow === 'expense' ? c.change > 0 : c.change < 0) ? 'text-negative' : 'text-positive')}>
                              {c.change > 0 ? '▲' : '▼'} {hideNumber(pctText(c.change))}
                            </span>
                          )}
                          <span className="text-xs text-muted w-10 text-right">{hideNumber(`${c.share.toFixed(0)}%`)}</span>
                          <span className="text-sm font-medium text-ink whitespace-nowrap w-24 text-right">
                            <Amount value={c.value} />
                          </span>
                        </div>
                        {budgetPct !== undefined && (
                          <div className="mt-1.5 ml-5 flex items-center gap-2">
                            <div className="flex-1 h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={cn('h-full rounded-full', budgetPct > 100 ? 'bg-negative' : budgetPct > 80 ? 'bg-amber-500' : 'bg-brand-600')}
                                style={{ width: `${Math.min(100, budgetPct)}%` }}
                              />
                            </div>
                            <span className="text-[11px] text-muted whitespace-nowrap">
                              {hideNumber(`${budgetPct.toFixed(0)}%`)} of <Amount value={c.budget!} />
                            </span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                  {byCategory.length > 8 && (
                    <button type="button" onClick={() => setShowAllCats((v) => !v)} className="px-2 py-1 text-xs font-medium text-brand-600 hover:underline">
                      {showAllCats ? 'Show fewer categories' : `Show all ${byCategory.length} categories`}
                    </button>
                  )}
                </div>
              </div>
            )}

            {drill && drillTx.length > 0 && (
              <div className="mt-4 border-t border-line-soft pt-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-ink">
                    {byCategory.find((c) => c.key === drill)?.name} · {drillTx.length} {drillTx.length === 1 ? 'entry' : 'entries'}
                  </h3>
                  <button type="button" onClick={() => setDrill(null)} aria-label="Close" className="text-muted hover:text-ink">
                    <X size={16} />
                  </button>
                </div>
                <ul className="divide-y divide-line-soft">
                  {drillTx.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <p className="text-sm text-ink break-words">{t.note || t.category}</p>
                        <p className="text-xs text-muted">{formatDate(t.date)}</p>
                      </div>
                      <span className="text-sm font-medium text-ink font-numeric whitespace-nowrap">
                        <Amount value={t.amount} currency={t.currency} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
          )}

          {/* What changed */}
          {section === 'categories' && (movers.up.length > 0 || movers.down.length > 0) && (
            <Card>
              <h2 className="font-semibold text-ink mb-1">What changed</h2>
              <p className="text-xs text-muted mb-3">Biggest spending shifts compared with {cmpLabel}.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <MoverList title="Spending more on" tone="up" rows={movers.up} money={money} />
                <MoverList title="Spending less on" tone="down" rows={movers.down} money={money} />
              </div>
            </Card>
          )}

          {/* Daily spending (single month) */}
          {section === 'trends' && single && hasSpending && (
            <Card>
              <h2 className="font-semibold text-ink mb-3">Daily spending</h2>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={daily}>
                    <CartesianGrid vertical={false} stroke={chart.grid} />
                    <XAxis dataKey="day" tick={chart.tick} axisLine={false} tickLine={false} interval={Math.max(0, Math.ceil(period.totalDays / 10) - 1)} />
                    <YAxis tick={chart.tick} axisLine={false} tickLine={false} width={44} tickFormatter={(v) => (privacyMode ? PRIVACY_DOTS : compact(Number(v)))} />
                    <Tooltip formatter={tooltipMoney} labelFormatter={(d) => `${d} ${monthLabel(anchor, true)}`} {...chart.tooltip} cursor={{ fill: 'var(--color-surface-hover)' }} />
                    {planned > 0 && <ReferenceLine y={planned / period.totalDays} stroke="#94a3b8" strokeDasharray="4 4" />}
                    <Bar dataKey="spent" isAnimationActive={false} name="Spent" fill={ORANGE} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {planned > 0 && <p className="text-xs text-muted mt-1">Dashed line: daily budget pace ({money(planned / period.totalDays)}).</p>}

              <h3 className="text-sm font-semibold text-ink mt-5 mb-2">Spending calendar</h3>
              <div className="grid grid-cols-7 gap-1 max-w-md">
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                  <span key={i} className="text-center text-[10px] text-muted">{d}</span>
                ))}
                {Array.from({ length: heatOffset }).map((_, i) => (
                  <span key={`o${i}`} />
                ))}
                {daily.map((d) => {
                  const future = d.day > period.elapsed;
                  const ratio = maxDaily > 0 ? d.spent / maxDaily : 0;
                  return (
                    <div
                      key={d.date}
                      title={`${formatDate(d.date)} · ${future ? 'upcoming' : d.spent > 0 ? money(d.spent) : 'no spend'}`}
                      className={cn('aspect-square rounded-md flex items-center justify-center text-[10px]', future && 'opacity-35', d.spent === 0 && 'bg-slate-100 dark:bg-slate-800 text-muted')}
                      style={d.spent > 0 ? { background: `rgba(249,115,22,${0.15 + 0.8 * ratio})`, color: ratio > 0.55 ? '#fff' : 'var(--color-ink)' } : undefined}
                    >
                      {d.day}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Weekday pattern */}
          {section === 'trends' && hasSpending && period.elapsed >= 7 && (
            <Card>
              <h2 className="font-semibold text-ink mb-1">When you spend</h2>
              <p className="text-xs text-muted mb-3">
                Average per day of the week. Weekends make up {hideNumber(`${weekendShare.toFixed(0)}%`)} of spending
                {priciestWeekday.avg > 0 ? `; ${priciestWeekday.label} is your priciest day.` : '.'}
              </p>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekdays}>
                    <CartesianGrid vertical={false} stroke={chart.grid} />
                    <XAxis dataKey="label" tick={chart.tick} axisLine={false} tickLine={false} />
                    <YAxis tick={chart.tick} axisLine={false} tickLine={false} width={44} tickFormatter={(v) => (privacyMode ? PRIVACY_DOTS : compact(Number(v)))} />
                    <Tooltip formatter={tooltipMoney} {...chart.tooltip} cursor={{ fill: 'var(--color-surface-hover)' }} />
                    <Bar dataKey="avg" isAnimationActive={false} name="Avg per day" fill={maxWeekdayAvg > 0 ? ORANGE : '#94a3b8'} radius={[4, 4, 0, 0]} maxBarSize={34} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {/* Recurring */}
          {section === 'bills' && recurring.length > 0 && (
            <Card>
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                <h2 className="font-semibold text-ink flex items-center gap-2">
                  <Repeat size={16} className="text-brand-600" /> Recurring charges
                </h2>
                {recurringMonthly > 0 && (
                  <p className="text-xs text-muted">
                    ≈ <span className="font-numeric font-semibold text-ink">{money(recurringMonthly)}</span> / month ·{' '}
                    <span className="font-numeric">{money(recurringMonthly * 12)}</span> / year
                  </p>
                )}
              </div>
              <ul className="divide-y divide-line-soft">
                {recurring.slice(0, 8).map((r) => (
                  <li key={r.key} className={cn('flex items-center justify-between gap-3 py-2.5', !r.active && 'opacity-55')}>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink break-words">{r.label}</p>
                      <p className="text-xs text-muted">
                        {r.category} · seen in {r.monthsSeen} months · last {formatDate(r.lastDate)}
                        {!r.active && ' · may have stopped'}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-ink font-numeric whitespace-nowrap">{money(r.monthly)}/mo</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted mt-2">Found automatically from entries that repeat each month with a similar amount.</p>
            </Card>
          )}

          {/* Unusual spending */}
          {section === 'bills' && unusual.length > 0 && (
            <Card>
              <h2 className="font-semibold text-ink mb-3 flex items-center gap-2">
                <Zap size={16} className="text-amber-500" /> Unusual spending
              </h2>
              <ul className="divide-y divide-line-soft">
                {unusual.map((u) => (
                  <li key={u.tx.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink break-words">{u.tx.note || u.tx.category}</p>
                      <p className="text-xs text-muted">
                        {u.tx.category} · {formatDate(u.tx.date)} · {u.times.toFixed(1)}× your usual {money(u.typical)}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-ink font-numeric whitespace-nowrap">{money(u.tx.amount)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Largest expenses */}
          {section === 'bills' && topExpenses.length > 0 && (
            <Card>
              <h2 className="font-semibold text-ink mb-3">Largest expenses</h2>
              <ul className="divide-y divide-line-soft">
                {topExpenses.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink break-words">{t.category}</p>
                      <p className="text-xs text-muted break-words">
                        {formatDate(t.date)}
                        {t.note ? ` · ${t.note}` : ''}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-ink font-numeric whitespace-nowrap">
                      <Amount value={t.amount} currency={t.currency} />
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {section === 'bills' && recurring.length === 0 && unusual.length === 0 && topExpenses.length === 0 && (
            <Card>
              <p className="text-sm text-muted">No bills or big spends to show yet. Add a few expenses to see them here.</p>
            </Card>
          )}
        </>
      )}

      <Modal open={adding !== null} onClose={() => setAdding(null)} title={adding === 'income' ? 'Add Income' : 'Add Expense'}>
        {adding && <TransactionForm type={adding} onDone={() => setAdding(null)} />}
      </Modal>
    </div>
  );
}

function HealthRow({ label, value, status, hint }: { label: string; value: React.ReactNode; status: 'risky' | 'good' | 'perfect'; hint: string }) {
  const s = RISK_STYLES[status];
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="text-lg font-bold text-ink font-numeric">{value}</p>
      <p className={cn('inline-flex items-center gap-1.5 text-xs font-medium', s.text)}>
        <span className={cn('h-2 w-2 rounded-full', s.dot)} />
        {s.label}
      </p>
      <p className="text-[11px] text-muted mt-0.5">{hint}</p>
    </div>
  );
}

function MoverList({
  title,
  tone,
  rows,
  money,
}: {
  title: string;
  tone: 'up' | 'down';
  rows: { key: string; name: string; cur: number; prev: number; diff: number }[];
  money: (v: number) => string;
}) {
  return (
    <div>
      <p className="text-xs font-medium text-muted mb-1.5">{title}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">—</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.key} className="flex items-center justify-between gap-3 text-sm">
              <span className="text-ink-2 break-words min-w-0">{r.name}</span>
              <span className={cn('font-numeric font-medium whitespace-nowrap', tone === 'up' ? 'text-negative' : 'text-positive')}>
                {tone === 'up' ? '+' : '−'}
                {money(Math.abs(r.diff))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
