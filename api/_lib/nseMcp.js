// Backup price source: NSE's public "CM Market Live" MCP server (delayed by a few minutes).
// Used only when every other source has failed. NSE offers it for informational,
// non-commercial use (https://www.nseindia.com/nse-mcp). Set NSE_MCP_ENABLED=false to turn it off.
const URL_LIVE = 'https://mcp.nseindia.in/cmmkt/mcp';
const PROTOCOL = '2025-06-18';
const TIMEOUT_MS = 4000;
const CACHE_MS = 60_000; // the data is delayed anyway
const PAUSE_MS = 60_000; // after a server failure, leave it alone for a while

let session = null; // Promise<string|undefined>: the Mcp-Session-Id, if the server gives one
let pausedUntil = 0;
let nextId = 1;
const recent = new Map(); // symbol -> { at, q }

/** A reply is either plain JSON or an event stream of "data:" lines. */
function parseReply(text, type, id) {
  if (!type.includes('text/event-stream')) return JSON.parse(text);
  for (const line of text.split('\n')) {
    if (!line.startsWith('data:') || !line.slice(5).trim()) continue;
    const msg = JSON.parse(line.slice(5).trim());
    if (msg.id === id) return msg;
  }
  return null;
}

async function post(payload, sessionId) {
  const res = await fetch(URL_LIVE, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': PROTOCOL,
      ...(sessionId ? { 'Mcp-Session-Id': sessionId } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', ...payload }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`NSE MCP ${res.status}`);
  const text = await res.text();
  const msg = payload.id && text ? parseReply(text, res.headers.get('content-type') ?? '', payload.id) : null;
  if (payload.id && (!msg || msg.error)) throw new Error('NSE MCP bad reply');
  return { msg, sessionId: res.headers.get('mcp-session-id') ?? undefined };
}

async function openSession() {
  const { sessionId } = await post({
    id: nextId++,
    method: 'initialize',
    params: { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: 'aurafin', version: '1' } },
  });
  await post({ method: 'notifications/initialized', params: {} }, sessionId);
  return sessionId;
}

const positive = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);

/** Returns { price, previousClose, asOf, currency } for an NSE symbol, or null. Never throws. */
export async function fetchNseMcpQuote(symbol) {
  if (process.env.NSE_MCP_ENABLED === 'false') return null;
  const hit = recent.get(symbol);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.q;
  if (Date.now() < pausedUntil) return null;
  try {
    session ??= openSession();
    const sessionId = await session;
    const { msg } = await post(
      { id: nextId++, method: 'tools/call', params: { name: 'cm_get_stock_quote', arguments: { symbol } } },
      sessionId
    );
    const result = msg.result;
    if (result?.isError) return null;
    const data = result?.structuredContent ?? JSON.parse(result?.content?.[0]?.text ?? 'null');
    const stock = data?.stock;
    const price = positive(stock?.lastTradedPrice);
    if (stock?.symbol !== symbol || price === undefined) return null; // unknown symbol
    // latestTimestamp is Indian time, e.g. "2026-10-06 10:37:26"
    const asOf = Date.parse(`${String(stock.latestTimestamp).replace(' ', 'T')}+05:30`);
    const q = { price, previousClose: positive(stock.preClosePrice), asOf: Number.isFinite(asOf) ? asOf : undefined, currency: 'INR' };
    recent.set(symbol, { at: Date.now(), q });
    if (recent.size > 500) recent.delete(recent.keys().next().value);
    return q;
  } catch {
    session = null;
    pausedUntil = Date.now() + PAUSE_MS;
    return null;
  }
}
