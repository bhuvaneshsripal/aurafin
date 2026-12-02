import { useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useAnalyticsData } from '../pages/analytics/useAnalyticsData';
import { useSectorProfiles } from '../hooks/useSectorProfiles';
import { useSectorTargetsStore } from '../store/sectorTargetsStore';
import { useUiStore } from '../store/uiStore';
import { PRIVACY_DOTS } from '../utils/currency';
import { computePortfolioPnl } from '../utils/investmentPnl';
import { computePortfolioScore, ratingFor } from '../utils/portfolioScore';
import { customSectorDefs, isSectorAsset } from '../utils/sectors';

const TONE_TEXT = {
  bad: 'text-red-600 dark:text-red-400',
  warn: 'text-amber-600 dark:text-amber-400',
  ok: 'text-amber-500 dark:text-amber-300',
  good: 'text-emerald-600 dark:text-emerald-400',
  great: 'text-emerald-600 dark:text-emerald-400',
} as const;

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

/**
 * One-line Portfolio score for the phone Overview (sits under Invested / Profit-loss).
 * Tapping it shows / hides the XIRR card, which is hidden by default on phones.
 */
export default function PortfolioScoreRow({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const { allocItems, currency, livePrices, sipValues, gold } = useAnalyticsData();
  const privacyMode = useUiStore((s) => s.privacyMode);
  const targets = useSectorTargetsStore((s) => s.targets);
  const customSectors = useSectorTargetsStore((s) => s.customSectors);
  const customs = useMemo(() => customSectorDefs(customSectors ?? {}), [customSectors]);
  const eligible = useMemo(() => allocItems.filter((i) => isSectorAsset(i.asset)), [allocItems]);
  const { profiles } = useSectorProfiles(useMemo(() => eligible.map((i) => i.asset), [eligible]));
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
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const taps = useRef({ n: 0, last: 0 });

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

  const shownScore = override ?? (score.hasData ? score.total : null);
  const rating = override !== null ? ratingFor(override) : score.rating;

  return (
    <button
      type="button"
      onClick={handleTap}
      aria-expanded={expanded}
      aria-label={expanded ? 'Hide XIRR' : 'Show XIRR'}
      className="w-full flex items-center gap-2 rounded-2xl bg-surface border border-line-soft px-4 py-3 text-left cursor-pointer select-none"
    >
      <span className="text-sm text-muted">Portfolio score</span>
      {shownScore !== null ? (
        <>
          <span className={`font-numeric text-base font-semibold ${TONE_TEXT[rating.tone]}`}>
            {privacyMode ? PRIVACY_DOTS : shownScore}
          </span>
          <span className="text-xs text-muted">/ 100</span>
          <span className={`ml-auto text-sm font-semibold ${TONE_TEXT[rating.tone]}`}>{rating.label}</span>
        </>
      ) : (
        <span className="ml-auto text-sm text-muted">—</span>
      )}
      <ChevronDown size={14} className={`shrink-0 text-muted transition-transform ${expanded ? 'rotate-180' : ''}`} />
    </button>
  );
}
