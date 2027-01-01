import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import InfoTip from '../ui/InfoTip';

const PAGES = [
  ['Profit & Loss', 'profit-loss'],
  ['Balance Sheet', 'balance-sheet'],
  ['Cash Flow', 'cash-flow'],
] as const;

/** Screener's address for one statement of an Indian company (NSE symbol or BSE code). */
export function screenerUrl(symbol: string, section: string, consolidated: boolean) {
  // Yahoo adds series suffixes (-SM, -BE ...) that Screener does not use.
  const code = symbol.toUpperCase().replace(/\.(NS|BO)$/, '').replace(/-(SM|ST|BE|BZ)$/, '');
  return `https://www.screener.in/company/${encodeURIComponent(code)}/${consolidated ? 'consolidated/' : ''}#${section}`;
}

/** Links that open the company's statements on Screener.in in a new tab. */
export default function ScreenerLinks({ symbol }: { symbol: string }) {
  const [consolidated, setConsolidated] = useState(true);
  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-[19px] font-semibold tracking-tight text-ink-2">Financial statements</h2>
          <InfoTip label="About financial statements" size={16}>
            Opens on Screener.in. If consolidated figures are blank there, choose Standalone.
          </InfoTip>
        </div>
        <div className="flex gap-2" role="group" aria-label="Figures to open">
          {[true, false].map((c) => (
            <button
              key={String(c)}
              type="button"
              aria-pressed={consolidated === c}
              onClick={() => setConsolidated(c)}
              className={`rounded-full border px-3.5 py-1.5 text-[13px] ${consolidated === c ? 'border-slate-400 bg-slate-100 dark:bg-slate-800 text-ink' : 'border-line text-muted hover:bg-surface-hover'}`}
            >
              {c ? 'Consolidated' : 'Standalone'}
            </button>
          ))}
        </div>
      </div>
      <ul className="mt-4 divide-y divide-line-soft border-y border-line-soft">
        {PAGES.map(([label, section]) => (
          <li key={section}>
            <a
              href={screenerUrl(symbol, section, consolidated)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between py-4 text-[15px] font-medium text-ink-2 hover:text-ink"
            >
              {label}
              <ChevronRight size={18} className="text-muted" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
