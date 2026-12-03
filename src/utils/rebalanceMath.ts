/**
 * ONE place for every "add about ₹X / trim about ₹X" number in the app.
 *
 * Why this file exists
 * --------------------
 * Before, each screen worked its own advice out alone:
 *   - Sector card:   trim = (V - M*T) / (1 - M)       (total shrinks)
 *   - Score card:    trim = V - M*T                   (total unchanged)
 *   - Holding page:  trim = (V - w*T) / (1 - w)       on INVESTED money, ETFs included
 * and every sector / stock was solved separately, as if nothing else would change.
 * But the total moves every time money is sold or added, so the separate answers
 * never added up: do all the advised moves and Gold ended at ~18% instead of 25%.
 *
 * The rules used everywhere now
 * -----------------------------
 *   1. Base = CURRENT VALUE of your stocks & ETFs (never invested money).
 *   2. TRIM  = sell and take the money OUT of the stocks pool  -> the pool shrinks.
 *      ADD   = NEW money put INTO the pool                      -> the pool grows.
 *   3. All advised moves are solved TOGETHER. The new total T' is the one number
 *      that makes every group land exactly on its limit once ALL moves are done:
 *          T' = (untouched money) + sum over moved groups of their final value
 *          final value of a group to trim = max% x T'
 *          final value of a group to add  = min% x T'
 *   4. A group's trim is split across its holdings biggest-first, so the
 *      per-stock amounts add up exactly to the group's amount.
 */

export const LOW_FRACTION = 0.5;
/** A sector is only "High" once it is this many points above its max (hides rounding noise). */
export const HIGH_TOLERANCE_PTS = 0.05;

export interface Range {
  min: number;
  max: number;
}

export type Status = 'low' | 'high' | 'ok';
export type Kind = 'add' | 'trim' | 'none';

/** One group (a sector). No `range` = not tracked, its money is never moved. */
export interface BucketIn {
  key: string;
  label: string;
  value: number;
  range?: Range;
}

export interface BucketPlan {
  key: string;
  label: string;
  range?: Range;
  /** Money in the group today. */
  value: number;
  /** % of today's total. */
  pct: number;
  /** Where the group stands today (before any move). */
  status: Status;
  kind: Kind;
  /** Rupees to add or trim (always >= 0). */
  amount: number;
  /** Money in the group after ALL advised moves. */
  finalValue: number;
  /** % of the new total after ALL advised moves. */
  finalPct: number;
  /** The limit (in %) the group is moved to; undefined when not moved. */
  limitPct?: number;
  /** Inside its range today, but pushed outside it once the OTHER groups move, so it is moved too. */
  pulledIn: boolean;
}

export interface JointPlan {
  total: number;
  /** The new total after every advised move. */
  finalTotal: number;
  buckets: BucketPlan[];
  byKey: Map<string, BucketPlan>;
  totalAdd: number;
  totalTrim: number;
  /** Trim minus add: money that ends up outside the stocks pool (negative = new money needed). */
  netOut: number;
  /** False when the limits can't all be met at once (e.g. minimums add up to > 100%); amounts are then per-group on their own. */
  feasible: boolean;
}

type Mode = 'fixed' | 'raise' | 'cut';

/** Smallest total T' with T' = fixed + sum(term(T')) — the terms are non-decreasing in T' with total slope < 1. */
function solveTotal(fixed: number, terms: { v: number; c: number; mode: 'raise' | 'cut' }[], start: number): number {
  const slope = terms.reduce((s, t) => s + t.c, 0);
  if (terms.length === 0) return fixed;
  const f = (T: number) =>
    fixed + terms.reduce((s, t) => s + (t.mode === 'raise' ? Math.max(t.v, t.c * T) : Math.min(t.v, t.c * T)), 0);
  let lo = 0;
  let hi = start / Math.max(1e-9, 1 - slope) + 1;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) - mid > 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const statusOf = (pct: number, r: Range): Status =>
  pct < r.min * LOW_FRACTION ? 'low' : pct > r.max + HIGH_TOLERANCE_PTS ? 'high' : 'ok';

/**
 * Solves every sector's add/trim together.
 * Groups that are Low are raised to their minimum, groups that are High are cut to
 * their maximum. Because the total changes, a group that was inside its range can
 * slip outside it once the others move; those are pulled into the plan too (a few
 * rounds at most, the set of moved groups only ever grows).
 */
