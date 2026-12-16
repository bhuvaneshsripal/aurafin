import { useMemo, useState } from 'react';
import { Check, ChevronRight, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAssetsStore } from '../store/assetsStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import {
  compareIpoList, ipoDateRange, ipoListStatus, ipoPriceBand, IPO_CATALOG, searchIpoCatalog,
  type IpoCatalogEntry, type IpoListStatus,
} from '../utils/ipoCatalog';
import type { Asset, IpoCategory, IpoStage } from '../types';
import IpoInvestorTypeModal from './IpoInvestorTypeModal';

type Tab = 'ongoing' | 'applied' | 'upcoming';
type BoardFilter = 'all' | 'mainboard' | 'sme';

const TABS: { key: Tab; label: string }[] = [
  { key: 'ongoing', label: 'Ongoing' },
  { key: 'applied', label: 'Applied' },
  { key: 'upcoming', label: 'Upcoming' },
];

const STAGE_LABEL: Record<IpoStage, string> = {
  applied: 'Applied',
  allotted: 'Allotted',
  listed: 'Listed',
  not_allotted: 'Not allotted',
  pre_ipo: 'Pre-IPO',
};

const STAGE_TONE: Record<IpoStage, string> = {
  applied: 'text-brand-700 bg-brand-50 dark:bg-brand-900/30 dark:text-brand-300',
  allotted: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-900/30 dark:text-emerald-300',
  listed: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-900/30 dark:text-emerald-300',
  not_allotted: 'text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-300',
  pre_ipo: 'text-purple-700 bg-purple-50 dark:bg-purple-900/30 dark:text-purple-300',
};

interface Props {
  /** Apply / Pre-apply was tapped and an investor type chosen: open that IPO's details screen. */
  onPick: (e: IpoCatalogEntry, investor: IpoCategory) => void;
  /** "Not in the list" link: open the tracker form empty. */
  onManual: () => void;
  /** Tab to open on (e.g. Applied right after a bid was submitted). */
  initialTab?: Tab;
}

/**
 * Add Asset > Equity > IPO: a broker-style IPO list (Ongoing / Applied / Upcoming) shown before the details form.
 * Ongoing and Upcoming come from the built-in IPO list; Applied is the IPOs this person already tracks.
 */
