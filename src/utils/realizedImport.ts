/**
 * Reads a broker's P&L / capital-gains export (CSV or Excel) and turns the sold trades into
 * closed records for the Profit & loss page.
 *
 * Each stock or fund becomes one fully-sold record (id starts with CLOSED_PREFIX) holding its own
 * buy and sale lots. Existing holdings are never touched, so a holdings import and a P&L import
 * cannot reduce each other's quantities. Lot ids come from the trade itself, so uploading the same
 * report again adds nothing twice.
 */
import type { Asset, AssetClass } from '../types';

export const CLOSED_PREFIX = 'rpl-';

export interface RealizedTrade {
  name: string;
  symbol?: string;
  isin?: string;
  qty: number;
  buyValue: number;
  sellValue: number;
  pnl: number;
  buyDate?: string;
  sellDate?: string;
  assetClass: AssetClass;
  /** Set when the file's summary shows a different quantity sold than its dated rows. */
  summaryQty?: number;
}

const squash = (v: unknown) =>
  String(v ?? '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9%&]/g, '');

const COLUMNS = {
  symbol: ['symbol', 'stocksymbol', 'scripsymbol', 'tradingsymbol'],
  name: ['stockname', 'companyname', 'scripname', 'schemename', 'fundname', 'securityname', 'instrumentname', 'instrument', 'scrip', 'name'],
  isin: ['isin', 'isincode', 'isinnumber', 'isinno'],
  qty: ['quantity', 'qty', 'units', 'sellqty', 'sellquantity', 'soldqty', 'closedquantity'],
  buyValue: ['buyvalue', 'purchasevalue', 'buyamount', 'buyamt', 'purchaseamount', 'purchaseamt', 'costvalue', 'investedvalue', 'costofacquisition'],
  sellValue: ['sellvalue', 'salevalue', 'sellamount', 'sellamt', 'saleamount', 'saleamt', 'redemptionamount', 'redeemamount'],
  buyPrice: ['buyprice', 'buyrate', 'buyavg', 'avgbuyprice', 'averagebuyprice', 'purchaseprice', 'purchaserate', 'purchasenav'],
  sellPrice: ['sellprice', 'sellrate', 'sellavg', 'avgsellprice', 'averagesellprice', 'saleprice', 'salerate', 'redemptionnav'],
  pnl: ['realizedp&l', 'realisedp&l', 'realizedpnl', 'realisedpnl', 'realizedprofit&loss', 'realisedprofit&loss', 'realizedprofitloss', 'realisedprofitloss', 'profit', 'profitloss', 'profit&loss', 'p&l', 'pnl', 'netp&l', 'gainloss', 'totalgain', 'capitalgain'],
  buyDate: ['buydate', 'entrydate', 'purchasedate', 'dateofpurchase', 'acquisitiondate'],
  sellDate: ['selldate', 'exitdate', 'saledate', 'dateofsale', 'redemptiondate'],
} as const;

type Field = keyof typeof COLUMNS;
type Mapping = Partial<Record<Field, number>>;

function readHeader(row: unknown[]): Mapping | null {
  const cells = row.map(squash);
  const map: Mapping = {};
  for (const field of Object.keys(COLUMNS) as Field[]) {
    for (const alias of COLUMNS[field]) {
      const i = cells.indexOf(alias);
      if (i >= 0) {
        map[field] = i;
        break;
      }
    }
  }
  const named = map.name !== undefined || map.symbol !== undefined || map.isin !== undefined;
  const money = map.sellValue !== undefined || map.pnl !== undefined || map.sellPrice !== undefined;
  return named && map.qty !== undefined && money ? map : null;
}

function num(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  let t = String(v ?? '').trim();
  if (!/\d/.test(t)) return undefined;
  const negative = /^\(.*\)$/.test(t);
  t = t.replace(/[\u2212\u2013]/g, '-').replace(/rs\.?|inr|[₹$,\s()%]/gi, '');
  const n = Number(t);
  if (!Number.isFinite(n)) return undefined;
  return negative ? -Math.abs(n) : n;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** YYYY-MM-DD from an Excel serial, ISO, DD-MM-YYYY or "05 Apr 2026". Indian exports are day-first. */
export function isoDate(v: unknown): string | undefined {
  const out = (y: number, m: number, d: number) =>
    m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : undefined;
  if (typeof v === 'number') {
    if (v < 20000 || v > 80000) return undefined;
    const d = new Date(Math.round((Math.floor(v) - 25569) * 86400000));
    return out(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return out(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return out(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{1,2})[-\s]([a-z]{3})[a-z]*[-\s,]+(\d{2,4})/i);
  if (m) return out(m[3].length === 2 ? 2000 + +m[3] : +m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  return undefined;
}

const SKIP_SHEET = /f\s*&\s*o|f and o|futures|options|currency|commodity|dividend|charges|ledger/i;
const DERIVATIVE = /\d(CE|PE)$|\dFUT$/i;

/** Every way a row can name its stock. Tabs of one report do not always fill the same columns. */
const identities = (t: RealizedTrade) =>
  [t.isin, t.symbol?.replace(/-(BE|BZ|BL|SM|ST|EQ|T|X|XT|M|MT)$/, ''), t.name.toUpperCase().replace(/-(BE|BZ|BL|SM|ST|EQ|T|X|XT|M|MT)$/, '')].filter(
    (v): v is string => !!v,
  );

/** A summary tab repeats the trade-wise rows without dates: keep the dated ones only. */
export function dropSummaryRows(trades: RealizedTrade[]): RealizedTrade[] {
  const dated = trades.filter((t) => t.sellDate);
  const known = new Set(dated.flatMap(identities));
  const repeats = trades.filter((t) => !t.sellDate && identities(t).some((id) => known.has(id)));
  const sum = (list: RealizedTrade[]) => list.reduce((n, t) => n + t.qty, 0);
  return trades
    .filter((t) => !repeats.includes(t))
    .map((t) => {
      if (!t.sellDate) return t;
      const ids = identities(t);
      const same = (o: RealizedTrade) => identities(o).some((id) => ids.includes(id));
      const inSummary = sum(repeats.filter(same));
      return inSummary && Math.abs(inSummary - sum(dated.filter(same))) > 1e-4 ? { ...t, summaryQty: inSummary } : t;
    });
}

export async function parseRealizedFile(file: File): Promise<RealizedTrade[]> {
  const XLSX = await import('xlsx');
  let workbook: ReturnType<typeof XLSX.read>;
  try {
    // raw: keep CSV dates as text, so 05-04-2026 is not read the US way round.
    workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true });
  } catch (e) {
    if (e instanceof Error && /password|encrypt/i.test(e.message)) {
      throw new Error('This file is password-protected. Save a copy without the password and upload that.');
    }
    throw new Error('Could not read that file. Download it again as Excel or CSV.');
  }

  const trades: RealizedTrade[] = [];
  for (const sheetName of workbook.SheetNames) {
    if (SKIP_SHEET.test(sheetName)) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], { header: 1, defval: '' });
    // One sheet can hold several tables (short term, long term), each with its own header row.
    let map: Mapping | null = null;
    for (const row of rows) {
      const header = readHeader(row);
      if (header) {
        map = header;
        continue;
      }
      if (!map) continue;
      const cell = (f: Field) => (map![f] === undefined ? '' : row[map![f]!]);
      const symbol = String(cell('symbol')).trim().toUpperCase();
      const isin = String(cell('isin')).trim().toUpperCase();
      const name = String(cell('name')).trim() || symbol || isin;
      const qty = Math.abs(num(cell('qty')) ?? 0);
      if (!name || !qty || /^(grand |sub ?)?total/i.test(name) || DERIVATIVE.test(symbol || name)) continue;

      const price = (f: Field) => {
        const p = num(cell(f));
        return p === undefined ? undefined : p * qty;
      };
      let buyValue = num(cell('buyValue')) ?? price('buyPrice');
      let sellValue = num(cell('sellValue')) ?? price('sellPrice');
      let pnl = num(cell('pnl'));
      if (pnl === undefined && buyValue !== undefined && sellValue !== undefined) pnl = sellValue - buyValue;
      if (buyValue === undefined && sellValue !== undefined && pnl !== undefined) buyValue = sellValue - pnl;
      if (sellValue === undefined && buyValue !== undefined && pnl !== undefined) sellValue = buyValue + pnl;
      // Open positions have no sale value: they are not realized.
      if (buyValue === undefined || sellValue === undefined || pnl === undefined || sellValue <= 0) continue;

      const fund = /mutual/i.test(sheetName) || map.name !== undefined && /\b(fund|growth|idcw|direct plan)\b/i.test(name);
      const assetClass: AssetClass = /\b(etf|bees)\b|bees$/i.test(name)
        ? 'etf'
        : fund
          ? 'equity_mutual_fund'
          : isin.startsWith('INF')
            ? 'etf'
            : 'stock';
      trades.push({
        name,
        symbol: symbol || undefined,
        isin: isin || undefined,
        qty,
        buyValue,
        sellValue,
        pnl,
        buyDate: isoDate(cell('buyDate')),
        sellDate: isoDate(cell('sellDate')),
        assetClass,
      });
    }
  }
  return dropSummaryRows(trades);
}

export interface RealizedPlan {
  assets: Asset[];
  added: number;
  /** Already imported, or already recorded as a sale in the app. */
  skipped: number;
  /** The trades that will be added. */
  fresh: Set<RealizedTrade>;
}

/** Groups the trades of one stock or fund. */
export const stockKey = (t: RealizedTrade) => t.isin || t.symbol || t.name.toUpperCase();

const slug = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, '-');

