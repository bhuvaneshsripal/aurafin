import { defineConfig, type Plugin, type Connect, type ViteDevServer, type PreviewServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { searchIndia } from './api/_lib/indiaSearch.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { resolveQuote } from './api/_lib/quote.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { parseSymbols, resolveQuotes } from './api/_lib/batchQuotes.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { fetchGoldDetails, fetchLiveGoldPricePerGram24k } from './api/_lib/gold.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { fetchFundamentals } from './api/_lib/fundamentals.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { fetchSectors } from './api/_lib/sector.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { handleStockQuery } from './api/_lib/stockDetail.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { fetchIndices } from './api/_lib/indices.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { fetchNews, parseHoldings } from './api/_lib/news.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { resolveLogo } from './api/_lib/logo.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { fetchGlobalIndices } from './api/_lib/globalIndices.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { fetchIndianIndices } from './api/_lib/indianIndices.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { fetchVolumeLeaders, fetchVolumeFor } from './api/_lib/volumeLeaders.js'
// @ts-expect-error - plain JS helper shared with the api/market/* Vercel functions, no .d.ts
import { runSwingScan, scanSymbol } from './api/_lib/swingScan.js'

// Local-dev/preview stand-in for the api/market/* serverless functions.
// A plain URL-rewrite proxy (like /api/mf below) can't work for NSE,
// because NSE requires a cookie handshake before its API will answer —
// so this middleware runs the same NSE-first, Yahoo-fallback logic
// in-process, sharing the NSE helper with the real serverless functions.
function marketApiDevMiddleware(): Connect.NextHandleFunction {
  return async (req, res, next) => {
    if (!req.url || !req.url.startsWith('/api/market')) return next()
    const url = new URL(req.url, 'http://localhost')

    const send = (status: number, body: unknown) => {
      res.statusCode = status
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(body))
    }

    if (url.pathname.startsWith('/api/market/chart/')) {
      const raw = decodeURIComponent(url.pathname.split('/').pop() ?? '').toUpperCase()
      const market = (url.searchParams.get('market') ?? 'IN').toUpperCase() === 'US' ? 'US' : 'IN'
      // One request for every holding's price (mirrors api/market/chart/[symbol].js).
      if (raw === '_BATCH') {
        const symbols: string[] = parseSymbols(url.searchParams.get('symbols'))
        if (symbols.length === 0) { send(400, { error: 'Missing symbols' }); return }
        try {
          send(200, { quotes: await resolveQuotes(symbols, market), asOf: Date.now() })
        } catch {
          send(502, { error: 'Could not reach the live price source' })
        }
        return
      }
      try {
        const quote = await resolveQuote(raw, market)
        if (!quote) {
          console.error(`[dev/market] no live price for ${raw}`)
          send(502, { error: `Could not get a live price for ${raw}` })
          return
        }
        send(200, {
          symbol: raw.replace(/\.(NS|BO)$/i, ''),
          price: quote.price,
          close: quote.close,
          previousClose: quote.previousClose,
          currency: quote.currency,
          source: quote.source,
        })
      } catch (err) {
        console.error(`[dev/market] ${raw} failed:`, err instanceof Error ? err.message : err)
        send(502, { error: 'Could not reach the live price source' })
      }
      return
    }

    if (url.pathname === '/api/market/logo') {
      const symbol = (url.searchParams.get('symbol') ?? '').trim()
      const market = (url.searchParams.get('market') ?? 'IN').toUpperCase() === 'US' ? 'US' : 'IN'
      if (!symbol) { res.statusCode = 400; res.end(); return }
      try {
        const logo = await resolveLogo(symbol, market, url.searchParams.get('isin') ?? '', undefined, url.searchParams.get('name') ?? '')
        if (!logo) { res.statusCode = 404; res.end(); return }
        res.statusCode = 200
        res.setHeader('Content-Type', logo.contentType)
        res.setHeader('Cache-Control', 'public, max-age=2592000, immutable')
        res.end(logo.buffer)
      } catch { res.statusCode = 502; res.end() }
      return
    }

    if (url.pathname === '/api/market/valuation' && url.searchParams.get('mode') === 'sector') {
      try {
        const data = await fetchSectors(url.searchParams.get('symbols'), url.searchParams.get('market'))
        if (!data) { send(400, { error: 'Missing symbols' }); return }
        send(200, data)
      } catch {
        send(502, { error: 'Could not reach the sector source' })
      }
      return
    }

    if (url.pathname === '/api/market/valuation' && ['history', 'detail', 'dividends'].includes(url.searchParams.get('mode') ?? '')) {
      const stock = await handleStockQuery(Object.fromEntries(url.searchParams))
      if (stock) send(stock.status, stock.body)
      return
    }

    if (url.pathname === '/api/market/valuation') {
      const symbol = (url.searchParams.get('symbol') ?? '').trim()
      const ex = (url.searchParams.get('exchange') ?? 'NSE').toUpperCase()
      const exchange = ex === 'US' || (url.searchParams.get('market') ?? '').toUpperCase() === 'US' ? 'US' : ex === 'BSE' ? 'BSE' : 'NSE'
      if (!symbol) { send(400, { error: 'Missing symbol' }); return }
      try {
        const data = await fetchFundamentals(symbol, exchange, 10)
        if (!data) { send(404, { error: `No fundamentals found for ${symbol}` }); return }
        send(200, data)
      } catch (err) {
        console.error(`[dev/valuation] ${symbol} failed:`, err instanceof Error ? err.message : err)
        send(502, { error: 'Could not reach the fundamentals source' })
      }
      return
    }

    if (url.pathname === '/api/market/volume' && url.searchParams.get('symbol')) {
      const stock = await fetchVolumeFor(url.searchParams.get('symbol')).catch(() => null)
      if (!stock) { send(404, { error: 'No volume data for that stock' }); return }
      send(200, { stock })
      return
    }

    if (url.pathname === '/api/market/swing' && url.searchParams.get('symbol')) {
      const stock = await scanSymbol(url.searchParams.get('symbol'), url.searchParams.get('name') ?? '').catch(() => null)
      if (!stock) { send(404, { error: 'Could not scan that stock' }); return }
      send(200, { stock })
      return
    }

    if (url.pathname === '/api/market/volume') {
      try {
        const stocks = await fetchVolumeLeaders()
        if (!stocks) { send(502, { error: 'Could not fetch volume data' }); return }
        send(200, { stocks, asOf: Date.now() })
      } catch (err) {
        console.error('[dev/volume] failed:', err instanceof Error ? err.message : err)
        send(502, { error: 'Could not reach the volume data source' })
      }
      return
    }

    if (url.pathname === '/api/market/swing') {
      try {
        const result = await runSwingScan({
          index: url.searchParams.get('index') ?? 'NIFTY 200',
          offset: Number(url.searchParams.get('offset') ?? 0),
          limit: Number(url.searchParams.get('limit') ?? 60),
        })
        if (!result) { send(502, { error: 'Could not build the swing scan' }); return }
        send(200, { ...result, asOf: Date.now() })
      } catch (err) {
        console.error('[dev/swing] failed:', err instanceof Error ? err.message : err)
        send(502, { error: 'Could not build the swing scan' })
      }
      return
    }

    if (url.pathname === '/api/market/indian-indices') {
      try {
        const indices = await fetchIndianIndices()
        if (!indices) { send(502, { error: 'Could not fetch Indian indices' }); return }
        send(200, { indices, asOf: Date.now() })
      } catch (err) {
        console.error('[dev/indian-indices] failed:', err instanceof Error ? err.message : err)
        send(502, { error: 'Could not reach the index data source' })
      }
      return
    }

    if (url.pathname === '/api/market/news') {
      try {
        send(200, await fetchNews(parseHoldings(url.searchParams.getAll('h'))))
      } catch (err) {
        console.error('[dev/news] failed:', err instanceof Error ? err.message : err)
        send(502, { error: 'Could not reach the news sources' })
      }
      return
    }

    if (url.pathname === '/api/market/global-indices') {
      try {
        const indices = await fetchGlobalIndices()
        if (!indices) { send(502, { error: 'Could not fetch global indices' }); return }
        send(200, { indices, asOf: Date.now() })
      } catch (err) {
        console.error('[dev/global-indices] failed:', err instanceof Error ? err.message : err)
        send(502, { error: 'Could not reach the index data source' })
      }
      return
    }

    if (url.pathname === '/api/market/indices') {
      try {
        const indices = await fetchIndices()
        if (!indices) { send(502, { error: 'Could not fetch index levels' }); return }
        send(200, { indices })
      } catch (err) {
        console.error('[dev/indices] failed:', err instanceof Error ? err.message : err)
        send(502, { error: 'Could not reach the index data source' })
      }
      return
    }

    if (url.pathname === '/api/market/fx') {
      const from = (url.searchParams.get('from') ?? 'USD').toUpperCase()
      const to = (url.searchParams.get('to') ?? 'INR').toUpperCase()
      if (from === to) {
        send(200, { rate: 1, from, to, asOf: Date.now() })
        return
      }
      try {
        const upstream = await fetch(
          `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(from)}&symbols=${encodeURIComponent(to)}`
        )
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const json = (await upstream.json()) as any
        const rate = json?.rates?.[to]
        if (typeof rate !== 'number') {
          send(502, { error: 'Exchange rate not available for this currency pair' })
          return
        }
        send(200, { rate, from, to, asOf: Date.now() })
      } catch {
        send(502, { error: 'Could not reach the exchange rate source' })
      }
      return
    }

    if (url.pathname === '/api/market/v1/finance/search') {
      const q = url.searchParams.get('q') ?? ''
      if (!q.trim()) {
        send(200, { quotes: [] })
        return
      }

      try {
        if (url.searchParams.get('market')?.toUpperCase() === 'US') {
          const upstream = await fetch(
            `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`,
            { headers: { 'User-Agent': 'Mozilla/5.0' } }
          )
          send(200, await upstream.json())
          return
        }
        send(200, await searchIndia(q))
      } catch (err) {
        console.error(`[dev/market] Could not reach NSE or Yahoo Finance for "${q}":`, err instanceof Error ? err.message : err)
        send(502, { error: 'Could not reach NSE or Yahoo Finance' })
      }
      return
    }

    if (url.pathname === '/api/market/gold') {
      try {
        if (url.searchParams.get('details')) {
          const details = await fetchGoldDetails()
          if (details) send(200, details)
          else send(502, { error: 'Could not fetch gold details right now' })
          return
        }
        const result = await fetchLiveGoldPricePerGram24k()
        if (!result) {
          console.error('[dev/gold] every gold-price source failed (gold-api.com, Yahoo, frankfurter.dev) — check your network/firewall/proxy can reach external hosts')
          send(502, { error: 'Could not fetch a live gold price right now' })
          return
        }
        send(200, {
          pricePerGram24k: result.pricePerGram24k,
          currency: 'INR',
          basis: 'global-spot-estimate',
          asOf: result.asOf,
        })
      } catch (err) {
        console.error('[dev/gold] fetch failed:', err)
        send(502, { error: 'Could not fetch a live gold price right now' })
      }
      return
    }

    next()
  }
}