export function planBuckets(input: BucketIn[]): JointPlan {
  const rows = input.map((b) => ({ ...b, value: Math.max(0, b.value) }));
  const total = rows.reduce((s, r) => s + r.value, 0);
  const empty: JointPlan = { total, finalTotal: total, buckets: [], byKey: new Map(), totalAdd: 0, totalTrim: 0, netOut: 0, feasible: true };
  if (total <= 0) return empty;

  const mode = new Map<string, Mode>();
  for (const r of rows) {
    if (!r.range) continue;
    const s = statusOf((r.value / total) * 100, r.range);
    mode.set(r.key, s === 'low' ? 'raise' : s === 'high' ? 'cut' : 'fixed');
  }

  let finalTotal = total;
  let feasible = true;
  for (let round = 0; round < 25; round++) {
    const moving = rows.filter((r) => r.range && mode.get(r.key) !== 'fixed');
    const terms = moving.map((r) => ({
      v: r.value,
      c: (mode.get(r.key) === 'raise' ? r.range!.min : r.range!.max) / 100,
      mode: mode.get(r.key) as 'raise' | 'cut',
    }));
    const slope = terms.reduce((s, t) => s + t.c, 0);
    if (slope >= 0.999) {
      feasible = false;
      break;
    }
    const fixed = rows.filter((r) => !r.range || mode.get(r.key) === 'fixed').reduce((s, r) => s + r.value, 0);
    finalTotal = solveTotal(fixed, terms, total);
    // Did the new total push an untouched, tracked group outside its range?
    let changed = false;
    for (const r of rows) {
      if (!r.range || mode.get(r.key) !== 'fixed') continue;
      const s = statusOf((r.value / finalTotal) * 100, r.range);
      if (s !== 'ok') {
        mode.set(r.key, s === 'low' ? 'raise' : 'cut');
        changed = true;
      }
    }
    if (!changed) break;
  }

  const buckets: BucketPlan[] = rows.map((r) => {
    const pct = (r.value / total) * 100;
    const m = mode.get(r.key) ?? 'fixed';
    const status: Status = r.range ? statusOf(pct, r.range) : 'ok';
    let finalValue = r.value;
    let limitPct: number | undefined;
    if (r.range && feasible && m !== 'fixed') {
      limitPct = m === 'raise' ? r.range.min : r.range.max;
      const target = (limitPct / 100) * finalTotal;
      finalValue = m === 'raise' ? Math.max(r.value, target) : Math.min(r.value, target);
    } else if (r.range && !feasible && status !== 'ok') {
      // Can't solve together: each group on its own (total shrinks for a trim, grows for an add).
      limitPct = status === 'low' ? r.range.min : r.range.max;
      const lim = limitPct / 100;
      finalValue = status === 'low' ? r.value + Math.max(0, (lim * total - r.value) / (1 - lim)) : r.value - Math.max(0, (r.value - lim * total) / (1 - lim));
    }
    const diff = finalValue - r.value;
    const kind: Kind = diff > 0.5 ? 'add' : diff < -0.5 ? 'trim' : 'none';
    return {
      key: r.key,
      label: r.label,
      range: r.range,
      value: r.value,
      pct,
      status,
      kind,
      amount: kind === 'none' ? 0 : Math.abs(diff),
      finalValue,
      finalPct: 0,
      limitPct: kind === 'none' ? undefined : limitPct,
      pulledIn: kind !== 'none' && status === 'ok',
    };
  });
  const totalAdd = buckets.reduce((s, b) => s + (b.kind === 'add' ? b.amount : 0), 0);
  const totalTrim = buckets.reduce((s, b) => s + (b.kind === 'trim' ? b.amount : 0), 0);
  const newTotal = feasible ? finalTotal : total + totalAdd - totalTrim;
  for (const b of buckets) b.finalPct = newTotal > 0 ? (b.finalValue / newTotal) * 100 : 0;
  return {
    total,
    finalTotal: newTotal,
    buckets,
    byKey: new Map(buckets.map((b) => [b.key, b])),
    totalAdd,
    totalTrim,
    netOut: totalTrim - totalAdd,
    feasible,
  };
}

// ------------------------------------------------------------ single-stock cap

export interface CapPlanRow {
  id: string;
  label: string;
  value: number;
  pct: number;
  /** Rupees to sell so the stock ends at the cap (0 when already inside it). */
  trim: number;
}
export interface CapPlan {
  total: number;
  finalTotal: number;
  limitPct: number;
  rows: CapPlanRow[];
  byId: Map<string, CapPlanRow>;
  feasible: boolean;
}

/**
 * "No single stock above `limitPct` of your stocks", solved together: every stock
 * over the limit is cut to limit% of the NEW total, and the new total is what is
 * left after all those cuts:  T' = sum(min(v, w x T')).
 * Falls back to each stock on its own when fewer than 1/w stocks make that impossible.
 */
