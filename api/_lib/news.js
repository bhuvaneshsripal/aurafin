// Aura Today — important market news + news about the person's own holdings.
//
// Where the headlines come from (all are original publishers or official bodies;
// we only keep the headline, the source name, the time and a link back to the
// original page — never the article text):
//   • Official filings  — NSE corporate announcements (results, dividends, splits,
//                         board outcomes, deals, ratings … filed by the company itself)
//   • Official bodies   — RBI and SEBI press releases
//   • Publisher feeds   — Economic Times, Moneycontrol, Mint, Business Standard, BusinessLine
//   • Per-company news  — Google News search (links to the publisher's own article)
//   • US holdings       — Yahoo Finance news
//
// Every source is optional: if one is down or blocks us it is skipped and listed
// as "unavailable" so the page still works with the rest.
import { fetch } from './fetchTimeout.js';
import { fetchNseJson } from './nse.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const HOUR = 3600_000;

/** Market-wide feeds. `kind`: 'official' (RBI / SEBI) or 'news' (publisher). */
export const MARKET_FEEDS = [
  { id: 'et', name: 'Economic Times', kind: 'news', url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms' },
  { id: 'moneycontrol', name: 'Moneycontrol', kind: 'news', url: 'https://www.moneycontrol.com/rss/marketreports.xml' },
  { id: 'mint', name: 'Mint', kind: 'news', url: 'https://www.livemint.com/rss/markets' },
  { id: 'bs', name: 'Business Standard', kind: 'news', url: 'https://www.business-standard.com/rss/markets-106.rss' },
  { id: 'bl', name: 'BusinessLine', kind: 'news', url: 'https://www.thehindubusinessline.com/markets/feeder/default.rss' },
  { id: 'rbi', name: 'RBI', kind: 'official', url: 'https://rbi.org.in/pressreleases_rss.xml' },
  { id: 'sebi', name: 'SEBI', kind: 'official', url: 'https://www.sebi.gov.in/sebirss.xml' },
];

// ---------------------------------------------------------------- RSS parsing

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…' };

export function decode(s) {
  return String(s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

const clean = (s) => decode(decode(s)).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
}

/** Parses RSS 2.0 <item> and Atom <entry> blocks. Returns [{ title, link, publishedAt, source }]. */
export function parseRss(xml) {
  const out = [];
  const blocks = String(xml ?? '').match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
  for (const b of blocks) {
    const title = clean(tag(b, 'title'));
    let link = clean(tag(b, 'link'));
    if (!link) link = (b.match(/<link[^>]*href=["']([^"']+)["']/i) ?? [])[1] ?? '';
    if (!link) link = clean(tag(b, 'guid'));
    const dateRaw = clean(tag(b, 'pubDate') || tag(b, 'dc:date') || tag(b, 'published') || tag(b, 'updated'));
    const publishedAt = Date.parse(dateRaw);
    const source = clean(tag(b, 'source'));
    if (!title || !/^https?:\/\//i.test(link)) continue;
    out.push({ title, link, publishedAt: Number.isFinite(publishedAt) ? publishedAt : undefined, source });
  }
  return out;
}

// ---------------------------------------------------------------- importance

// [pattern, weight, label]. The highest-weight match becomes the card's tag.
const KEYWORDS = [
  [/\b(q[1-4]\s?(fy)?\s?\d{0,4}|quarterly results?|financial results?|results?|net profit|net loss|earnings|revenue)\b/i, 25, 'Results'],
  [/dividend/i, 25, 'Dividend'],
  [/bonus (issue|shares?)|stock split|sub-?division|split of/i, 25, 'Bonus / split'],
  [/buy-?back/i, 25, 'Buyback'],
  [/merger|amalgamation|demerger|acqui(re|res|red|sition)|takeover|open offer|stake (sale|buy)/i, 25, 'Deal'],
  [/sebi|fraud|default|insolvency|nclt|penalty|show[- ]cause|probe|raid|\bban(ned)?\b/i, 22, 'Regulatory'],
  [/block deal|bulk deal/i, 20, 'Block deal'],
  [/credit rating|rating|downgrad|upgrad/i, 18, 'Rating'],
  [/outcome of board meeting|board meeting/i, 18, 'Board meeting'],
  [/(wins?|bags?|secures?|receives?) .{0,30}(order|contract)|order win/i, 15, 'Order'],
  [/fund ?raising|qip|rights issue|preferential|\bncd\b|\bipo\b|\bfpo\b/i, 15, 'Fundraise'],
  [/resign|appoint(s|ed|ment)?\b.{0,40}(ceo|cfo|md|chairman|director)/i, 15, 'Management'],
  [/repo rate|rate (cut|hike)|\brbi\b|\bmpc\b|inflation|\bgdp\b|\bbudget\b|\bfomc\b|\bfed\b|crude|\bfii\b|\bfpi\b/i, 14, 'Market'],
  [/crash|plunge|tumble|surge|rall(y|ies)|record high|all-time high|circuit/i, 12, 'Big move'],
];

// Filings that carry no news value; NSE announcements matching these are dropped.
const ROUTINE_FILING = /trading window|newspaper (publication|advertisement)|compliance certificate|loss of share certificate|duplicate share|copy of newspaper|schedule of (analyst|investor)|intimation of (schedule|analyst)|certificate under regulation|reg\.? ?74|scrutini[sz]er|voting results|shareholding pattern|investor (grievance|complaint)/i;

function classify(text) {
  let best = null;
  for (const [re, weight, label] of KEYWORDS) {
    if (re.test(text) && (!best || weight > best.weight)) best = { weight, label };
  }
  return best;
}

const KIND_BASE = { filing: 40, official: 35, news: 8 };

function scoreItem(item, now) {
  const hit = classify(item.title);
  const ageH = Math.max(0, (now - (item.publishedAt ?? now)) / HOUR);
  const recency = Math.max(0, 20 - ageH / 6); // 20 when fresh, 0 after ~5 days
  const score = KIND_BASE[item.kind] + (hit?.weight ?? 0) + recency + (item.symbols?.length ? 15 : 0);
  return { tag: hit?.label, hit, score: Math.round(score * 10) / 10 };
}

// ---------------------------------------------------------------- holdings matching

const SUFFIX = /\b(LIMITED|LTD\.?|INDIA|CORPORATION|CORP\.?|THE|PVT\.?|PRIVATE|CO\.?|COMPANY|INC\.?|PLC)\b/g;

export function aliasesFor(holding) {
  const name = String(holding.name ?? '').toUpperCase().replace(/[^A-Z0-9& ]+/g, ' ');
  const trimmed = name.replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim();
  const base = String(holding.symbol ?? '').toUpperCase().replace(/\.(NS|BO)$/, '');
  const list = [];
  if (trimmed.length >= 4) list.push(trimmed);
  else if (name.trim().length >= 4) list.push(name.trim());
  if (base.length >= 4) list.push(base);
  return { clean: trimmed.length >= 3 ? trimmed : name.trim(), aliases: [...new Set(list)], base };
}

function matchesHolding(titleUpper, aliases) {
  return aliases.some((a) => new RegExp(`(^|[^A-Z0-9])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Z0-9]|$)`).test(titleUpper));
}

// ---------------------------------------------------------------- small utilities

async function getText(url, headers = {}) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml,application/xml,text/xml,*/*', ...headers } });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.text();
}

async function pool(items, size, fn) {
  const results = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        results[idx] = await fn(items[idx]).catch(() => null);
      }
    })
  );
  return results;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "19-Dec-2026 18:30:15" (IST) -> epoch ms. */
function parseNseDate(s) {
  const m = String(s ?? '').match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})\s+(\d{1,2}):(\d{2}):?(\d{2})?/);
  if (!m) return undefined;
  const t = Date.UTC(+m[3], MONTHS.indexOf(m[2].toLowerCase()), +m[1], +m[4], +m[5], +(m[6] ?? 0)) - 5.5 * HOUR;
  return Number.isFinite(t) ? t : undefined;
}