function marketApiDevPlugin() {
  return {
    name: 'market-api-dev',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(marketApiDevMiddleware())
    },
    configurePreviewServer(server: PreviewServer) {
      server.middlewares.use(marketApiDevMiddleware())
    },
  }
}

// One id per build. It is baked into the app and also written to /version.json,
// so a running app can compare itself with the deployed one in a few bytes
// (see utils/updateChecks) instead of waiting for the service worker to
// download the whole new version before it can say "update available".
const BUILD_ID = `${(process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 10)}-${Date.now().toString(36)}`

// The release notes this build ships with (public/whats-new.json), reduced to
// item titles and baked into the app as __KNOWN_NOTES__. An older app that is
// waiting to update fetches the newest /whats-new.json and hides every item
// whose title is already in its own list, so the "New version" dialog shows
// only what was added since the version that person is running, not the whole
// history. (Keep this in sync with noteKey() in components/WhatsNewModal.)
function readKnownNotes(): string[] {
  try {
    const json = JSON.parse(readFileSync(new URL('./public/whats-new.json', import.meta.url), 'utf8'))
    const items: { title?: unknown }[] = Array.isArray(json?.items) ? json.items : []
    return items
      .map((i) => (typeof i?.title === 'string' ? i.title.trim().toLowerCase() : ''))
      .filter(Boolean)
  } catch {
    return []
  }
}
const KNOWN_NOTES = readKnownNotes()

