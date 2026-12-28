// Company logo resolver. Finds the company's official website from Yahoo
// Finance (assetProfile), then fetches the logo image published for that
// domain. Returns { contentType, buffer } or null — never an invented logo.
import { getSession } from './fundamentals.js';
import { fetchNseIsin } from './nse.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const domainCache = new Map(); // symbol -> domain (successful lookups only)
const isinCache = new Map(); // symbol -> ISIN (successful lookups only)


// ETFs have no company profile or stock-logo entry of their own, so show the
// logo of the fund house (AMC) that issues them. Matched on symbol or name.
const AMC_DOMAINS = [
  [/KOTAK/, 'kotakmf.com'],
  [/HDFC/, 'hdfcfund.com'],
  [/NIPPON|RELIANCE ?(ETF|MF|MUTUAL)|BEES$|^CPSEETF|^NETF|^LIQUIDBEES/, 'mf.nipponindiaim.com'],
  [/ICICI|PRUDENTIAL|^I?PRU|IETF$/, 'icicipruamc.com'],
  [/^SETF|\bSBI\b|^SBI/, 'sbimf.com'],
  [/AXIS/, 'axismf.com'],
  [/^UTI|\bUTI\b/, 'utimf.com'],
  [/MIRAE|^MAM|^MON100|^MONIFTY|^MAFANG|^MAHKTECH|^MAKEJRI/, 'miraeassetmf.co.in'],
  [/MOTILAL|^MOM\d|^MOSMALL|^MOVALUE|^MOREALTY|^MOLOWVOL|^MOM100|^MOMENTUM/, 'motilaloswalmf.com'],
  [/\bDSP\b|^DSP/, 'dspim.com'],
  [/ABSL|BIRLA|SUN ?LIFE/, 'mutualfund.adityabirlacapital.com'],
  [/TATA/, 'tatamutualfund.com'],
  [/\bLIC\b|^LIC/, 'licmf.com'],
  [/INVESCO/, 'invescomutualfund.com'],
  [/QUANTUM/, 'quantumamc.com'],
  [/EDELWEISS|BHARAT ?22|^EBBETF|^EBANKNIFTY|^BHARATBOND/, 'edelweissmf.com'],
  [/ZERODHA|[A-Z]CASE$|^LIQUIDCASE|^GOLDCASE|^SILVERCASE/, 'zerodhafundhouse.com'],
  [/GROWW/, 'growwmf.com'],
  [/BANDHAN|IDFC/, 'bandhanmf.com'],
  [/FRANKLIN|TEMPLETON/, 'franklintempletonindia.com'],
  [/HSBC/, 'assetmanagement.hsbc.co.in'],
  [/SUNDARAM/, 'sundarammutual.com'],
  [/BAJAJ/, 'bajajamc.com'],
  [/PPFAS|PARAG/, 'amc.ppfas.com'],
  [/CANARA/, 'canararobeco.com'],
  [/MAHINDRA/, 'mahindramanulife.com'],
  [/BARODA|\bBNP\b/, 'barodabnpparibasmf.in'],
  [/UNION/, 'unionmf.com'],
  [/NAVI/, 'navimutualfund.com'],
  [/SAMCO/, 'samcomf.com'],
  [/HELIOS/, 'heliosmf.in'],
  [/WHITE ?OAK/, 'mf.whiteoakindia.com'],
  [/\bPGIM\b|^PGIM/, 'pgimindiamf.com'],
  [/JM FINANCIAL|^JM /, 'jmfinancialmf.com'],
  [/360 ?ONE/, '360.one'],
  [/TAURUS/, 'taurusmutualfund.com'],
  [/TRUST ?MF|TRUSTMF/, 'trustmf.com'],
  [/\bITI\b/, 'itiamc.com'],
  [/SHRIRAM/, 'shriramamc.in'],
];
// Tried after the fund house's own site when that one has no usable icon.
const AMC_BACKUP = {
  'hdfcfund.com': ['hdfcbank.com'],
  'zerodhafundhouse.com': ['zerodha.com'],
  'mf.nipponindiaim.com': ['nipponindiaim.com'],
  'icicipruamc.com': ['icicipruamc.com', 'icicibank.com'],
  'sbimf.com': ['sbi.co.in'],
  'kotakmf.com': ['kotak.com'],
  'axismf.com': ['axisbank.com'],
  'tatamutualfund.com': ['tata.com'],
  'licmf.com': ['licindia.in'],
};
function amcDomainFor(base, name) {
  const nm = String(name ?? '').toUpperCase();
  const hay = `${base} ${nm}`;
  // The fund's own name is the most reliable clue ("HDFC NIFTY 50 ETF"), then the ticker.
  for (const [re, d] of AMC_DOMAINS) if (re.test(nm)) return d;
  for (const [re, d] of AMC_DOMAINS) if (re.test(base) || re.test(hay)) return d;
  return null;
}