const normTitle = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 70);

// ---------------------------------------------------------------- caches (per server instance)

const marketCache = { at: 0, items: null, status: null };
const holdingCache = new Map(); // key -> { at, items, status }
const MARKET_TTL = 2 * 60_000;
const HOLDING_TTL = 5 * 60_000;

// ---------------------------------------------------------------- sources

async function loadMarket() {
  if (marketCache.items && Date.now() - marketCache.at < MARKET_TTL) return marketCache;
  const status = [];
  const lists = await Promise.all(
    MARKET_FEEDS.map(async (f) => {
      try {
        const items = parseRss(await getText(f.url)).map((x) => ({ ...x, source: f.name, sourceId: f.id, kind: f.kind, scope: 'market' }));
        status.push({ id: f.id, name: f.name, ok: items.length > 0, count: items.length });
        return items;
      } catch {
        status.push({ id: f.id, name: f.name, ok: false, count: 0 });
        return [];
      }
    })
  );
  marketCache.at = Date.now();
  marketCache.items = lists.flat();
  marketCache.status = status;
  return marketCache;
}

async function nseFilings(h) {
  const data = await fetchNseJson(
    `corporate-announcements?index=equities&symbol=${encodeURIComponent(h.base)}`,
    'https://www.nseindia.com/companies-listing/corporate-filings-announcements',
    8000
  );
  const rows = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
  return rows.slice(0, 25).flatMap((r) => {
    const desc = String(r?.desc ?? '').trim();
    const text = clean(r?.attchmntText ?? r?.attchmntTxt ?? '');
    const full = `${desc} ${text}`;
    if (!full.trim() || ROUTINE_FILING.test(full)) return [];
    const title = text ? `${desc ? desc + ': ' : ''}${text}`.slice(0, 220) : desc;
    const file = String(r?.attchmntFile ?? '');
    const link = /^https:\/\/(nsearchives|www)\.nseindia\.com\//i.test(file)
      ? file
      : `https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(h.base)}`;
    return [{ title, link, publishedAt: parseNseDate(r?.an_dt ?? r?.sort_date ?? r?.exchdisstime), source: 'NSE filing', sourceId: 'nse', kind: 'filing', scope: 'holding' }];
  });
}

