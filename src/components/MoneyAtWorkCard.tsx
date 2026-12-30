import { Wallet } from 'lucide-react';
import { useMarketSessionProgress } from '../utils/marketHours';
import { PRIVACY_DOTS, formatCurrency } from '../utils/currency';
import LoadingDots from './LoadingDots';

/** Regular NSE/BSE session: 9:15 – 15:30 = 6 h 15 min. */
const SESSION_SECONDS = 22_500;

export interface MoneyPeriod {
  /** Already formatted without a sign, e.g. "₹2,180". */
  amount: string;
  percent: string;
  positive: boolean;
}

function Col({ label, data, privacyMode, divider, loading }: { label: string; data: MoneyPeriod | null; privacyMode: boolean; divider?: boolean; loading?: boolean }) {
  const tone = !data ? 'text-muted' : data.positive ? 'text-positive' : 'text-negative';
  return (
    <div className={divider ? 'border-l border-line-soft pl-4 min-w-0' : 'min-w-0'}>
      <p className="text-xs text-muted">{label}</p>
      <p className={`font-numeric text-[19px] font-bold mt-0.5 [overflow-wrap:anywhere] ${tone}`}>
        {loading ? <LoadingDots /> : !data ? '—' : privacyMode ? PRIVACY_DOTS : `${data.positive ? '+' : '−'}${data.amount}`}
      </p>
      <p className={`font-numeric text-xs font-medium ${tone}`}>
        {loading || !data || privacyMode ? ' ' : `${data.positive ? '▲' : '▼'} ${data.percent}`}
      </p>
    </div>
  );
}

/**
 * "Money at work" — how much your portfolio moved today / this week / this month,
 * plus the average rupees it moves every second during today's market session.
 * Replaces the Live gold price card on the phone Overview (gold is still in the top ticker).
 * Per-second rate = today's change ÷ seconds of the session elapsed so far (an average, not a tick).
 */
export default function MoneyAtWorkCard({
  today,
  week,
  month,
  todayAmount,
  privacyMode,
  loading,
}: {
  today: MoneyPeriod | null;
  week: MoneyPeriod | null;
  month: MoneyPeriod | null;
  /** Signed rupee change today (for the per-second rate). */
  todayAmount: number | null;
  privacyMode: boolean;
  loading?: boolean;
}) {
  const progress = useMarketSessionProgress();
  const elapsed = progress * SESSION_SECONDS;
  const perSec = todayAmount !== null && elapsed > 0 ? todayAmount / elapsed : null;
  const positive = (perSec ?? 0) >= 0;
  const live = progress > 0 && progress < 1;

  return (
    <div className="bg-surface border border-line rounded-2xl shadow-xs px-4 py-4">
      <div className="flex items-center gap-2">
        <span className="text-primary-ink bg-brand-50 dark:bg-brand-900/20 rounded-lg p-1.5 flex items-center justify-center">
          <Wallet className="w-4 h-4" />
        </span>
        <h3 className="text-sm font-semibold text-ink">Money at work</h3>
        {!loading && live && todayAmount !== null && (
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-primary-ink">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-pulse" />
            Live
          </span>
        )}
      </div>

      <div className="mt-5 grid grid-cols-3 gap-4">
        <Col label="Today" data={today} privacyMode={privacyMode} loading={loading} />
        <Col label="This week" data={week} privacyMode={privacyMode} loading={loading} divider />
        <Col label="This month" data={month} privacyMode={privacyMode} loading={loading} divider />
      </div>

      {loading ? (
        <div className="mt-5 flex items-center justify-between rounded-xl bg-brand-50 dark:bg-brand-900/20 px-4 py-3">
          <span className="text-[13px] text-brand-800 dark:text-brand-200">Every second</span>
          <LoadingDots />
        </div>
      ) : (
        perSec !== null && (
          <div className="mt-5 flex items-center justify-between rounded-xl bg-brand-50 dark:bg-brand-900/20 px-4 py-3">
            <span className="text-[13px] text-brand-800 dark:text-brand-200">Every second</span>
            <span className={`font-numeric text-base font-bold tabular-nums ${positive ? 'text-positive' : 'text-negative'}`}>
              {privacyMode ? PRIVACY_DOTS : `${positive ? '+' : '−'}${formatCurrency(Math.abs(perSec), 'INR', { fractionDigits: Math.abs(perSec) < 1 ? 4 : 2 })}`}
              {!privacyMode && <span className="text-xs font-medium"> / sec</span>}
            </span>
          </div>
        )
      )}
    </div>
  );
}
