import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import LoadingDots from './LoadingDots';
import { useBackState } from '../hooks/useBackState';
import { TrendArrow } from './ui/DeltaChip';
import { useUiStore } from '../store/uiStore';

/**
 * Phone Overview hero: one plain card. Net worth up top (with the 1D / 1W / 1M / 1Y switcher and the change
 * for that span), then Invested and Profit / loss side by side, with XIRR underneath.
 */

export interface WalletDayChange {
  /** Already formatted, e.g. "₹3,210" (or dots in privacy mode). */
  amount: string;
  /** Already formatted magnitude, e.g. "0.13%". */
  percent: string;
  positive: boolean;
}

/** Change over a longer span (from saved snapshots), for the 1W / 1M / 1Y switcher. */
export interface WalletPeriod extends WalletDayChange {
  key: '1W' | '1M' | '1Y';
  /** Caption instead of "this week / month / year", e.g. "since 8 Dec" when history is shorter than the span. */
  label?: string;
  trend?: number[];
}

export interface NetWorthCardProps {
  loading?: boolean;
  netWorth: string;
  dayChange?: WalletDayChange | null;
  trend?: number[];
  periods?: WalletPeriod[];
  invested: string;
  investedCompact: string;
  pnl: string;
  pnlCompact: string;
  /** Profit / loss as a % of invested ("13.2%"), or undefined when not meaningful. */
  pnlPercent?: string;
  pnlPositive: boolean;
  /** Neutral (no colour) P&L, e.g. nothing invested yet. */
  pnlNeutral?: boolean;
  xirr: string;
  /** "Include sold investments" switch (the small arrow beside the label). */
  includeSold?: boolean;
  onToggleSold?: () => void;
  /** Shown instead of the number when there is nothing yet. */
  emptyHint?: ReactNode;
  /** Laptop layout: one wide card, Net worth on the left and Invested / Profit & loss / XIRR across the right. */
  wide?: boolean;
  /** Wide only: the XIRR label (with its info tip and refresh button), and the "Since <date>" chip. */
  xirrLabel?: ReactNode;
  xirrSince?: string;
  /** Wide only: colour for the XIRR value (null = neutral). */
  xirrPositive?: boolean | null;
}

type Period = '1D' | '1W' | '1M' | '1Y';

