import { BUDGET_CATEGORIES } from '../budgetCategories';
import type { Answers, LineKind, LineSource, Plan, PlanLine, PlannerContext } from './types';

/** Categories the planner (and the AI) may use. */
export const PLANNER_CATEGORIES: string[] = [...BUDGET_CATEGORIES, 'Family Support'];

const KIND: Record<string, LineKind> = {
  'Housing & Rent': 'need',
  Groceries: 'need',
  Transport: 'need',
  Healthcare: 'need',
  Education: 'need',
  Insurance: 'need',
  'EMI & Loans': 'need',
  Utilities: 'need',
  Childcare: 'need',
  Taxes: 'need',
  'Credit Card Payment': 'need',
  'Family Support': 'need',
  'Cash Withdrawal': 'need',
  Investment: 'save',
  'Food & Dining': 'want',
  Entertainment: 'want',
  Shopping: 'want',
  'Travel & Vacations': 'want',
  Subscriptions: 'want',
  'Personal Care': 'want',
  'Other Expense': 'want',
};

/** Needs / wants / savings bucket for a category (custom names count as wants). */
export function categoryKind(category: string): LineKind {
  return KIND[category] ?? 'want';
}

const num = (a: Answers, id: string): number | undefined => {
  const v = a[id];
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;
};
/** Sum of the numbers that were actually answered; undefined when none were. */
const sumDefined = (...vals: (number | undefined)[]) => {
  const d = vals.filter((v): v is number => v !== undefined);
  return d.length ? d.reduce((s, v) => s + v, 0) : undefined;
};

const FREQ_PER_MONTH: Record<string, number> = { none: 0, few: 2, weekly: 4, often: 10, daily: 22 };
const round = (v: number) => (v < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100);

/** Required monthly SIP to reach `target` in `years`, using a conservative return for the horizon. */
export function monthlyForGoal(target: number, years: number): number {
  const yrs = Math.max(years, 0.5);
  const annual = yrs <= 2 ? 0.05 : yrs <= 5 ? 0.08 : yrs <= 10 ? 0.11 : 0.12;
  const i = annual / 12;
  const n = Math.round(yrs * 12);
  return (target * i) / (Math.pow(1 + i, n) - 1);
}

/** The income the plan is built on: a weak month for irregular earners, else the stated figure. */
export function planningIncomeOf(a: Answers, ctx: PlannerContext): { planning: number; stated: number } {
  const stated = (num(a, 'monthlyIncome') ?? ctx.avgIncome) + (num(a, 'otherIncome') ?? 0);
  const irregular = ['variable', 'business', 'freelance'].includes(String(a.incomeType));
  const low = num(a, 'lowIncome');
  const planning = irregular ? (low !== undefined ? low + (num(a, 'otherIncome') ?? 0) : stated * 0.85) : stated;
  return { planning, stated };
}

