import type { HoldingPnl } from '../../utils/investmentPnl';
import { maskAmount } from '../../utils/currency';
import { card } from './styles';

/** Booked profit and booked loss in the current Indian financial year (April to March). */
export default function FyRealizedCard({ holdings, currency, privacy }: { holdings: HoldingPnl[]; currency: string; privacy: boolean }) {
  const now = new Date();
  const year = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const from = `${year}-04-01`;
  const to = `${year + 1}-03-31`;
  let profit = 0;
  let loss = 0;
  let count = 0;
  for (const h of holdings) {
    for (const s of h.sales) {
      if (!s.date || s.date < from || s.date > to) continue;
      count++;
      if (s.realizedPnl >= 0) profit += s.realizedPnl;
      else loss += s.realizedPnl;
    }
  }
  const net = profit + loss;
  const money = (v: number) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${maskAmount(Math.abs(v), currency, privacy)}`;
  const cell = (label: string, value: number) => (
    <div className="min-w-0">
      <p className="text-[12px] text-muted">{label}</p>
      <p className={`font-numeric text-[15px] sm:text-[18px] font-semibold break-words ${value < 0 ? 'text-negative' : value > 0 ? 'text-positive' : 'text-ink'}`}>{money(value)}</p>
    </div>
  );
  return (
    <section className={`${card} p-4 sm:p-5`} aria-label="Realized this financial year">
      <h3 className="flex items-center justify-between gap-3 text-[15px] font-semibold text-ink">
        Realized in FY {year}-{String(year + 1).slice(2)}
        <span className="text-xs font-medium text-muted">{count} sale{count === 1 ? '' : 's'}</span>
      </h3>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {cell('Booked profit', profit)}
        {cell('Booked loss', loss)}
        {cell('Net', net)}
      </div>
    </section>
  );
}