export default function NetWorthCard(props: NetWorthCardProps) {
  const { loading, netWorth, dayChange, periods, invested, pnl, pnlPercent, pnlPositive, pnlNeutral, xirr, includeSold, onToggleSold, emptyHint, wide, xirrLabel, xirrSince, xirrPositive } = props;
  // Eye closed: nothing says whether you are up or down, so no red / green and no arrows.
  const privacyMode = useUiStore((st) => st.privacyMode);
  const [period, setPeriod] = useBackState<Period>('wallet.period', '1D');
  const periodData = period === '1D' ? null : periods?.find((x) => x.key === period) ?? null;
  const shown: WalletDayChange | null | undefined = periodData ?? (period === '1D' ? dayChange : null);
  const shownLabel = periodData
    ? periodData.label ?? ({ '1W': 'past week', '1M': 'past month', '1Y': 'past year' } as const)[periodData.key]
    : 'today';
  const hasPeriod = (k: Period) => (k === '1D' ? !!dayChange : !!periods?.find((x) => x.key === k));

  const pnlTone = loading || pnlNeutral || privacyMode ? 'text-ink' : pnlPositive ? 'text-positive' : 'text-negative';
  // Arrow open ("include sold"): only the realized profit / loss is shown, as the main figure.
  const label = includeSold ? 'Realized profit / loss' : 'Net worth';
  const bigValue = includeSold ? pnl : netWorth;
  const bigTone = includeSold ? pnlTone : 'text-ink';

  const periodSwitcher = !loading && !includeSold && (
    <div role="group" aria-label="Change period" className="flex items-center gap-0.5 rounded-full bg-surface-hover p-0.5">
      {(['1D', '1W', '1M', '1Y'] as const).map((k) => {
        const enabled = hasPeriod(k);
        const selected = period === k;
        return (
          <button
            key={k}
            type="button"
            disabled={!enabled}
            aria-pressed={selected}
            onClick={() => setPeriod(k)}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none transition-colors ${
              selected ? 'bg-surface text-ink shadow-sm' : 'text-muted'
            } ${enabled ? '' : 'cursor-not-allowed opacity-40'}`}
          >
            {k}
          </button>
        );
      })}
    </div>
  );
  const toggleBtn = onToggleSold && (
    <button
      type="button"
      onClick={onToggleSold}
      aria-pressed={!!includeSold}
      aria-label={includeSold ? 'Show current values' : 'Include sold investments'}
      className="-my-1 ml-0.5 rounded-md p-1 text-muted hover:bg-surface-hover"
    >
      <ChevronDown size={15} className={`transition-transform ${includeSold ? 'rotate-180' : ''}`} />
    </button>
  );
  const changeChip = !loading && !includeSold && shown && (
    <div className="flex items-center gap-2 text-[13px] text-muted">
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-semibold whitespace-nowrap bg-surface-hover ${
          privacyMode ? 'text-muted' : shown.positive ? 'text-positive' : 'text-negative'
        }`}
      >
        {!privacyMode && <TrendArrow up={shown.positive} />}
        {shown.amount} · {shown.percent}
      </span>
      <span className="whitespace-nowrap">{shownLabel}</span>
    </div>
  );

  if (wide) {
    const xirrTone = xirrPositive == null || privacyMode ? 'text-ink' : xirrPositive ? 'text-positive' : 'text-negative';
    return (
      <div className="rounded-[20px] bg-surface border border-line-soft shadow-sm px-7 py-6 flex items-stretch gap-8">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-0.5 text-[13px] font-medium text-muted">
              {label}
              {toggleBtn}
            </span>
            {periodSwitcher}
          </div>
          <div className={`mt-2 font-numeric text-[44px] leading-[50px] font-semibold tracking-[-0.02em] ${bigTone}`}>
            {loading ? <LoadingDots /> : includeSold ? bigValue : emptyHint ?? bigValue}
          </div>
          <div className="mt-2 min-h-[30px]">{changeChip}</div>
        </div>
        <dl className={`grid shrink-0 ${includeSold ? 'grid-cols-1' : 'grid-cols-3'} divide-x divide-line-soft self-center`}>
          {!includeSold && (
            <div className="px-8 first:pl-0">
              <dt className="text-[13px] text-muted">Total invested</dt>
              <dd className="mt-1 font-numeric text-[24px] font-semibold text-ink whitespace-nowrap">{loading ? <LoadingDots /> : invested}</dd>
            </div>
          )}
          {!includeSold && (
            <div className="px-8">
              <dt className="text-[13px] text-muted">Profit / loss</dt>
              <dd className={`mt-1 font-numeric text-[24px] font-semibold whitespace-nowrap ${pnlTone}`}>
                {loading ? <LoadingDots /> : pnl}
                {!loading && pnlPercent && <span className="ml-2 text-[14px] font-medium">{pnlPercent}</span>}
              </dd>
            </div>
          )}
          <div className={includeSold ? 'px-8 pr-0' : 'px-8 pr-0'}>
            <dt className="text-[13px] text-muted">{xirrLabel ?? 'XIRR'}</dt>
            <dd className={`mt-1 font-numeric text-[24px] font-semibold whitespace-nowrap ${xirrTone}`}>
              {loading ? <LoadingDots /> : xirr}
              {!loading && xirrSince && <span className="ml-2 text-[12px] font-medium text-muted">Since {xirrSince}</span>}
            </dd>
          </div>
        </dl>
      </div>
    );
  }

  return (
    <div className="rounded-[20px] bg-surface border border-line-soft shadow-sm p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-0.5 text-[13px] font-medium text-muted">
          {label}
          {onToggleSold && (
            <button
              type="button"
              onClick={onToggleSold}
              aria-pressed={!!includeSold}
              aria-label={includeSold ? 'Show current values' : 'Include sold investments'}
              className="-my-1 ml-0.5 rounded-md p-1 text-muted hover:bg-surface-hover"
            >
              <ChevronDown size={15} className={`transition-transform ${includeSold ? 'rotate-180' : ''}`} />
            </button>
          )}
        </span>
        {!loading && !includeSold && (
          <div role="group" aria-label="Change period" className="flex items-center gap-0.5 rounded-full bg-surface-hover p-0.5">
            {(['1D', '1W', '1M', '1Y'] as const).map((k) => {
              const enabled = hasPeriod(k);
              const selected = period === k;
              return (
                <button
                  key={k}
                  type="button"
                  disabled={!enabled}
                  aria-pressed={selected}
                  onClick={() => setPeriod(k)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none transition-colors ${
                    selected ? 'bg-surface text-ink shadow-sm' : 'text-muted'
                  } ${enabled ? '' : 'cursor-not-allowed opacity-40'}`}
                >
                  {k}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className={`mt-2 font-numeric text-[38px] leading-[44px] font-semibold tracking-[-0.02em] animate-value-in ${bigTone}`}>
        {loading ? <LoadingDots /> : includeSold ? bigValue : emptyHint ?? bigValue}
      </div>

      {!loading && !includeSold && shown && (
        <div className="mt-3 flex items-center gap-2 text-[13px] text-muted">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-semibold whitespace-nowrap bg-surface-hover ${
              privacyMode ? 'text-muted' : shown.positive ? 'text-positive' : 'text-negative'
            }`}
          >
            {!privacyMode && <TrendArrow up={shown.positive} />}
            {shown.amount} · {shown.percent}
          </span>
          <span className="whitespace-nowrap">{shownLabel}</span>
        </div>
      )}

      {!includeSold && (
        <div className="mt-5 grid grid-cols-[minmax(min-content,1fr)_minmax(min-content,1fr)] gap-3 border-t border-line-soft pt-5">
          <div className="min-w-0">
            <p className="text-[12px] text-muted">Total invested</p>
            <p className="mt-0.5 font-numeric text-[clamp(15px,4.8vw,17px)] font-semibold whitespace-nowrap text-ink">
              {loading ? <LoadingDots /> : invested}
            </p>
          </div>
          <div className="min-w-0 border-l border-line-soft pl-4">
            <p className="text-[12px] text-muted">Profit / loss</p>
            {/* Wraps the % onto a second line on narrow phones instead of cutting it off. */}
            <p className={`mt-0.5 flex flex-wrap items-baseline gap-x-1.5 font-numeric text-[clamp(15px,4.8vw,17px)] font-semibold ${pnlTone}`}>
              {loading ? <LoadingDots /> : <span className="whitespace-nowrap">{pnl}</span>}
              {!loading && pnlPercent && <span className="whitespace-nowrap text-[12.5px] font-medium">{pnlPercent}</span>}
            </p>
          </div>
        </div>
      )}
      {!includeSold && (
        <p className="mt-5 border-t border-line-soft pt-4 text-[12.5px] text-muted">
          XIRR <b className="font-semibold text-ink">{loading ? <LoadingDots /> : xirr}</b>
        </p>
      )}
    </div>
  );
}
