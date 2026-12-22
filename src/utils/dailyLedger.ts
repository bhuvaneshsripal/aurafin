/**
 * The daily profit / loss ledger behind Wealth → Weekly AVG.
 *
 *   day P&L = shares held at the previous close × the day's price move
 *           + shares bought that day × (close − price paid)
 *           + shares sold that day × (sale price − previous close)
 *
 * A day that has ended is saved once, one row per stock, and read back from then on. Selling, buying,
 * deleting a holding or a later price correction never changes a saved day. Fully sold stocks stay in it.
 */
import type { HoldingPnl } from './investmentPnl';

export interface DayRow {
  /** Profit / loss of the day. */
  v: number;
  /** Value at the previous close plus money put in that day (the base for percentages). */
  b: number;
  /** Money put in that day. */
  a: number;
  prev: number;
  close: number;
  /** Units held at the end of the day. */
  q: number;
  name: string;
  symbol: string;
  market: 'IN' | 'US';
  profileId: string;
  isin?: string;
}

export interface LedgerDay {
  rows?: Record<string, DayRow>;
  /** Every stock was priced when the day was saved: nothing more is ever added. */
  done?: boolean;
  /** A day total typed in by the person, per profile scope ("all" or a profile id). */
  override?: Record<string, number>;
}

export type Ledger = Record<string, LedgerDay>; // yyyy-mm-dd → day

export const rowKey = (profileId: string, market: string, symbol: string) => `${profileId || '-'}|${market}|${symbol.toUpperCase()}`;

/** One holding's rows, for every day after the first close in `closes`. */
export function holdingRows(
  h: Pick<HoldingPnl, 'buyLots' | 'sales'>,
  closes: { iso: string; close: number }[],
  meta: Pick<DayRow, 'name' | 'symbol' | 'market' | 'profileId' | 'isin'>
): Record<string, DayRow> {
  const out: Record<string, DayRow> = {};
  const qtyEnd = (iso: string) =>
    Math.max(
      0,
      h.buyLots.filter((l) => !l.date || l.date <= iso).reduce((n, l) => n + l.qty, 0) -
        h.sales.filter((x) => !!x.date && x.date <= iso).reduce((n, x) => n + x.quantity, 0)
    );
  for (let i = 1; i < closes.length; i++) {
    const prev = closes[i - 1];
    const cur = closes[i];
    const held = qtyEnd(prev.iso);
    const buys = h.buyLots.filter((l) => !!l.date && l.date > prev.iso && l.date <= cur.iso);
    const sells = h.sales.filter((x) => !!x.date && x.date > prev.iso && x.date <= cur.iso && x.quantity > 0);
    if (held <= 0 && buys.length === 0 && sells.length === 0) continue;
    let v = held * (cur.close - prev.close);
    for (const l of buys) v += l.qty * (cur.close - l.price);
    // Sold units stopped moving at the sale price, not at the close.
    for (const x of sells) v += x.saleValue - x.quantity * cur.close;
    const a = buys.reduce((n, l) => n + l.amount, 0);
    const { isin, ...rest } = meta;
    out[cur.iso] = { ...rest, ...(isin ? { isin } : {}), v, a, b: held * prev.close + a, prev: prev.close, close: cur.close, q: qtyEnd(cur.iso) };
  }
  return out;
}

/** Adds a second holding of the same stock (same profile) into `into`. */
export function mergeRow(into: DayRow | undefined, row: DayRow): DayRow {
  if (!into) return { ...row };
  return { ...into, v: into.v + row.v, a: into.a + row.a, b: into.b + row.b, q: into.q + row.q };
}

/** What still has to be saved: only ended days, only days not finished, only rows not saved yet. */
export function lockPatch(saved: Ledger, computed: Ledger, lockBefore: string, complete: boolean): Ledger {
  const patch: Ledger = {};
  for (const [iso, day] of Object.entries(computed)) {
    if (iso >= lockBefore || saved[iso]?.done) continue;
    const rows = Object.fromEntries(Object.entries(day.rows ?? {}).filter(([k]) => !saved[iso]?.rows?.[k]));
    if (Object.keys(rows).length === 0 && !complete) continue;
    patch[iso] = { rows, done: complete };
  }
  return patch;
}

/** The ledger to show: saved values win; a finished day shows only what was saved. */
export function mergeLedger(saved: Ledger, computed: Ledger): Ledger {
  const out: Ledger = {};
  for (const iso of new Set([...Object.keys(saved), ...Object.keys(computed)])) {
    const s = saved[iso];
    out[iso] = s?.done ? s : { ...s, rows: { ...computed[iso]?.rows, ...s?.rows } };
  }
  return out;
}

export interface DayView {
  iso: string;
  rows: DayRow[];
  total: number;
  calculated: number;
  edited: boolean;
  locked: boolean;
}

/** One day as seen by a profile (or "all"); null when that profile held nothing. */
export function viewDay(ledger: Ledger, iso: string, profileId: string | null): DayView | null {
  const day = ledger[iso];
  if (!day) return null;
  const rows = Object.values(day.rows ?? {}).filter((r) => !profileId || r.profileId === profileId);
  const override = day.override?.[profileId ?? 'all'];
  if (rows.length === 0 && override === undefined) return null;
  const calculated = rows.reduce((n, r) => n + r.v, 0);
  return { iso, rows, calculated, total: override ?? calculated, edited: override !== undefined, locked: !!day.done };
}
