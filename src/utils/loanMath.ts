/**
 * Loan maths shared by the Add/Edit Liability form (Home, Vehicle, Personal,
 * Education, Gold, Business, Friends / Family loans and Credit Cards) and the
 * Loan Planner calculator. Pure functions, no React.
 * All rates are annual percentages; all periods are months.
 */

export interface LoanDetails {
  /** Sanctioned / original loan amount. */
  originalAmount?: number;
  /** Original tenure in months. */
  tenureMonths?: number;
  processingFee?: number;
  /** Foreclosure / prepayment charge as % of the amount prepaid. */
  foreclosurePct?: number;
  /** Gross monthly household income, for EMI-to-income (FOIR) checks. */
  monthlyIncome?: number;
  /** Marginal income-tax slab (%) used for tax-benefit estimates. */
  taxSlab?: number;

  // Planned prepayments (what-if)
  extraMonthly?: number;
  lumpSum?: number;
  lumpSumAfterMonths?: number;

  // Home loan
  propertyValue?: number;
  downPayment?: number;
  stampDutyPct?: number;
  rateType?: 'floating' | 'fixed';
  selfOccupied?: boolean;

  // Vehicle loan
  vehiclePrice?: number;
  insuranceYearly?: number;
  runningCostMonthly?: number;
  /** Expected resale value after the loan ends, % of price. */
  resalePct?: number;

  // Personal loan
  flatRate?: number;

  // Education loan
  courseMonths?: number;
  moratoriumExtraMonths?: number;
  payInterestInMoratorium?: boolean;
  disbursed?: number;

  // Gold loan
  goldGrams?: number;
  /** Purity of the pledged gold in karat (24, 22, 21, 20, 18). */
  goldKarat?: number;
  /** 24K rate per gram. Empty = use today's live rate. */
  goldPricePerGram?: number;
  /** Highest loan-to-value the lender allows (%). */
  maxLtvPct?: number;
  /** LTV at which the lender may ask for a top-up or auction the gold (%). */
  marginCallLtvPct?: number;
  goldRepayMode?: 'emi' | 'interest_only' | 'bullet';
  goldCompounding?: 'simple' | 'monthly';

  // Business loan
  monthlyRevenue?: number;
  /** Cash the business earns each month before any loan payment. */
  monthlyOperatingProfit?: number;
  otherDebtService?: number;
  gstOnFeePct?: number;
  /** What the borrowed money earns inside the business (% a year). */
  expectedRoiPct?: number;
  collateralValue?: number;

  // Gold + Business: compare with a cheaper lender
  altRate?: number;
  altFee?: number;

  // Friends / Family
  interestBasis?: 'simple' | 'compound';
  /** Rate as quoted by people: % per month. */
  ratePerMonth?: number;
  payments?: LoanPayment[];
  /** Bank personal-loan rate to compare against (% a year). */
  benchmarkRate?: number;
  /** Bank deposit rate the lender could have earned instead (% a year). */
  depositRate?: number;

  // Credit card
  creditLimit?: number;
  minDuePct?: number;
  minDueFloor?: number;
  gstOnInterestPct?: number;
  /** A fixed amount the person plans to pay each month. */
  planPayment?: number;
  annualFee?: number;
  annualSpend?: number;
  rewardPct?: number;
  emiConvRate?: number;
  emiConvFeePct?: number;
  emiConvMonths?: number;

  // Line of credit (creditLimit, annualFee, rateType, collateralValue, maxLtvPct, planPayment,
  // benchmarkRate and depositRate are shared with the other kinds)
  /** Yearly fee charged on the part of the limit you have not drawn (%). */
  unusedFeePct?: number;
  /** New money you expect to draw each month. */
  locMonthlyDraw?: number;
  /** Cash sitting idle that could pay the balance down. */
  idleCash?: number;

  // Other liability (planPayment, tenureMonths, interestBasis, expectedRoiPct are shared)
  /** Late fee as % of the amount outstanding, charged every month it is overdue. */
  lateFeePct?: number;
  /** One-off late fee or penalty. */
  lateFixedFee?: number;
  /** A one-time amount the creditor has offered to settle for. */
  settlementOffer?: number;
}

