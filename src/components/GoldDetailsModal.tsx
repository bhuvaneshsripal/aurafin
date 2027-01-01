import { useCallback, useEffect, useState } from 'react';
import Modal from './Modal';
import InfoTip from './ui/InfoTip';
import LoadingDots from './LoadingDots';
import { useLivePricesStore } from '../store/livePricesStore';
import { applyGoldPremium, useGoldSettingsStore } from '../store/goldSettingsStore';
import { fetchLiveGoldPrice, goldPricePerGram22k } from '../utils/goldPrice';
import { formatCurrency } from '../utils/currency';

const WEIGHTS = [
  ['1 gram', 1],
  ['8 grams (1 sovereign)', 8],
  ['10 grams', 10],
] as const;

const inr = (n: number) => formatCurrency(n, 'INR', { fractionDigits: 0 });

/** Today's gold rate at a glance: rupee prices by weight and the dollar price. */
export default function GoldDetailsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const price24k = useLivePricesStore((s) => s.goldPricePerGram);
  const premium = useGoldSettingsStore((s) => s.premiumPercent);
  // The dollar price is saved with the rupee rate, so both always come from the same refresh.
  const usdPerOz = useLivePricesStore((s) => s.goldUsdPerOz);
  const usdInr = useLivePricesStore((s) => s.goldUsdInr);
  const setGoldPrice = useLivePricesStore((s) => s.setGoldPrice);
  const [failed, setFailed] = useState(false);

  // Only needed if no dollar price has been saved yet; otherwise opening the popup fetches nothing.
  const load = useCallback(async () => {
    setFailed(false);
    const result = await fetchLiveGoldPrice();
    if (result?.usdPerOz) setGoldPrice(applyGoldPremium(result.pricePerGram24k, premium), result.asOf, result);
    else setFailed(true);
  }, [premium, setGoldPrice]);

  useEffect(() => {
    if (open && usdPerOz === null) void load();
  }, [open, usdPerOz, load]);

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
              {usdInr ? `1 troy ounce · $1 = ${formatCurrency(usdInr, 'INR', { fractionDigits: 2 })}` : '1 troy ounce'}
            </p>
          </div>
          {usdPerOz ? (
            <p className="font-numeric text-lg font-semibold text-ink">{formatCurrency(usdPerOz, 'USD', { fractionDigits: 2 })}</p>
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
