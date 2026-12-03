// Run: node scripts/rebalanceMath.test.mjs   (Node 22+, no install needed)
import assert from 'node:assert/strict';
import { planBuckets, planStockCaps, splitTrim, splitAdd, roundKeepingSum, addToReach } from '../src/utils/rebalanceMath.ts';

const R = { min: 7, max: 10 };
const G = { min: 20, max: 25 };
// Numbers from the user's screenshot (total 82,117; gold 45,762).
const input = [
  { key: 'banking', label: 'Banking', value: 3000, range: R },
  { key: 'financial', label: 'Finance', value: 4434, range: R },
  { key: 'capmarket', label: 'Capital markets', value: 0, range: R },
  { key: 'auto', label: 'Auto', value: 4000, range: R },
  { key: 'it', label: 'IT', value: 3500, range: R },
  { key: 'capgoods', label: 'Capital goods', value: 3000, range: R },
  { key: 'defence', label: 'Defence', value: 821, range: R },
  { key: 'pharma', label: 'Pharma', value: 7144, range: R },
  { key: 'power', label: 'Power', value: 821, range: R },
  { key: 'gold', label: 'Gold', value: 45762, range: G },
  { key: 'consumer', label: 'Consumer', value: 82117 - (3000+4434+4000+3500+3000+821+7144+821+45762) },
];
const T = input.reduce((s, b) => s + b.value, 0);
assert.equal(T, 82117);

const plan = planBuckets(input);
console.log('final total', plan.finalTotal.toFixed(0), 'add', plan.totalAdd.toFixed(0), 'trim', plan.totalTrim.toFixed(0));
for (const b of plan.buckets) console.log(b.label.padEnd(16), b.kind.padEnd(5), Math.round(b.amount), 'start', b.pct.toFixed(1)+'%', 'end', b.finalPct.toFixed(2)+'%');

// 1. The plan is self-consistent: doing ALL moves puts every moved group exactly on its limit.
assert.ok(plan.feasible);
for (const b of plan.buckets) {
  if (b.kind !== 'none') assert.ok(Math.abs(b.finalPct - b.limitPct) < 1e-6, `${b.key} ends at its limit`);
}
// 2. Money adds up: new total = old - trims + adds.
assert.ok(Math.abs(plan.finalTotal - (plan.total - plan.totalTrim + plan.totalAdd)) < 1e-6);
// 3. Every tracked group ends inside (or at the edge of) its allowed range afterwards, except tolerated "Medium" ones.
for (const b of plan.buckets) if (b.range) assert.ok(b.finalPct <= b.range.max + 0.051, `${b.key} not above max after`);
// 4. Old formula (independent) would have been wrong: gold trim 33.6k leaves gold below its 20% minimum.
const oldTrim = (45762 - 0.25 * 82117) / 0.75;
const oldAdds = [0.07*82117 - 0, (0.07*82117-821)/0.93, (0.07*82117-821)/0.93];
console.log('old trim', Math.round(oldTrim));
const oldFinal = 82117 - oldTrim + oldAdds.reduce((a,b)=>a+b,0)*0; // adds recomputed individually
// simulate following the OLD advice exactly:
const oldAddAmt = [ (0.07*82117 - 0)/0.93, (0.07*82117 - 821)/0.93, (0.07*82117 - 821)/0.93 ];
const afterOld = 82117 - oldTrim + oldAddAmt.reduce((a,b)=>a+b,0);
const goldAfterOld = (45762 - oldTrim) / afterOld * 100;
console.log('following OLD advice, gold ends at', goldAfterOld.toFixed(1)+'%');
assert.ok(goldAfterOld < 20, 'old advice overshoots gold below its minimum');

// Split trim across gold stocks: sums exactly to the gold amount, biggest first.
const gold = [ ['LALITHAA',15950],['THANGAMAYL',11294],['SHANTI',9590],['MANAPPURAM',2863],['MUTHOOT',2486],['NITYAS',1748],['KALYAN',1422],['GOLDBEES',409] ].map(([id,value])=>({id,value}));
const g = plan.byKey.get('gold');
const split = splitTrim(gold, Math.round(g.amount));
console.log(split.map(s => `${s.id}:${s.trim}→${s.endsAt}`).join('  '));
assert.equal(split.reduce((s,x)=>s+x.trim,0), Math.round(g.amount));
assert.ok(split[0].trim >= split[1].trim && split[1].trim >= split[2].trim);
const cap = 0.05 * plan.finalTotal;
for (const s of split) assert.ok(s.endsAt <= cap + 1, `${s.id} ends under 5% of new total (${Math.round(cap)})`);

// splitAdd: lifts smallest first, never above cap, reports leftover.
const add = splitAdd([{id:'A',value:100},{id:'B',value:800}], 1000, 600);
console.log(JSON.stringify(add));
assert.equal(add.rows.find(r=>r.id==='A').endsAt, 600);
assert.equal(add.leftover, 1000 - 500);

// Stock caps jointly: 25 stocks, three over 5%.
const stocks = [];
for (let i=0;i<22;i++) stocks.push({ id:'S'+i, label:'S'+i, value: 1500 });
stocks.push({id:'BIG1',label:'BIG1',value:15950},{id:'BIG2',label:'BIG2',value:11294},{id:'BIG3',label:'BIG3',value:9590});
const cp = planStockCaps(stocks, 5);
console.log('caps', cp.feasible, Math.round(cp.total), '->', Math.round(cp.finalTotal), cp.rows.slice(0,4).map(r=>r.id+':'+Math.round(r.trim)).join(' '));
assert.ok(cp.feasible);
for (const r of cp.rows) if (r.trim>0) assert.ok(Math.abs((r.value-r.trim)/cp.finalTotal*100 - 5) < 1e-6);
assert.ok(Math.abs(cp.finalTotal - (cp.total - cp.rows.reduce((s,r)=>s+r.trim,0))) < 1e-6);
// Too few stocks: falls back, flagged.
assert.equal(planStockCaps([{id:'a',label:'a',value:90},{id:'b',label:'b',value:10}],5).feasible, false);
assert.equal(planStockCaps(Array.from({length:10},(_, i)=>({id:'x'+i,label:'x',value:100})),5).feasible, false);
// A stock just under the limit today but over it after the big cuts is pulled into the plan.
const edge = planStockCaps([{id:'big',label:'big',value:5000},...Array.from({length:30},(_, i)=>({id:'s'+i,label:'s',value:100+ (i===0?85:0)}))],5);
console.log('edge', edge.feasible, Math.round(edge.finalTotal), edge.rows.filter(r=>r.trim>0).map(r=>r.id+':'+Math.round(r.trim)).join(' '));
for (const r of edge.rows) assert.ok((r.value - r.trim)/edge.finalTotal*100 <= 5 + 1e-6, r.id+' ends <=5%');
assert.ok(plan.byKey.get('pharma').pulledIn && !plan.byKey.get('gold').pulledIn);
// roundKeepingSum
assert.deepEqual(roundKeepingSum([1.4,1.4,1.2]).reduce((a,b)=>a+b,0), 4);
// addToReach single-stock
assert.ok(Math.abs(addToReach(100, 10000, 5) - (500-100)/0.95) < 1e-9);
console.log('\nALL OK');