function versionFilePlugin(): Plugin {
  return {
    name: 'aurafin-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID }) })
    },
  }
}

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID), __KNOWN_NOTES__: JSON.stringify(KNOWN_NOTES) },
  plugins: [
    react(),
    versionFilePlugin(),
    tailwindcss(),
    marketApiDevPlugin(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: 'auto',
      // Each build's service worker gets its OWN file name (sw-<build>.js). An installed app keeps
      // asking for the file it was installed from; after a newer deploy that file no longer exists,
      // so the browser finds nothing new to install and the app stays exactly as it is. Browsers
      // otherwise switch a waiting service worker in by themselves as soon as the app is closed and
      // reopened. A new version only arrives when the person taps Update (Settings > New version),
      // which clears the old worker and registers the new build's.
      filename: `sw-${BUILD_ID}.js`,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'favicon-32.png', 'favicon-16.png', 'maskable-512.png'],
      manifest: {
        name: 'Aurafin · Net Worth Tracker',
        short_name: 'Aurafin',
        description: 'Your whole financial picture, in one place.',
        theme_color: '#247a4d',
        background_color: '#f7f7f5',
        id: '/',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'portrait',
        categories: ['finance', 'productivity'],
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/favicon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/favicon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // Dedicated maskable icon with safe-zone padding so Android's
          // round/squircle masks don't crop the logo.
          { src: '/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Wealth', url: '/wealth', icons: [{ src: '/favicon-192.png', sizes: '192x192' }] },
          { name: 'Performance', url: '/wealth/performance', icons: [{ src: '/favicon-192.png', sizes: '192x192' }] },
          { name: 'Money', url: '/transactions', icons: [{ src: '/favicon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        // Pre-cache the built app shell so opening the installed app is instant,
        // even offline. Firebase/auth calls always go to the network.
        importScripts: ['/notification-sw.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // xlsx is loaded on demand; /logo.png is a 1.5 MB master image that
        // nothing in the app references, so don't make every first-time
        // visitor download it in the background (it is still served normally).
        // Everything the app can load is saved with the version (including the 3D login scene, PDF
        // export and Excel chunks). The app stays on the version you updated to until you tap
        // Update, and a newer deploy removes the older files from the server, so a chunk that was
        // only fetched on first use would be gone by then.
        globIgnores: ['**/logo.png'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        // A new deploy installs in the background and WAITS (skipWaiting off)
        // until the user taps "Update" in the top banner (UpdateBanner), so
        // an open tab keeps its own matching cached chunks and lazy routes
        // never 404 mid-session. clientsClaim lets the first install control
        // the page immediately.
        skipWaiting: false,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Heavy on-demand chunks left out of the precache above: fetched
            // once when first needed, then served from cache.
            urlPattern: ({ url }) => /\/assets\/(xlsx|GrowthScene|jspdf|html2canvas|index\.es|purify)[-.]/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'lazy-heavy-chunks',
              expiration: { maxEntries: 12, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // The top-bar ticker polls once a second. It must always hit the
            // network (the app keeps its own last-quote copy for offline),
            // otherwise the worker adds latency / can hand back an old quote.
            urlPattern: ({ url }) => url.pathname === '/api/market/indices',
            handler: 'NetworkOnly',
          },
          {
            // Company logos never change: serve from cache first (instant and
            // free on a slow connection) and only hit the network the first
            // time. Kept in their own cache so they can't evict price data.
            urlPattern: ({ url }) => url.pathname === '/api/market/logo' || url.pathname.startsWith('/company-logos/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'company-logos',
              expiration: { maxEntries: 500, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Live prices (stock quotes + gold rate) must NEVER come from the
            // service worker's cache. With NetworkFirst + a 3s timeout, one slow
            // response made the worker hand back a saved quote — up to 7 days
            // old — which looked like a real live price until a hard refresh
            // cleared the cache. The app keeps its own last-known copy.
            urlPattern: ({ url }) => url.pathname.startsWith('/api/market/chart/') || url.pathname === '/api/market/gold',
            handler: 'NetworkOnly',
          },
          {
            // Stock page: the chart and today's high / low / volume are live
            // figures, so (like the quotes above) never serve them from the cache.
            urlPattern: ({ url }) =>
              url.pathname === '/api/market/valuation' && ['history', 'detail', 'dividends'].includes(url.searchParams.get('mode') ?? ''),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/market'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'market-data',
              // Fresh when online; on a weak/no connection fall back to the
              // last saved response (up to 7 days) instead of showing nothing.
              expiration: { maxEntries: 50, maxAgeSeconds: 7 * 24 * 60 * 60 },
              networkTimeoutSeconds: 3,
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/mf'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'mf-data',
              expiration: { maxEntries: 50, maxAgeSeconds: 7 * 24 * 60 * 60 },
              networkTimeoutSeconds: 3,
            },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  // Dev server only (`npm run dev`). Without this, Vite finds dependencies one by one while the
  // page loads, re-bundles them, and reloads the page -- the slow first open you see on localhost.
  // Listing the ones every signed-in screen uses pre-bundles them once, up front.
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react-router-dom',
      'zustand',
      'zustand/middleware',
      'clsx',
      'firebase/app',
      'firebase/auth',
      'firebase/firestore',
      'firebase/analytics',
      'recharts',
      'lucide-react',
      'framer-motion',
    ],
  },
  server: {
    // Transform the app's entry files as soon as the server starts, so the first request
    // doesn't wait for them.
    warmup: {
      clientFiles: ['./src/main.tsx', './src/App.tsx', './src/pages/Dashboard.tsx', './src/pages/Wealth.tsx'],
    },
    // Pinned so the app always runs at the same origin. Firebase Auth
    // persistence (and all other localStorage/IndexedDB data) is scoped
    // per-origin *including the port* — if Vite falls back to a different
    // port because 5173 was still busy from a previous run, the browser
    // treats it as a completely different, empty storage bucket and you
    // get bounced back to the login screen even though nothing is wrong.
    // `strictPort: true` makes that failure loud (an error) instead of a
    // silent port hop, so it's easy to notice/kill the stray process.
    port: 5173,
    strictPort: true,
    proxy: {
      '/api/mf': {
        target: 'https://api.mfapi.in',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/mf/, '/mf'),
      },
    },
  },
  preview: {
    proxy: {
      '/api/mf': {
        target: 'https://api.mfapi.in',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/mf/, '/mf'),
      },
    },
  },
  build: {
    // The app is a PWA with everything precached, and the big libraries (3D scene, PDF, Excel, charts)
    // are already split into their own chunks, so the default 500 kB warning is just noise.
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      output: {
        // Explicit chunk groups. `priority` decides who claims a shared module
        // first: the app-wide libraries (React, router, zustand, clsx) must be
        // claimed by `vendor` BEFORE `charts` runs, otherwise the charts group
        // swallows React as one of recharts' dependencies, and every page —
        // including the login screen — then has to download the whole charts
        // library (~430 KB) before it can render anything.
        codeSplitting: {
          groups: [
            {
              name: 'vendor',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|react-is|use-sync-external-store|zustand|clsx)[\\/]/,
              priority: 40,
            },
            { name: 'firebase', test: /node_modules[\\/](firebase|@firebase)[\\/]/, priority: 30 },
            { name: 'xlsx', test: /node_modules[\\/]xlsx[\\/]/, priority: 20 },
            { name: 'charts', test: /node_modules[\\/](recharts|d3-[^\\/]+)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
})
