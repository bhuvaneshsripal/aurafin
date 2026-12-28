import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, PiggyBank } from 'lucide-react';
import Amount from '../Amount';
import { cn } from '../ui';
import { hideNumber } from '../../utils/privateFormat';
import { toIsoDate } from '../../utils/date';
import type { Transaction, TransactionType } from '../../types';

interface Props {
  all: Transaction[];
  period: Transaction[];
  periodLabel: string;
  income: number;
  expense: number;
  incomeDelta?: { value: string; up: boolean };
  expenseDelta?: { value: string; up: boolean };
  loading: boolean;
  categoryFilter: string;
  onCategory: (key: string, type: TransactionType) => void;
  onMonth: (month: string) => void;
}

const panel = 'rounded-2xl border border-line bg-surface p-4 sm:p-5';
const monthName = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });

export default function MoneyOverview(p: Props) {
  const [side, setSide] = useState<TransactionType>('expense');
  const net = p.income - p.expense;
  const rate = p.income > 0 ? (net / p.income) * 100 : undefined;
  const value = (n: number) => (p.loading ? '…' : <Amount value={n} />);

  // Last six calendar months, ending with this one (independent of the period picker).
  const [y, m] = toIsoDate().split('-').map(Number);
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(y, m - 6 + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const total = (t: TransactionType) => p.all.reduce((s, x) => (x.type === t && x.date.startsWith(key) ? s + x.amount : s), 0);
    return { key, income: total('income'), expense: total('expense') };
  });
  const peak = Math.max(1, ...months.flatMap((x) => [x.income, x.expense]));

  const groups = new Map<string, { name: string; total: number }>();
  for (const t of p.period) {
    if (t.type !== side) continue;
    const key = t.category.trim().toLowerCase();
    const g = groups.get(key) ?? { name: t.category.trim(), total: 0 };
    g.total += t.amount;
    groups.set(key, g);
  }
  const sideTotal = side === 'income' ? p.income : p.expense;
  const top = [...groups].sort((a, b) => b[1].total - a[1].total).slice(0, 5);

  const largest = (t: TransactionType) => p.period.filter((x) => x.type === t).sort((a, b) => b.amount - a.amount)[0];
  const spends = p.period.filter((x) => x.type === 'expense').length;
  const facts = [
    { label: 'Largest income', amount: largest('income')?.amount, note: largest('income')?.category },
    { label: 'Largest expense', amount: largest('expense')?.amount, note: largest('expense')?.category },
    { label: 'Average expense', amount: spends ? p.expense / spends : undefined, note: `${spends} ${spends === 1 ? 'entry' : 'entries'}` },
  ];

  const cards = [
    { label: 'Income', n: p.income, icon: ArrowDownLeft, color: 'text-positive', delta: p.incomeDelta, good: p.incomeDelta?.up },
    { label: 'Expenses', n: p.expense, icon: ArrowUpRight, color: 'text-negative', delta: p.expenseDelta, good: !p.expenseDelta?.up },
    { label: 'Net saved', n: net, icon: PiggyBank, color: net < 0 ? 'text-negative' : 'text-primary-ink', delta: undefined, good: true },
  ];

  return (
    <div className="space-y-4">
      <div className={cn(panel, 'grid gap-4 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-line')}>
        {cards.map((c) => (
          <div key={c.label} className="min-w-0 sm:px-5 sm:first:pl-0 sm:last:pr-0">
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <c.icon size={14} className={c.color} aria-hidden="true" />
              {c.label}
            </p>
            <p className="mt-1 font-numeric text-2xl font-semibold text-ink">{value(c.n)}</p>
            {c.delta && <p className={cn('mt-0.5 text-xs', c.good ? 'text-positive' : 'text-negative')}>{hideNumber(c.delta.value)}</p>}
            {c.label === 'Net saved' && rate !== undefined && (
              <p className="mt-0.5 text-xs text-muted">Savings rate {hideNumber(`${rate.toFixed(0)}%`)}</p>
            )}
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panel}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">Cash flow, last 6 months</h3>
            <p className="flex gap-3 text-xs text-muted">
              <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-brand-600" />Income</span>
              <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-red-500" />Expense</span>
            </p>
          </div>
          <div className="mt-4 grid grid-cols-6 gap-2">
            {months.map((x) => (
              <button
                key={x.key}
                type="button"
                onClick={() => p.onMonth(x.key)}
                aria-label={`Show ${monthName(x.key)}`}
                className="rounded-lg py-1 hover:bg-surface-hover"
              >
                <span className="flex h-28 items-end justify-center gap-1">
                  <span className="w-2.5 rounded-t bg-brand-600" style={{ height: `${(x.income / peak) * 100}%` }} />
                  <span className="w-2.5 rounded-t bg-red-500" style={{ height: `${(x.expense / peak) * 100}%` }} />
                </span>
                <span className="mt-1 block text-xs text-muted">{monthName(x.key)}</span>
              </button>
            ))}
          </div>
        </section>

        <section className={panel}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">By category, {p.periodLabel}</h3>
            <div className="flex gap-1">
              {(['expense', 'income'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={side === k}
                  onClick={() => setSide(k)}
                  className={cn('rounded-full px-2.5 py-1 text-xs font-medium', side === k ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink')}
                >
                  {k === 'expense' ? 'Spending' : 'Income'}
                </button>
              ))}
            </div>
          </div>
          {top.length === 0 ? (
            <p className="mt-6 text-sm text-muted">No {side === 'expense' ? 'spending' : 'income'} in this period.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {top.map(([key, c]) => {
                const pct = sideTotal > 0 ? (c.total / sideTotal) * 100 : 0;
                return (
                  <li key={key}>
                    <button type="button" onClick={() => p.onCategory(key, side)} className="w-full text-left">
                      <span className="mb-1 flex justify-between gap-2 text-sm">
                        <span className={cn('truncate font-medium', p.categoryFilter === key ? 'text-primary-ink' : 'text-ink')}>{c.name}</span>
                        <span className="font-numeric text-muted">
                          <Amount value={c.total} /> · {hideNumber(`${pct.toFixed(0)}%`)}
                        </span>
                      </span>
                      <span className="block h-1.5 overflow-hidden rounded-full bg-surface-hover">
                        <span className={cn('block h-full rounded-full', side === 'income' ? 'bg-brand-600' : 'bg-red-500')} style={{ width: `${Math.max(2, pct)}%` }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <dl className="grid gap-3 sm:grid-cols-3">
        {facts.map((f) => (
          <div key={f.label} className="rounded-xl border border-line bg-surface px-4 py-3">
            <dt className="text-xs text-muted">{f.label}</dt>
            <dd className="mt-0.5 font-numeric font-semibold text-ink">{f.amount === undefined ? '—' : <Amount value={f.amount} />}</dd>
            {f.amount !== undefined && <dd className="truncate text-xs text-muted">{f.note}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}