export function planStockCaps(items: { id: string; label: string; value: number }[], limitPct: number): CapPlan {
  const w = limitPct / 100;
  const pos = items.filter((i) => i.value > 0);
  const total = pos.reduce((s, i) => s + i.value, 0);
  const base = { total, finalTotal: total, limitPct, rows: [] as CapPlanRow[], byId: new Map<string, CapPlanRow>(), feasible: true };
  if (total <= 0) return base;
  // Stocks over the limit today are cut to limit% of the NEW total. Because that total
  // shrinks, a stock that was just under the limit can end up over it: pull those in too.
  const capped = new Set(pos.filter((i) => (i.value / total) * 100 > limitPct + 1e-9).map((i) => i.id));
  let finalTotal = total;
  let feasible = true;
  if (capped.size > 0) {
    for (let round = 0; round < 50; round++) {
      const over = pos.filter((i) => capped.has(i.id));
      const rest = pos.filter((i) => !capped.has(i.id));
      if (rest.length === 0 || over.length * w >= 0.999) {
        feasible = false; // every stock would need cutting: the limit can't be met by selling alone
        break;
      }
      const fixed = rest.reduce((s, i) => s + i.value, 0);
      finalTotal = solveTotal(fixed, over.map((i) => ({ v: i.value, c: w, mode: 'cut' as const })), total);
      const more = rest.filter((i) => i.value > w * finalTotal + 1e-9);
      if (more.length === 0) break;
      for (const i of more) capped.add(i.id);
    }
  }
  const rows: CapPlanRow[] = pos
    .map((i) => {
      const pct = (i.value / total) * 100;
      let trim = 0;
      if (capped.has(i.id)) trim = feasible ? Math.max(0, i.value - w * finalTotal) : pct > limitPct + 1e-9 ? Math.max(0, (i.value - w * total) / (1 - w)) : 0;
      return { id: i.id, label: i.label, value: i.value, pct, trim };
    })
    .sort((a, b) => b.value - a.value);
  if (!feasible) finalTotal = total - rows.reduce((s, r) => s + r.trim, 0);
  return { total, finalTotal, limitPct, rows, byId: new Map(rows.map((r) => [r.id, r])), feasible };
}

/** Money to ADD to one holding so it alone reaches `limitPct` of the pool (new money grows the pool too). */
export function addToReach(value: number, total: number, limitPct: number): number {
  const w = limitPct / 100;
  return Math.max(0, (w * total - value) / (1 - w));
}

// ----------------------------------------------------- splitting across holdings

/** Whole-rupee amounts that still add up to `total` (largest remainders absorb the rounding). */
export function roundKeepingSum(values: number[], total = values.reduce((s, v) => s + v, 0)): number[] {
  const target = Math.round(total);
  const floor = values.map((v) => Math.floor(v));
  let left = target - floor.reduce((s, v) => s + v, 0);
  const order = values.map((v, i) => ({ i, r: v - Math.floor(v) })).sort((a, b) => b.r - a.r);
  for (const o of order) {
    if (left <= 0) break;
    floor[o.i] += 1;
    left -= 1;
  }
  return floor;
}

/** Sells the biggest holdings down to one common level until `amount` has been taken out. */
export function splitTrim(holdings: { id: string; value: number }[], amount: number): { id: string; trim: number; endsAt: number }[] {
  const hs = holdings.filter((h) => h.value > 0);
  const sum = hs.reduce((s, h) => s + h.value, 0);
  if (amount <= 0 || sum <= 0) return hs.map((h) => ({ id: h.id, trim: 0, endsAt: h.value }));
  if (amount >= sum) return hs.map((h) => ({ id: h.id, trim: h.value, endsAt: 0 }));
  let lo = 0;
  let hi = Math.max(...hs.map((h) => h.value));
  for (let i = 0; i < 100; i++) {
    const L = (lo + hi) / 2;
    const cut = hs.reduce((s, h) => s + Math.max(0, h.value - L), 0);
    if (cut > amount) lo = L;
    else hi = L;
  }
  const L = (lo + hi) / 2;
  const raw = hs.map((h) => Math.max(0, h.value - L));
  const fixed = roundKeepingSum(raw, amount);
  return hs.map((h, i) => ({ id: h.id, trim: fixed[i], endsAt: h.value - fixed[i] }));
}

/** Lifts the smallest holdings up to one common level (never above `cap`) until `amount` has been added. */
export function splitAdd(
  holdings: { id: string; value: number }[],
  amount: number,
  cap: number
): { rows: { id: string; add: number; endsAt: number }[]; leftover: number } {
  const hs = holdings.filter((h) => h.value > 0);
  if (amount <= 0 || hs.length === 0) return { rows: hs.map((h) => ({ id: h.id, add: 0, endsAt: h.value })), leftover: Math.max(0, amount) };
  const room = hs.reduce((s, h) => s + Math.max(0, cap - h.value), 0);
  const use = Math.min(amount, room);
  let lo = 0;
  let hi = Math.max(cap, ...hs.map((h) => h.value));
  for (let i = 0; i < 100; i++) {
    const L = (lo + hi) / 2;
    const add = hs.reduce((s, h) => s + Math.max(0, Math.min(cap, L) - h.value), 0);
    if (add < use) lo = L;
    else hi = L;
  }
  const L = (lo + hi) / 2;
  const raw = hs.map((h) => Math.max(0, Math.min(cap, L) - h.value));
  const fixed = roundKeepingSum(raw, use);
  return { rows: hs.map((h, i) => ({ id: h.id, add: fixed[i], endsAt: h.value + fixed[i] })), leftover: Math.max(0, Math.round(amount) - fixed.reduce((s, v) => s + v, 0)) };
}
