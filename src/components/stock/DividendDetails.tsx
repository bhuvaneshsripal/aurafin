import { ChevronDown, Info } from 'lucide-react';
import { cn } from '../ui';
import { dividendCalendar, type DividendData, type DividendSummary } from '../../utils/dividends';
import { currencySymbol, fmtNum, type Market } from '../../utils/stockDetail';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const YEARS = 5;

/** Body of the dividend dialog: which months the company has paid in and how much, with the full history tucked away. */
export default function DividendDetails({ data, summary, market }: { data: DividendData; summary: DividendSummary; market: Market }) {
  const cur = currencySymbol(market);
  const money = (n: number) => `${cur}${fmtNum(n, market)}`;
  const { months, years } = dividendCalendar(data, market, YEARS);
  const paid = months.filter((m) => m.times > 0);
  const dayMonth = (ms: number) =>
    new Date(ms).toLocaleDateString(market === 'US' ? 'en-US' : 'en-IN', {
      day: 'numeric',
      month: 'short',
      timeZone: market === 'US' ? 'America/New_York' : 'Asia/Kolkata',
    });

  if (!summary.everPaid) {
    return <p className="text-sm text-ink">This company hasn’t paid a dividend in the last 10 years of data.</p>;
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-3xl font-semibold text-ink font-numeric">
          {money(summary.ttmPerShare)}
          {summary.yieldPct !== null && (
            <span className="ml-2 rounded-md bg-positive-soft px-2 py-0.5 align-middle text-sm font-semibold text-positive">
              {summary.yieldPct.toFixed(2)}% yield
            </span>
          )}
        </p>
        <p className="mt-0.5 text-sm text-muted">per share, last 12 months</p>
      </div>

      {paid.length === 0 ? (
        <p className="text-sm text-ink">
          No dividend in the last {YEARS} years.
          {summary.last && ` The last one was ${money(summary.last.amount)} per share in ${new Date(summary.last.date).getFullYear()}.`}
        </p>
      ) : (
        <>
          <section>
            <h3 className="mb-2 text-sm font-semibold text-ink">Dividend months</h3>
            {/* The year at a glance */}
            <ul className="grid grid-cols-6 gap-1.5" aria-hidden>
              {months.map((m) => (
                <li
                  key={m.month}
                  className={cn(
                    'rounded-lg py-1.5 text-center text-xs font-semibold',
                    m.times > 0 ? 'bg-positive-soft text-positive' : 'bg-surface-muted text-faint'
                  )}
                >
                  {MONTHS[m.month]}
                </li>
              ))}
            </ul>
            {/* How much, for each of those months */}
            <ul className="mt-2 divide-y divide-line-soft">
              {paid.map((m) => (
                <li key={m.month} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="text-sm font-semibold text-ink">{FULL_MONTHS[m.month]}</p>
                    <p className="text-xs text-muted">
                      Paid in {m.times} of last {YEARS} years
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-semibold text-ink font-numeric">{money(m.lastAmount)}</p>
                    <p className="text-xs text-muted">in {m.lastYear}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <details className="group rounded-xl border border-line">
            <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-sm font-semibold text-ink-2 [&::-webkit-details-marker]:hidden">
              All payments
              <ChevronDown size={16} className="transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="divide-y divide-line-soft border-t border-line px-3">
              {years.flatMap((y) =>
                [...y.payments].reverse().map((p) => (
                  <li key={p.date} className="flex items-center justify-between py-2 text-sm">
                    <span className="text-muted">
                      {dayMonth(p.date)} {y.year}
                    </span>
                    <span className="font-semibold text-ink font-numeric">{money(p.amount)}</span>
                  </li>
                ))
              )}
            </ul>
          </details>
        </>
      )}

      <p className="flex items-start gap-2 rounded-xl bg-warning-soft px-3 py-2.5 text-[13px] leading-snug text-warning">
        <Info size={16} className="mt-px shrink-0" aria-hidden />
        These are old values. Future amount and month are not guaranteed.
      </p>

      <p className="text-[11px] leading-relaxed text-faint">
        Months are ex-dividend dates; money arrives later. Adjusted for splits and bonus. Source: Yahoo Finance.
      </p>
    </div>
  );
}
