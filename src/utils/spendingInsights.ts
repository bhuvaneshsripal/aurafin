/**
 * Pure helpers behind Money > Insights: period + comparison maths, recurring
 * charge detection, unusual-spend detection and weekday patterns. No React,
 * no stores — everything takes plain transactions so it is easy to reason
 * about and test.
 */
import type { Transaction } from '../types';
import { budgetKey } from './budgetCategories';

// ---------------------------------------------------------------------------
// Dates (all plain 'YYYY-MM-DD' strings; arithmetic done at local noon so
// daylight-saving shifts can never move a date).
// ---------------------------------------------------------------------------

const pad2 = (n: number) => String(n).padStart(2, '0');
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const monthKeyOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;

export function parseIso(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12);
}

export function addDays(s: string, n: number): string {
  const d = parseIso(s);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1, 12);
  return monthKeyOf(d);
}

export function monthStart(month: string) {
  return `${month}-01`;
}

export function monthEnd(month: string) {
  const [y, m] = month.split('-').map(Number);
  return isoDate(new Date(y, m, 0, 12));
}

export function monthsBetween(startIso: string, endIso: string): string[] {
  const out: string[] = [];
  let m = startIso.slice(0, 7);
  const last = endIso.slice(0, 7);
  while (m <= last && out.length < 600) {
    out.push(m);
    m = shiftMonth(m, 1);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Periods
// ---------------------------------------------------------------------------

export type PeriodMode = 'month' | '3m' | '6m' | '12m' | 'fy' | 'ytd' | 'custom';

export interface Period {
  mode: PeriodMode;
  start: string;
  /** Last day of the period (may be in the future for a running month / FY). */
  end: string;
  /** Last day that can have data: min(end, today). */
  effEnd: string;
  /** Days of the period that have already happened. 0 for a future period. */
  elapsed: number;
  /** Total days in the period. */
  totalDays: number;
  /** True while the period is still running (today is before `end`). */
  partial: boolean;
  months: string[];
  prevStart: string;
  prevEnd: string;
  /** What the comparison is called in the UI: "last month", "the previous 3 months"… */
  prevName: string;
}

export function buildPeriod(
  mode: PeriodMode,
  anchorMonth: string,
  customFrom: string,
  customTo: string,
  today: Date = new Date()
): Period {
  const todayIso = isoDate(today);
  const thisMonth = monthKeyOf(today);
  let start!: string;
  let end!: string;
  let prevStart!: string;
  let fullPrevEnd!: string;
  let prevName!: string;

  const span = (n: number) => {
    start = monthStart(shiftMonth(thisMonth, -(n - 1)));
    end = monthEnd(thisMonth);
    prevStart = monthStart(shiftMonth(thisMonth, -(2 * n - 1)));
    fullPrevEnd = monthEnd(shiftMonth(thisMonth, -n));
    prevName = `the previous ${n} months`;
  };

  switch (mode) {
    case 'month':
      start = monthStart(anchorMonth);
      end = monthEnd(anchorMonth);
      prevStart = monthStart(shiftMonth(anchorMonth, -1));
      fullPrevEnd = monthEnd(shiftMonth(anchorMonth, -1));
      prevName = 'last month';
      break;
    case '3m':
      span(3);
      break;
    case '6m':
      span(6);
      break;
    case '12m':
      span(12);
      break;
    case 'ytd': {
      const y = today.getFullYear();
      start = `${y}-01-01`;
      end = `${y}-12-31`;
      prevStart = `${y - 1}-01-01`;
      fullPrevEnd = `${y - 1}-12-31`;
      prevName = 'last year';
      break;
    }
    case 'fy': {
      // Indian financial year: 1 Apr – 31 Mar.
      const fyStartYear = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
      start = `${fyStartYear}-04-01`;
      end = `${fyStartYear + 1}-03-31`;
      prevStart = `${fyStartYear - 1}-04-01`;
      fullPrevEnd = `${fyStartYear}-03-31`;
      prevName = 'last financial year';
      break;
    }
    case 'custom':
    default: {
      let a = customFrom || monthStart(thisMonth);
      let b = customTo || todayIso;
      if (a > b) [a, b] = [b, a];
      start = a;
      end = b;
      const len = diffDays(a, b) + 1;
      fullPrevEnd = addDays(a, -1);
      prevStart = addDays(a, -len);
      prevName = 'the period before';
    }
  }

  const effEnd = end < todayIso ? end : todayIso;
  const totalDays = diffDays(start, end) + 1;
  const elapsed = effEnd < start ? 0 : diffDays(start, effEnd) + 1;
  const partial = effEnd < end;
  // Compare like with like: while a period is still running, only set it against
  // the same number of days of the previous one.
  const prevEndCandidate = addDays(prevStart, Math.max(0, elapsed - 1));
  const prevEnd = prevEndCandidate < fullPrevEnd ? prevEndCandidate : fullPrevEnd;

  return {
    mode,
    start: start,
    end: end,
    effEnd,
    elapsed,
    totalDays,
    partial,
    months: monthsBetween(start, end),
    prevStart: prevStart,
    prevEnd,
    prevName: partial && mode !== 'custom' ? `the same days of ${prevName.replace(/^the /, '')}` : prevName,
  };
}

/** Months to plot in the trend chart: the period's own months, padded to at least 6 and capped at 12. */
export function trendMonths(p: Period, today: Date = new Date()): string[] {
  const thisMonth = monthKeyOf(today);
  const lastMonth = p.months[p.months.length - 1] > thisMonth ? thisMonth : p.months[p.months.length - 1];
  let months = p.months.filter((m) => m <= lastMonth);
  if (months.length > 12) months = months.slice(-12);
  while (months.length < 6) months = [shiftMonth(months[0] ?? lastMonth, -1), ...months];
  return months;
}

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------

export const inRange = (t: Transaction, start: string, end: string) => {
  const d = t.date.slice(0, 10);
  return d >= start && d <= end;
};

export function sumType(list: Transaction[], type: 'income' | 'expense') {
  let s = 0;
  for (const t of list) if (t.type === type) s += t.amount;
  return s;
}

/** % change, or undefined when there is nothing to compare against. */
export function pctChange(cur: number, prev: number): number | undefined {
  if (!(prev > 0)) return undefined;
  return ((cur - prev) / prev) * 100;
}

export function median(nums: number[]): number {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// ---------------------------------------------------------------------------
// Weekday pattern
// ---------------------------------------------------------------------------

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export interface WeekdayRow {
  label: string;
  total: number;
  /** Average spent on this weekday, per occurrence of it in the period. */
  avg: number;
}

export function weekdayPattern(expenses: Transaction[], start: string, effEnd: string): WeekdayRow[] {
  const totals = Array(7).fill(0) as number[];
  const occurrences = Array(7).fill(0) as number[];
  const idx = (iso: string) => (parseIso(iso).getDay() + 6) % 7; // Monday = 0
  if (effEnd >= start) {
    let d = start;
    for (let i = 0; i < 4000 && d <= effEnd; i++) {
      occurrences[idx(d)] += 1;
      d = addDays(d, 1);
    }
  }
  for (const t of expenses) totals[idx(t.date)] += t.amount;
  return WEEKDAYS.map((label, i) => ({ label, total: totals[i], avg: occurrences[i] > 0 ? totals[i] / occurrences[i] : 0 }));
}

// ---------------------------------------------------------------------------
// Recurring charges
// ---------------------------------------------------------------------------

export interface RecurringItem {
  key: string;
  label: string;
  category: string;
  /** Typical amount per month. */
  monthly: number;
  monthsSeen: number;
  lastDate: string;
  /** Still charged recently (seen in the last ~45 days). */
  active: boolean;
}

const normNote = (s: string | undefined) =>
  (s ?? '')
    .toLowerCase()
    .replace(/\d+/g, ' ')
    .replace(/[^a-z\u0900-\u0dff ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Finds expenses that repeat roughly monthly (rent, SIP-like bills, subscriptions):
 * the same category + description in 3 or more different months, with a similar
 * monthly total and at most ~2 entries a month (so daily habits don't qualify).
 */
export function detectRecurring(expenses: Transaction[], today: Date = new Date()): RecurringItem[] {
  const todayIso = isoDate(today);
  const since = addDays(todayIso, -400);
  const groups = new Map<string, { label: string; category: string; byMonth: Map<string, { sum: number; n: number }>; last: string }>();
  for (const t of expenses) {
    if (t.type !== 'expense') continue;
    const d = t.date.slice(0, 10);
    if (d < since || d > todayIso) continue;
    const note = normNote(t.note);
    const key = `${budgetKey(t.category)}|${note}`;
    let g = groups.get(key);
    if (!g) {
      g = { label: t.note?.trim() || t.category, category: t.category, byMonth: new Map(), last: d };
      groups.set(key, g);
    }
    const m = d.slice(0, 7);
    const e = g.byMonth.get(m) ?? { sum: 0, n: 0 };
    e.sum += t.amount;
    e.n += 1;
    g.byMonth.set(m, e);
    if (d > g.last) {
      g.last = d;
      g.label = t.note?.trim() || g.label;
    }
  }
  const out: RecurringItem[] = [];
  for (const [key, g] of groups) {
    const months = [...g.byMonth.values()];
    if (months.length < 3) continue;
    const totalEntries = months.reduce((s, m) => s + m.n, 0);
    if (totalEntries / months.length > 2) continue;
    const sums = months.map((m) => m.sum);
    const med = median(sums);
    if (!(med > 0)) continue;
    const consistent = sums.filter((v) => Math.abs(v - med) / med <= 0.2).length;
    if (consistent / sums.length < 0.75) continue;
    out.push({
      key,
      label: g.label,
      category: g.category,
      monthly: med,
      monthsSeen: months.length,
      lastDate: g.last,
      active: diffDays(g.last, todayIso) <= 45,
    });
  }
  return out.sort((a, b) => Number(b.active) - Number(a.active) || b.monthly - a.monthly);
}

// ---------------------------------------------------------------------------
// Unusual spending
// ---------------------------------------------------------------------------

export interface UnusualSpend {
  tx: Transaction;
  /** Median entry in this category before the period. */
  typical: number;
  /** How many times larger than typical. */
  times: number;
}

/**
 * Entries in `periodExpenses` that are far larger than what the same category
 * normally sees (needs at least 5 earlier entries in it to judge).
 */
export function detectUnusual(periodExpenses: Transaction[], earlierExpenses: Transaction[]): UnusualSpend[] {
  const hist = new Map<string, number[]>();
  for (const t of earlierExpenses) {
    const k = budgetKey(t.category);
    const a = hist.get(k);
    if (a) a.push(t.amount);
    else hist.set(k, [t.amount]);
  }
  const out: UnusualSpend[] = [];
  for (const t of periodExpenses) {
    const h = hist.get(budgetKey(t.category));
    if (!h || h.length < 5) continue;
    const med = median(h);
    const mean = h.reduce((s, v) => s + v, 0) / h.length;
    const sd = Math.sqrt(h.reduce((s, v) => s + (v - mean) ** 2, 0) / h.length);
    if (t.amount >= 1000 && med > 0 && t.amount >= 3 * med && t.amount > mean + 2 * sd) {
      out.push({ tx: t, typical: med, times: t.amount / med });
    }
  }
  return out.sort((a, b) => b.times - a.times).slice(0, 5);
}
