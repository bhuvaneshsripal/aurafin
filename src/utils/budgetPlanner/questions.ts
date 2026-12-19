import type { Answers, Option, Question, SectionId } from './types';

export const SECTIONS: { id: SectionId; title: string; blurb: string }[] = [
  { id: 'about', title: 'About you & income', blurb: 'What comes in each month decides everything else.' },
  { id: 'household', title: 'Your household', blurb: 'Who you spend for.' },
  { id: 'housing', title: 'Home', blurb: 'Rent, EMI and running the house.' },
  { id: 'utilities', title: 'Bills & utilities', blurb: 'The regular bills.' },
  { id: 'food', title: 'Food', blurb: 'Groceries, eating out and delivery.' },
  { id: 'transport', title: 'Getting around', blurb: 'Commute, fuel and vehicles.' },
  { id: 'health', title: 'Health & insurance', blurb: 'Cover and regular medical costs.' },
  { id: 'family', title: 'Kids, parents & learning', blurb: 'Education, childcare and family support.' },
  { id: 'debt', title: 'Loans & credit cards', blurb: 'What you already owe each month.' },
  { id: 'lifestyle', title: 'Lifestyle', blurb: 'Shopping, fun, travel and the occasional big spend.' },
  { id: 'savings', title: 'Savings & goals', blurb: 'What you want your money to do for you.' },
  { id: 'style', title: 'Your style', blurb: 'How strict or relaxed the plan should be.' },
];

const yn = (a: Answers, id: string) => a[id] === true;
const is = (a: Answers, id: string, v: string) => a[id] === v;
const has = (a: Answers, id: string, v: string) => Array.isArray(a[id]) && (a[id] as string[]).includes(v);
const n = (a: Answers, id: string) => (typeof a[id] === 'number' ? (a[id] as number) : 0);
const kidsCount = (a: Answers) => n(a, 'kids');

const FREQ: Option[] = [
  { value: 'none', label: 'Never' },
  { value: 'few', label: '1–2 times a month' },
  { value: 'weekly', label: 'About weekly' },
  { value: 'often', label: 'Several times a week' },
  { value: 'daily', label: 'Almost daily' },
];

export const GOALS: Option[] = [
  { value: 'home', label: 'Buy a home' },
  { value: 'car', label: 'Buy a car / vehicle' },
  { value: 'education', label: "Child's education" },
  { value: 'wedding', label: 'Wedding' },
  { value: 'retirement', label: 'Retirement' },
  { value: 'travel', label: 'Big trip' },
  { value: 'gadget', label: 'Gadget / big purchase' },
  { value: 'business', label: 'Start a business' },
];

