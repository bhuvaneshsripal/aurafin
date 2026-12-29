/** Pure maths for the Calculators page. No React here, so every number can be checked on its own. */

export interface Row {
  year: number;
  invested: number;
  value: number;
}

/** Longest horizon any calculator works out. Stops a typo like 100000 years freezing the page. */
export const MAX_YEARS = 100;

export const num = (s: string) => {
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** A rate in percent. Negative returns are allowed (a falling fund), but never below −99%. */
export const pct = (s: string) => {
  const n = Number(s);
  return Number.isFinite(n) ? Math.min(1000, Math.max(-99, n)) / 100 : 0;
};

export const years = (s: string) => Math.min(MAX_YEARS, num(s));

/** Year points for a chart/table: 0, 1, 2 … n (the last one may be a part year, e.g. 2.5). */
function yearPoints(n: number): number[] {
  const out: number[] = [];
  for (let y = 0; y < n; y++) out.push(y);
  out.push(Math.round(n * 100) / 100);
  return out;
}

/**
 * Monthly investing. `atStart` = instalment paid at the start of each month (what Groww and most
 * Indian SIP calculators assume), so it earns that month's return too.
 */
export function monthlySchedule(
  totalMonths: number,
  annualRate: number,
  atStart: boolean,
  amountFor: (month: number) => number,
): { rows: Row[]; value: number; invested: number } {
  const i = annualRate / 12;
  let value = 0;
  let invested = 0;
  const rows: Row[] = [{ year: 0, invested: 0, value: 0 }];
  for (let month = 1; month <= totalMonths; month++) {
    const a = amountFor(month);
    value = atStart ? (value + a) * (1 + i) : value * (1 + i) + a;
    invested += a;
    if (month % 12 === 0 || month === totalMonths) {
      rows.push({ year: Math.round((month / 12) * 100) / 100, invested, value });
    }
  }
  return { rows, value, invested };
}

export function sip(monthly: number, annualRate: number, n: number, stepUp: number, atStart: boolean) {
  return monthlySchedule(Math.round(n * 12), annualRate, atStart, (m) =>
    monthly * Math.pow(1 + stepUp, Math.floor((m - 1) / 12)),
  );
}

/** One deposit compounding `perYear` times a year (lumpsum = 1, bank FD = 4). */
export function compound(principal: number, annualRate: number, n: number, perYear: number) {
  const at = (t: number) => principal * Math.pow(1 + annualRate / perYear, perYear * t);
  const rows: Row[] = yearPoints(n).map((year) => ({ year, invested: principal, value: at(year) }));
  return { rows, value: at(n) };
}

export interface EmiRow {
  year: number;
  principalPaid: number;
  interestPaid: number;
  balance: number;
}

export function emiSchedule(principal: number, annualRate: number, months: number) {
  const r = Math.max(0, annualRate) / 12;
  const n = Math.round(months);
  if (principal <= 0 || n <= 0) return { emi: 0, totalInterest: 0, totalPayment: 0, rows: [] as EmiRow[] };
  const f = Math.pow(1 + r, n);
  const emi = r > 0 ? (principal * r * f) / (f - 1) : principal / n;
  let balance = principal;
  let p = 0;
  let int = 0;
  const rows: EmiRow[] = [{ year: 0, principalPaid: 0, interestPaid: 0, balance }];
  for (let m = 1; m <= n; m++) {
    const interest = balance * r;
    const part = Math.min(balance, emi - interest);
    balance -= part;
    p += part;
    int += interest;
    if (m % 12 === 0 || m === n) {
      rows.push({
        year: Math.round((m / 12) * 100) / 100,
        principalPaid: p,
        interestPaid: int,
        balance: balance < 0.5 ? 0 : balance,
      });
      p = 0;
      int = 0;
    }
  }
  return { emi, totalInterest: emi * n - principal, totalPayment: emi * n, rows };
}

export interface SwpRow {
  year: number;
  withdrawn: number;
  value: number;
}

export function swp(corpus: number, monthly: number, annualRate: number, inflation: number, maxYears = 50) {
  const i = annualRate / 12;
  let balance = corpus;
  let w = monthly;
  let total = 0;
  const rows: SwpRow[] = [{ year: 0, withdrawn: 0, value: corpus }];
  for (let year = 1; year <= maxYears; year++) {
    for (let m = 1; m <= 12; m++) {
      const due = balance * (1 + i);
      total += Math.min(due, w);
      balance = due - w;
      if (balance <= 0 && w > 0) {
        const lasted = year - 1 + m / 12;
        rows.push({ year: Math.round(lasted * 10) / 10, withdrawn: total, value: 0 });
        return { rows, depleted: true, lasted, balance: 0, total };
      }
    }
    rows.push({ year, withdrawn: total, value: balance });
    w *= 1 + inflation;
  }
  return { rows, depleted: false, lasted: maxYears, balance, total };
}

/** Largest first-year monthly withdrawal that makes the corpus last exactly `n` years. */
export function swpMaxWithdrawal(corpus: number, annualRate: number, inflation: number, n: number): number {
  const i = annualRate / 12;
  let growth = 1; // what ₹1 of corpus becomes
  let cost = 0; // what a ₹1 first-year withdrawal costs by then
  let w = 1;
  for (let year = 1; year <= n; year++) {
    for (let m = 0; m < 12; m++) {
      growth *= 1 + i;
      cost = cost * (1 + i) + w;
    }
    w *= 1 + inflation;
  }
  return cost > 0 ? (corpus * growth) / cost : 0;
}

export interface RetirementInput {
  age: number;
  retireAge: number;
  life: number;
  monthlyExpense: number;
  inflation: number;
  preReturn: number;
  postReturn: number;
  savings: number;
  atStart: boolean;
}

export function retirement(v: RetirementInput) {
  const toGo = Math.min(MAX_YEARS, Math.max(0, v.retireAge - v.age));
  const retired = Math.min(MAX_YEARS, Math.max(0, Math.round(v.life - v.retireAge)));
  const expense = v.monthlyExpense * Math.pow(1 + v.inflation, toGo);

  // Corpus = present value of every month-end withdrawal, raised by inflation once a year.
  const mi = v.postReturn / 12;
  let corpus = 0;
  if (retired > 0) {
    const a12 = mi !== 0 ? (1 - Math.pow(1 + mi, -12)) / mi : 12;
    const q = (1 + v.inflation) / Math.pow(1 + mi, 12);
    const k = Math.abs(q - 1) < 1e-12 ? retired : (1 - Math.pow(q, retired)) / (1 - q);
    corpus = expense * a12 * k;
  }

  const savingsAtRetirement = v.savings * Math.pow(1 + v.preReturn, toGo);
  const shortfall = Math.max(0, corpus - savingsAtRetirement);
  const factor = sip(1, v.preReturn, toGo, 0, v.atStart).value;
  const monthlySip = factor > 0 ? shortfall / factor : 0;

  let balance = corpus;
  let w = expense;
  const rows: { year: number; value: number }[] = [{ year: 0, value: corpus }];
  for (let year = 1; year <= retired; year++) {
    for (let m = 0; m < 12; m++) balance = balance * (1 + mi) - w;
    rows.push({ year, value: Math.max(0, balance) });
    w *= 1 + v.inflation;
  }
  return { corpus, monthlySip, shortfall, savingsAtRetirement, expense, toGo, retired, rows };
}

export interface Phase {
  amount: number;
  from: number;
  to: number;
}

/** `from`/`to` are years already completed: 0 to 3 is the first three years. Where two phases
 *  overlap, the one listed first is used (and `overlap` is set so the page can say so). */
export function phased(input: Phase[], annualRate: number, atStart: boolean) {
  const phases = input
    .filter((p) => p.amount > 0 && p.to > p.from)
    .map((p) => ({ ...p, a: Math.round(p.from * 12), b: Math.round(p.to * 12), months: 0 }));
  const totalMonths = phases.length ? Math.max(...phases.map((p) => p.b)) : 0;
  let overlap = false;
  let idle = 0;
  const res = monthlySchedule(totalMonths, annualRate, atStart, (month) => {
    const hits = phases.filter((p) => month > p.a && month <= p.b);
    if (hits.length > 1) overlap = true;
    if (!hits.length) {
      idle++;
      return 0;
    }
    hits[0].months++;
    return hits[0].amount;
  });
  return { ...res, phases, overlap, idle, totalYears: totalMonths / 12 };
}