async function websiteFor(yahooSymbol, retry = true) {
  const s = await getSession();
  const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(yahooSymbol)}?modules=assetProfile&crumb=${encodeURIComponent(s.crumb)}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, Cookie: s.cookie } });
  if ((res.status === 401 || res.status === 403) && retry) { await getSession(true); return websiteFor(yahooSymbol, false); }
  if (!res.ok) return null;
  const site = (await res.json())?.quoteSummary?.result?.[0]?.assetProfile?.website;
  if (!site) return null;
  try { return new URL(/^https?:/i.test(site) ? site : `https://${site}`).hostname.replace(/^www\./, ''); } catch { return null; }
}

async function findDomain(raw, market) {
  const base = raw.replace(/\.(NS|BO)$/i, '');
  const candidates = market === 'US' ? [base] : /\.BO$/i.test(raw) ? [raw, `${base}.NS`] : [`${base}.NS`, `${base}.BO`];
  for (const c of candidates) {
    const d = await websiteFor(c).catch(() => null);
    if (d) return d;
  }
  return null;
}

async function fetchImage(url, minBytes = 300, headers = {}) {
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'image/*', ...headers },
      redirect: 'follow',
      signal: AbortSignal.timeout(6000),
    });
    const type = r.headers.get('content-type') ?? '';
    if (!r.ok || !type.startsWith('image/')) return null;
    const buffer = Buffer.from(await r.arrayBuffer());
    return buffer.length >= minBytes ? { contentType: type, buffer } : null;
  } catch { return null; }
}

// Brand icon for a list of website domains (used for broker logos). Fetched
// server-side so the browser never makes a cross-origin image request (no CORS).
// Earlier domains win; per domain: Google favicon service, then the site's own icons.
export async function resolveDomainLogo(domains) {
  const clean = domains
    .map((d) => String(d).trim().toLowerCase())
    .filter((d) => /^(?=.{4,100}$)([a-z0-9-]+\.)+[a-z]{2,}$/.test(d))
    .slice(0, 6);
  for (const d of clean) {
    const hit = await firstByPriority([
      () => fetchImage(`https://www.google.com/s2/favicons?domain=${d}&sz=128`, 500),
      () => fetchImage(`https://${d}/apple-touch-icon.png`),
      () => fetchImage(`https://${d}/favicon.ico`),
    ]);
    if (hit) return hit;
  }
  return null;
}

// Try every source at once. The best-ranked hit (earlier in the list) wins and
// is returned as soon as nothing above it is still pending. Once any source has
// answered with a logo, better-ranked ones get only a short grace period, so one
// slow or dead source never holds the logo back.
const PRIORITY_GRACE_MS = 700;
function firstByPriority(tasks) {
  return new Promise((resolve) => {
    const results = Array.from({ length: tasks.length }); // undefined = still pending
    let timer = null;
    const finish = (value) => { clearTimeout(timer); resolve(value); };
    const check = () => {
      for (const r of results) {
        if (r === undefined) break;
        if (r) return finish(r);
      }
      if (results.every((r) => r !== undefined)) return finish(null);
      if (!timer && results.some(Boolean)) timer = setTimeout(() => resolve(results.find(Boolean)), PRIORITY_GRACE_MS);
    };
    if (!tasks.length) return resolve(null);
    tasks.forEach((task, i) => {
      task().catch(() => null).then((r) => { results[i] = r ?? null; check(); });
    });
  });
}

// NSE rate-limits and drops its cookie when hit by many parallel requests,
// which is exactly what a long holdings list does (one logo each). Look ISINs
// up at most two at a time, and retry once on a fresh cookie.
let nseActive = 0;
const nseWaiters = [];
async function withNseSlot(fn) {
  if (nseActive >= 2) await new Promise((resolve) => nseWaiters.push(resolve));
  nseActive++;
  try { return await fn(); } finally {
    nseActive--;
    nseWaiters.shift()?.();
  }
}
async function lookupIsin(base) {
  return withNseSlot(async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const isin = await fetchNseIsin(base).catch(() => null);
      if (isin) return isin;
      await new Promise((r) => setTimeout(r, 400));
    }
    return null;
  });
}