export function buildBaselinePlan(a: Answers, ctx: PlannerContext): Plan {
  const { planning, stated } = planningIncomeOf(a, ctx);
  const warnings: string[] = [];
  const tips: string[] = [];

  if (planning <= 0) {
    return { engine: 'smart', lines: [], planningIncome: 0, totals: { needs: 0, wants: 0, savings: 0, total: 0 }, deficit: 0, warnings: ['Tell me your monthly income and I will build the plan around it.'], tips };
  }

  const tier = String(a.city ?? 'tier2');
  const perPerson = tier === 'metro' ? 4500 : tier === 'small' ? 3200 : 3800;
  const adults = num(a, 'adults') ?? 1;
  const kids = num(a, 'kids') ?? 0;
  const people = Math.max(adults + kids * 0.6, 1);

  const lines: PlanLine[] = [];
  const add = (category: string, answered: number | undefined, estimate: number, why: { you: string; history?: string; estimate: string }) => {
    let amount: number;
    let source: LineSource;
    let note: string;
    if (answered !== undefined) {
      amount = answered;
      source = 'you';
      note = why.you;
    } else if (ctx.history[category] > 0) {
      amount = ctx.history[category];
      source = 'history';
      note = why.history ?? 'Your average over the last 3 months.';
    } else {
      amount = estimate;
      source = 'estimate';
      note = why.estimate;
    }
    if (amount > 0) lines.push({ category, amount, kind: categoryKind(category), source, note });
  };

  // Housing
  const housing = String(a.housing ?? '');
  const housingAnswered =
    housing === 'own_free' || housing === 'own_loan' ? sumDefined(num(a, 'maintenance'), num(a, 'help'), num(a, 'propertyTax') !== undefined ? 0 : undefined) ?? 0
    : housing === 'family' ? sumDefined(num(a, 'familyContribution'), num(a, 'help')) ?? 0
    : sumDefined(num(a, 'rent'), num(a, 'maintenance'), num(a, 'help'));
  add('Housing & Rent', housing ? housingAnswered : undefined, planning * 0.22, {
    you: housing === 'own_loan' ? 'Upkeep and help. Your home EMI sits under EMI & Loans.' : 'Rent, society charges and domestic help you told me about.',
    estimate: 'About 22% of income is typical for housing. Tell me your rent for a sharper number.',
  });

  // Utilities
  add('Utilities', sumDefined(num(a, 'electricity'), num(a, 'mobileNet'), num(a, 'waterGas')), planning * 0.06 + people * 300, {
    you: 'Electricity, mobile and internet, water and gas.',
    estimate: 'A typical bills estimate for your household size.',
  });

  // Food
  add('Groceries', num(a, 'groceries'), people * perPerson, {
    you: 'Your own estimate.',
    estimate: `Roughly ₹${perPerson.toLocaleString('en-IN')} per person for ${people.toFixed(1)} people in your kind of city.`,
  });
  const eatTimes = a.eatOut !== undefined ? FREQ_PER_MONTH[String(a.eatOut)] : undefined;
  const delTimes = a.delivery !== undefined ? FREQ_PER_MONTH[String(a.delivery)] : undefined;
  const foodAnswered =
    eatTimes === undefined && delTimes === undefined
      ? undefined
      : (eatTimes ?? 0) * (num(a, 'eatOutBill') ?? 600) + (delTimes ?? 0) * (num(a, 'deliveryBill') ?? 350);
  add('Food & Dining', foodAnswered, planning * 0.05, { you: 'How often you eat out and order in, times your usual bill.', estimate: 'About 5% of income for eating out.' });

  // Transport
  const commute = Array.isArray(a.commute) ? (a.commute as string[]) : [];
  const ownsVehicle = commute.includes('car') || commute.includes('bike');
  const transportAnswered = commute.length
    ? sumDefined(num(a, 'fuel'), num(a, 'vehicleUpkeep'), num(a, 'transitCab')) ?? (commute.every((c) => c === 'wfh') ? 0 : undefined)
    : undefined;
  add('Transport', transportAnswered, planning * 0.07, { you: 'Fuel, upkeep, public transport and cabs.', estimate: 'About 7% of income is typical for getting around.' });

  // Health & insurance
  add('Healthcare', num(a, 'medicines') ?? (a.chronic === false ? 0 : undefined), planning * 0.025, {
    you: 'Regular medicines, tests and doctor visits.',
    estimate: 'A small monthly medical cushion (about 2.5% of income).',
  });
  if (a.chronic === false && !lines.some((l) => l.category === 'Healthcare')) {
    lines.push({ category: 'Healthcare', amount: round(planning * 0.015), kind: 'need', source: 'estimate', note: 'Nobody has a regular condition, so just a small cushion for the odd visit.' });
  }
  const insAnnual = sumDefined(num(a, 'healthPremium'), num(a, 'termPremium'), num(a, 'otherIns'));
  add('Insurance', insAnnual !== undefined ? insAnnual / 12 : a.healthIns === false && a.termIns === false ? 0 : undefined, 0, {
    you: 'Yearly premiums ÷ 12, so the bill is already saved by the time it is due.',
    estimate: '',
  });

  // Family
  add('Education', sumDefined(num(a, 'schoolFees'), num(a, 'tuition'), num(a, 'ownLearning')), 0, { you: 'School or college fees, tuition and your own learning.', estimate: '' });
  add('Childcare', num(a, 'daycare'), 0, { you: 'Daycare, nanny or playschool.', estimate: '' });
  add('Family Support', num(a, 'parentsAmount'), 0, { you: 'What you send or spend on your parents and relatives.', estimate: '' });

  // Debt
  const homeEmi = num(a, 'homeEmi') ?? (housing === 'own_loan' ? ctx.homeEmi || undefined : undefined);
  const vehicleEmi = num(a, 'vehicleEmi') ?? (ownsVehicle ? ctx.vehicleEmi || undefined : undefined);
  const otherEmi = num(a, 'otherEmi') ?? (ctx.otherEmi || undefined);
  add('EMI & Loans', sumDefined(homeEmi, vehicleEmi, otherEmi), 0, { you: 'Every loan EMI, including the ones tracked in Liabilities.', estimate: '' });
  add('Credit Card Payment', a.ccUse === 'carry' ? num(a, 'ccExtra') : undefined, 0, {
    you: 'Extra towards clearing card dues. Normal card spending sits in its own category.',
    estimate: '',
  });

  // Lifestyle
  add('Shopping', num(a, 'shopping'), planning * 0.05, { you: 'Your own estimate.', estimate: 'About 5% of income for shopping.' });
  add('Entertainment', num(a, 'entertainment'), planning * 0.03, { you: 'Your own estimate.', estimate: 'About 3% of income for fun.' });
  add('Subscriptions', num(a, 'subscriptions'), planning * 0.01, { you: 'Your own estimate.', estimate: 'About 1% of income for subscriptions.' });
  add('Personal Care', num(a, 'personalCare'), planning * 0.02, { you: 'Salon, grooming and gym.', estimate: 'About 2% of income for personal care.' });
  const tripsPerYear = a.trips !== undefined ? (a.trips === 'none' ? 0 : Number(a.trips)) : undefined;
  add('Travel & Vacations', tripsPerYear === undefined ? undefined : (tripsPerYear * (num(a, 'tripCost') ?? 15000)) / 12, 0, {
    you: 'Trips per year × cost per trip, spread over 12 months.',
    estimate: '',
  });
  add('Taxes', sumDefined(num(a, 'annualTax'), num(a, 'propertyTax')) !== undefined ? (sumDefined(num(a, 'annualTax'), num(a, 'propertyTax')) as number) / 12 : undefined, 0, {
    you: 'Yearly tax you pay yourself ÷ 12.',
    estimate: '',
  });
  const otherParts = sumDefined(num(a, 'festivals') !== undefined ? (num(a, 'festivals') as number) / 12 : undefined, num(a, 'habits'), num(a, 'petsAmount'));
  add('Other Expense', otherParts, 0, { you: 'Festivals and gifts (yearly ÷ 12), pets and personal habits.', estimate: '' });

  // Buffer for surprises: it joins the "wants" so it is squeezed first if money is tight.
  const spendingNow = lines.reduce((s, l) => s + l.amount, 0);
  const bufferPct = a.approach === 'strict' ? 0.03 : a.approach === 'flexible' ? 0.08 : 0.05;
  const buffer = spendingNow * bufferPct;
  if (buffer > 0) {
    const other = lines.find((l) => l.category === 'Other Expense');
    if (other) {
      other.amount += buffer;
      other.note += ` Plus a ${Math.round(bufferPct * 100)}% buffer for surprises.`;
    } else {
      lines.push({ category: 'Other Expense', amount: buffer, kind: 'want', source: 'estimate', note: `A ${Math.round(bufferPct * 100)}% buffer for surprises.` });
    }
  }

  // Savings
  const needsSoFar = lines.filter((l) => l.kind === 'need').reduce((s, l) => s + l.amount, 0);
  const essentialsForEf = needsSoFar || planning * 0.5;
  const have = a.efHave !== undefined ? Number(a.efHave) : undefined;
  const goalMonths = a.efGoal !== undefined ? Number(a.efGoal) : have !== undefined && have >= 7 ? 0 : 6;
  const efGapMonths = have === undefined ? 0 : Math.max(goalMonths - have, 0);
  // Built gradually over two years, and never more than 15% of income, so it is a habit and not a shock.
  const efMonthly = Math.min((efGapMonths * essentialsForEf) / 24, planning * 0.15);

  const goalParts: { label: string; monthly: number }[] = [];
  if (Array.isArray(a.goals)) {
    for (const g of a.goals as string[]) {
      const amt = num(a, `goal:${g}:amount`);
      const yrs = num(a, `goal:${g}:years`);
      if (amt && yrs !== undefined) goalParts.push({ label: g, monthly: monthlyForGoal(amt, yrs) });
    }
  }
  const goalsMonthly = goalParts.reduce((s, g) => s + g.monthly, 0);

  const pctChoice = String(a.saveTarget ?? '');
  const currentSip = num(a, 'currentSip') ?? ctx.sipTotal;
  const desired =
    pctChoice === 'custom' ? num(a, 'saveAmount') ?? 0
    : pctChoice === 'max' ? 0
    : pctChoice ? (Number(pctChoice) / 100) * planning
    : Math.max(currentSip, planning * 0.15);
  const required = efMonthly + goalsMonthly;
  let invest = Math.max(desired, required);
  const wanted = invest;

  const wantsLines = lines.filter((l) => l.kind === 'want');
  const wantsSoFar = wantsLines.reduce((s, l) => s + l.amount, 0);

  // Fit to income: squeeze wants first (down to half), then savings, and only then report a shortfall.
  const total = needsSoFar + wantsSoFar + invest;
  let deficit = 0;
  if (total > planning) {
    let over = total - planning;
    const trimWants = Math.min(over, wantsSoFar * 0.5);
    if (trimWants > 0 && wantsSoFar > 0) {
      const f = 1 - trimWants / wantsSoFar;
      wantsLines.forEach((l) => {
        l.amount *= f;
        l.note += ' Trimmed to fit your income.';
      });
      over -= trimWants;
    }
    const trimInvest = Math.min(over, invest);
    invest -= trimInvest;
    over -= trimInvest;
    deficit = Math.max(over, 0);
  } else if (pctChoice === 'max') {
    invest += planning - total;
  }

  if (invest > 0) {
    const parts: string[] = [];
    if (efMonthly > 0) parts.push(`₹${round(efMonthly).toLocaleString('en-IN')} to build your emergency fund`);
    if (goalsMonthly > 0) parts.push(`₹${round(goalsMonthly).toLocaleString('en-IN')} for your goals`);
    lines.push({
      category: 'Investment',
      amount: invest,
      kind: 'save',
      source: pctChoice || required ? 'you' : 'estimate',
      note: (parts.length ? `Includes ${parts.join(' and ')}.` : pctChoice === 'max' ? 'Everything left after your spending.' : 'Your savings target.') + (invest < wanted * 0.9 ? ' Reduced to fit your income.' : ''),
    });
  }

  // Round, drop dust, sort.
  const final = lines
    .map((l) => ({ ...l, amount: round(l.amount) }))
    .filter((l) => l.amount > 0)
    .sort((x, y) => y.amount - x.amount);

  const totals = { needs: 0, wants: 0, savings: 0, total: 0 };
  for (const l of final) {
    if (l.kind === 'need') totals.needs += l.amount;
    else if (l.kind === 'want') totals.wants += l.amount;
    else totals.savings += l.amount;
    totals.total += l.amount;
  }
  deficit = Math.max(totals.total - planning, 0);
  if (deficit <= planning * 0.01) deficit = 0; // rounding noise, not a real shortfall

  // Warnings and tips
  if (wanted > 0 && invest < wanted * 0.9) {
    warnings.push(`You wanted to save about ₹${round(wanted).toLocaleString('en-IN')} a month, but only ₹${round(Math.max(invest, 0)).toLocaleString('en-IN')} fits after your spending. Your goals will take longer.`);
  }
  if (deficit > 0) warnings.push(`Even after trimming, this plan is ₹${round(deficit).toLocaleString('en-IN')} over your income. Look at your biggest needs first, or raise income.`);
  const emiTotal = sumDefined(homeEmi, vehicleEmi, otherEmi) ?? 0;
  if (emiTotal > planning * 0.4) warnings.push(`EMIs take ${Math.round((emiTotal / planning) * 100)}% of your income. Lenders consider above 40% risky.`);
  if (totals.needs > planning * 0.65) warnings.push(`Needs already use ${Math.round((totals.needs / planning) * 100)}% of income, which leaves little room to save.`);
  if (planning < stated) warnings.push(`Because your income varies, the plan is built on ₹${round(planning).toLocaleString('en-IN')}, your weaker month.`);
  if (a.ccUse === 'carry') tips.push('Card interest is typically 36–42% a year. Clearing dues before investing more usually gives a better return.');
  const dependents = (num(a, 'kids') ?? 0) + (a.supportParents === true ? 1 : 0);
  if (a.healthIns === false) tips.push('You have no health insurance. One hospital stay can wipe out months of savings, so a family floater is worth prioritising.');
  if (a.termIns === false && dependents > 0) tips.push('Someone depends on your income but you have no term cover. It is cheap and protects them.');
  if (have !== undefined && have < 3) tips.push('Build an emergency fund of at least 3 months of expenses before taking market risk.');
  if (a.annualFund === false) tips.push('Yearly costs like insurance and festivals are already spread monthly in this plan. Keep that money aside so it is there when the bill arrives.');
  if (a.taxSaving === true) tips.push('Route part of your Investment amount into ELSS, PPF or NPS to use your 80C and 80CCD limits.');
  if (totals.savings / planning < 0.1 && deficit === 0) tips.push('You are saving under 10% of income. Even one small trim from shopping or eating out can move this.');
  if (totals.savings / planning >= 0.2) tips.push(`You are saving ${Math.round((totals.savings / planning) * 100)}% of income. That is a strong rate.`);

  return { engine: 'smart', lines: final, planningIncome: planning, totals, deficit, warnings, tips: tips.slice(0, 5) };
}

