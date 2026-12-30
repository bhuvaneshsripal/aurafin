// Node server for Render (and any other Node host). Vercel ignores this file.
// Serves the built site from dist/ and runs the same handlers as Vercel from api/,
// using the rewrites and headers in vercel.json.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');
const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const toRegex = (source) => new RegExp(`^${source}$`);
const rewrites = config.rewrites.map((r) => [toRegex(r.source), r.destination]);
const headerRules = config.headers.map((h) => [toRegex(h.source), h.headers]);

// Build the API route table once. _lib holds helpers, not routes.
const routes = fs
  .readdirSync(path.join(root, 'api'), { recursive: true })
  .map((f) => f.split(path.sep).join('/'))
  .filter((f) => f.endsWith('.js') && !f.startsWith('_lib/'))
  .map((f) => {
    const names = [];
    const pattern = f.slice(0, -3).replace(/\[(\w+)\]/g, (_, n) => (names.push(n), '([^/]+)'));
    return { regex: toRegex(`/api/${pattern}`), names, file: path.join(root, 'api', f) };
  })
  .sort((a, b) => a.names.length - b.names.length);

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp4': 'video/mp4',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4.5e6) throw Object.assign(new Error('Body too large'), { status: 413 });
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!(req.headers['content-type'] ?? '').includes('application/json')) return text;
  try { return JSON.parse(text); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}

// Vercel's CDN keeps API answers for the `s-maxage` the handler asks for. Render has no
// such cache in front of a web service, so keep them in memory here.
const cache = new Map();

function remember(req, res, key) {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) {
    res.writeHead(200, hit.headers).end(hit.body);
    return true;
  }
  const end = res.end.bind(res);
  res.end = (body, ...rest) => {
    const control = String(res.getHeader('Cache-Control') ?? '');
    const seconds = Number(/s-maxage=(\d+)/.exec(control)?.[1] ?? 0);
    if (res.statusCode === 200 && seconds > 0 && body && body.length < 1e6) {
      if (cache.size >= 500) cache.delete(cache.keys().next().value);
      cache.set(key, { body, headers: { ...res.getHeaders() }, expires: Date.now() + seconds * 1000 });
    }
    return end(body, ...rest);
  };
  return false;
}

function addVercelHelpers(res) {
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (data) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(data));
    return res;
  };
  res.send = (data) => {
    if (typeof data === 'object' && !Buffer.isBuffer(data)) return res.json(data);
    res.end(data);
    return res;
  };
}

async function handleApi(req, res, url) {
  for (const route of routes) {
    const match = url.pathname.match(route.regex);
    if (!match) continue;
    const query = {};
    for (const key of url.searchParams.keys()) {
      const all = url.searchParams.getAll(key);
      query[key] = all.length > 1 ? all : all[0];
    }
    route.names.forEach((name, i) => (query[name] = decodeURIComponent(match[i + 1])));
    // Only public market data is cached, never signed-in requests.
    const shared = req.method === 'GET' && !req.headers.authorization && /^\/api\/(market|mf)\//.test(url.pathname);
    if (shared && remember(req, res, url.pathname + url.search)) return;
    req.query = query;
    req.body = await readBody(req);
    addVercelHelpers(res);
    const { default: handler } = await import(pathToFileURL(route.file).href);
    return handler(req, res);
  }
  res.writeHead(404, { 'Content-Type': 'application/json' }).end('{"error":"Not found"}');
}

function serveFile(req, res, pathname) {
  const file = path.join(dist, decodeURIComponent(pathname));
  if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end('Not found');
    return;
  }
  const ext = path.extname(file);
  const { size } = fs.statSync(file);
  res.setHeader('Content-Type', types[ext] ?? 'application/octet-stream');

  // Range requests are needed for the demo video on Safari and iOS.
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  if (range) {
    const start = Number(range[1]);
    const end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1);
    if (start > end) return void res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
    res.writeHead(206, { 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes' });
    return void fs.createReadStream(file, { start, end }).pipe(res);
  }

  const gzip = /\.(html|js|css|json|svg|webmanifest|txt)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  if (gzip) res.writeHead(200, { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' });
  else res.writeHead(200, { 'Content-Length': size, 'Accept-Ranges': 'bytes' });
  if (req.method === 'HEAD') return void res.end();
  const stream = fs.createReadStream(file);
  if (gzip) stream.pipe(zlib.createGzip()).pipe(res);
  else stream.pipe(res);
}

http
  .createServer(async (req, res) => {
    try {
      let url = new URL(req.url, 'http://localhost');
      const original = url.pathname;
      for (const [regex, headers] of headerRules) {
        if (regex.test(original)) for (const h of headers) res.setHeader(h.key, h.value);
      }
      // Real files win over rewrites, as on Vercel.
      const onDisk = path.join(dist, original);
      const isFile = original !== '/' && fs.existsSync(onDisk) && fs.statSync(onDisk).isFile();
      const rule = !isFile && rewrites.find(([regex]) => regex.test(original));
      if (rule) {
        const target = new URL(rule[1], 'http://localhost');
        url.searchParams.forEach((v, k) => target.searchParams.append(k, v));
        url = target;
      }
      if (url.pathname.startsWith('/api/')) await handleApi(req, res, url);
      else serveFile(req, res, url.pathname);
    } catch (error) {
      console.error(req.method, req.url.split('?')[0], error);
      if (!res.headersSent) res.writeHead(error.status ?? 500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Server error' }));
    }
  })
  .listen(process.env.PORT || 3000, '0.0.0.0', function () {
    console.log(`Aurafin running on port ${this.address().port}`);
  });
