import { useEffect, useState, type ReactNode } from 'react';
import Modal from './Modal';
import { useLivePricesStore } from '../store/livePricesStore';
import { useGoldSettingsStore } from '../store/goldSettingsStore';
import { goldPricePerGram22k } from '../utils/goldPrice';
import { fetchWithTimeout } from '../utils/fetchWithTimeout';
import { formatCurrency } from '../utils/currency';

const OZ_IN_GRAMS = 31.1034768;

interface Details {
  usdPerOz: number;
  usdInr: number | null;
  history: { change: { day: number; week: number; month: number; year: number }; low52: number; high52: number } | null;
  asOf: number;
}

const inr = (n: number) => formatCurrency(n, 'INR', { fractionDigits: 0 });
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h4 className="mb-1 text-sm font-semibold text-ink">{title}</h4>
      <dl className="divide-y divide-line-soft">{children}</dl>
    </section>
  );
}

function Row({ label, value, tone = 'text-ink' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-[13px]">
      <dt className="text-muted">{label}</dt>
      <dd className={`font-numeric font-semibold ${tone}`}>{value}</dd>
    </div>
  );
}

/** Everything about today's gold rate: rupee prices by weight, the dollar price and recent movement. */
export default function GoldDetailsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const price24k = useLivePricesStore((s) => s.goldPricePerGram);
  const premium = useGoldSettingsStore((s) => s.premiumPercent);
  const [details, setDetails] = useState<Details | null>(null);
  const [failed, setFailed] = useState(false);

  // Loaded when the popup opens, then once a minute while it stays open.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetchWithTimeout('/api/market/gold?details=1');
        if (!res.ok) throw new Error();
        const json = await res.json();
        if (typeof json?.usdPerOz !== 'number') throw new Error();
        if (alive) {
          setDetails(json);
          setFailed(false);
        }
      } catch {
        if (alive) setFailed(true);
      }
    };
    void load();
    const id = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [open]);

  const history = details?.history;

  return (
    <Modal open={open} onClose={onClose} title="Gold today">
      <div className="space-y-5">
        {price24k !== null && (
          <div className="overflow-x-auto">
            <table className="w-full text-right font-numeric text-[13px]">
              <thead className="text-muted">
                <tr>
                  <th className="py-1.5 text-left font-medium">Weight</th>
                  <th className="font-medium">24K</th>
                  <th className="font-medium">22K</th>
                  <th className="font-medium">18K</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft text-ink">
                {[
                  ['1 g', 1],
                  ['8 g (1 sovereign)', 8],
                  ['10 g', 10],
                  ['100 g', 100],
                ].map(([label, g]) => (
                  <tr key={label}>
                    <td className="py-2 text-left text-muted">{label}</td>
                    <td className="font-semibold">{inr(price24k * Number(g))}</td>
                    <td>{inr(goldPricePerGram22k(price24k) * Number(g))}</td>
                    <td>{inr(price24k * 0.75 * Number(g))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {details ? (
          <Section title="In US dollars">
            <Row label="Per troy ounce" value={usd(details.usdPerOz)} />
            <Row label="Per gram (24K)" value={usd(details.usdPerOz / OZ_IN_GRAMS)} />
            {details.usdInr && <Row label="1 US dollar" value={formatCurrency(details.usdInr, 'INR', { fractionDigits: 2 })} />}
          </Section>
        ) : (
          <p className="text-[13px] text-muted">{failed ? "Couldn't load the dollar price. Close and try again." : 'Loading dollar price…'}</p>
        )}

        {history && (
          <Section title="Price movement (US futures, in dollars)">
            {(
              [
                ['1 day', history.change.day],
                ['1 week', history.change.week],
                ['1 month', history.change.month],
                ['1 year', history.change.year],
              ] as const
            ).map(([label, c]) => (
              <Row key={label} label={label} value={`${c > 0 ? '+' : ''}${c.toFixed(2)}%`} tone={c >= 0 ? 'text-positive' : 'text-negative'} />
            ))}
            <Row label="52-week range (closing, per oz)" value={`${usd(history.low52)} – ${usd(history.high52)}`} />
          </Section>
        )}

        <p className="text-xs text-muted">
          {details && `Updated ${new Date(details.asOf).toLocaleTimeString('en-IN')}. `}
          Rupee prices are estimates from the international rate{premium ? `, including your ${premium}% adjustment` : ''}. Your jeweller's rate may differ.
        </p>
      </div>
    </Modal>
  );
}
