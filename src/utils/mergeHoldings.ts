import type { Asset } from '../types';
import { SYMBOL_ENABLED_CLASSES, SIP_CLASSES } from './taxonomy';
import { computeHoldingPnl, isFullySold } from './investmentPnl';
import { fifoMatch } from './capitalGains';

/**
 * Brokers (Zerodha, Groww) show one position per stock: buying the same
 * share again — say, on a dip — doesn't create a second row, it adds a buy
 * lot to the existing holding and the average cost is re-weighted. These
 * helpers give the Wealth page the same behaviour.
 */

const isUnitTracked = (a: Asset) => SYMBOL_ENABLED_CLASSES.has(a.assetClass) && !SIP_CLASSES.has(a.assetClass);

/** Same stock regardless of exchange suffix or case: "kalyankjil.ns" === "KALYANKJIL". */
function normSymbol(symbol: string): string {
  return symbol.trim().toUpperCase().replace(/\.(NS|BO)$/, '');
}

/** Company name reduced to its essence: "YES BANK LIMITED" -> "YESBANK". */
function normName(name: string): string {
  return name
    .toUpperCase()
    .replace(/\b(LIMITED|LTD|CORPORATION|CORP|INC)\b\.?/g, '')
    .replace(/[^A-Z0-9]/g, '');
}

/** Identity keys of a holding. Two rows are the same stock when they share any
 *  key: the trading symbol, the ISIN, or the company name (so "YESBANK" and
 *  "YES BANK LIMITED" merge even if one row's symbol differs or is missing).
 *  Empty when it can't be matched safely (not a unit-tracked class). */
export function holdingKeys(a: Asset): string[] {
  if (!isUnitTracked(a)) return [];
  const scope = [a.profileId ?? '', a.currency, a.market ?? 'IN'].join('|');
  const keys: string[] = [];
  if (a.symbol?.trim()) keys.push(`${scope}|S|${normSymbol(a.symbol)}`);
  if (a.isin?.trim()) keys.push(`${scope}|I|${a.isin.trim().toUpperCase()}`);
  const n = normName(a.name ?? '');
  if (n.length >= 3) keys.push(`${scope}|S|${n}`); // name doubles as a symbol-like key
  return keys;
}

/** Finds the existing, still-held holding that `incoming` should merge into. */
export function findMergeTarget(incoming: Asset, existing: Asset[]): Asset | undefined {
  const keys = new Set(holdingKeys(incoming));
  if (keys.size === 0) return undefined;
  return existing.find((a) => a.id !== incoming.id && !!a.swing === !!incoming.swing && !isFullySold(a) && holdingKeys(a).some((k) => keys.has(k)));
}

