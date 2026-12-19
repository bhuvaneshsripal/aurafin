import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bookmark, Newspaper, RefreshCw, WifiOff } from 'lucide-react';
import { Card, EmptyState, PageHeader } from '../components/ui';
import { cn } from '../components/ui/cn';
import NewsCard from '../components/NewsCard';
import { useAssetsStore } from '../store/assetsStore';
import { useSavedNewsStore } from '../store/savedNewsStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { fetchAuraNews, holdingsForNews, newsWeek, readCachedNews, type NewsResponse } from '../utils/auraNews';
import { visibleInterval } from '../utils/visibleInterval';
import { useDragScroll } from '../hooks/useDragScroll';

type Tab = 'all' | 'holdings' | 'market' | 'saved';
const TABS: { key: Tab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'holdings', label: 'My holdings' },
  { key: 'market', label: 'Market' },
  { key: 'saved', label: 'Saved' },
];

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
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => (params.get('tab') === 'saved' ? 'saved' : 'all'));
  // Alt+B while already on this page switches to the Saved tab.
  const urlTab = params.get('tab');
  useEffect(() => {
    if (urlTab === 'saved') setTab('saved');
  }, [urlTab]);
  const [importantOnly, setImportantOnly] = useState(false);
  const [symbol, setSymbol] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const savedItems = useSavedNewsStore((s) => s.items);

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
  useEffect(() => visibleInterval(() => void load(), 2 * 60_000), [load]);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // A holding filter that no longer exists (sold, profile switched) must not hide everything.
  useEffect(() => {
    if (symbol && !holdings.some((h) => h.symbol === symbol)) setSymbol(null);
  }, [holdings, symbol]);

  // One week at a time: this week's stories only, and nothing from Sunday night until Monday 12:00 am.
  const week = newsWeek(now);
  const items = useMemo(
    () => (week.paused ? [] : (data?.items ?? []).filter((i) => i.publishedAt >= week.start)),
    [data, week.paused, week.start]
  );
  const visible = useMemo(
    () =>
      // Saved stories are kept until you remove them — never hidden by the weekly clear.
      (tab === 'saved' ? savedItems : items).filter((i) => {
        if (tab === 'saved') return true;
        if (tab === 'holdings' && !i.symbols.length) return false;
        if (tab === 'market' && i.symbols.length) return false;
        if (importantOnly && !i.important) return false;
        if (symbol && !i.symbols.includes(symbol)) return false;
        return true;
      })
        .sort((a, b) => b.publishedAt - a.publishedAt), // newest first
    [items, savedItems, tab, importantOnly, symbol]
  );
  const symbolsWithNews = useMemo(() => {
    const set = new Set<string>();
    for (const i of items) for (const s of i.symbols) set.add(s);
    return holdings.map((h) => h.symbol).filter((s) => set.has(s));
  }, [items, holdings]);
  const chipsRef = useRef<HTMLDivElement>(null);
  const showChips = symbolsWithNews.length > 0 && tab !== 'market' && tab !== 'saved';
  useDragScroll(chipsRef, showChips);

  const updated = data ? new Date(data.asOf).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : null;

  return (
    <div>
      <PageHeader
        title="Aura Today"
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
              {t.key === 'saved' && savedItems.length > 0 && <span className="ml-1.5 text-[12px] text-muted">{savedItems.length}</span>}
            </button>
          ))}
        </div>
        {tab !== 'saved' && <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[13.5px] text-muted">
          <input type="checkbox" checked={importantOnly} onChange={(e) => setImportantOnly(e.target.checked)} className="h-4 w-4 accent-brand-600" />
          Important only
        </label>}
      </div>

      {showChips && (
        <div ref={chipsRef} className="no-scrollbar -mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Filter by holding">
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

      {failed && tab !== 'saved' && (
        <div role="status" className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13.5px] text-amber-800 dark:border-amber-800/50 dark:bg-amber-900/20 dark:text-amber-200">
          <WifiOff size={16} aria-hidden />
          {data ? 'Could not refresh right now — showing the headlines saved from last time.' : 'Could not load headlines right now. Please try again in a moment.'}
        </div>
      )}

      {tab !== 'saved' && loading && !data ? (
        <NewsSkeleton />
      ) : visible.length === 0 ? (
        <Card>
          {tab === 'saved' ? (
            <EmptyState
              icon={<Bookmark size={22} />}
              title="No saved news yet"
              description="Tap the bookmark at the top right of any headline to keep it here. Saved news stays even after the weekly clear on Sunday evening, until you remove it."
            />
          ) : tab === 'holdings' && holdings.length === 0 ? (
            <EmptyState
              icon={<Newspaper size={22} />}
              title="No stocks to follow yet"
              description="Add stocks or ETFs in Wealth and any important news or company announcements about them will show up here."
              action={<Link to="/wealth" className="text-[14px] font-semibold text-primary-ink hover:underline">Go to Wealth</Link>}
            />
          ) : (
            <EmptyState
              icon={<Newspaper size={22} />}
              title={week.paused ? 'New week starts soon' : items.length === 0 ? 'No headlines right now' : 'Nothing matches these filters'}
              description={week.paused ? 'This week\u2019s news has been cleared. Fresh headlines start showing from early Monday morning.' : items.length === 0 ? 'The news sources returned nothing important. Check back in a little while.' : 'Try another tab, or turn off "Important only".'}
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
        <p className="mt-6 px-1 text-[12.5px] text-muted">
          Only headlines are shown, with a link to the original publisher or exchange page. Check the source before you act on any news. This is information, not investment advice.
        </p>
      )}
    </div>
  );
}
