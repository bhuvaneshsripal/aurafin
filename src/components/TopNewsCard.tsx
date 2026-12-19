import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Newspaper } from 'lucide-react';
import { Card, CardHeader, EmptyState, Skeleton } from './ui';
import NewsCard from './NewsCard';
import { useAssetsStore } from '../store/assetsStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { fetchAuraNews, holdingsForNews, newsWeek, readCachedNews, type NewsResponse } from '../utils/auraNews';
import { visibleInterval } from '../utils/visibleInterval';

const TOP_COUNT = 5;

/** Overview: the 4-5 most important headlines of the current news week (same weekly window as Aura Today). */
export default function TopNewsCard() {
  const assets = useAssetsStore((s) => s.assets);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const holdings = useMemo(
    () => holdingsForNews(activeProfileId ? assets.filter((a) => a.profileId === activeProfileId) : assets),
    [assets, activeProfileId]
  );
  const holdingsKey = holdings.map((h) => `${h.market}:${h.symbol}`).join(',');
  const holdingsRef = useRef(holdings);
  holdingsRef.current = holdings;

  const [data, setData] = useState<NewsResponse | null>(() => readCachedNews()?.data ?? null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetchAuraNews(holdingsRef.current);
        if (alive) setData(res);
      } catch {
        /* keep whatever is cached */
      } finally {
        if (alive) {
          setNow(Date.now());
          setLoading(false);
        }
      }
    };
    void load();
    const stop = visibleInterval(() => void load(), 2 * 60_000);
    return () => {
      alive = false;
      stop();
    };
  }, [holdingsKey]);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const week = newsWeek(now);
  const top = useMemo(() => {
    if (week.paused) return [];
    return (data?.items ?? [])
      .filter((i) => i.publishedAt >= week.start)
      .sort((a, b) => Number(b.important) - Number(a.important) || b.score - a.score || b.publishedAt - a.publishedAt)
      .slice(0, TOP_COUNT);
  }, [data, week.paused, week.start]);

  return (
    <Card padding="lg" className="h-full">
      <CardHeader
        title="Top news"
        description="Most important this week"
        actions={
          <Link to="/aura-today" className="text-[13px] font-medium text-primary-ink hover:underline">
            View all
          </Link>
        }
      />
      {loading && !data ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : top.length === 0 ? (
        <EmptyState
          compact
          icon={<Newspaper size={18} />}
          title={week.paused ? 'New week starts soon' : 'No headlines right now'}
          description={week.paused ? 'Fresh headlines show from early Monday morning.' : 'Important market news will appear here.'}
        />
      ) : (
        <div className="space-y-3">
          {top.map((item) => (
            <NewsCard key={item.id} item={item} now={now} />
          ))}
        </div>
      )}
    </Card>
  );
}