export interface LoanPayment {
  id: string;
  /** ISO yyyy-mm-dd */
  date: string;
  amount: number;
}

export type LoanKind =
  | 'home_loan'
  | 'car_loan'
  | 'personal_loan'
  | 'education_loan'
  | 'gold_loan'
  | 'business_loan'
  | 'friends_family'
  | 'credit_card'
  | 'line_of_credit'
  | 'other_liability';

export const LOAN_KINDS: LoanKind[] = [
  'home_loan',
  'car_loan',
  'personal_loan',
  'education_loan',
  'gold_loan',
  'business_loan',
  'friends_family',
  'credit_card',
  'line_of_credit',
  'other_liability',
];

export function isLoanKind(c: string | undefined): c is LoanKind {
  return !!c && (LOAN_KINDS as string[]).includes(c);
}

const n0 = (v: number | undefined) => (Number.isFinite(v) && (v as number) > 0 ? (v as number) : 0);

/** Standard reducing-balance EMI. Handles 0% interest. */
export function emiFor(principal: number, annualRate: number, months: number): number {
  const P = n0(principal);
  const n = Math.round(n0(months));
  if (P <= 0 || n <= 0) return 0;
  const r = n0(annualRate) / 1200;
  if (r === 0) return P / n;
  const f = Math.pow(1 + r, n);
  return (P * r * f) / (f - 1);
}

/** Months to clear `principal` paying `emi` a month. Infinity if the EMI never covers the interest. */
export function monthsToClear(principal: number, annualRate: number, emi: number): number {
  const P = n0(principal);
  const E = n0(emi);
  if (P <= 0) return 0;
  if (E <= 0) return Infinity;
  const r = n0(annualRate) / 1200;
  if (r === 0) return Math.ceil(P / E);
  if (E <= P * r) return Infinity;
  return Math.ceil(-Math.log(1 - (P * r) / E) / Math.log(1 + r));
}

/** Largest loan an EMI can service over `months`. */
export function principalForEmi(emi: number, annualRate: number, months: number): number {
  const E = n0(emi);
  const n = Math.round(n0(months));
  if (E <= 0 || n <= 0) return 0;
  const r = n0(annualRate) / 1200;
  if (r === 0) return E * n;
  return (E * (Math.pow(1 + r, n) - 1)) / (r * Math.pow(1 + r, n));
}

export interface ScheduleRow {
  month: number;
  opening: number;
  interest: number;
  principal: number;
  extra: number;
  closing: number;
}

export interface ScheduleOptions {
  principal: number;
  annualRate: number;
  emi: number;
  extraMonthly?: number;
  lumpSum?: number;
  /** Lump sum is paid after this many EMIs (1 = after the first EMI). */
  lumpSumAfterMonths?: number;
  /** Cap to guard against runaway loops. */
  maxMonths?: number;
}

export interface ScheduleResult {
  rows: ScheduleRow[];
  months: number;
  totalInterest: number;
  totalPaid: number;
  /** False when the EMI does not cover the monthly interest. */
  clears: boolean;
}

export function buildSchedule(o: ScheduleOptions): ScheduleResult {
  const r = n0(o.annualRate) / 1200;
  const emi = n0(o.emi);
  const extraM = n0(o.extraMonthly);
  const lump = n0(o.lumpSum);
  const lumpAt = Math.max(1, Math.round(n0(o.lumpSumAfterMonths) || 1));
  const cap = o.maxMonths ?? 1200;
  const rows: ScheduleRow[] = [];
  let bal = n0(o.principal);
  let totalInterest = 0;
  let totalPaid = 0;
  let m = 0;
  while (bal > 0.5 && m < cap) {
    m++;
    const interest = bal * r;
    let principalPart = emi - interest;
    if (principalPart <= 0 && extraM <= 0 && !(lump > 0 && m === lumpAt)) {
      // EMI can't even cover interest: stop, loan never clears.
      return { rows, months: m - 1, totalInterest, totalPaid, clears: false };
    }
    let extra = extraM + (lump > 0 && m === lumpAt ? lump : 0);
    let paid = emi + extraM + (lump > 0 && m === lumpAt ? lump : 0);
    if (principalPart + extra >= bal) {
      // Final instalment.
      principalPart = Math.min(Math.max(principalPart, 0), bal);
      extra = bal - principalPart;
      paid = interest + principalPart + extra;
    }
    const closing = Math.max(0, bal - principalPart - extra);
    rows.push({ month: m, opening: bal, interest, principal: principalPart, extra, closing });
    totalInterest += interest;
    totalPaid += paid;
    bal = closing;
  }
  return { rows, months: rows.length, totalInterest, totalPaid, clears: bal <= 0.5 };
}