async function googleNews(h) {
  const q = `"${h.clean}" (shares OR stock OR results) when:7d`;
  const xml = await getText(`https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-IN&gl=IN&ceid=IN:en`);
  return parseRss(xml)
    .slice(0, 8)
    .map((x) => {
      // Google appends " - Publisher" to every title.
      const m = x.title.match(/^(.*) - ([^-]{2,40})$/);
      return { ...x, title: m ? m[1] : x.title, source: x.source || (m ? m[2] : 'Google News'), sourceId: 'gnews', kind: 'news', scope: 'holding' };
    });
}

async function yahooNews(h) {
  const res = await fetch(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(h.base)}&quotesCount=0&newsCount=8`, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status}`);
  const json = await res.json();
  return (Array.isArray(json?.news) ? json.news : []).flatMap((n) =>
    n?.title && /^https?:\/\//i.test(n?.link ?? '')
      ? [{ title: clean(n.title), link: n.link, publishedAt: n.providerPublishTime ? n.providerPublishTime * 1000 : undefined, source: n.publisher || 'Yahoo Finance', sourceId: 'yahoo', kind: 'news', scope: 'holding' }]
      : []
  );
}

async function loadHolding(h) {
  const hit = holdingCache.get(h.key);
  if (hit && Date.now() - hit.at < HOLDING_TTL) return hit;
  const status = [];
  const run = async (id, name, fn) => {
    try {
      const items = await fn(h);
      status.push({ id, name, ok: true, count: items.length });
      return items;
    } catch {
      status.push({ id, name, ok: false, count: 0 });
      return [];
    }
  };
  const parts =
    h.market === 'US'
      ? [await run('yahoo', 'Yahoo Finance', yahooNews)]
      : await Promise.all([run('nse', 'NSE filings', nseFilings), run('gnews', 'Google News', googleNews)]);
  const entry = { at: Date.now(), items: parts.flat().map((x) => ({ ...x, symbols: [h.base] })), status };
  holdingCache.set(h.key, entry);
  if (holdingCache.size > 300) holdingCache.delete(holdingCache.keys().next().value);
  return entry;
}

