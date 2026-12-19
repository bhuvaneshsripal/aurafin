// Fundamentals for the X/2 · X/3 valuation page. See api/_lib/fundamentals.js.
import '../_lib/quietDeprecations.js';
import { fetchFundamentals } from '../_lib/fundamentals.js';
import { fetchSectors } from '../_lib/sector.js';
import { handleStockQuery } from '../_lib/stockDetail.js';
import { fxRoute } from '../_lib/fxRoute.js';
import { goldRoute } from '../_lib/goldRoute.js';
import { logoRoute } from '../_lib/logoRoute.js';

export default async function handler(req, res) {
  // fx / gold / logo share this function so the project stays within Vercel Hobby's
  // 12-function limit. vercel.json rewrites keep the public URLs unchanged:
  //   /api/market/fx -> ?mode=fx   /api/market/gold -> ?mode=gold   /api/market/logo -> ?mode=logo
  if (req.query.mode === 'fx') return fxRoute(req, res);
  if (req.query.mode === 'gold') return goldRoute(req, res);
  if (req.query.mode === 'logo') return logoRoute(req, res);
  // ?mode=sector -> company sector lookup (shares this function so the project
  // stays within Vercel Hobby's 12-function limit).
  if (req.query.mode === 'sector') {
    try {
      const data = await fetchSectors(req.query.symbols, req.query.market);
      if (!data) { res.status(400).json({ error: 'Missing symbols' }); return; }
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      res.status(200).json(data);
    } catch {
      res.status(502).json({ error: 'Could not reach the sector source' });
    }
    return;
  }
  // ?mode=history | detail -> the full-page stock view (chart, performance, financials...).
  const stock = await handleStockQuery(req.query);
  if (stock) {
    if (stock.cache) res.setHeader('Cache-Control', stock.cache);
    res.status(stock.status).json(stock.body);
    return;
  }
  const symbol = String(req.query.symbol ?? '').trim();
  if (!symbol) { res.status(400).json({ error: 'Missing symbol' }); return; }
  // exchange=US (or market=US) selects US-listed shares; otherwise NSE (default) or BSE.
  const ex = String(req.query.exchange ?? 'NSE').toUpperCase();
  const exchange = ex === 'US' || String(req.query.market ?? '').toUpperCase() === 'US' ? 'US' : ex === 'BSE' ? 'BSE' : 'NSE';
  try {
    const data = await fetchFundamentals(symbol, exchange, 10);
    if (!data) { res.status(404).json({ error: `No fundamentals found for ${symbol}` }); return; }
    res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
    res.status(200).json(data);
  } catch {
    res.status(502).json({ error: 'Could not reach the fundamentals source' });
  }
}
