import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Check, ExternalLink, Landmark, Newspaper, RefreshCw, Star, WifiOff } from 'lucide-react';
import { Card, EmptyState, PageHeader } from '../components/ui';
import { cn } from '../components/ui/cn';
import { useAssetsStore } from '../store/assetsStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { fetchAuraNews, holdingsForNews, readCachedNews, timeAgo, type NewsItem, type NewsResponse } from '../utils/auraNews';
import { visibleInterval } from '../utils/visibleInterval';

type Tab = 'all' | 'holdings' | 'market';
const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'holdings', label: 'My holdings' },
  { key: 'market', label: 'Market' },
];

const KIND_LABEL: Record<NewsItem['kind'], { label: string; cls: string; Icon: typeof Landmark }> = {
  filing: { label: 'Official filing', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300', Icon: BadgeCheck },
  official: { label: 'Official', cls: 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300', Icon: Landmark },
  news: { label: 'News', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300', Icon: Newspaper },
};

function NewsCard({ item, now }: { item: NewsItem; now: number }) {
  const kind = KIND_LABEL[item.kind];
  return (
    <a
      href={item.link}
      target="_blank"
      rel="noopener noreferrer"
      className="group block rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-slate-300 dark:hover:border-slate-600 tap-scale"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', kind.cls)}>
          <kind.Icon size={12} aria-hidden /> {kind.label}
        </span>
        {item.tag && <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary-ink">{item.tag}</span>}
        {item.important && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
            <Star size={11} aria-hidden /> Important
          </span>
        )}
      </div>
      <h3 className="text-[15px] font-semibold leading-snug text-ink group-hover:underline">{item.title}</h3>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[12.5px] text-muted">
        <span className="font-medium text-ink/80">{item.source}</span>
        <span aria-hidden>·</span>
        <span title={new Date(item.publishedAt).toLocaleString('en-IN')}>{timeAgo(item.publishedAt, now)}</span>
        {item.symbols.slice(0, 3).map((s) => (
          <span key={s} className="rounded-md border border-line bg-surface-muted px-1.5 py-0.5 text-[11px] font-semibold text-ink">
            {s}
          </span>
        ))}
        {item.symbols.length > 3 && <span className="text-[11px]">+{item.symbols.length - 3}</span>}
        <ExternalLink size={13} className="ml-auto shrink-0 opacity-60 group-hover:opacity-100" aria-hidden />
      </div>
    </a>
  );
}

function NewsSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading headlines">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="animate-pulse rounded-2xl border border-line bg-surface p-4">
          <div className="mb-3 h-4 w-28 rounded-full bg-surface-muted" />
          <div className="mb-2 h-4 w-11/12 rounded bg-surface-muted" />
          <div className="mb-3 h-4 w-2/3 rounded bg-surface-muted" />
          <div className="h-3 w-40 rounded bg-surface-muted" />
        </div>
      ))}
    </div>
  );
}