/** Effective annual cost (APR) after fees: the IRR of net disbursal vs the EMI stream. */
export function effectiveApr(principal: number, annualRate: number, months: number, upfrontFees: number): number {
  const P = n0(principal);
  const n = Math.round(n0(months));
  if (P <= 0 || n <= 0) return 0;
  const emi = emiFor(P, annualRate, n);
  const net = P - n0(upfrontFees);
  if (net <= 0) return 0;
  let lo = 0;
  let hi = 1; // 100% a month is plenty
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    const pv = mid === 0 ? emi * n : (emi * (1 - Math.pow(1 + mid, -n))) / mid;
    if (pv > net) lo = mid;
    else hi = mid;
  }
  return ((lo + hi) / 2) * 1200;
}

/** Flat rate -> equivalent reducing-balance rate (the rate banks compare on). */
export function flatToReducingRate(flatRate: number, months: number): number {
  const n = Math.round(n0(months));
  if (n <= 0 || n0(flatRate) <= 0) return 0;
  const P = 100000;
  const emi = (P + (P * n0(flatRate) * (n / 12)) / 100) / n;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    const pv = mid === 0 ? emi * n : (emi * (1 - Math.pow(1 + mid, -n))) / mid;
    if (pv > P) lo = mid;
    else hi = mid;
  }
  return ((lo + hi) / 2) * 1200;
}

export interface PrepaySummary {
  base: ScheduleResult;
  withPrepay: ScheduleResult;
  interestSaved: number;
  monthsSaved: number;
}

export function prepaymentImpact(o: ScheduleOptions): PrepaySummary {
  const base = buildSchedule({ ...o, extraMonthly: 0, lumpSum: 0 });
  const withPrepay = buildSchedule(o);
  return {
    base,
    withPrepay,
    interestSaved: Math.max(0, base.totalInterest - withPrepay.totalInterest),
    monthsSaved: Math.max(0, base.months - withPrepay.months),
  };
}

export interface RateScenario {
  deltaPct: number;
  rate: number;
  newEmiSameTenure: number;
  tenureSameEmi: number;
  totalInterestSameTenure: number;
}

/** What a rate move does to a floating-rate loan. */
export function rateScenarios(principal: number, annualRate: number, months: number, deltas = [-1, -0.5, 0.5, 1, 2]): RateScenario[] {
  const emi = emiFor(principal, annualRate, months);
  return deltas.map((d) => {
    const rate = Math.max(0, annualRate + d);
    const e = emiFor(principal, rate, months);
    return {
      deltaPct: d,
      rate,
      newEmiSameTenure: e,
      tenureSameEmi: monthsToClear(principal, rate, emi),
      totalInterestSameTenure: e * Math.round(months) - principal,
    };
  });
}

/** Sum interest / principal for the first `months` rows of a schedule. */
export function sumFirst(rows: ScheduleRow[], months: number) {
  let interest = 0;
  let principal = 0;
  for (const r of rows.slice(0, months)) {
    interest += r.interest;
    principal += r.principal + r.extra;
  }
  return { interest, principal };
}

export interface MoratoriumResult {
  /** Balance when EMIs begin. */
  balanceAtRepayment: number;
  interestAccrued: number;
  /** Monthly simple interest payable during the moratorium, if paid as you go. */
  monthlyInterestDuring: number;
  emiAfter: number;
  totalInterest: number;
  totalPaid: number;
}

