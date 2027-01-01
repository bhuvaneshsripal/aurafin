import { useMemo } from 'react';
import { Card, StatCard, cn, inputClasses } from './ui';
import SoldHistory from './SoldHistory';
import { useAssetsStore } from '../store/assetsStore';
import { useAuthStore } from '../store/authStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { useLivePricesStore } from '../store/livePricesStore';
import { useUiStore } from '../store/uiStore';
import { upsertDoc } from '../hooks/useFirestoreSync';
import { PRIVACY_DOTS, formatSignedCurrency, maskPreciseAmount } from '../utils/currency';
import { resolveAssetValues } from '../utils/assetValues';
import { buildActivityFeed, computeHoldingPnl, isFullySold } from '../utils/investmentPnl';
import { toast } from '../store/toastStore';
import type { Asset } from '../types';
import StockNameLink from './StockNameLink';

const firstBuy = (a: Asset) =>
  [...(a.shareLots ?? []), ...(a.purchaseLots ?? [])].map((l) => l.date).filter(Boolean).sort()[0];

/** Extras under the Swing list: trade results, a target / stop-loss plan per position, and sold trades. */
export default function SwingPanel() {
  const user = useAuthStore((s) => s.user);
  const allAssets = useAssetsStore((s) => s.assets);
  const profile = useHouseholdProfilesStore((s) => s.activeProfileId);
  const prices = useLivePricesStore((s) => s.prices);
  const privacy = useUiStore((s) => s.privacyMode);
  const swing = useMemo(() => allAssets.filter((a) => a.swing && (!profile || a.profileId === profile)), [allAssets, profile]);

  const sells = useMemo(
    () => buildActivityFeed(swing.map((a) => computeHoldingPnl(a, undefined, false))).filter((e) => e.type === 'sell' && e.realizedPnl !== undefined),
    [swing]
  );
  const wins = sells.filter((t) => t.realizedPnl! > 0);
  const losses = sells.filter((t) => t.realizedPnl! < 0);
  const average = (list: number[]) => (list.length ? list.reduce((s, n) => s + n, 0) / list.length : undefined);
  const days = average(
    sells.flatMap((t) => {
      const from = firstBuy(t.asset);
      return from && t.date ? [Math.max(0, Math.round((Date.parse(t.date) - Date.parse(from)) / 86400000))] : [];
    })
  );
  const money = (n: number | undefined, currency = 'INR') =>
    n === undefined ? '—' : privacy ? PRIVACY_DOTS : formatSignedCurrency(n, currency, 2);
  const open = swing.filter((a) => !isFullySold(a) && a.symbol && (a.quantity ?? 0) > 0);

  const save = (a: Asset, field: 'targetPrice' | 'stopLossPrice', text: string) => {
    const n = Number(text) > 0 ? Number(text) : undefined;
    if (!user || n === a[field]) return;
    upsertDoc(user, 'assets', { ...a, [field]: n, updatedAt: Date.now() }).catch(() => toast.error('Could not save the trade plan.'));
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard dense label="Win rate" value={sells.length ? `${Math.round((wins.length / sells.length) * 100)}%` : '—'} />
        <StatCard dense label="Average win" value={money(average(wins.map((t) => t.realizedPnl!)))} />
        <StatCard dense label="Average loss" value={money(average(losses.map((t) => t.realizedPnl!)))} />
        <StatCard dense label="Average days held" value={days === undefined ? '—' : `${Math.round(days)}`} />
      </div>

      {open.length > 0 && (
        <Card padding="none" className="divide-y divide-line-soft">
          <h2 className="px-4 py-3 text-base font-semibold text-ink">Trade plan</h2>
          {open.map((a) => {
            const price = resolveAssetValues(a, prices).currentPrice;
            const { targetPrice: target, stopLossPrice: stop } = a;
            const risk = a.avgCost && stop ? a.avgCost - stop : 0;
            const reward = a.avgCost && target ? target - a.avgCost : 0;
            const status = !price ? '' : target && price >= target ? 'Target reached' : stop && price <= stop ? 'Stop-loss hit' : '';
            return (
              <div key={a.id} className="space-y-2 px-4 py-3">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <p className="min-w-0 truncate font-semibold text-ink"><StockNameLink asset={a} /></p>
                  <p className="shrink-0 text-xs text-muted">
                    {price ? `Now ${maskPreciseAmount(price, a.currency, privacy)}` : ''}
                    {risk > 0 && reward > 0 ? ` · Reward : risk ${(reward / risk).toFixed(1)}` : ''}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {(['targetPrice', 'stopLossPrice'] as const).map((field) => (
                    <label key={field} className="text-xs text-muted">
                      {field === 'targetPrice' ? 'Target price' : 'Stop-loss'}
                      <input
                        key={`${a.id}-${a[field]}-${privacy}`}
                        type={privacy ? 'password' : 'number'}
                        inputMode="decimal"
                        readOnly={privacy}
                        defaultValue={a[field] ?? ''}
                        onBlur={(e) => !privacy && save(a, field, e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        className={cn(inputClasses, 'mt-1')}
                      />
                    </label>
                  ))}
                </div>
                {status && (
                  <p className={cn('text-xs font-semibold', status === 'Target reached' ? 'text-positive' : 'text-negative')}>{status}</p>
                )}
              </div>
            );
          })}
        </Card>
      )}

      <SoldHistory swingOnly />
    </div>
  );
}
