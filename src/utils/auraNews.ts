import type { Asset } from '../types';
import { isFullySold } from './investmentPnl';
import { readCache, writeCache } from './fetchCache';

export type NewsKind = 'filing' | 'official' | 'news';

export interface NewsItem {
  id: string;
  title: string;
  /** Link to the original publisher / exchange page. */
  link: string;
  source: string;
  sourceId: string;
  kind: NewsKind;
  publishedAt: number;
  /** "Results", "Dividend", "Regulatory" … */
  tag?: string;
  /** Symbols of the person's holdings this story is about. */
  symbols: string[];
  important: boolean;
  score: number;
}

export interface NewsSourceStatus {
  id: string;
  name: string;
  ok: boolean;
  count: number;
}

export interface NewsResponse {
  items: NewsItem[];
  sources: NewsSourceStatus[];
  asOf: number;
}

export const NEWS_CACHE = 'aura-today';

/** Company-style holdings that have news worth following (funds, deposits, gold… do not). */
const NEWS_CLASSES = new Set(['stock', 'etf', 'international_equity', 'equity_other', 'ipo_pre_ipo']);

export interface NewsHolding {
  symbol: string;
  name: string;
  market: 'IN' | 'US';
}

/** The largest still-held listed holdings, de-duplicated by symbol (max 20). */
export function holdingsForNews(assets: Asset[]): NewsHolding[] {
  const seen = new Set<string>();
  return [...assets]
    .filter((a) => NEWS_CLASSES.has(a.assetClass) && a.symbol && !isFullySold(a))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
    .flatMap((a) => {
      const symbol = String(a.symbol).trim().toUpperCase().replace(/\.(NS|BO)$/, '');
      if (!symbol || seen.has(symbol)) return [];
      seen.add(symbol);
      const market: 'IN' | 'US' = a.market === 'US' || a.assetClass === 'international_equity' ? 'US' : 'IN';
      return [{ symbol, name: a.name ?? symbol, market }];
    })
    .slice(0, 20);
}

export async function fetchAuraNews(holdings: NewsHolding[], signal?: AbortSignal): Promise<NewsResponse> {
  const params = new URLSearchParams();
  // Only the symbol, company name and market are sent — never quantities or amounts.
  for (const h of holdings) params.append('h', `${h.symbol}|${h.name.replace(/\|/g, ' ')}|${h.market}`);
  const res = await fetch(`/api/market/news?${params.toString()}`, { signal });
  if (!res.ok) throw new Error(`News request failed (${res.status})`);
  const json = (await res.json()) as NewsResponse;
  if (!Array.isArray(json?.items)) throw new Error('Unexpected news response');
  writeCache(NEWS_CACHE, json);
  return json;
}

export const readCachedNews = () => readCache<NewsResponse>(NEWS_CACHE);

/** "5 min ago", "3 h ago", "2 d ago". */
export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

// ── Weekly news window (India time) ──────────────────────────────────────────
// Aura Today shows one week of news at a time: Monday 12:00 am → Sunday night.
// From Sunday SUNDAY_CLEAR_HOUR (6 pm) the list is emptied, and at Monday 12:00 am it starts fresh.
export const SUNDAY_CLEAR_HOUR = 18;
const IST_OFFSET = 5.5 * 3_600_000;
const DAY = 86_400_000;

export interface NewsWeek {
  /** Only stories published at or after this time belong to the current week. */
  start: number;
  /** Sunday night → Monday 12:00 am: nothing is shown. */
  paused: boolean;
  /** When the new week's news starts showing (Monday 12:00 am IST). */
  resumesAt: number;
}

export function newsWeek(now = Date.now()): NewsWeek {
  const ist = now + IST_OFFSET;
  const day = Math.floor(ist / DAY);
  const dow = (day + 4) % 7; // 0 = Sunday (1 Jan 1970 was a Thursday)
  const sinceMonday = (dow + 6) % 7;
  const start = (day - sinceMonday) * DAY - IST_OFFSET;
  const resumesAt = (day + 1) * DAY - IST_OFFSET;
  const paused = dow === 0 && ist - day * DAY >= SUNDAY_CLEAR_HOUR * 3_600_000;
  return { start, paused, resumesAt };
}