/**
 * Education loan: simple interest on the amount disbursed during the course +
 * grace period. Either paid monthly (balance stays put) or capitalised.
 */
export function moratoriumLoan(opts: {
  principal: number;
  annualRate: number;
  moratoriumMonths: number;
  repayMonths: number;
  payInterest: boolean;
}): MoratoriumResult {
  const P = n0(opts.principal);
  const r = n0(opts.annualRate) / 1200;
  const mm = Math.round(n0(opts.moratoriumMonths));
  const monthlyInterest = P * r;
  const accrued = monthlyInterest * mm;
  if (opts.payInterest) {
    const emi = emiFor(P, opts.annualRate, opts.repayMonths);
    return {
      balanceAtRepayment: P,
      interestAccrued: accrued,
      monthlyInterestDuring: monthlyInterest,
      emiAfter: emi,
      totalInterest: accrued + (emi * opts.repayMonths - P),
      totalPaid: P + accrued + (emi * opts.repayMonths - P),
    };
  }
  const bal = P + accrued;
  const emi = emiFor(bal, opts.annualRate, opts.repayMonths);
  const total = emi * Math.round(opts.repayMonths);
  return {
    balanceAtRepayment: bal,
    interestAccrued: accrued,
    monthlyInterestDuring: monthlyInterest,
    emiAfter: emi,
    totalInterest: total - P,
    totalPaid: total,
  };
}

/** Months between two ISO dates (whole months, never negative). */
export function monthsBetween(fromIso: string | undefined, to: Date = new Date()): number {
  if (!fromIso) return 0;
  const d = new Date(fromIso);
  if (Number.isNaN(d.getTime())) return 0;
  const m = (to.getFullYear() - d.getFullYear()) * 12 + (to.getMonth() - d.getMonth()) - (to.getDate() < d.getDate() ? 1 : 0);
  return Math.max(0, m);
}

export function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth() + months, Math.min(date.getDate(), 28));
  return d;
}

/** Indian tax limits used for the benefit estimates (old regime). */
export const TAX = {
  homeInterest24b: 200000,
  principal80C: 150000,
  eduInterest80EYears: 8,
} as const;

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/** Monthly IRR of a cash-flow list (flows[0] = money received now, the rest are payments, negative). Returns % a year (x12). */
export function irrMonthly(flows: number[]): number {
  const npv = (m: number) => flows.reduce((sum, f, t) => sum + f / Math.pow(1 + m, t), 0);
  if (flows.length < 2 || npv(0) >= 0) return 0;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) < 0) lo = mid;
    else hi = mid;
  }
  return ((lo + hi) / 2) * 1200;
}

