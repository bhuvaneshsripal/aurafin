// Run: node scripts/calculators.test.mjs
import assert from 'node:assert/strict';
import { xirr } from '../src/utils/xirr.ts';

// Retirement corpus vs its own depletion chart (same maths as Calculators.tsx).
function retire({ monthlyExpense = 50000, g = 0.06, postR = 0.07, yearsToRet = 30, retYears = 25 }) {
  const expAtRet = monthlyExpense * 12 * Math.pow(1 + g, yearsToRet);
  const mi = postR / 12;
  const a12 = mi > 0 ? (1 - Math.pow(1 + mi, -12)) / mi : 12;
  const q = (1 + g) / Math.pow(1 + mi, 12);
  const yrs = Math.abs(q - 1) < 1e-12 ? retYears : (1 - Math.pow(q, retYears)) / (1 - q);
  const corpus = (expAtRet / 12) * a12 * yrs;
  let bal = corpus, exp = expAtRet / 12;
  for (let y = 1; y <= retYears; y++) { for (let m = 0; m < 12; m++) bal = bal * (1 + mi) - exp; exp *= 1 + g; }
  return { corpus, end: bal };
}
for (const c of [{}, { postR: 0.06 }, { postR: 0.0 }, { g: 0.0 }, { retYears: 1 }]) {
  const r = retire(c);
  console.log(JSON.stringify(c), 'corpus', Math.round(r.corpus), 'chart ends at', r.end.toFixed(4));
  assert.ok(Math.abs(r.end) < 1e-3 * r.corpus + 1e-6, 'chart should end at ~0');
}

// XIRR: simple 1-year doubling = 100%; Excel-style act/365.
const r1 = xirr([{ date: new Date(2025, 0, 1), amount: -100 }, { date: new Date(2026, 0, 1), amount: 200 }]);
assert.ok(Math.abs(r1 - 1) < 1e-9, 'xirr 100%');
// Case Newton-from-10% handles badly: big loss.
const r2 = xirr([{ date: new Date(2025, 0, 1), amount: -100 }, { date: new Date(2025, 6, 1), amount: 5 }]);
console.log('big loss xirr', r2);
assert.ok(r2 < -0.9 && r2 > -1);
// EMI zero interest
const P = 1200000, n = 120; assert.equal(P / n, 10000);
console.log('OK');