/** Totals for a set of lines (used after the person edits amounts on the review screen). */
export function totalsOf(lines: { category: string; amount: number }[]) {
  const t = { needs: 0, wants: 0, savings: 0, total: 0 };
  for (const l of lines) {
    const k = categoryKind(l.category);
    if (k === 'need') t.needs += l.amount;
    else if (k === 'want') t.wants += l.amount;
    else t.savings += l.amount;
    t.total += l.amount;
  }
  return t;
}

/** Checks an AI-produced plan and returns it only if it is usable. */
export function validateAiPlan(raw: unknown, planningIncome: number): Plan | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { headline?: unknown; lines?: unknown; tips?: unknown; warnings?: unknown };
  if (!Array.isArray(r.lines)) return null;
  const seen = new Set<string>();
  const lines: PlanLine[] = [];
  for (const x of r.lines.slice(0, 30)) {
    const o = x as { category?: unknown; amount?: unknown; note?: unknown };
    const category = typeof o.category === 'string' ? o.category.trim() : '';
    const amount = typeof o.amount === 'number' && Number.isFinite(o.amount) ? Math.round(o.amount) : NaN;
    if (!PLANNER_CATEGORIES.includes(category) || seen.has(category) || !(amount > 0)) continue;
    seen.add(category);
    lines.push({ category, amount, kind: categoryKind(category), source: 'ai', note: typeof o.note === 'string' ? o.note.slice(0, 200) : '' });
  }
  if (lines.length < 3) return null;
  const totals = totalsOf(lines);
  if (planningIncome > 0 && totals.total > planningIncome * 1.03) return null;
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string').map((s) => s.slice(0, 240)).slice(0, 6) : []);
  lines.sort((a, b) => b.amount - a.amount);
  return {
    engine: 'ai',
    headline: typeof r.headline === 'string' ? r.headline.slice(0, 200) : undefined,
    lines,
    planningIncome,
    totals,
    deficit: Math.max(totals.total - planningIncome, 0),
    warnings: strs(r.warnings),
    tips: strs(r.tips),
  };
}