export function planRealizedImport(
  trades: RealizedTrade[],
  existing: Asset[],
  profileId?: string,
  /** Sell dates typed in by the person, by stockKey, for files that carry none. */
  soldDates: Record<string, string> = {},
  /** Buy dates typed in the same way. */
  boughtDates: Record<string, string> = {},
): RealizedPlan {
  const groups = new Map<string, RealizedTrade[]>();
  for (const t of trades) {
    const k = stockKey(t);
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }

  const assets: Asset[] = [];
  const fresh = new Set<RealizedTrade>();
  let added = 0;
  let skipped = 0;
  for (const [k, list] of groups) {
    const id = `${CLOSED_PREFIX}${slug(profileId ?? 'all')}-${slug(k)}`;
    const first = list[0];
    const old = existing.find((a) => a.id === id);
    const shareLots = [...(old?.shareLots ?? [])];
    const saleLots = [...(old?.saleLots ?? [])];
    const known = new Set(saleLots.map((s) => s.id));
    // The lot id keeps the file's own sell date (blank if none), so a typed date does not change it.
    const fromDatedFile = (s: { id: string }) => !!s.id.split('_')[1];
    const oldDated = old?.saleLots?.some(fromDatedFile);
    const oldUndated = old?.saleLots?.some((s) => !fromDatedFile(s));
    // Sales the person already recorded on a holding in the app.
    const recorded = existing
      .filter((a) => !a.id.startsWith(CLOSED_PREFIX) && ((first.isin && a.isin === first.isin) || (first.symbol && a.symbol?.toUpperCase().replace(/\.(NS|BO)$/, '') === first.symbol)))
      .flatMap((a) => a.saleLots ?? []);
    // Brokers split one sale into several rows (14 + 35 + 8), while the app holds it as one:
    // so compare the quantity sold per day, not row against row.
    const inAppQty = new Map<string, number>();
    for (const s of recorded) if (s.date) inAppQty.set(s.date, (inAppQty.get(s.date) ?? 0) + s.quantity);
    const fileQty = new Map<string, number>();
    for (const t of list) if (t.sellDate) fileQty.set(t.sellDate, (fileQty.get(t.sellDate) ?? 0) + t.qty);
    const covered = new Set([...fileQty].filter(([d, q]) => q <= (inAppQty.get(d) ?? 0) + 1e-4).map(([d]) => d));
    const seen = new Map<string, number>();
    let changed = false;

    for (const t of list) {
      const base = [t.buyDate ?? '', t.sellDate ?? '', +t.qty.toFixed(4), t.buyValue.toFixed(2), t.sellValue.toFixed(2)].join('_');
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      const lotId = `${base}_${n}`;
      let inApp = !!t.sellDate && covered.has(t.sellDate);
      // Only part of that day is in the app: use up the recorded quantity row by row.
      const left = t.sellDate ? (inAppQty.get(t.sellDate) ?? 0) : 0;
      if (!inApp && t.sellDate && t.qty <= left + 1e-4) {
        inApp = true;
        inAppQty.set(t.sellDate, left - t.qty);
      }
      // A summary report on top of a trade-wise one (or the reverse) would count the same sale twice.
      const mixed = t.sellDate ? oldUndated : oldDated;
      if (known.has(lotId) || inApp || mixed) {
        skipped++;
        continue;
      }
      // Never let a buy date after the sale date leave the sale with nothing to sell.
      const sold = t.sellDate || soldDates[k];
      const bought = t.buyDate || boughtDates[k];
      const buyDate = bought && sold && bought > sold ? sold : bought;
      shareLots.push({ id: lotId, ...(buyDate ? { date: buyDate } : {}), quantity: t.qty, price: t.buyValue / t.qty });
      saleLots.push({
        id: lotId,
        ...(sold ? { date: sold } : {}),
        quantity: t.qty,
        price: t.sellValue / t.qty,
        costBasis: t.buyValue / t.qty,
        realizedPnlOverride: t.pnl,
      } as NonNullable<Asset['saleLots']>[number]);
      fresh.add(t);
      added++;
      changed = true;
    }

    if (!changed) continue;
    assets.push({
      ...old,
      id,
      name: first.name,
      assetClass: first.assetClass,
      value: 0,
      currency: 'INR',
      quantity: 0,
      investedValue: 0,
      updatedAt: Date.now(),
      shareLots,
      saleLots,
      ...(first.symbol ? { symbol: first.symbol } : {}),
      ...(first.isin ? { isin: first.isin } : {}),
      ...(profileId ? { profileId } : {}),
    });
  }
  return { assets, added, skipped, fresh };
}
