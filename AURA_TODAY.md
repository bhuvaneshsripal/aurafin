# Aura Today (page: /aura-today)

Important market news + news about the stocks you hold. Headline, source, time and a link to the
ORIGINAL page only — article text is never copied.

## Sources
| Group | Source | Kind shown on card |
|---|---|---|
| Company filings | NSE corporate announcements (`/api/corporate-announcements`) | Official filing |
| Regulators | RBI press releases, SEBI press releases (RSS) | Official |
| Publishers | Economic Times, Moneycontrol, Mint, Business Standard, BusinessLine (RSS) | News |
| Per-company | Google News search (links to the publisher's article) | News |
| US holdings | Yahoo Finance news | News |

Feed URLs live in `api/_lib/news.js` (`MARKET_FEEDS`). Publishers sometimes change or block feeds —
a failing source is skipped and shown as "unavailable right now" in the "Sources checked" box.

## How it works
- Server: `api/_lib/news.js`, served by `api/market/indices.js?mode=news` (rewrite `/api/market/news`),
  so no extra Vercel function is used (Hobby plan limit: 12).
- Browser sends only symbol + company name + market for the 20 largest listed holdings
  (never quantities or amounts). Fully sold stocks are skipped.
- Ranking: official filings/regulators > keyword hits (results, dividend, split, buyback, deal,
  rating, SEBI/penalty, order win, RBI/repo…) > recency; routine filings (trading window,
  newspaper ad…) are dropped. Duplicates across sources are merged.
- Cache: server ~10–15 min (+ CDN 5 min); browser keeps the last result for offline.