export default function IpoListPicker({ onPick, onManual, initialTab }: Props) {
  const navigate = useNavigate();
  const allAssets = useAssetsStore((s) => s.assets);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);

  const [tab, setTab] = useState<Tab>(initialTab ?? 'ongoing');
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [board, setBoard] = useState<BoardFilter>('all');
  // The IPO whose investor-type popup is open.
  const [choosing, setChoosing] = useState<IpoCatalogEntry | null>(null);

  const trimmed = query.trim();

  // IPOs this person already tracks (current profile), newest first. Pre-IPO holdings are not applications.
  const applied = useMemo(
    () =>
      allAssets
        .filter((a) => a.assetClass === 'ipo_pre_ipo' && a.ipo && a.ipo.stage !== 'pre_ipo')
        .filter((a) => !activeProfileId || a.profileId === activeProfileId)
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)),
    [allAssets, activeProfileId],
  );
  const trackedBySymbol = useMemo(() => {
    const m = new Map<string, Asset>();
    applied.forEach((a) => a.symbol && m.set(a.symbol.toUpperCase(), a));
    return m;
  }, [applied]);

  const matchesText = (name: string, symbol: string, aliases: string[] = []) => {
    if (!trimmed) return true;
    const q = trimmed.toUpperCase();
    return [name, symbol, ...aliases].some((k) => k.toUpperCase().includes(q));
  };

  const rows = useMemo(() => {
    const t = new Date();
    const pool = trimmed ? searchIpoCatalog(trimmed) : IPO_CATALOG;
    return pool
      .filter((e) => (board === 'all' ? true : e.board === board))
      .map((e) => ({ e, status: ipoListStatus(e, t) }))
      .filter((r): r is { e: IpoCatalogEntry; status: IpoListStatus } => !!r.status)
      .sort((a, b) => compareIpoList(a.e, b.e, t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmed, board]);

  const ongoing = rows.filter((r) => r.status !== 'upcoming');
  const upcoming = rows.filter((r) => r.status === 'upcoming');
  const appliedShown = applied.filter((a) => matchesText(a.name, a.symbol ?? ''));

  const listForTab = tab === 'ongoing' ? ongoing : upcoming;

  const openHolding = (a: Asset) => navigate(`/wealth?tab=assets&holding=${encodeURIComponent(a.id)}`);

  const iconBtn = (active: boolean) =>
    `h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg transition-colors ${
      active ? 'bg-brand-50 text-brand-600 dark:bg-brand-900/30' : 'text-brand-600 hover:bg-slate-100 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="-mx-4 sm:-mx-5 -my-4 sm:-my-5">
      {/* Top bar: search + filter on the left, tabs on the right */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-line">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Search IPOs"
            aria-pressed={searchOpen}
            onClick={() => {
              setSearchOpen((v) => {
                if (v) setQuery('');
                return !v;
              });
            }}
            className={iconBtn(searchOpen)}
          >
            <Search size={18} />
          </button>
          <button
            type="button"
            aria-label="Filter IPOs"
            aria-pressed={filterOpen || board !== 'all'}
            onClick={() => setFilterOpen((v) => !v)}
            className={iconBtn(filterOpen || board !== 'all')}
          >
            <SlidersHorizontal size={18} />
          </button>
        </div>
        <div role="tablist" aria-label="IPO status" className="flex items-center gap-0.5">
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={`h-9 px-3 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-slate-100 dark:bg-slate-800 text-brand-600'
                    : 'text-slate-600 hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {searchOpen && (
        <div className="px-3 py-2 border-b border-line">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search IPO name or ticker"
              aria-label="Search IPO name or ticker"
              autoComplete="off"
              className="w-full h-10 rounded-lg border border-line bg-surface pl-9 pr-9 text-sm text-ink placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute inset-y-0 right-2 flex items-center text-slate-400 hover:text-slate-600"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      {filterOpen && (
        <div className="flex items-center gap-2 px-3 py-2 border-b border-line">
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'mainboard', label: 'Mainboard' },
              { key: 'sme', label: 'SME' },
            ] as { key: BoardFilter; label: string }[]
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={board === f.key}
              onClick={() => setBoard(f.key)}
              className={`h-8 px-3 rounded-full border text-xs font-medium transition-colors ${
                board === f.key
                  ? 'border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300'
                  : 'border-line text-slate-600 hover:border-slate-300'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {/* List */}
      {tab === 'applied' ? (
        appliedShown.length === 0 ? (
          <EmptyState
            text={trimmed ? `No applied IPOs match "${trimmed}".` : "You haven't tracked any IPO applications yet."}
            hint={trimmed ? undefined : 'Pick an IPO from Ongoing and it will show up here.'}
          />
        ) : (
          <ul className="divide-y divide-line">
            {appliedShown.map((a) => {
              const stage = a.ipo?.stage ?? 'applied';
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => openHolding(a)}
                    className="w-full text-left px-4 sm:px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm text-slate-500 truncate">{a.name}</div>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-lg text-ink tracking-tight truncate">{a.symbol || a.name}</span>
                        {a.ipo?.board === 'sme' && <span className="text-sm text-brand-600 font-medium">SME</span>}
                      </div>
                      <div className="mt-1 text-sm text-ink-2">
                        {a.ipo?.lotsApplied ? `${a.ipo.lotsApplied} lot${a.ipo.lotsApplied > 1 ? 's' : ''} applied` : 'Application tracked'}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className={`h-8 px-3 inline-flex items-center rounded-md text-xs font-semibold ${STAGE_TONE[stage]}`}>
                        {STAGE_LABEL[stage]}
                      </span>
                      {a.ipo?.allotmentDate && stage === 'applied' && (
                        <span className="text-xs text-slate-500">Allotment {shortDate(a.ipo.allotmentDate)}</span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )
      ) : listForTab.length === 0 ? (
        <EmptyState
          text={
            trimmed || board !== 'all'
              ? 'No IPOs match your search or filter.'
              : tab === 'ongoing'
                ? 'No IPOs are open right now.'
                : 'No upcoming IPOs announced yet.'
          }
          hint={tab === 'ongoing' && !trimmed && board === 'all' ? 'Check the Upcoming tab, or add an IPO manually below.' : undefined}
        />
      ) : (
        <ul className="divide-y divide-line">
          {listForTab.map(({ e, status }) => {
            const tracked = trackedBySymbol.get(e.symbol.toUpperCase());
            const closed = status === 'closed';
            return (
              <li key={e.symbol} className="px-4 sm:px-5 py-4 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => (tracked ? openHolding(tracked) : setChoosing(e))}
                  className="min-w-0 flex-1 text-left"
                  aria-label={`${tracked ? 'Open' : 'Track'} ${e.name}`}
                >
                  <div className="text-sm text-slate-500 truncate">{e.name}</div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-lg text-ink tracking-tight truncate">{e.symbol}</span>
                    {e.board === 'sme' && <span className="text-sm text-brand-600 font-medium">SME</span>}
                  </div>
                  <div className="mt-2 text-sm text-ink-2">{ipoPriceBand(e)}</div>
                </button>
                <div className="flex flex-col items-end justify-between self-stretch gap-3 shrink-0">
                  {tracked ? (
                    <span className="h-9 px-3 inline-flex items-center gap-1 rounded-md border border-brand-600 text-brand-700 dark:text-brand-300 text-sm font-medium">
                      <Check size={14} /> Applied
                    </span>
                  ) : closed ? (
                    <button
                      type="button"
                      onClick={() => setChoosing(e)}
                      className="h-9 px-3 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-sm font-medium tracking-wide"
                    >
                      CLOSED
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setChoosing(e)}
                      className="h-9 px-4 rounded-md bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium transition-colors"
                    >
                      {status === 'open' ? 'Apply' : status === 'pre_apply' ? 'Pre-apply' : 'Track'}
                    </button>
                  )}
                  <span className="text-sm text-ink-2 whitespace-nowrap">{ipoDateRange(e)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="border-t border-line px-4 sm:px-5 py-3">
        <button
          type="button"
          onClick={onManual}
          className="w-full flex items-center justify-between gap-2 text-sm font-medium text-brand-600 hover:text-brand-700"
        >
          <span className="inline-flex items-center gap-1.5">
            <Plus size={15} /> Add it manually
          </span>
          <ChevronRight size={16} />
        </button>
      </div>
      <IpoInvestorTypeModal
        open={!!choosing}
        onClose={() => setChoosing(null)}
        onSelect={(c) => {
          if (choosing) onPick(choosing, c);
          setChoosing(null);
        }}
      />
    </div>
  );
}

function shortDate(iso: string) {
  return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function EmptyState({ text, hint }: { text: string; hint?: string }) {
  return (
    <div className="px-4 sm:px-5 py-10 text-center">
      <p className="text-sm font-medium text-ink">{text}</p>
      {hint && <p className="mt-1 text-sm text-slate-500">{hint}</p>}
    </div>
  );
}
