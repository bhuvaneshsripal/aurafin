import { useCallback, useEffect, useState } from 'react';
import Modal from './Modal';
import InfoTip from './ui/InfoTip';
import LoadingDots from './LoadingDots';
import { useLivePricesStore } from '../store/livePricesStore';
import { useGoldSettingsStore } from '../store/goldSettingsStore';
import { fetchLiveGoldPrice, goldPricePerGram22k, type LiveGoldPrice } from '../utils/goldPrice';
import { formatCurrency } from '../utils/currency';

const WEIGHTS = [
  ['1 gram', 1],
  ['8 grams (1 sovereign)', 8],
  ['10 grams', 10],
] as const;

const LAST_KEY = 'aurafin.goldUsdQuote';
const lastQuote = (): LiveGoldPrice | null => {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null');
  } catch {
    return null;
  }
};

const inr = (n: number) => formatCurrency(n, 'INR', { fractionDigits: 0 });

/** Today's gold rate at a glance: rupee prices by weight and the dollar price. */
export default function GoldDetailsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const price24k = useLivePricesStore((s) => s.goldPricePerGram);
  const premium = useGoldSettingsStore((s) => s.premiumPercent);
  const [quote, setQuote] = useState<LiveGoldPrice | null>(lastQuote);
  const [failed, setFailed] = useState(false);

  // Same request as the rupee rate, which carries the dollar price with it.
  const load = useCallback(async () => {
    setFailed(false);
    const result = await fetchLiveGoldPrice();
    if (result?.usdPerOz) {
      setQuote(result);
      try {
        localStorage.setItem(LAST_KEY, JSON.stringify(result));
      } catch {
        /* storage full or blocked: the live price still shows */
      }
    } else setFailed(true);
  }, []);

  // Loaded when the popup opens, then once a minute while it stays open.
  useEffect(() => {
    if (!open) return;
    void load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [open, load]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2">
          Gold today
          <InfoTip label="About these prices" size={16}>
            Estimated from the international rate{premium ? ` with your ${premium}% adjustment` : ''}. Jeweller rates may differ.
          </InfoTip>
        </span>
      }
    >
      <div className="space-y-4">
        {price24k !== null && (
          <table className="w-full text-right font-numeric text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="pb-2 text-left font-medium">Weight</th>
                <th className="pb-2 font-medium">22K</th>
                <th className="pb-2 font-medium">24K</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {WEIGHTS.map(([label, grams]) => (
                <tr key={grams}>
                  <td className="py-3 text-left text-muted">{label}</td>
                  <td className="py-3 font-semibold text-ink">{inr(goldPricePerGram22k(price24k) * grams)}</td>
                  <td className="py-3 font-semibold text-ink">{inr(price24k * grams)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="flex items-center justify-between gap-3 rounded-xl bg-primary-soft px-4 py-3">
          <div>
            <p className="text-sm font-medium text-primary-ink">US dollar price</p>
            <p className="text-xs text-muted">
              {quote?.usdInr ? `1 troy ounce · $1 = ${formatCurrency(quote.usdInr, 'INR', { fractionDigits: 2 })}` : '1 troy ounce'}
              {failed && quote?.asOf ? ` · last price, ${new Date(quote.asOf).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ''}
            </p>
          </div>
          {quote?.usdPerOz ? (
            <p className="font-numeric text-lg font-semibold text-ink">{formatCurrency(quote.usdPerOz, 'USD', { fractionDigits: 2 })}</p>
          ) : failed ? (
            <button type="button" onClick={() => void load()} className="text-sm font-semibold text-primary-ink underline">
              Try again
            </button>
          ) : (
            <LoadingDots />
          )}
        </div>
      </div>
    </Modal>
  );
}
