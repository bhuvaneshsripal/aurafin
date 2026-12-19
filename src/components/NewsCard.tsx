import { BadgeCheck, Bookmark, ExternalLink, Landmark, Newspaper, Star } from 'lucide-react';
import { cn } from './ui/cn';
import { timeAgo, type NewsItem } from '../utils/auraNews';
import { useSavedNewsStore } from '../store/savedNewsStore';

const KIND_LABEL: Record<NewsItem['kind'], { label: string; cls: string; Icon: typeof Landmark }> = {
  filing: { label: 'Official filing', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300', Icon: BadgeCheck },
  official: { label: 'Official', cls: 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300', Icon: Landmark },
  news: { label: 'News', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300', Icon: Newspaper },
};

export default function NewsCard({ item, now }: { item: NewsItem; now: number }) {
  const kind = KIND_LABEL[item.kind];
  const saved = useSavedNewsStore((s) => s.items.some((i) => i.id === item.id));
  const toggle = useSavedNewsStore((s) => s.toggle);
  return (
    <div className="relative">
    <a
      href={item.link}
      target="_blank"
      rel="noopener noreferrer"
      className="cv-auto group block rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-slate-300 dark:hover:border-slate-600 tap-scale"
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
      <h3 className="pr-8 text-[15px] font-semibold leading-snug text-ink group-hover:underline">{item.title}</h3>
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
      <button
        type="button"
        onClick={() => toggle(item)}
        aria-pressed={saved}
        aria-label={saved ? 'Remove from saved news' : 'Save to watchlist'}
        title={saved ? 'Saved — stays after Sunday. Tap to remove' : 'Save to watchlist (kept after Sunday)'}
        className={cn(
          'absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors',
          saved ? 'bg-primary-soft text-primary-ink' : 'text-muted hover:bg-surface-muted hover:text-ink'
        )}
      >
        <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} aria-hidden />
      </button>
    </div>
  );
}