/** Groups of 2+ currently-held rows that are really the same stock. */
export function findDuplicateGroups(assets: Asset[]): Asset[][] {
  const held = assets.filter((a) => !isFullySold(a) && holdingKeys(a).length > 0);
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    while (parent.get(x) !== x) {
      parent.set(x, parent.get(parent.get(x)!)!);
      x = parent.get(x)!;
    }
    return x;
  };
  for (const a of held) parent.set(a.id, a.id);
  const owner = new Map<string, string>(); // key -> first asset id seen
  for (const a of held) {
    // Swing trades are never merged with long-term holdings of the same stock.
    for (const key of holdingKeys(a)) {
      const k = `${a.swing ? 'swing:' : ''}${key}`;
      const o = owner.get(k);
      if (o === undefined) owner.set(k, a.id);
      else parent.set(find(a.id), find(o));
    }
  }
  const groups = new Map<string, Asset[]>();
  for (const a of held) {
    const r = find(a.id);
    groups.set(r, [...(groups.get(r) ?? []), a]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

/** Buy lots of an asset; legacy single-entry holdings become one lot. */
function lotsOf(a: Asset): NonNullable<Asset['shareLots']> {
  if (a.shareLots && a.shareLots.length > 0) return a.shareLots;
  if (a.quantity && a.quantity > 0 && (a.avgCost || a.investedValue)) {
    return [
      {
        id: a.id,
        date: a.startDate,
        quantity: a.quantity,
        price: a.avgCost ?? (a.investedValue as number) / a.quantity,
      },
    ];
  }
  return [];
}

/**
 * Folds `others` into `primary`: every buy lot (and sale) is kept, then
 * quantity / weighted-average cost / invested value are recomputed with the
 * app's usual moving-average math. E.g. 10 @ ₹100 + 10 @ ₹80 → 20 @ ₹90.
 */
export function mergeHoldings(primary: Asset, others: Asset[]): Asset {
  const all = [primary, ...others];
  // Same stock in two demat accounts (Zerodha + Groww) folds into one row, but every lot and sale
  // keeps the account it came from, so each account stays on its own average cost. A row with no
  // account recorded is treated as the primary's account (adding more of a stock you already hold).
  const primaryAccount = primary.institution?.trim() || undefined;
  const accountFor = (a: Asset, heldIn?: string) => heldIn?.trim() || a.institution?.trim() || primaryAccount;
  const seen = new Set<string>();
  const shareLots = all
    .flatMap((a) => lotsOf(a).map((l) => ({ ...l, heldIn: accountFor(a, l.heldIn) })))
    .map((l) => {
      const id = seen.has(l.id) ? crypto.randomUUID() : l.id;
      seen.add(id);
      const { heldIn, ...rest } = l;
      return { ...rest, id, ...(heldIn ? { heldIn } : {}) };
    });
  // Oldest purchase first (stable, so undated lots keep their order).
  shareLots.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const saleLots = all.flatMap((a) =>
    (a.saleLots ?? []).map((s) => {
      const heldIn = accountFor(a, s.heldIn);
      return heldIn ? { ...s, heldIn } : s;
    })
  );
  const notes = [...new Set(all.map((a) => a.notes?.trim()).filter((n): n is string => !!n))].join('\n');

  const merged: Asset = {
    ...primary,
    symbol: primary.symbol || others.find((o) => o.symbol)?.symbol,
    isin: primary.isin || others.find((o) => o.isin)?.isin,
    shareLots,
    saleLots: saleLots.length > 0 ? saleLots : undefined,
    // Fallback for holdings without a live price; live prices recompute it.
    value: all.reduce((sum, a) => sum + (a.value || 0), 0),
    notes: notes || undefined,
    updatedAt: Date.now(),
  };
  if (merged.saleLots === undefined) delete merged.saleLots;
  if (!merged.symbol) delete merged.symbol;
  if (!merged.isin) delete merged.isin;
  if (!merged.notes) delete merged.notes;

  const { remainingQty, avgBuyCost, investedValue } = computeHoldingPnl(merged, undefined, false);
  return { ...merged, quantity: remainingQty, avgCost: avgBuyCost, investedValue };
}

/** Identity keys of a holding WITHOUT the profile: the same stock in two profiles shares these. */
export function crossProfileKeys(a: Asset): string[] {
  return holdingKeys(a).map((k) => k.slice(k.indexOf('|') + 1)); // drop the leading profileId
}

/** Every real (non-combined) holding of the same stock as `target`, across profiles. */
export function sameStockHoldings(target: Asset, assets: Asset[]): Asset[] {
  if (target.combinedFrom) {
    const ids = new Set(target.combinedFrom.map((c) => c.id));
    return assets.filter((a) => ids.has(a.id));
  }
  const keys = new Set(crossProfileKeys(target));
  if (keys.size === 0) return [target];
  return assets.filter(
    (a) => a.id === target.id || (!isFullySold(a) && crossProfileKeys(a).some((k) => keys.has(k)))
  );
}

const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * "All profiles" view: the same stock held in several profiles (say Karur Vysya Bank, 3 @ ₹360 in one
 * profile and 3 @ ₹328.10 in another) is shown as ONE row — 6 shares at the weighted-average cost.
 *
 * This is display-only. The saved holdings are never changed, so every profile keeps its own lots,
 * sales and average cost. The combined row is built from what each holding STILL HOLDS (after any
 * sales, FIFO per demat account — the app's own accounting), so:
 *   quantity = Σ remaining quantity
 *   invested = Σ remaining cost            (exactly the sum of what each profile shows)
 *   average  = invested ÷ quantity         (the quantity-weighted average)
 * Current value / P&L are then priced from this quantity and cost, like any other holding.
 *
 * Holdings that exist once, and groups where any member lacks buy history (so its cost can't be
 * trusted), are returned unchanged. Result order: a combined row takes the place of its first member.
 */
export function combineAcrossProfiles(assets: Asset[]): Asset[] {
  const held = assets.filter((a) => !isFullySold(a) && crossProfileKeys(a).length > 0);
  if (held.length < 2) return assets;

  // Group rows that share any identity key (symbol / ISIN / normalised name) — transitively.
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    while (parent.get(x) !== x) {
      parent.set(x, parent.get(parent.get(x)!)!);
      x = parent.get(x)!;
    }
    return x;
  };
  for (const a of held) parent.set(a.id, a.id);
  const owner = new Map<string, string>();
  for (const a of held) {
    for (const k of crossProfileKeys(a)) {
      const o = owner.get(k);
      if (o === undefined) owner.set(k, a.id);
      else parent.set(find(a.id), find(o));
    }
  }
  const groups = new Map<string, Asset[]>();
  for (const a of held) groups.set(find(a.id), [...(groups.get(find(a.id)) ?? []), a]);

  const combinedFor = new Map<string, Asset>(); // first member id -> combined row
  const absorbed = new Set<string>(); // ids replaced by a combined row
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const combined = buildCombined(members);
    if (!combined) continue;
    const first = assets.find((a) => members.some((m) => m.id === a.id))!;
    combinedFor.set(first.id, combined);
    for (const m of members) absorbed.add(m.id);
  }
  if (combinedFor.size === 0) return assets;

  const out: Asset[] = [];
  for (const a of assets) {
    const c = combinedFor.get(a.id);
    if (c) out.push(c);
    else if (!absorbed.has(a.id)) out.push(a);
  }
  return out;
}

function buildCombined(members: Asset[]): Asset | null {
  const parts = members.map((m) => {
    const h = computeHoldingPnl(m, undefined, false);
    return { m, h, open: fifoMatch(h).open };
  });
  // Every member must have real buy history with units left; otherwise its cost is unknown.
  if (parts.some((p) => p.h.remainingQty <= 0 || p.open.length === 0)) return null;

  const shareLots: NonNullable<Asset['shareLots']> = [];
  const used = new Set<string>();
  for (const { m, h, open } of parts) {
    const acctById = new Map(h.buyLots.map((l) => [l.id, l.heldIn]));
    open.forEach((lot, i) => {
      let id = `${m.id}:${lot.id ?? i}`;
      while (used.has(id)) id += '+';
      used.add(id);
      const heldIn = (lot.id ? acctById.get(lot.id) : undefined) || m.institution?.trim() || undefined;
      shareLots.push({
        id,
        ...(lot.date ? { date: lot.date } : {}),
        quantity: lot.qty,
        price: lot.price,
        ...(heldIn ? { heldIn } : {}),
      });
    });
  }
  shareLots.sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));

  const quantity = r6(shareLots.reduce((s, l) => s + l.quantity, 0));
  const investedValue = shareLots.reduce((s, l) => s + l.quantity * l.price, 0);
  if (quantity <= 0) return null;

  // The biggest holding supplies the descriptive fields (ties: by id, so it is stable).
  const lead = [...parts].sort((x, y) => y.h.remainingQty - x.h.remainingQty || x.m.id.localeCompare(y.m.id))[0].m;
  const startDates = members.map((m) => m.startDate).filter((d): d is string => !!d).sort();
  const tags = [...new Set(members.flatMap((m) => m.tags ?? []))];

  // Same stock, different spellings ("LALITHAA" / "LALITHAA JEWELLERY"): show the fullest name.
  const fullName = members.reduce((best, m) => ((m.name ?? '').trim().length > best.length ? m.name.trim() : best), lead.name);
  const combined: Asset = {
    ...lead,
    name: fullName,
    symbol: lead.symbol || members.find((m) => m.symbol)?.symbol,
    isin: lead.isin || members.find((m) => m.isin)?.isin,
    profileId: undefined,
    institution: undefined,
    // Known / Unknown: if any profile still has it as Unknown, the combined row shows Unknown.
    boughtWithoutAnalysis: members.some((m) => m.boughtWithoutAnalysis === true) ? true : lead.boughtWithoutAnalysis,
    shareLots,
    saleLots: undefined,
    quantity,
    investedValue,
    avgCost: investedValue / quantity,
    // Fallback only (no live price): what the members were last valued at, added up.
    value: members.reduce((s, m) => s + (m.value || 0), 0),
    startDate: startDates[0],
    order: lead.order,
    tags: tags.length ? tags : undefined,
    notes: undefined,
    updatedAt: Math.max(...members.map((m) => m.updatedAt || 0)),
    combinedFrom: parts.map(({ m, h }) => ({
      id: m.id,
      profileId: m.profileId,
      name: m.name,
      quantity: h.remainingQty,
      avgCost: h.avgBuyCost,
      investedValue: h.investedValue,
    })),
  };
  for (const k of ['profileId', 'institution', 'saleLots', 'startDate', 'order', 'tags', 'notes', 'symbol', 'isin'] as const) {
    if (combined[k] === undefined) delete combined[k];
  }
  return combined;
}