// Logos already found (or being fetched) by this server instance. Repeat and
// simultaneous requests share one lookup. Misses are dropped so they can retry.
const logoCache = new Map();
const LOGO_CACHE_MAX = 400;

export function resolveLogo(rawSymbol, market = 'IN', knownIsin, trace, name) {
  if (trace) return findLogo(rawSymbol, market, knownIsin, trace, name);
  const id = [market, rawSymbol, knownIsin ?? '', name ?? ''].join('|').toUpperCase();
  let pending = logoCache.get(id);
  if (!pending) {
    pending = findLogo(rawSymbol, market, knownIsin, undefined, name);
    logoCache.set(id, pending);
    if (logoCache.size > LOGO_CACHE_MAX) logoCache.delete(logoCache.keys().next().value);
    pending.then((logo) => { if (!logo) logoCache.delete(id); }, () => logoCache.delete(id));
  }
  return pending;
}

async function findLogo(rawSymbol, market, knownIsin, trace, name) {
  const raw = String(rawSymbol).trim().toUpperCase();
  const base = raw.replace(/\.(NS|BO)$/i, '');
  const key = `${market}:${raw}`;
  const isBse = /\.BO$/i.test(raw);

  // Only *successful* lookups are remembered. A miss (NSE hiccup, rate limit)
  // must not stick, or that stock would show no logo until the server restarts.
  let isin = /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(String(knownIsin ?? '').toUpperCase()) ? String(knownIsin).toUpperCase() : isinCache.get(key);
  // The ISIN lookup is queued and can be slow, so it runs alongside the sources
  // that only need the ticker instead of in front of them.
  const isinReady = market === 'IN' && !isin && !/^\d+$/.test(base)
    ? lookupIsin(base).then((found) => { if (found) isinCache.set(key, found); return found; })
    : Promise.resolve(isin);
  const byIsin = (url, minBytes, headers) => () => isinReady.then((i) => (i ? fetchImage(url(i), minBytes, headers) : null));

  // 1) Stock-logo CDNs, all tried together; the order below is the priority.
  const direct = [];
  if (market === 'IN') {
    const g = { Referer: 'https://groww.in/' };
    direct.push(
      byIsin((i) => `https://assets-netstorage.groww.in/stock-assets/logos/${i}.png`, 100, g),
      byIsin((i) => `https://assets-netstorage.groww.in/stock-assets/logos2/${i}.png`, 100, g),
      byIsin((i) => `https://assets.parqet.com/logos/isin/${i}?format=png`, 100),
    );
    direct.push(
      () => fetchImage(`https://financialmodelingprep.com/image-stock/${base}.${isBse ? 'BO' : 'NS'}.png`),
      () => fetchImage(`https://images.dhan.co/symbol/${base}.png`),
      () => fetchImage(`https://eodhd.com/img/logos/${isBse ? 'BSE' : 'NSE'}/${base}.png`),
    );
  } else {
    direct.push(
      () => fetchImage(`https://assets.parqet.com/logos/symbol/${base}?format=png`, 100),
      () => fetchImage(`https://financialmodelingprep.com/image-stock/${base}.png`),
      () => fetchImage(`https://eodhd.com/img/logos/US/${base}.png`),
    );
  }
  const hit = await firstByPriority(direct);
  trace?.push({ step: 'logo-cdns', found: !!hit });
  if (hit) return hit;

  // 2) Fallback: the logo published for the company's own website. An ETF
  //    has none, so its fund house (Kotak, HDFC, Nippon…) is used instead.
  let domains = domainCache.get(key);
  if (!domains) {
    const amc = market === 'IN' ? amcDomainFor(base, name) : null;
    const found = amc ? [amc, ...(AMC_BACKUP[amc] ?? [])] : [await findDomain(raw, market)].filter(Boolean);
    domains = [...new Set(found)];
    if (domains.length) domainCache.set(key, domains);
  }
  trace?.push({ step: 'website', domain: domains.join(',') || null });
  for (const domain of domains) {
    const got = await iconForDomain(domain);
    if (got) return got;
  }
  return null;
}

function iconForDomain(domain) {
  return firstByPriority([
    () => fetchImage(`https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${domain}&size=128`, 200),
    () => fetchImage(`https://www.google.com/s2/favicons?domain=${domain}&sz=128`, 200),
    () => fetchImage(`https://icons.duckduckgo.com/ip3/${domain}.ico`, 200),
    () => fetchImage(`https://favicone.com/${domain}?s=128`, 200),
    () => fetchImage(`https://${domain}/apple-touch-icon.png`, 200),
    () => fetchImage(`https://${domain}/favicon.ico`, 200),
  ]);
}