// ---------------------------------------------------------------- public API

/** Parses `h=SYMBOL|Name|IN` query values into holdings (max 20). */
export function parseHoldings(raw) {
  const list = (Array.isArray(raw) ? raw : raw ? [raw] : []).slice(0, 20);
  return list.flatMap((entry) => {
    const [symbol = '', name = '', market = 'IN'] = String(entry).split('|');
    if (!symbol.trim() && !name.trim()) return [];
    const a = aliasesFor({ symbol, name });
    return [{ key: `${market}:${a.base || a.clean}`, symbol, name, market: market.toUpperCase() === 'US' ? 'US' : 'IN', ...a }];
  });
}

export async function fetchNews(holdings) {
  const now = Date.now();
  const [market, perHolding] = await Promise.all([loadMarket(), pool(holdings, 5, loadHolding)]);

  const sourceMap = new Map();
  const addStatus = (list) => {
    for (const s of list ?? []) {
      const prev = sourceMap.get(s.id) ?? { id: s.id, name: s.name, ok: false, count: 0, tried: 0, failed: 0 };
      prev.tried += 1;
      if (s.ok) prev.ok = true;
      else prev.failed += 1;
      prev.count += s.count;
      sourceMap.set(s.id, prev);
    }
  };
  addStatus(market.status);

  const all = [...market.items];
  perHolding.forEach((entry) => {
    if (!entry) return;
    addStatus(entry.status);
    all.push(...entry.items);
  });

  // Which of the person's holdings does a market-wide headline mention?
  const upper = (s) => s.toUpperCase().replace(/[^A-Z0-9& ]+/g, ' ');
  const seen = new Set();
  const items = [];
  for (const raw of all) {
    const ageLimit = 7 * 24 * HOUR; // Aura Today shows one calendar week (Mon-Sun); the app trims to the current week
    if (raw.publishedAt && now - raw.publishedAt > ageLimit) continue;
    if (raw.publishedAt && raw.publishedAt - now > 6 * HOUR) continue; // clock-skewed / future-dated

    const item = { ...raw, symbols: raw.symbols ? [...raw.symbols] : [] };
    if (item.scope === 'market') {
      const t = upper(item.title);
      for (const h of holdings) if (matchesHolding(t, h.aliases)) item.symbols.push(h.base || h.clean);
    } else {
      // A per-company search can drift to other companies; keep only headlines that really name it.
      const h = holdings.find((x) => (x.base || x.clean) === item.symbols[0]);
      if (h && item.kind === 'news' && !matchesHolding(upper(item.title), h.aliases)) continue;
    }

    const { tag: tg, hit, score } = scoreItem(item, now);
    // Company filings are only worth showing when they say something (results, dividend, deal …).
    if (item.kind === 'filing' && !hit) continue;
    // Market-wide stories need to be about something that moves markets, or be official.
    if (item.scope === 'market' && item.kind === 'news' && !hit && !item.symbols.length) continue;

    const key = normTitle(item.title);
    if (seen.has(key)) {
      const prev = items.find((x) => normTitle(x.title) === key);
      if (prev) for (const s of item.symbols) if (!prev.symbols.includes(s)) prev.symbols.push(s);
      continue;
    }
    seen.add(key);

    items.push({
      id: key.replace(/ /g, '-').slice(0, 60) + '-' + (item.publishedAt ?? 0),
      title: item.title.slice(0, 240),
      link: item.link,
      source: item.source,
      sourceId: item.sourceId,
      kind: item.kind,
      publishedAt: item.publishedAt ?? now,
      tag: tg,
      symbols: item.symbols,
      score,
      important: item.kind !== 'news' || score >= 40,
    });
  }

  items.sort((a, b) => b.score - a.score || b.publishedAt - a.publishedAt);

  const sources = [...sourceMap.values()].map((s) => ({ id: s.id, name: s.name, ok: s.ok, count: s.count }));
  return { items: items.slice(0, 200), sources, asOf: now };
}