/** Aura Today — the important market headlines and anything notable about the stocks you hold. */
export default function AuraToday() {
  const assets = useAssetsStore((s) => s.assets);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);

  const holdings = useMemo(
    () => holdingsForNews(activeProfileId ? assets.filter((a) => a.profileId === activeProfileId) : assets),
    [assets, activeProfileId]
  );
  // Prices tick constantly; only a change in WHICH stocks are held should re-fetch headlines.
  const holdingsKey = holdings.map((h) => `${h.market}:${h.symbol}`).join(',');
  const holdingsRef = useRef(holdings);
  holdingsRef.current = holdings;

  const cached = useMemo(() => readCachedNews(), []);
  const [data, setData] = useState<NewsResponse | null>(cached?.data ?? null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>('all');
  const [importantOnly, setImportantOnly] = useState(false);
  const [symbol, setSymbol] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAuraNews(holdingsRef.current);
      setData(res);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setNow(Date.now());
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, holdingsKey]);
  useEffect(() => visibleInterval(() => void load(), 10 * 60_000), [load]);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // A holding filter that no longer exists (sold, profile switched) must not hide everything.
  useEffect(() => {
    if (symbol && !holdings.some((h) => h.symbol === symbol)) setSymbol(null);
  }, [holdings, symbol]);

  const items = useMemo(() => data?.items ?? [], [data]);
  const visible = useMemo(
    () =>
      items.filter((i) => {
        if (tab === 'holdings' && !i.symbols.length) return false;
        if (tab === 'market' && i.symbols.length) return false;
        if (importantOnly && !i.important) return false;
        if (symbol && !i.symbols.includes(symbol)) return false;
        return true;
      }),
    [items, tab, importantOnly, symbol]
  );
  const symbolsWithNews = useMemo(() => {
    const set = new Set<string>();
    for (const i of items) for (const s of i.symbols) set.add(s);
    return holdings.map((h) => h.symbol).filter((s) => set.has(s));
  }, [items, holdings]);

  const updated = data ? new Date(data.asOf).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : null;

  return (
    <div>
      <PageHeader
        title="Aura Today"
        description="Important market news and what's happening with the stocks you hold. Every headline links to the original source."
        meta={updated ? <span className="text-[12.5px] text-muted">Updated {updated}</span> : undefined}
        actionsInline
        actions={
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            aria-label="Refresh headlines"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-slate-300 hover:text-ink disabled:opacity-60 dark:hover:border-slate-600"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" className="inline-flex rounded-xl bg-surface-muted p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                'rounded-lg px-3.5 py-1.5 text-[14px] font-medium transition-colors',
                tab === t.key ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[13.5px] text-muted">
          <input type="checkbox" checked={importantOnly} onChange={(e) => setImportantOnly(e.target.checked)} className="h-4 w-4 accent-brand-600" />
          Important only
        </label>
      </div>

      {symbolsWithNews.length > 0 && tab !== 'market' && (
        <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Filter by holding">
          <button
            type="button"
            onClick={() => setSymbol(null)}
            className={cn('shrink-0 rounded-full border px-3 py-1 text-[12.5px] font-semibold', !symbol ? 'border-ink bg-ink text-surface' : 'border-line text-muted hover:text-ink')}
          >
            All holdings
          </button>
          {symbolsWithNews.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSymbol(symbol === s ? null : s)}
              className={cn('shrink-0 rounded-full border px-3 py-1 text-[12.5px] font-semibold', symbol === s ? 'border-ink bg-ink text-surface' : 'border-line text-muted hover:text-ink')}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {failed && (
        <div role="status" className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13.5px] text-amber-800 dark:border-amber-800/50 dark:bg-amber-900/20 dark:text-amber-200">
          <WifiOff size={16} aria-hidden />
          {data ? 'Could not refresh right now — showing the headlines saved from last time.' : 'Could not load headlines right now. Please try again in a moment.'}
        </div>
      )}

      {loading && !data ? (
        <NewsSkeleton />
      ) : visible.length === 0 ? (
        <Card>
          {tab === 'holdings' && holdings.length === 0 ? (
            <EmptyState
              icon={<Newspaper size={22} />}
              title="No stocks to follow yet"
              description="Add stocks or ETFs in Wealth and any important news or company announcements about them will show up here."
              action={<Link to="/wealth" className="text-[14px] font-semibold text-primary-ink hover:underline">Go to Wealth</Link>}
            />
          ) : (
            <EmptyState
              icon={<Newspaper size={22} />}
              title={items.length === 0 ? 'No headlines right now' : 'Nothing matches these filters'}
              description={items.length === 0 ? 'The news sources returned nothing important. Check back in a little while.' : 'Try another tab, or turn off "Important only".'}
            />
          )}
        </Card>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => (
            <NewsCard key={item.id} item={item} now={now} />
          ))}
        </div>
      )}

      {data && data.sources.length > 0 && (
        <div className="mt-6 rounded-2xl border border-line bg-surface-muted/60 p-4 text-[12.5px] text-muted">
          <p className="mb-2 font-semibold text-ink">Sources checked</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
            {data.sources.map((s) => (
              <li key={s.id} className="inline-flex items-center gap-1.5">
                {s.ok ? <Check size={13} className="text-emerald-600" aria-hidden /> : <span className="inline-block h-1.5 w-1.5 rounded-full bg-slate-400" aria-hidden />}
                <span className={s.ok ? '' : 'opacity-70'}>{s.name}{s.ok ? '' : ' (unavailable right now)'}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3">
            Only headlines are shown, with a link to the original publisher or exchange page. Check the source before you act on any news. This is information, not investment advice.
          </p>
        </div>
      )}
    </div>
  );
}