/** Whole days from one ISO date to another (negative if `to` is earlier). Uses calendar days, so time zones and DST cannot shift it. */
export function daysBetween(fromIso: string, toIso: string): number {
  const a = new Date(fromIso);
  const b = new Date(toIso);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

/** Today as an ISO yyyy-mm-dd in the device's own calendar. */
export function todayIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// ---------------------------------------------------------------------------
// Gold loan
// ---------------------------------------------------------------------------

/** Value of pledged gold: grams x purity / 24 x 24K rate per gram. */
export function goldValue(grams: number | undefined, karat: number | undefined, price24k: number): number {
  const k = Math.min(24, n0(karat) || 22);
  return n0(grams) * (k / 24) * n0(price24k);
}

/** RBI cap on loan-to-value for gold loans, by loan size (rupees): 85% up to 2.5 lakh, 80% up to 5 lakh, 75% above. */
export function rbiGoldLtvCap(loanAmount: number): number {
  if (loanAmount <= 250000) return 85;
  if (loanAmount <= 500000) return 80;
  return 75;
}

export interface GoldPlan {
  months: number;
  monthlyInterest: number;
  totalInterest: number;
  /** Amount due on the last day (principal for interest-only, principal + all interest for bullet). */
  payAtEnd: number;
  /** Cost a year including the processing fee. */
  apr: number;
  /** Same cost with monthly compounding folded in. */
  ear: number;
}

/** Interest-only loans (interest monthly, principal at the end) and bullet loans (everything at the end). */
export function goldRepaymentPlan(o: {
  principal: number;
  annualRate: number;
  months: number;
  mode: 'interest_only' | 'bullet';
  compounding: 'simple' | 'monthly';
  fee: number;
}): GoldPlan {
  const P = n0(o.principal);
  const n = Math.max(1, Math.round(n0(o.months)));
  const r = n0(o.annualRate) / 1200;
  const monthlyInterest = P * r;
  const flows: number[] = [P - n0(o.fee)];
  let totalInterest: number;
  let payAtEnd: number;
  if (o.mode === 'interest_only') {
    totalInterest = monthlyInterest * n;
    payAtEnd = P;
    for (let t = 1; t < n; t++) flows.push(-monthlyInterest);
    flows.push(-(P + monthlyInterest));
  } else {
    totalInterest = o.compounding === 'monthly' ? P * (Math.pow(1 + r, n) - 1) : monthlyInterest * n;
    payAtEnd = P + totalInterest;
    for (let t = 1; t < n; t++) flows.push(0);
    flows.push(-payAtEnd);
  }
  const apr = P > 0 ? irrMonthly(flows) : 0;
  const ear = (Math.pow(1 + apr / 1200, 12) - 1) * 100;
  return { months: n, monthlyInterest, totalInterest, payAtEnd, apr, ear };
}

// ---------------------------------------------------------------------------
// Friends / Family: informal loan ledger
// ---------------------------------------------------------------------------

export interface LedgerResult {
  principalLeft: number;
  /** Interest that has built up and is not yet paid. */
  interestDue: number;
  totalDue: number;
  interestAccrued: number;
  interestPaid: number;
  principalPaid: number;
  totalPaid: number;
  /** Money paid beyond everything owed (a credit in the borrower's favour). */
  overpaid: number;
  days: number;
}

function accrueInterest(principal: number, unpaid: number, annualRate: number, days: number, compound: boolean): number {
  if (days <= 0 || annualRate <= 0) return 0;
  if (!compound) return (principal * annualRate * days) / 36500;
  const base = principal + unpaid;
  return base * (Math.pow(1 + annualRate / 1200, days / 30.4375) - 1);
}

/**
 * What is owed on an informal loan as of a date. Interest runs day by day from the start date.
 * Each payment goes to unpaid interest first and then to principal (the usual way to settle).
 * Simple interest is charged on the principal only; compound adds unpaid interest to the base.
 */
export function ledgerBalance(o: {
  principal: number;
  annualRate: number;
  startDate: string;
  payments: LoanPayment[];
  compound: boolean;
  asOf: string;
}): LedgerResult | null {
  if (!o.startDate || Number.isNaN(new Date(o.startDate).getTime())) return null;
  let principalLeft = n0(o.principal);
  let interestDue = 0;
  let interestAccrued = 0;
  let interestPaid = 0;
  let principalPaid = 0;
  let overpaid = 0;
  let cursor = o.startDate;
  const pays = o.payments
    .filter((p) => p.date && n0(p.amount) > 0 && !Number.isNaN(new Date(p.date).getTime()) && p.date <= o.asOf)
    .sort((a, b) => a.date.localeCompare(b.date));
  const step = (to: string) => {
    const d = Math.max(0, daysBetween(cursor, to));
    const add = accrueInterest(principalLeft, interestDue, o.annualRate, d, o.compound);
    interestDue += add;
    interestAccrued += add;
    if (to > cursor) cursor = to;
  };
  for (const p of pays) {
    step(p.date);
    const toInterest = Math.min(p.amount, interestDue);
    interestDue -= toInterest;
    interestPaid += toInterest;
    const rest = p.amount - toInterest;
    const toPrincipal = Math.min(rest, principalLeft);
    principalLeft -= toPrincipal;
    principalPaid += toPrincipal;
    overpaid += rest - toPrincipal;
  }
  step(o.asOf);
  return {
    principalLeft,
    interestDue,
    totalDue: principalLeft + interestDue,
    interestAccrued,
    interestPaid,
    principalPaid,
    totalPaid: interestPaid + principalPaid + overpaid,
    overpaid,
    days: Math.max(0, daysBetween(o.startDate, o.asOf)),
  };
}

// ---------------------------------------------------------------------------
// Credit card
// ---------------------------------------------------------------------------

export interface CardPayoff {
  months: number;
  /** Interest charged, GST on it included. */
  totalInterest: number;
  totalPaid: number;
  clears: boolean;
  /** First month's payment. */
  firstPayment: number;
}

/**
 * Pay a card down with no new spends. `minimum` pays the bank's minimum due each month
 * (a % of the balance, never below the floor); `fixed` pays the same amount every month.
 * Interest is charged monthly at rate / 12 on the whole balance, plus GST on that interest.
 */
export function cardPayoff(o: {
  balance: number;
  annualRate: number;
  gstPct: number;
  mode: 'minimum' | 'fixed';
  minPct: number;
  minFloor: number;
  payment: number;
  maxMonths?: number;
}): CardPayoff {
  const r = (n0(o.annualRate) / 1200) * (1 + n0(o.gstPct) / 100);
  const cap = o.maxMonths ?? 600;
  let bal = n0(o.balance);
  let totalInterest = 0;
  let totalPaid = 0;
  let months = 0;
  let firstPayment = 0;
  while (bal > 0.5 && months < cap) {
    months++;
    const interest = bal * r;
    const due = bal + interest;
    const pay = Math.min(due, o.mode === 'minimum' ? Math.max((due * n0(o.minPct)) / 100, n0(o.minFloor)) : n0(o.payment));
    if (months === 1) firstPayment = pay;
    if (o.mode === 'fixed' && pay <= interest + 0.01) return { months: months - 1, totalInterest, totalPaid, clears: false, firstPayment };
    totalInterest += interest;
    totalPaid += pay;
    bal = due - pay;
  }
  return { months, totalInterest, totalPaid, clears: bal <= 0.5, firstPayment };
}

/** Turning a card balance into a bank EMI plan: GST applies to both the interest and the processing fee. */
export function cardEmiConversion(o: { balance: number; annualRate: number; months: number; feePct: number; gstPct: number }) {
  const P = n0(o.balance);
  const n = Math.max(1, Math.round(n0(o.months)));
  const gst = 1 + n0(o.gstPct) / 100;
  const emi = emiFor(P, o.annualRate, n);
  const interest = Math.max(0, emi * n - P) * gst;
  const fee = ((P * n0(o.feePct)) / 100) * gst;
  // The monthly outgo is the principal plus interest-with-GST, spread over the plan.
  return { emi, monthly: (P + interest) / n, months: n, interest, fee, totalCost: interest + fee };
}

// ---------------------------------------------------------------------------
// Line of credit / overdraft
// ---------------------------------------------------------------------------

export interface LocMonth {
  month: number;
  opening: number;
  interest: number;
  draw: number;
  payment: number;
  closing: number;
}

export interface LocProjection {
  rows: LocMonth[];
  totalInterest: number;
  totalPaid: number;
  totalDrawn: number;
  /** First month the balance touches the limit (null if it never does within the horizon). */
  limitHitMonth: number | null;
  /** First month the balance reaches zero (null if it does not within the horizon). */
  clearMonth: number | null;
  /** New draws the limit could not fund, because the line was already full. */
  unfunded: number;
  endBalance: number;
}

/**
 * Walk a revolving line forward month by month. Interest runs on the opening balance and is added
 * to it (the way an overdraft is debited). `payment` is the total you pay each month, interest included.
 * Draws that would push the balance over the limit are cut back and counted as `unfunded`.
 */
export function locProjection(o: {
  balance: number;
  limit: number;
  annualRate: number;
  monthlyDraw: number;
  monthlyPayment: number;
  months: number;
}): LocProjection {
  const r = n0(o.annualRate) / 1200;
  const limit = n0(o.limit);
  const draw = n0(o.monthlyDraw);
  const pay = n0(o.monthlyPayment);
  const horizon = Math.max(1, Math.round(n0(o.months)));
  const rows: LocMonth[] = [];
  let bal = n0(o.balance);
  let totalInterest = 0;
  let totalPaid = 0;
  let totalDrawn = 0;
  let unfunded = 0;
  let limitHitMonth: number | null = null;
  let clearMonth: number | null = bal <= 0.5 ? 0 : null;
  for (let m = 1; m <= horizon; m++) {
    const opening = bal;
    const interest = opening * r;
    let next = opening + interest;
    const paid = Math.min(pay, next);
    next -= paid;
    let d = draw;
    if (limit > 0 && next + d > limit) {
      const allowed = Math.max(0, limit - next);
      unfunded += d - allowed;
      d = allowed;
    }
    next += d;
    if (limit > 0 && next >= limit - 0.5 && limitHitMonth === null) limitHitMonth = m;
    if (next <= 0.5 && clearMonth === null) clearMonth = m;
    totalInterest += interest;
    totalPaid += paid;
    totalDrawn += d;
    rows.push({ month: m, opening, interest, draw: d, payment: paid, closing: next });
    bal = next;
  }
  return { rows, totalInterest, totalPaid, totalDrawn, limitHitMonth, clearMonth, unfunded, endBalance: bal };
}

/**
 * What a year of this line costs: interest on what is drawn, the fee on what is not, and the annual fee.
 * `effectivePct` spreads all of it over the amount drawn, which is the number to compare with a loan's rate.
 */
export function locYearlyCost(o: { drawn: number; limit: number; annualRate: number; unusedFeePct: number; annualFee: number }) {
  const drawn = n0(o.drawn);
  const undrawn = Math.max(0, n0(o.limit) - drawn);
  const interest = (drawn * n0(o.annualRate)) / 100;
  const unusedFee = (undrawn * n0(o.unusedFeePct)) / 100;
  const fee = n0(o.annualFee);
  const total = interest + unusedFee + fee;
  return { interest, unusedFee, fee, total, effectivePct: drawn > 0 ? (total / drawn) * 100 : 0, undrawn };
}

/** Most you may draw against pledged security: collateral x allowed LTV, never above the sanctioned limit. */
export function drawingPower(collateral: number, ltvPct: number, limit: number): number {
  const cap = (n0(collateral) * n0(ltvPct)) / 100;
  return n0(limit) > 0 ? Math.min(cap, n0(limit)) : cap;
}

// ---------------------------------------------------------------------------
// Other liability
// ---------------------------------------------------------------------------

/**
 * What it costs to be late: a one-off penalty, a monthly late fee on the amount owed, and the normal
 * interest that keeps running. Months can be fractional (days / 30).
 */
export function overdueCost(o: {
  outstanding: number;
  annualRate: number;
  lateFeePct: number;
  lateFixedFee: number;
  months: number;
  compound: boolean;
}) {
  const P = n0(o.outstanding);
  const m = Math.max(0, o.months);
  const r = n0(o.annualRate) / 1200;
  const interest = o.compound ? P * (Math.pow(1 + r, m) - 1) : P * r * m;
  const lateFee = (P * n0(o.lateFeePct) * m) / 100;
  const fixed = m > 0 ? n0(o.lateFixedFee) : 0;
  const extra = interest + lateFee + fixed;
  return { interest, lateFee, fixed, extra, total: P + extra };
}

/**
 * Pay a debt down now, or invest the money and pay later? Returns the yearly gap (positive = investing wins)
 * and what the gap adds up to over `months`, compounding both the debt rate and the return.
 */
export function payOrInvest(o: { amount: number; debtRate: number; returnRate: number; months: number }) {
  const P = n0(o.amount);
  const years = Math.max(0, o.months) / 12;
  const yearlyGap = (P * (n0(o.returnRate) - n0(o.debtRate))) / 100;
  const grown = P * Math.pow(1 + n0(o.returnRate) / 100, years);
  const owed = P * Math.pow(1 + n0(o.debtRate) / 100, years);
  return { yearlyGap, spreadPct: n0(o.returnRate) - n0(o.debtRate), netAfterHorizon: grown - owed };
}