/** Every fixed question, in the order they are asked. Dynamic per-goal questions are added by buildQuestions. */
const BASE: Question[] = [
  // ───────── About you & income
  { id: 'monthlyIncome', section: 'about', type: 'amount', suffix: 'per month', text: 'What is your monthly take-home income?', help: 'After tax, what actually reaches your account. This is the one question worth answering.' },
  {
    id: 'incomeType', section: 'about', type: 'single', text: 'How does your income come in?',
    options: [
      { value: 'salary', label: 'Fixed salary' },
      { value: 'variable', label: 'Salary + variable pay' },
      { value: 'business', label: 'Business' },
      { value: 'freelance', label: 'Freelance / irregular' },
      { value: 'retired', label: 'Pension / retired' },
      { value: 'student', label: 'Student / stipend' },
    ],
  },
  { id: 'lowIncome', section: 'about', type: 'amount', suffix: 'per month', text: 'In a weak month, roughly how much do you still earn?', help: 'The plan is built on this so a slow month never breaks it.', showIf: (a) => ['variable', 'business', 'freelance'].includes(String(a.incomeType)) },
  { id: 'otherIncome', section: 'about', type: 'amount', suffix: 'per month', text: 'Any other regular income? (rent received, dividends, side work)' },
  { id: 'earners', section: 'about', type: 'single', text: 'How many people in your household earn?', options: [{ value: '1', label: 'Just me' }, { value: '2', label: '2' }, { value: '3', label: '3 or more' }] },
  { id: 'ageBand', section: 'about', type: 'single', text: 'Your age group', options: [{ value: 'u25', label: 'Under 25' }, { value: '25', label: '25–34' }, { value: '35', label: '35–44' }, { value: '45', label: '45–54' }, { value: '55', label: '55+' }] },
  { id: 'city', section: 'about', type: 'single', text: 'Where do you live?', help: 'Everyday costs differ a lot between cities.', options: [{ value: 'metro', label: 'Big metro', hint: 'Mumbai, Delhi, Bengaluru, Chennai…' }, { value: 'tier2', label: 'Tier-2 city' }, { value: 'small', label: 'Smaller town / village' }] },

  // ───────── Household
  { id: 'adults', section: 'household', type: 'number', text: 'How many adults live in your household (including you)?' },
  { id: 'kids', section: 'household', type: 'number', text: 'How many children do you support?' },
  { id: 'kidStages', section: 'household', type: 'multi', text: 'What stage are they at?', options: [{ value: 'infant', label: 'Infant / toddler' }, { value: 'preschool', label: 'Pre-school' }, { value: 'school', label: 'School' }, { value: 'college', label: 'College' }], showIf: (a) => kidsCount(a) > 0 },
  { id: 'supportParents', section: 'household', type: 'yesno', text: 'Do you financially support your parents or other relatives?' },
  { id: 'parentsAmount', section: 'household', type: 'amount', suffix: 'per month', text: 'How much do you send or spend on them each month?', showIf: (a) => yn(a, 'supportParents') },
  { id: 'pets', section: 'household', type: 'yesno', text: 'Do you have pets?' },
  { id: 'petsAmount', section: 'household', type: 'amount', suffix: 'per month', text: 'Monthly spend on pets (food, vet, grooming)?', showIf: (a) => yn(a, 'pets') },

  // ───────── Home
  {
    id: 'housing', section: 'housing', type: 'single', text: 'Where do you live?',
    options: [
      { value: 'rent', label: 'Renting' },
      { value: 'pg', label: 'PG / hostel' },
      { value: 'own_loan', label: 'Own home, loan running' },
      { value: 'own_free', label: 'Own home, no loan' },
      { value: 'family', label: 'Family home' },
    ],
  },
  { id: 'rent', section: 'housing', type: 'amount', suffix: 'per month', text: 'Monthly rent', showIf: (a) => is(a, 'housing', 'rent') || is(a, 'housing', 'pg') },
  { id: 'homeEmi', section: 'housing', type: 'amount', suffix: 'per month', text: 'Home loan EMI', showIf: (a) => is(a, 'housing', 'own_loan') },
  { id: 'maintenance', section: 'housing', type: 'amount', suffix: 'per month', text: 'Society maintenance / property upkeep', showIf: (a) => ['rent', 'own_loan', 'own_free'].includes(String(a.housing)) },
  { id: 'familyContribution', section: 'housing', type: 'amount', suffix: 'per month', text: 'What do you contribute to household costs?', showIf: (a) => is(a, 'housing', 'family') },
  { id: 'help', section: 'housing', type: 'amount', suffix: 'per month', text: 'Domestic help (maid, cook, driver)', help: 'Leave empty if none.' },
  { id: 'propertyTax', section: 'housing', type: 'amount', suffix: 'per year', text: 'Property tax', showIf: (a) => is(a, 'housing', 'own_loan') || is(a, 'housing', 'own_free') },

  // ───────── Utilities
  { id: 'electricity', section: 'utilities', type: 'amount', suffix: 'per month', text: 'Electricity bill (average)' },
  { id: 'mobileNet', section: 'utilities', type: 'amount', suffix: 'per month', text: 'Mobile recharges + broadband / Wi-Fi' },
  { id: 'waterGas', section: 'utilities', type: 'amount', suffix: 'per month', text: 'Water, cooking gas and other bills' },

  // ───────── Food
  { id: 'groceries', section: 'food', type: 'amount', suffix: 'per month', hist: 'Groceries', text: 'Groceries & household supplies', help: 'Vegetables, staples, milk, cleaning items.' },
  { id: 'eatOut', section: 'food', type: 'single', text: 'How often do you eat out?', options: FREQ },
  { id: 'eatOutBill', section: 'food', type: 'amount', suffix: 'per outing', text: 'Average bill when you eat out', showIf: (a) => !!a.eatOut && !is(a, 'eatOut', 'none') },
  { id: 'delivery', section: 'food', type: 'single', text: 'How often do you order food delivery?', options: FREQ },
  { id: 'deliveryBill', section: 'food', type: 'amount', suffix: 'per order', text: 'Average delivery order', showIf: (a) => !!a.delivery && !is(a, 'delivery', 'none') },

  // ───────── Transport
  {
    id: 'commute', section: 'transport', type: 'multi', text: 'How do you usually get around?',
    options: [{ value: 'car', label: 'Own car' }, { value: 'bike', label: 'Own two-wheeler' }, { value: 'public', label: 'Bus / metro / train' }, { value: 'cab', label: 'Cabs / autos' }, { value: 'wfh', label: 'Mostly work from home / walk' }],
  },
  { id: 'fuel', section: 'transport', type: 'amount', suffix: 'per month', text: 'Fuel / charging', showIf: (a) => has(a, 'commute', 'car') || has(a, 'commute', 'bike') },
  { id: 'vehicleEmi', section: 'transport', type: 'amount', suffix: 'per month', text: 'Vehicle loan EMI', help: 'Leave empty if none.', showIf: (a) => has(a, 'commute', 'car') || has(a, 'commute', 'bike') },
  { id: 'vehicleUpkeep', section: 'transport', type: 'amount', suffix: 'per month', text: 'Servicing, parking, tolls (monthly average)', showIf: (a) => has(a, 'commute', 'car') || has(a, 'commute', 'bike') },
  { id: 'transitCab', section: 'transport', type: 'amount', suffix: 'per month', text: 'Public transport and cab / auto spend', showIf: (a) => has(a, 'commute', 'public') || has(a, 'commute', 'cab') },

  // ───────── Health & insurance
  { id: 'healthIns', section: 'health', type: 'yesno', text: 'Do you have health insurance (own or family floater)?' },
  { id: 'healthPremium', section: 'health', type: 'amount', suffix: 'per year', text: 'Health insurance premium', showIf: (a) => yn(a, 'healthIns') },
  { id: 'termIns', section: 'health', type: 'yesno', text: 'Do you have term life insurance?' },
  { id: 'termPremium', section: 'health', type: 'amount', suffix: 'per year', text: 'Term insurance premium', showIf: (a) => yn(a, 'termIns') },
  { id: 'otherIns', section: 'health', type: 'amount', suffix: 'per year', text: 'Other insurance (vehicle, home, endowment, etc.)' },
  { id: 'chronic', section: 'health', type: 'yesno', text: 'Does anyone in the household take regular medicines or have an ongoing condition?' },
  { id: 'medicines', section: 'health', type: 'amount', suffix: 'per month', text: 'Regular medicines, tests and doctor visits', showIf: (a) => yn(a, 'chronic') },

  // ───────── Kids, parents & learning
  { id: 'schoolFees', section: 'family', type: 'amount', suffix: 'per month', text: 'School / college fees (monthly equivalent)', help: 'Yearly fees ÷ 12.', showIf: (a) => Array.isArray(a.kidStages) && ((a.kidStages as string[]).includes('school') || (a.kidStages as string[]).includes('college')) },
  { id: 'tuition', section: 'family', type: 'amount', suffix: 'per month', text: 'Tuition, classes and activities', showIf: (a) => kidsCount(a) > 0 },
  { id: 'daycare', section: 'family', type: 'amount', suffix: 'per month', text: 'Daycare / nanny / playschool', showIf: (a) => Array.isArray(a.kidStages) && ((a.kidStages as string[]).includes('infant') || (a.kidStages as string[]).includes('preschool')) },
  { id: 'ownLearning', section: 'family', type: 'amount', suffix: 'per month', text: 'Your own courses, books or certifications' },

  // ───────── Loans & credit cards
  { id: 'otherEmi', section: 'debt', type: 'amount', suffix: 'per month', text: 'Other EMIs (personal, education, gold, consumer loans)', help: 'We pre-fill what is in your Liabilities when we can.' },
  { id: 'ccUse', section: 'debt', type: 'single', text: 'How do you use credit cards?', options: [{ value: 'none', label: "I don't use one" }, { value: 'full', label: 'Pay the full bill every month' }, { value: 'carry', label: 'Sometimes carry a balance' }] },
  { id: 'ccExtra', section: 'debt', type: 'amount', suffix: 'per month', text: 'How much can you put towards clearing card dues each month?', showIf: (a) => is(a, 'ccUse', 'carry') },

  // ───────── Lifestyle
  { id: 'shopping', section: 'lifestyle', type: 'amount', suffix: 'per month', hist: 'Shopping', text: 'Shopping: clothes, gadgets, home items' },
  { id: 'entertainment', section: 'lifestyle', type: 'amount', suffix: 'per month', hist: 'Entertainment', text: 'Entertainment: movies, outings, events, games' },
  { id: 'subscriptions', section: 'lifestyle', type: 'amount', suffix: 'per month', hist: 'Subscriptions', text: 'Subscriptions: OTT, music, apps, cloud storage' },
  { id: 'personalCare', section: 'lifestyle', type: 'amount', suffix: 'per month', hist: 'Personal Care', text: 'Salon, grooming and gym' },
  { id: 'trips', section: 'lifestyle', type: 'single', text: 'How many trips do you take in a year?', options: [{ value: 'none', label: 'None' }, { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '4', label: '3–4' }, { value: '6', label: '5 or more' }] },
  { id: 'tripCost', section: 'lifestyle', type: 'amount', suffix: 'per trip', text: 'Typical cost of one trip', showIf: (a) => !!a.trips && !is(a, 'trips', 'none') },
  { id: 'festivals', section: 'lifestyle', type: 'amount', suffix: 'per year', text: 'Festivals, gifts, weddings and donations', help: 'Diwali shopping, wedding gifts, charity. Spread across the year so it never ambushes a month.' },
  { id: 'habits', section: 'lifestyle', type: 'amount', suffix: 'per month', text: 'Habits: tobacco, alcohol, coffee runs', help: 'Optional, and only you see this.' },
  { id: 'annualTax', section: 'lifestyle', type: 'amount', suffix: 'per year', text: 'Advance tax or other taxes you pay yourself', help: 'Skip if tax is deducted from your salary.' },

  // ───────── Savings & goals
  { id: 'currentSip', section: 'savings', type: 'amount', suffix: 'per month', text: 'How much do you already invest every month? (SIPs, RD, PPF…)' },
  {
    id: 'saveTarget', section: 'savings', type: 'single', text: 'How much of your income would you like to save and invest?',
    options: [{ value: '10', label: '10%' }, { value: '20', label: '20%' }, { value: '30', label: '30%' }, { value: '40', label: '40% or more' }, { value: 'max', label: 'As much as possible' }, { value: 'custom', label: 'A fixed amount' }],
  },
  { id: 'saveAmount', section: 'savings', type: 'amount', suffix: 'per month', text: 'How much per month?', showIf: (a) => is(a, 'saveTarget', 'custom') },
  { id: 'efHave', section: 'savings', type: 'single', text: 'How much emergency fund do you have today?', options: [{ value: '0', label: 'None' }, { value: '2', label: '1–3 months of expenses' }, { value: '4.5', label: '3–6 months' }, { value: '7', label: '6+ months' }] },
  { id: 'efGoal', section: 'savings', type: 'single', text: 'How many months of expenses should your emergency fund cover?', options: [{ value: '3', label: '3 months' }, { value: '6', label: '6 months' }, { value: '9', label: '9 months' }], showIf: (a) => !is(a, 'efHave', '7') },
  { id: 'goals', section: 'savings', type: 'multi', text: 'What are you saving towards?', help: 'Pick any. I will ask how much and by when for each.', options: GOALS },
  { id: 'taxSaving', section: 'savings', type: 'yesno', text: 'Do you want part of your savings to go into tax-saving instruments (ELSS, PPF, NPS)?' },

  // ───────── Style
  { id: 'approach', section: 'style', type: 'single', text: 'How strict should the budget be?', options: [{ value: 'strict', label: 'Strict', hint: 'Tight limits, small buffer' }, { value: 'balanced', label: 'Balanced' }, { value: 'flexible', label: 'Flexible', hint: 'Roomier limits, bigger buffer' }] },
  { id: 'priorities', section: 'style', type: 'multi', text: 'What matters most to you right now?', help: 'This shapes the trade-offs.', options: [{ value: 'save', label: 'Saving more' }, { value: 'debt', label: 'Becoming debt-free' }, { value: 'family', label: 'Family comfort' }, { value: 'lifestyle', label: 'Enjoying life now' }, { value: 'travel', label: 'Travel' }, { value: 'security', label: 'Financial security' }] },
  { id: 'annualFund', section: 'style', type: 'yesno', text: 'Should I spread big yearly costs (insurance, festivals, trips, taxes) into monthly amounts?', help: 'Recommended: it stops one-off bills from wrecking a month.' },
  { id: 'notes', section: 'style', type: 'text', text: 'Anything else the planner should know?', help: 'For example: a wedding next year, a job change, or a loan you want gone fast.' },
];

