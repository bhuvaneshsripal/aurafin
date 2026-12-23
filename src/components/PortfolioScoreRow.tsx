import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import LoadingDots from './LoadingDots';
import { useAnalyticsData } from '../pages/analytics/useAnalyticsData';
import { useSectorProfiles } from '../hooks/useSectorProfiles';
import { useSectorTargetsStore } from '../store/sectorTargetsStore';
import { useUiStore } from '../store/uiStore';
import { PRIVACY_DOTS } from '../utils/currency';
import { computePortfolioPnl } from '../utils/investmentPnl';
import { computePortfolioScore, ratingFor } from '../utils/portfolioScore';
import { customSectorDefs, isSectorAsset } from '../utils/sectors';

const OVERRIDE_KEY = 'aurafin.scoreOverride';
const readOverride = (): number | null => {
  try {
    const v = localStorage.getItem(OVERRIDE_KEY);
    if (v === null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : null;
  } catch {
    return null;
  }
};

/** Sweeps once from empty to the score; while loading, a short arc circles calmly. */
function ScoreRing({ score }: { score: number | null }) {
  const size = 52;
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    // One frame at empty first, so the browser has something to animate from.
    const frame = requestAnimationFrame(() => setDrawn(score ?? 0));
    return () => cancelAnimationFrame(frame);
  }, [score]);
  const loading = score === null;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className={`shrink-0 ${loading ? 'animate-spin [animation-duration:1.4s]' : ''}`}>
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`} fill="none" strokeWidth={stroke}>
        <circle cx={size / 2} cy={size / 2} r={r} className="stroke-brand-600/15 dark:stroke-brand-400/20" />
        <circle
          key={loading ? 'loading' : 'score'} // a fresh arc, so the sweep starts from empty
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeLinecap="round"
          strokeDasharray={loading ? `${c * 0.25} ${c}` : c}
          strokeDashoffset={loading ? 0 : c * (1 - drawn / 100)}
          opacity={loading || drawn > 0 ? 1 : 0}
          className="stroke-brand-600 transition-[stroke-dashoffset] duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none dark:stroke-brand-400"
        />
      </g>
    </svg>
  );
}

/**
 * One-line Portfolio score for the phone Overview (sits under Invested / Profit-loss).
 * Tapping it shows / hides the XIRR card, which is hidden by default on phones.
 */
export default function PortfolioScoreRow({ expanded, onToggle, loading = false }: { expanded: boolean; onToggle: () => void; loading?: boolean }) {
  const { allocItems, currency, livePrices, sipValues, gold } = useAnalyticsData();
  const privacyMode = useUiStore((s) => s.privacyMode);
  const targets = useSectorTargetsStore((s) => s.targets);
  const customSectors = useSectorTargetsStore((s) => s.customSectors);
  const customs = useMemo(() => customSectorDefs(customSectors ?? {}), [customSectors]);
  const eligible = useMemo(() => allocItems.filter((i) => isSectorAsset(i.asset)), [allocItems]);
  const { profiles, loading: profilesLoading } = useSectorProfiles(useMemo(() => eligible.map((i) => i.asset), [eligible]));
  const holdings = useMemo(
    () => computePortfolioPnl(eligible.map((i) => i.asset), currency, livePrices, sipValues, gold).active,
    [eligible, currency, livePrices, sipValues, gold]
  );
  const score = useMemo(
    () => computePortfolioScore({ items: eligible, profiles, targets, customs, holdings }),
    [eligible, profiles, targets, customs, holdings]
  );

  // Tap the row 5 times quickly to type your own score (saved on this device).
  const [override, setOverride] = useState<number | null>(readOverride);
  // The account's saved override can arrive after this mounts (see useAccountStateSync).
  useEffect(() => {
    const onAccount = () => setOverride(readOverride());
    window.addEventListener('aurafin:account-state', onAccount);
    return () => window.removeEventListener('aurafin:account-state', onAccount);
  }, []);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const taps = useRef({ n: 0, last: 0 });
  // Only a real press that STARTED on this row may toggle XIRR. A stray / synthesized click (a ghost tap left over
  // from another gesture, e.g. swiping the wallet) has no matching press here, so it is ignored.
  const pressedAt = useRef(0);

  const handleTap = () => {
    const now = Date.now();
    taps.current.n = now - taps.current.last < 1200 ? taps.current.n + 1 : 1;
    taps.current.last = now;
    if (taps.current.n >= 5) {
      // Taps 1-4 toggled XIRR an even number of times, so it is back where it started.
      taps.current.n = 0;
      setDraft(String(override ?? (score.hasData ? score.total : '')));
      setEditing(true);
      return;
    }
    onToggle();
  };
  const save = () => {
    const n = Math.min(100, Math.max(0, Math.round(Number(draft))));
    if (draft.trim() !== '' && Number.isFinite(n)) {
      setOverride(n);
      try { localStorage.setItem(OVERRIDE_KEY, String(n)); } catch { /* ignore */ }
    }
    setEditing(false);
  };
  const reset = () => {
    setOverride(null);
    try { localStorage.removeItem(OVERRIDE_KEY); } catch { /* ignore */ }
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="w-full flex items-center gap-2 rounded-2xl bg-surface border border-primary px-4 py-2.5">
        <span className="text-sm text-muted">Score</span>
        <input
          autoFocus
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          className="w-16 rounded-lg border border-line-soft bg-transparent px-2 py-1 text-base font-numeric text-ink"
          aria-label="Portfolio score"
        />
        <span className="text-xs text-muted">/ 100</span>
        <button type="button" onClick={save} className="ml-auto text-sm font-semibold text-primary-ink">Save</button>
        <button type="button" onClick={reset} className="text-sm text-muted">Auto</button>
      </div>
    );
  }

  // Wait for the portfolio data (and sector profiles) so the score is never shown from half-loaded numbers.
  const isLoading = loading || profilesLoading;
  // A brand-new account with no holdings yet shows 0 (no rating label) instead of an empty ring.
  const noData = override === null && !score.hasData;
  const shownScore = isLoading ? null : override ?? (score.hasData ? score.total : 0);
  const rating = override !== null ? ratingFor(override) : score.rating;

  return (
    <button
      type="button"
      onPointerDown={() => { pressedAt.current = Date.now(); }}
      onPointerCancel={() => { pressedAt.current = 0; }}
      onClick={(e) => {
        // detail === 0 is keyboard activation (Enter / Space): always allowed.
        if (e.detail !== 0) {
          const fresh = Date.now() - pressedAt.current < 1500;
          pressedAt.current = 0;
          if (!fresh) return;
        }
        handleTap();
      }}
      aria-expanded={expanded}
      aria-label={expanded ? 'Hide XIRR' : 'Show XIRR'}
      className="w-full flex items-center gap-4 rounded-[20px] bg-surface border border-line-soft px-4 py-4 text-left cursor-pointer select-none shadow-sm"
    >
      <ScoreRing score={shownScore} />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-muted">Portfolio score</span>
        {isLoading ? (
          <span className="block leading-6"><LoadingDots /></span>
        ) : shownScore !== null ? (
          <span className="block font-numeric text-[17px] font-semibold text-ink leading-6">
            {privacyMode ? PRIVACY_DOTS : shownScore} / 100{noData ? '' : ` · ${rating.label}`}
          </span>
        ) : (
          <span className="block text-sm text-muted">—</span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-0.5 text-[13px] font-medium text-muted">
        XIRR
        <ChevronRight size={14} className={`transition-transform ${expanded ? 'rotate-90' : ''}`} />
      </span>
    </button>
  );
}