/** The questions that apply right now, including the per-goal ones for whatever goals are ticked. */
export function buildQuestions(a: Answers): Question[] {
  const out: Question[] = [];
  for (const q of BASE) {
    if (q.showIf && !q.showIf(a)) continue;
    out.push(q);
    if (q.id === 'goals' && Array.isArray(a.goals)) {
      for (const g of a.goals as string[]) {
        const label = GOALS.find((o) => o.value === g)?.label ?? g;
        out.push({ id: `goal:${g}:amount`, section: 'savings', type: 'amount', text: `${label}: how much will you need?`, suffix: 'in total' });
        out.push({ id: `goal:${g}:years`, section: 'savings', type: 'number', text: `${label}: in how many years?` });
      }
    }
  }
  return out;
}

/** Sections that currently have at least one question, in order. */
export function activeSections(a: Answers) {
  const qs = buildQuestions(a);
  return SECTIONS.filter((s) => qs.some((q) => q.section === s.id));
}

export function isAnswered(v: unknown): boolean {
  if (v === undefined || v === null || v === '') return false;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

/** Plain-language answers (label text, not codes), for the AI prompt and the review screen. */
export function describeAnswers(a: Answers, extra: Question[] = []): { question: string; answer: string }[] {
  const out: { question: string; answer: string }[] = [];
  for (const q of [...buildQuestions(a), ...extra]) {
    const v = a[q.id];
    if (!isAnswered(v)) continue;
    let ans: string;
    if (q.type === 'yesno') ans = v === true ? 'Yes' : 'No';
    else if (q.type === 'single') ans = q.options?.find((o) => o.value === v)?.label ?? String(v);
    else if (q.type === 'multi') ans = (v as string[]).map((x) => q.options?.find((o) => o.value === x)?.label ?? x).join(', ');
    else if (q.type === 'amount') ans = `₹${Number(v).toLocaleString('en-IN')}${q.suffix ? ` ${q.suffix}` : ''}`;
    else ans = String(v).slice(0, 400);
    out.push({ question: q.text, answer: ans });
  }
  return out;
}
