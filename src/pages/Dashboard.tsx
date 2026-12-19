import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { usePinnedTooltip, isTouchDevice } from '../hooks/usePinnedTooltip';
import PinnedChartTooltip from '../components/PinnedChartTooltip';
import { isFullySold, computePortfolioPnl } from '../utils/investmentPnl';
import { computePortfolioXirr, MIN_XIRR_DAYS } from '../utils/portfolioXirr';
import { computeBookDayChange } from '../utils/dayChange';
import { combineAcrossProfiles } from '../utils/mergeHoldings';
import { PERIOD_KEYS, computePeriodPnl, loadStartPrices, type PeriodKey } from '../utils/periodPnl';
import InfoTip from '../components/ui/InfoTip';
import PortfolioScoreRow from '../components/PortfolioScoreRow';
import { Link } from 'react-router-dom';
import { useBackState } from '../hooks/useBackState';
import { ArrowUpRight, Plus, RefreshCw, Wallet, Receipt, Target, TrendingUp } from 'lucide-react';
import { fetchLiveQuotes, type PriceLookup } from '../utils/marketPrices';
import { fetchLiveGoldPrice } from '../utils/goldPrice';
import { applyGoldPremium, useGoldSettingsStore } from '../store/goldSettingsStore';
import { fetchFundNavHistory, computeSipLiveValue } from '../utils/mutualFunds';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceDot,
  usePlotArea,
} from 'recharts';
import { useAssetsStore } from '../store/assetsStore';
import { useLiabilitiesStore } from '../store/liabilitiesStore';
import { useTransactionsStore } from '../store/transactionsStore';
import { useGoalsStore } from '../store/goalsStore';
import LoadingDots from '../components/LoadingDots';
import { useSnapshotsStore } from '../store/snapshotsStore';
import { buildProfileHistory } from '../utils/profileHistory';
import { useLivePricesStore } from '../store/livePricesStore';
import { useDayChangeResetWindow } from '../utils/marketHours';
import NetWorthCard from '../components/NetWorthCard';
import { useUiStore } from '../store/uiStore';
import { useSyncStatusStore } from '../store/syncStatusStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import MoneyAtWorkCard from '../components/MoneyAtWorkCard';
import GoldPriceCard from '../components/GoldPriceCard';
import { formatDate, formatLocaleDate, toIsoDate, toIsoMonth } from '../utils/date';
import { DAY_MS, isoToMs, makeTickFormatter, niceTimeTicks } from '../components/ui/chartKit';
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  SegmentedControl,
  StatCard,
  Table,
  TableContainer,
  TBody,
  Td,
  Th,
  THead,
  Tr,
  Skeleton,
  ProgressRing,
  ConcentricRings,
  TrendArrow,
  chart,
} from '../components/ui';
import { PriceUpdatedLine } from '../components/PriceStatus';
import { ASSET_CLASS_LABELS, maskAmount, PRIVACY_DOTS } from '../utils/currency';
import { formatAxisAmount, formatPercentMagnitude, formatSignedCurrency, formatPreciseCurrency } from '../utils/privateFormat';
import { ASSET_CLASS_TO_CATEGORY } from '../utils/taxonomy';
import { listSipInstallments, resolveAssetValues } from '../utils/assetValues';
import { dropBadAutoSnapshots } from '../utils/netWorthHistory';
import type { Goal, Snapshot, Transaction } from '../types';
import ProfileSwitcher from '../components/ProfileSwitcher';

const INVESTMENT_CLASSES = new Set([
  'stock',
  'etf',
  'equity_mutual_fund',
  'index_fund',
  'hybrid_mutual_fund',
  'sip',
  'international_equity',
  'ipo_pre_ipo',
  'esop_rsu',
  'equity_other',
  'crypto_coin',
  'nft',
]);

export default function Dashboard() {
  const allAssets = useAssetsStore((s) => s.assets);
  const allLiabilities = useLiabilitiesStore((s) => s.liabilities);
  const allTransactions = useTransactionsStore((s) => s.transactions);
  const allGoals = useGoalsStore((s) => s.goals);
  const livePrices = useLivePricesStore((s) => s.prices);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const pricesAttempted = useLivePricesStore((s) => s.pricesAttempted);
  const sipValuesAttempted = useLivePricesStore((s) => s.sipValuesAttempted);
  const liveGoldPricePerGram = useLivePricesStore((s) => s.goldPricePerGram);
  const privacyMode = useUiStore((s) => s.privacyMode);
  const assetsServerConfirmed = useSyncStatusStore((s) => s.assetsServerConfirmed);
  const liabilitiesServerConfirmed = useSyncStatusStore((s) => s.liabilitiesServerConfirmed);
  const transactionsLoaded = useSyncStatusStore((s) => !!s.loadedCollections['transactions']);
  const goalsServerConfirmed = useSyncStatusStore((s) => s.goalsServerConfirmed);
  // Assets/liabilities loading from the server isn't the whole picture: if any asset is priced
  // live (a stock/fund symbol, a linked SIP or gold), Net Worth waits for THIS session's fresh
  // price before it shows a number. Saved prices from an earlier visit (minutes, hours or days
  // old) are never shown as if they were current, so the figure appears once, already correct,
  // instead of showing a wrong one for a few seconds and then jumping.
  const liveEquityAssets = allAssets.filter((a) => a.symbol && a.quantity && a.quantity > 0);
  const hasLivePriced = liveEquityAssets.length > 0;
  const hasSipLinked = allAssets.some((a) => a.assetClass === 'sip' && a.symbol && /^\d+$/.test(a.symbol));
  const hasLiveGold = allAssets.some((a) => a.assetClass === 'gold' && a.quantity && a.quantity > 0);
  const goldAttempted = useLivePricesStore((s) => s.goldAttempted);
  const goldReady = !hasLiveGold || goldAttempted;
  const netWorthReady =
    assetsServerConfirmed &&
    liabilitiesServerConfirmed &&
    (!hasLivePriced || pricesAttempted) &&
    (!hasSipLinked || sipValuesAttempted) &&
    goldReady;

  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);

  // "All / Household" (activeProfileId === null) shows everything, unfiltered —
  // this keeps single-profile accounts working exactly as before. Switching to
  // a specific member only shows what's tagged to them.
  // Fully sold-out holdings are no longer part of the portfolio (the Wealth
  // page hides them too), so they must not count toward Net worth /
  // Profit-loss here — otherwise the Dashboard disagrees with Wealth.
  // These are memoised on their store arrays: a plain `.filter()` here made a
  // brand-new array on EVERY render, which silently defeated every useMemo
  // below that lists them as a dependency (allocation, top holdings, ...), so
  // they were recomputed on each price tick and each tooltip hover.
  const assets = useMemo(
    () =>
      (activeProfileId ? allAssets.filter((a) => a.profileId === activeProfileId) : allAssets).filter(
        (a) => !isFullySold(a)
      ),
    [allAssets, activeProfileId]
  );
  const liabilities = useMemo(
    () => (activeProfileId ? allLiabilities.filter((l) => l.profileId === activeProfileId) : allLiabilities),
    [allLiabilities, activeProfileId]
  );
  const transactions = useMemo(
    () => (activeProfileId ? allTransactions.filter((t) => t.profileId === activeProfileId) : allTransactions),
    [allTransactions, activeProfileId]
  );
  const goals = useMemo(
    () => (activeProfileId ? allGoals.filter((g) => g.profileId === activeProfileId) : allGoals),
    [allGoals, activeProfileId]
  );

  // Same stock held under several profiles is ONE row on the Wealth page (combineAcrossProfiles).
  // Value those same rows here, otherwise a member without a symbol is valued from its old saved
  // number and Overview / Wealth drift apart. A single selected profile is never combined.
  const valuedAssets = useMemo(() => (activeProfileId ? assets : combineAcrossProfiles(assets)), [assets, activeProfileId]);
  const totalAssets = useMemo(
    () => valuedAssets.reduce((s, a) => s + resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram).value, 0),
    [valuedAssets, livePrices, sipValues, liveGoldPricePerGram]
  );
  const totalLiabilities = useMemo(() => liabilities.reduce((s, l) => s + l.outstanding, 0), [liabilities]);
  const netWorth = totalAssets - totalLiabilities;
  // The history chart is saved for the whole household (snapshots carry no
  // profile), so its live "today" point must be the household total too —
  // otherwise it disagrees with the profile-scoped cards above it.
  const householdNetWorth = useMemo(
    () =>
      combineAcrossProfiles(allAssets.filter((a) => !isFullySold(a)))
        .reduce((s, a) => s + resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram).value, 0) -
      allLiabilities.reduce((s, l) => s + l.outstanding, 0),
    [allAssets, allLiabilities, livePrices, sipValues, liveGoldPricePerGram]
  );

  // The history chart is built from household-wide snapshots, so for one selected profile its line is
  // rebuilt from that profile's own holdings, buy / sell dates and real historical prices.
  const [profileHistory, setProfileHistory] = useState<{ key: string; points: Snapshot[] } | null>(null);
  const profileHistoryKey = useMemo(() => {
    if (!activeProfileId) return '';
    const own = allAssets.filter((a) => a.profileId === activeProfileId);
    const owed = allLiabilities.filter((l) => l.profileId === activeProfileId).reduce((n, l) => n + l.outstanding, 0);
    return `${activeProfileId}#${owed}#${own.map((a) => `${a.id}:${a.updatedAt}`).join('|')}`;
  }, [allAssets, allLiabilities, activeProfileId]);
  const profileHistoryInputs = useRef({ allAssets, allLiabilities, livePrices, sipValues, liveGoldPricePerGram });
  profileHistoryInputs.current = { allAssets, allLiabilities, livePrices, sipValues, liveGoldPricePerGram };
  useEffect(() => {
    if (!activeProfileId || !netWorthReady) return;
    let alive = true;
    const inp = profileHistoryInputs.current;
    const own = inp.allAssets.filter((a) => a.profileId === activeProfileId);
    const owed = inp.allLiabilities.filter((l) => l.profileId === activeProfileId).reduce((n, l) => n + l.outstanding, 0);
    void buildProfileHistory(own, owed, inp.livePrices, inp.sipValues, inp.liveGoldPricePerGram)
      .catch(() => [] as Snapshot[])
      .then((points) => {
        if (alive) setProfileHistory({ key: profileHistoryKey, points });
      });
    return () => {
      alive = false;
    };
  }, [activeProfileId, netWorthReady, profileHistoryKey]);
  const profileHistoryLoading = !!activeProfileId && profileHistory?.key !== profileHistoryKey;

  // Lifetime view (revealed by the arrow on the Net worth card): money
  // already taken out by selling — fully or partly — and the entire amount
  // ever invested, i.e. what's still invested plus the cost of what was sold.
  const profileAssets = useMemo(
    () => (activeProfileId ? allAssets.filter((a) => a.profileId === activeProfileId) : allAssets),
    [allAssets, activeProfileId]
  );
  // Arrow on the Net worth card flips the strip in place:
  //  - Net worth      = current value + total realized profit/loss
  //  - Total invested = currently invested + cost of what was sold
  //  - Profit / loss  = realized profit/loss only (no current/unrealized)
  const [includeSold, setIncludeSold] = useBackState('includeSold', false);
  // Profit / loss and return come from the same engine as the Performance
  // page so both screens always show identical numbers.
  const portfolioPnl = useMemo(
    () => computePortfolioPnl(profileAssets, 'INR', livePrices, sipValues, liveGoldPricePerGram),
    [profileAssets, livePrices, sipValues, liveGoldPricePerGram]
  );
  // Anything that is part of Net worth but that the P&L engine does not cost —
  // Cash & Savings (rightly no cost basis), and holdings with no buy history on
  // record — is counted at face value (cost = value, zero P&L). That keeps
  // Total invested reconciled with Net worth (Net worth − Total invested = P&L)
  // instead of silently dropping those holdings from "invested". Same scoping
  // as above: ₹ only, and fully-sold holdings are not part of Net worth.
  const cashBasis = useMemo(() => {
    const costed = new Set(portfolioPnl.active.map((h) => h.asset.id));
    return profileAssets.reduce(
      (s, a) =>
        a.currency === 'INR' && !isFullySold(a) && !costed.has(a.id)
          ? s + resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram).value
          : s,
      0
    );
  }, [profileAssets, portfolioPnl, livePrices, sipValues, liveGoldPricePerGram]);
  const realizedPnl = portfolioPnl.realizedPnl;
  // Cost basis of everything already sold (the "realised investment").
  const realizedCost = portfolioPnl.holdings.reduce((s, h) => s + h.totalCostOfSold, 0);
  const investedShown = portfolioPnl.totalInvested + cashBasis + (includeSold ? realizedCost : 0);
  const netWorthShown = includeSold ? netWorth + realizedPnl : netWorth;
  const netWorthPnl = includeSold ? realizedPnl : portfolioPnl.unrealizedPnl;
  // Percent = the Profit / loss shown ÷ the Total invested shown on the same
  // strip, so the three cards always agree with each other (Total invested
  // includes Cash & Savings at face value). Only shown for the normal (current)
  // view; the realized-only view shows just the amount.
  const netWorthPnlPercent = investedShown > 0 ? (netWorthPnl / investedShown) * 100 : 0;

  // Net worth card: today's move = Σ qty × (price − previous close) over live-priced ₹ holdings
  // (pinned to 0 between 8:00 and market open, like the Wealth page, so yesterday's move never lingers).
  const previousCloses = useLivePricesStore((s) => s.previousCloses);
  const dayChangeResetActive = useDayChangeResetWindow();
  // Same function the Assets tab uses for "1D returns", so both screens always show the same figure.
  const dayChange = useMemo(
    () =>
      computeBookDayChange(
        activeProfileId ? profileAssets : combineAcrossProfiles(profileAssets),
        livePrices, sipValues, liveGoldPricePerGram, previousCloses, dayChangeResetActive
      ),
    [profileAssets, activeProfileId, livePrices, sipValues, liveGoldPricePerGram, previousCloses, dayChangeResetActive]
  );

  // Line under the Net worth number: last 30 saved days ending at the live value.
  // Snapshots cover the whole household, so the line is hidden when one profile is selected.
  const snapshotsForTrend = useSnapshotsStore((s) => s.snapshots);
  const netWorthTrend = useMemo(() => {
    if (activeProfileId || !netWorthReady) return [];
    const byDate = new Map<string, number>();
    for (const sn of [...snapshotsForTrend].sort((x, y) => x.date.localeCompare(y.date))) byDate.set(sn.date, sn.netWorth);
    byDate.set(toIsoDate(), householdNetWorth);
    return [...byDate.values()].slice(-30);
  }, [snapshotsForTrend, activeProfileId, netWorthReady, householdNetWorth]);

  // Net worth card period switcher (1W / 1M / 1Y): profit or loss over that span, worked out from each
  // holding's real historical price and your buy / sell dates (see utils/periodPnl). It does not need
  // saved snapshots, so it works from day one and for any profile.
  const [startPricesTick, setStartPricesTick] = useState(0);
  const periodHoldingsKey = useMemo(
    () => portfolioPnl.holdings.filter((h) => h.kind === 'lot' && h.asset.symbol).map((h) => `${h.asset.id}:${h.remainingQty}:${h.sales.length}`).join('|'),
    [portfolioPnl.holdings]
  );
  useEffect(() => {
    if (!netWorthReady) return;
    let alive = true;
    let retry: number | undefined;
    // Load the history; if some requests failed, try those again (up to 3 times) instead of leaving the chips dim.
    const run = (attempt: number) => {
      void loadStartPrices(portfolioPnl.holdings).then((failed) => {
        if (!alive) return;
        setStartPricesTick((n) => n + 1);
        if (failed > 0 && attempt < 3) retry = window.setTimeout(() => run(attempt + 1), 8000 * (attempt + 1));
      });
    };
    run(0);
    return () => { alive = false; if (retry !== undefined) window.clearTimeout(retry); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [netWorthReady, periodHoldingsKey]);
  const walletPeriods = useMemo(() => {
    if (!netWorthReady) return [];
    const out: { key: PeriodKey; amount: string; percent: string; positive: boolean }[] = [];
    for (const key of PERIOD_KEYS) {
      const res = computePeriodPnl(portfolioPnl.holdings, key, (h) => resolveAssetValues(h.asset, livePrices, sipValues, liveGoldPricePerGram).currentPrice);
      if (!res) continue;
      out.push({
        key,
        amount: formatPreciseCurrency(Math.abs(res.pnl)).replace(/\.00$/, ''),
        percent: formatPercentMagnitude(Math.abs(res.percent)),
        positive: res.pnl >= 0,
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portfolioPnl, netWorthReady, privacyMode, livePrices, sipValues, liveGoldPricePerGram, startPricesTick]);

  // XIRR: the annualised return on every dated buy, sale and installment, with today's value of
  // what is still held as the last flow. Built from the same P&L engine output as the cards above
  // (sold holdings included, so it is the lifetime return, not only the return on what is left).
  // It does not change with the Net worth arrow toggle.
  // It is NOT recalculated on every live price tick: the figure stays put until the refresh icon on
  // the card is tapped. It is (re)built only when the first real prices arrive, when the holdings
  // themselves change (a buy, a sale, an edit, switching profile), or on that manual refresh.
  const [xirrTick, setXirrTick] = useState(0);
  const [showXirrMobile, setShowXirrMobile] = useState(false);
  // XIRR on phones is only shown while you keep it open: leaving the app (or the tab) closes it again.
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') setShowXirrMobile(false); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  const xirr = useMemo(
    () => computePortfolioXirr(portfolioPnl, livePrices, sipValues, liveGoldPricePerGram),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profileAssets, netWorthReady, xirrTick]
  );

  // Small refresh button on the XIRR card: pulls fresh share prices, the gold rate and mutual-fund
  // NAVs right now (instead of waiting for the next background poll), then the XIRR above is
  // recomputed from those. Each source is fetched on its own, so one failing never blocks the rest.
  const goldPremiumPercent = useGoldSettingsStore((s) => s.premiumPercent);
  const [xirrRefreshing, setXirrRefreshing] = useState(false);
  const [xirrUpdatedAt, setXirrUpdatedAt] = useState<number | null>(null);
  const [xirrRefreshFailed, setXirrRefreshFailed] = useState(false);
  const refreshXirr = async () => {
    if (xirrRefreshing) return;
    setXirrRefreshing(true);
    setXirrRefreshFailed(false);
    const store = useLivePricesStore.getState();
    const held = useAssetsStore.getState().assets;
    let anySuccess = false;
    let anyFailure = false;

    const equities = async () => {
      const targets = held.filter((a) => a.symbol && a.quantity && a.quantity > 0);
      if (targets.length === 0) return;
      const lookups: PriceLookup[] = targets.map((a) => ({ key: a.symbol!, isin: a.isin, name: a.name }));
      const quotes = await fetchLiveQuotes(lookups);
      const prices: Record<string, number> = {};
      const closes: Record<string, number> = {};
      quotes.forEach((q, symbol) => {
        // Same guard as the live poll: a price more than 50% away from yesterday's close is a bad quote.
        if (q.previousClose !== undefined && Math.abs(q.price / q.previousClose - 1) > 0.5) return;
        if (!(q.price > 0)) return;
        prices[symbol] = q.price;
        if (q.previousClose !== undefined) closes[symbol] = q.previousClose;
      });
      if (Object.keys(prices).length > 0) {
        store.setPrices(prices);
        if (Object.keys(closes).length > 0) store.setPreviousCloses(closes);
        anySuccess = true;
      } else anyFailure = true;
    };

    const gold = async () => {
      if (!held.some((a) => a.assetClass === 'gold')) return;
      const g = await fetchLiveGoldPrice();
      if (g) {
        store.setGoldPrice(applyGoldPremium(g.pricePerGram24k, goldPremiumPercent), g.asOf);
        anySuccess = true;
      } else anyFailure = true;
    };

    const sips = async () => {
      const targets = held.filter((a) => a.assetClass === 'sip' && a.symbol && /^\d+$/.test(a.symbol));
      const values: Record<string, { value: number; units: number; latestNav: number }> = {};
      for (const a of targets) {
        const installments = listSipInstallments(a);
        if (installments.length === 0) continue;
        const nav = await fetchFundNavHistory(Number(a.symbol), a.startDate);
        if (!nav) {
          anyFailure = true;
          continue;
        }
        const { value, units } = computeSipLiveValue(installments, nav);
        values[a.symbol as string] = { value, units, latestNav: nav.latestNav };
      }
      if (Object.keys(values).length > 0) {
        store.setSipValues(values);
        anySuccess = true;
      }
    };

    await Promise.allSettled([equities(), gold(), sips()]).then((r) => {
      if (r.some((x) => x.status === 'rejected')) anyFailure = true;
    });
    setXirrTick((t) => t + 1); // rebuild the XIRR from the prices just fetched
    if (anySuccess || !anyFailure) setXirrUpdatedAt(Date.now());
    if (anyFailure && !anySuccess) setXirrRefreshFailed(true);
    setXirrRefreshing(false);
  };

  const thisMonth = toIsoMonth();
  const { monthIncome, monthExpense } = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of transactions) {
      if (!t.date.startsWith(thisMonth)) continue;
      if (t.type === 'income') income += t.amount;
      else if (t.type === 'expense') expense += t.amount;
    }
    return { monthIncome: income, monthExpense: expense };
  }, [transactions, thisMonth]);

  const investments = useMemo(() => assets.filter((a) => INVESTMENT_CLASSES.has(a.assetClass)), [assets]);
  // Whether "does this person actually have any wealth/cashflow/goals data"
  // can be trusted yet, as opposed to just reflecting an offline cache that
  // hasn't finished loading. If the (unfiltered, all-profiles) collection
  // already has items, we already know the true answer regardless of cache
  // state — no need to wait. Otherwise, wait for the server to actually
  // confirm the collection is empty before treating "0 items" as real
  // rather than "haven't loaded yet". That distinction matters most on a
  // slow mobile connection, where the loading window is long enough to see.
  const wealthDataKnown =
    assetsServerConfirmed && liabilitiesServerConfirmed;
  const cashflowDataKnown = transactionsLoaded;
  const goalsDataKnown = goalsServerConfirmed;
  const hasWealth = assets.length > 0 || liabilities.length > 0;


  // ---- Derived for the new visual sections (all read-only views of the
  // ---- same numbers computed above; nothing here changes a calculation).
  // The three KPI cards at the top are the one place that shows dots while the eye is closed.
  const money = (v: number) =>
    privacyMode && Math.round(v) !== 0 ? '••••••' : maskAmount(v, 'INR', false, { fractionDigits: 0 });
  const signedMoney = (v: number) => (privacyMode ? '••••••' : formatSignedCurrency(v, 'INR', 0));
  const ready = wealthDataKnown && (!hasWealth || netWorthReady);

  // Allocation by category — same rule as the Wealth → Allocation tab:
  // holdings flagged "exclude from allocation" are left out.
  const allocation = useMemo(() => {
    const byCat = new Map<string, { key: string; label: string; color: string; value: number }>();
    for (const a of assets) {
      if (a.excludeFromAllocation) continue;
      const { value } = resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram);
      if (value <= 0) continue;
      const cat = ASSET_CLASS_TO_CATEGORY[a.assetClass];
      const key = cat?.key ?? 'other';
      const cur = byCat.get(key) ?? { key, label: cat?.label ?? 'Other', color: cat?.color ?? '#64748b', value: 0 };
      cur.value += value;
      byCat.set(key, cur);
    }
    return [...byCat.values()].sort((x, y) => y.value - x.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets, livePrices, sipValues, liveGoldPricePerGram]);

  const topHoldings = useMemo(
    () =>
      investments
        .map((a) => ({ asset: a, ...resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram) }))
        .sort((x, y) => y.value - x.value)
        .slice(0, 5),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [investments, livePrices, sipValues, liveGoldPricePerGram]
  );

  const monthlyTrend = useMemo(() => {
    const map: Record<string, { income: number; expense: number }> = {};
    transactions.forEach((t) => {
      const month = t.date.slice(0, 7);
      if (!map[month]) map[month] = { income: 0, expense: 0 };
      if (t.type === 'income') map[month].income += t.amount;
      else map[month].expense += t.amount;
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, v]) => ({ month, label: monthLabel(month), ...v }));
  }, [transactions]);

  // Buys are not saved as transactions (only sells, dividends, etc. are) — they live as
  // purchase lots on each holding. Show them here too, as display-only rows, so the income /
  // expense totals above are not affected. Fully sold holdings still count: the buy happened.
  const recentTransactions = useMemo<RecentRow[]>(() => {
    const scoped = activeProfileId ? allAssets.filter((a) => a.profileId === activeProfileId) : allAssets;
    const buys: RecentRow[] = [];
    scoped.forEach((a) => {
      const weight = a.assetClass === 'gold' || a.assetClass === 'silver' || a.assetClass === 'platinum';
      a.shareLots?.forEach((l) => {
        if (!l.date || !(l.quantity > 0)) return;
        buys.push({
          id: `buy-${a.id}-${l.id}`,
          type: 'expense',
          category: 'Investments',
          amount: l.quantity * l.price,
          currency: a.currency,
          date: l.date,
          note: `Bought ${l.quantity} units of ${a.name}`,
          isBuy: true,
        });
      });
      a.purchaseLots?.forEach((l) => {
        if (!l.date || !(l.grams > 0)) return;
        buys.push({
          id: `buy-${a.id}-${l.id}`,
          type: 'expense',
          category: 'Investments',
          amount: l.amount,
          currency: a.currency,
          date: l.date,
          note: `Bought ${l.grams} ${weight ? 'grams' : 'units'} of ${a.name}`,
          isBuy: true,
        });
      });
    });
    return [...transactions, ...buys].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  }, [transactions, allAssets, activeProfileId]);

  const savedThisMonth = monthIncome - monthExpense;
  const savingsRate = monthIncome > 0 ? (savedThisMonth / monthIncome) * 100 : null;

  const xirrLabelNode = (
    <span className="inline-flex items-center gap-1">
                XIRR
                <InfoTip size={12}>
                  Yearly return from the date of every buy, sale and SIP installment, plus today&apos;s value of
                  what you hold. Includes sold investments; excludes Cash &amp; Savings.
                  {xirr.excluded > 0 && (
                    <>
                      {' '}
                      Not counted (no buy date or cost): {xirr.excludedNames.slice(0, 5).join(', ')}
                      {xirr.excludedNames.length > 5 ? ` +${xirr.excludedNames.length - 5} more` : ''}.
                    </>
                  )}
                  {xirr.reason === 'too-short' && ` Needs ${MIN_XIRR_DAYS}+ days of history.`}
                </InfoTip>
                <button
                  type="button"
                  onClick={refreshXirr}
                  disabled={xirrRefreshing || !hasWealth}
                  aria-label="Refresh XIRR"
                  title={
                    xirrRefreshFailed
                      ? "Couldn't fetch latest prices. Tap to retry."
                      : xirrUpdatedAt
                        ? `Updated ${new Date(xirrUpdatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })} · tap to refresh`
                        : 'Refresh XIRR with the latest prices'
                  }
                  className={`ml-0.5 p-1 rounded-md transition-colors disabled:opacity-50 ${
                    xirrRefreshFailed ? 'text-negative' : 'text-faint hover:text-ink hover:bg-surface-hover'
                  }`}
                >
                  <RefreshCw size={12} className={xirrRefreshing ? 'animate-spin' : ''} />
                </button>
              </span>
  );

  return (
    // Phones: a flex column so sections can be re-ordered (Gold price and Top holdings come before the graph).
    // Desktop (lg+): unchanged block layout.
    <div className="flex flex-col gap-6 lg:block lg:space-y-5">
      <div className="-order-3 lg:order-none">
      <PageHeader
        title="Overview"
        actionsInline
        actions={
          // Phones: profile avatars (All · each profile) — tap to open the profile switcher.
          <span className="md:hidden">
            <ProfileSwitcher stack />
          </span>
        }
      />
      </div>

      {/* KPI strip */}
      <div className="-order-3 lg:order-none grid grid-cols-2 lg:grid-cols-1 gap-x-3 gap-y-5 sm:gap-4">
        {/* Full-width on phones so Net worth gets its own row; on desktop it
           sits in the four-column strip like the other cards. */}
        <div className="col-span-2 lg:col-span-1">
          {/* One plain Net worth card. Phones: stacked. Laptop: wide, with Invested / Profit & loss / XIRR across the right. */}
          {[false, true].map((wide) => (
            <div key={String(wide)} className={wide ? 'hidden lg:block' : 'lg:hidden'}>
              <NetWorthCard
              loading={!ready}
              netWorth={money(hasWealth ? netWorthShown : 0)}
              emptyHint={hasWealth ? undefined : <Link to="/wealth" className="text-base font-medium text-white underline">Add your first asset</Link>}
              dayChange={
                hasWealth && dayChange
                  ? {
                      amount: formatPreciseCurrency(Math.abs(dayChange.amount)).replace(/\.00$/, ''),
                      percent: formatPercentMagnitude(Math.abs(dayChange.percent)),
                      positive: dayChange.amount >= 0,
                    }
                  : null
              }
              trend={hasWealth && !privacyMode ? netWorthTrend : []}
              periods={hasWealth ? walletPeriods : []}
              invested={money(hasWealth ? investedShown : 0)}
              investedCompact={privacyMode ? '••••' : formatAxisAmount(hasWealth ? investedShown : 0)}
              pnl={hasWealth ? signedMoney(netWorthPnl) : money(0)}
              pnlCompact={
                privacyMode ? '••••' : `${netWorthPnl > 0 ? '+' : ''}${formatAxisAmount(hasWealth ? netWorthPnl : 0)}`
              }
              pnlPercent={
                hasWealth && !includeSold && investedShown > 0 && !privacyMode ? formatPercentMagnitude(Math.abs(netWorthPnlPercent)) : undefined
              }
              pnlPositive={netWorthPnl >= 0}
              pnlNeutral={!hasWealth || (!includeSold && investedShown <= 0)}
              xirr={xirr.percent === null || !hasWealth ? '—' : privacyMode ? '••••' : `${xirr.percent < 0 ? '−' : ''}${formatPercentMagnitude(Math.abs(xirr.percent), 1)}`}
              includeSold={includeSold}
              onToggleSold={hasWealth ? () => setIncludeSold((v) => !v) : undefined}
            />
            </div>
          ))}
        </div>
        {/* Phones: one-line Portfolio score; tapping it reveals XIRR (hidden by default). */}
        <div className="col-span-2 lg:hidden">
          <PortfolioScoreRow expanded={showXirrMobile} onToggle={() => setShowXirrMobile((v) => !v)} loading={!ready} />
        </div>
        <div className={`col-span-2 lg:hidden ${showXirrMobile ? '' : 'hidden'}`}>
          <StatCard
            dense
            medium
            label={xirrLabelNode}
            loading={!ready}
            tone={
              xirr.percent === null || privacyMode ? 'default' : xirr.percent >= 0 ? 'positive' : 'negative'
            }
            value={
              !hasWealth || xirr.percent === null
                ? '—'
                : privacyMode
                  ? '••••••'
                  : `${xirr.percent < 0 ? '−' : ''}${formatPercentMagnitude(Math.abs(xirr.percent))}`
            }
            // The "Since <date>" chip waits for loading to finish, and is hidden while the eye (privacy mode) is closed.
            cornerLabel={!privacyMode && ready && hasWealth && xirr.percent !== null && xirr.since ? `Since ${shortDate(xirr.since)}` : undefined}
            cornerTone={xirr.percent === null || privacyMode ? 'neutral' : xirr.percent >= 0 ? 'positive' : 'negative'}
            sublabel={
              !ready || !hasWealth || (xirr.percent !== null && xirr.since)
                ? undefined
                : xirr.reason === 'too-short'
                    ? `Needs ${MIN_XIRR_DAYS}+ days`
                    : xirr.reason === 'no-history'
                      ? 'Add buy dates'
                      : 'Not available'
            }
          />
        </div>
        {/* Phones: the four things people reach for most, one tap away. */}
        <div className="col-span-2 lg:hidden grid grid-cols-4 gap-2.5" role="group" aria-label="Quick actions">
          {[
            { to: '/wealth?add=1&entry=asset&step=category', label: 'Add', icon: <Plus size={20} />, state: undefined },
            { to: '/wealth?tab=trades', label: 'Buy', icon: <ArrowUpRight size={20} />, state: undefined },
            { to: '/essentials?tab=goals', label: 'Goals', icon: <GoalsGlyph />, state: undefined },
            { to: '/settings', label: 'Report', icon: <ReportGlyph />, state: { tab: 'reports' } },
          ].map((a) => (
            <Link key={a.label} to={a.to} state={a.state} className="tap-scale flex flex-col items-center gap-1.5 text-[11.5px] font-medium text-ink-2">
              <span className="flex h-[56px] w-full items-center justify-center rounded-[18px] border border-line bg-surface text-ink-2 shadow-sm">{a.icon}</span>
              {a.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Performance + allocation */}
      <div className="contents lg:grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Desktop: graph, then the one-line live gold price. Phones: Gold price and Top holdings sit above the graph. */}
        <div className="contents lg:flex lg:col-span-2 lg:flex-col lg:gap-4">
          <div className="lg:flex-1 lg:min-h-0">
            <NetWorthOverTimeCard
              privacyMode={privacyMode}
              ready={netWorthReady && !profileHistoryLoading}
              liveNetWorth={activeProfileId ? netWorth : householdNetWorth}
              history={activeProfileId ? profileHistory?.points : undefined}
            />
          </div>
          <div className="-order-2 flex flex-col gap-6 lg:contents">
            <MoneyAtWorkCard
              loading={!ready}
              todayAmount={hasWealth && dayChange ? dayChange.amount : null}
              today={
                hasWealth && dayChange
                  ? {
                      amount: formatPreciseCurrency(Math.abs(dayChange.amount)).replace(/\.00$/, ''),
                      percent: formatPercentMagnitude(Math.abs(dayChange.percent)),
                      positive: dayChange.amount >= 0,
                    }
                  : null
              }
              week={hasWealth ? walletPeriods.find((p) => p.key === '1W') ?? null : null}
              month={hasWealth ? walletPeriods.find((p) => p.key === '1M') ?? null : null}
              privacyMode={privacyMode}
            />
            <GoldPriceCard />
          </div>
        </div>
        <AllocationCard
          data={allocation}
          loading={!ready}
          hasWealth={hasWealth}
          privacyMode={privacyMode}
        />
      </div>

      {/* Cash flow + goals */}
      <div className="contents lg:grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <CashflowCard
            loading={!cashflowDataKnown}
            income={monthIncome}
            expense={monthExpense}
            saved={savedThisMonth}
            savingsRate={savingsRate}
            trend={monthlyTrend}
            hasTransactions={transactions.length > 0}
            privacyMode={privacyMode}
          />
        </div>
        <GoalsCard
          goals={goals}
          netWorth={netWorthReady ? netWorth : 0}
          loading={!goalsDataKnown}
          privacyMode={privacyMode}
        />
      </div>

      {/* Recent transactions + top holdings */}
      <div className="contents lg:grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <RecentTransactionsCard rows={recentTransactions} loading={!cashflowDataKnown} privacyMode={privacyMode} />
        </div>
        <div className="-order-1 lg:contents">
          <TopHoldingsCard rows={topHoldings} loading={!ready} privacyMode={privacyMode} />
        </div>
      </div>

      <PriceUpdatedLine />

      {/* PDF Export Modal — renders its own live preview of the report internally */}
    </div>
  );
}

/* ------------------------------------------------------------------------ */

function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number);
  return formatLocaleDate(new Date(y, m - 1, 1), 'en-IN', { month: 'short' });
}

function shortDate(iso: string) {
  return formatDate(iso) || iso;
}

function ChartTooltip({
  active,
  payload,
  label,
  privacyMode,
  labels,
}: {
  active?: boolean;
  payload?: { name?: string; dataKey?: string | number; value?: number; color?: string }[];
  label?: string;
  privacyMode: boolean;
  labels?: Record<string, string>;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 shadow-lg text-xs">
      <p className="text-muted font-medium mb-1">{label}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 text-ink">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted">{labels?.[String(p.dataKey)] ?? p.name}</span>
          <span className="font-numeric ml-auto pl-3">
            {privacyMode ? PRIVACY_DOTS : maskAmount(Number(p.value ?? 0), 'INR', false, { fractionDigits: 0 })}
          </span>
        </p>
      ))}
    </div>
  );
}

type Range = '3M' | '6M' | '1Y' | 'ALL';

/** Coloured Goals / Report glyphs for the phone quick-action row (the other two stay plain line icons). */
function GoalsGlyph() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
      <circle cx="12" cy="14" r="9.5" fill="#fff" stroke="#e2402f" strokeWidth="1.6" />
      <circle cx="12" cy="14" r="6.2" fill="#e2402f" />
      <circle cx="12" cy="14" r="3.6" fill="#fff" />
      <circle cx="12" cy="14" r="1.7" fill="#e2402f" />
      <path d="M12 14 21 5" stroke="#2f6fd6" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="21.5" cy="4.5" r="2.4" fill="#2f6fd6" />
    </svg>
  );
}
function ReportGlyph() {
  return (
    <svg width="24" height="26" viewBox="0 0 24 26" aria-hidden>
      <path d="M4 1.5h11l6 6V23a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 23V3A1.5 1.5 0 0 1 4 1.5Z" fill="#f4f6fa" stroke="#c9d0dc" strokeWidth="1.2" />
      <path d="M15 1.5v4.5a1.5 1.5 0 0 0 1.5 1.5H21" fill="#dfe5ee" stroke="#c9d0dc" strokeWidth="1.2" />
      <path d="M7 12.5h10M7 16h10M7 19.5h6" stroke="#3b82f6" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Tooltip for the Net worth over time chart. Unlike the generic
 *  ChartTooltip above, this also looks up the *previous* real history
 *  point (by date, in the currently-displayed series) so it can show the
 *  change and % change since that point — recharts only hands the
 *  tooltip renderer the hovered point itself. */
function NetWorthTooltip({
  active,
  payload,
  label,
  privacyMode,
  data,
}: {
  active?: boolean;
  payload?: readonly unknown[];
  label?: string;
  privacyMode: boolean;
  data: Snapshot[];
}) {
  if (!active || !payload?.length) return null;
  const idx = data.findIndex((d) => d.date === label);
  const point = idx >= 0 ? data[idx] : null;
  if (!point) return null;
  const prev = idx > 0 ? data[idx - 1] : null;
  const change = prev ? point.netWorth - prev.netWorth : null;
  const changePct = prev && prev.netWorth !== 0 ? ((change as number) / prev.netWorth) * 100 : null;

  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5 shadow-lg text-xs min-w-[168px]">
      <p className="text-muted font-medium mb-1.5">{formatDate(point.date)}</p>
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted">Net worth</span>
        <span className="font-numeric font-semibold text-ink">
          {privacyMode ? PRIVACY_DOTS : formatPreciseCurrency(point.netWorth)}
        </span>
      </div>
      {change !== null && (
        <div className="flex items-center justify-between gap-3 mt-1.5 pt-1.5 border-t border-line-soft">
          <span className="text-muted">Change</span>
          <span className={`font-numeric font-medium ${change >= 0 ? 'text-positive' : 'text-negative'}`}>
            {privacyMode
              ? PRIVACY_DOTS
              : `${formatSignedCurrency(change, 'INR', 0)}${changePct !== null ? ` (${formatPercentMagnitude(changePct, 1)})` : ''}`}
          </span>
        </div>
      )}
    </div>
  );
}

/** Lives inside the chart purely to report the plot area (the pixel box the
 *  line is drawn in) so taps can be mapped to a data point without relying on
 *  recharts' own click state — which is built from hover and is unreliable on
 *  touch screens. */
function PlotAreaProbe({ areaRef }: { areaRef: { current: { x: number; width: number } | null } }) {
  const area = usePlotArea();
  areaRef.current = area ? { x: area.x, width: area.width } : null;
  return null;
}

function NetWorthOverTimeCard({
  privacyMode,
  ready,
  liveNetWorth,
  history,
}: {
  privacyMode: boolean;
  /** True once live prices are in. Until then today's point is hidden: the saved one can be stale or wrong. */
  ready: boolean;
  /** Net worth computed from live prices right now — used for today's point so the chart matches the cards. */
  liveNetWorth: number;
  /** One profile's rebuilt history. Without it the chart uses the saved household snapshots. */
  history?: Snapshot[];
}) {
  // History comes from the `snapshots` collection (saved automatically each day by
  // useAutoNetWorthHistory, or by the manual "Take Snapshot" button), plus today's live point.
  const savedSnapshots = useSnapshotsStore((s) => s.snapshots);
  const snapshots = history ?? savedSnapshots;
  const [range, setRange] = useState<Range>('3M');
  const pin = usePinnedTooltip();
  const plotAreaRef = useRef<{ x: number; width: number } | null>(null);

  const allHistory = useMemo(() => {
    const sorted = [...snapshots].sort((a: Snapshot, b: Snapshot) => a.date.localeCompare(b.date));
    // Collapse multiple entries saved on the same day down to the latest
    // one, so re-saving mid-day never draws a misleading near-vertical
    // jump or repeats an x-axis label.
    const byDate = new Map<string, Snapshot>();
    for (const s of sorted) byDate.set(s.date, s);
    // Today's saved point can be stale (or was saved from a bad price), so it
    // never shows while live prices are still loading, and once they are in,
    // it is the live net worth — the same number the cards show.
    const today = toIsoDate();
    const todaySaved = byDate.get(today);
    if (!ready) byDate.delete(today);
    else if (Number.isFinite(liveNetWorth)) {
      // No snapshot saved yet today? Still end the line at the live value, so the
      // chart's last point is always the current net worth, not an older day's.
      byDate.set(today, {
        ...(todaySaved ?? { id: `live-${today}`, date: today, totalAssets: liveNetWorth, totalLiabilities: 0 }),
        netWorth: liveNetWorth,
      });
    }
    // Every saved day is shown as saved, so real highs show up. The one exception is a Saturday point
    // the server estimated from an out-of-date portfolio copy that its neighbours clearly contradict.
    return dropBadAutoSnapshots([...byDate.values()]);
  }, [snapshots, ready, liveNetWorth]);

  const data = useMemo(() => {
    if (range === 'ALL') return allHistory;
    const months = range === '3M' ? 3 : range === '6M' ? 6 : 12;
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - months);
    const iso = toIsoDate(cutoff);
    return allHistory.filter((s) => s.date >= iso);
  }, [allHistory, range]);

  // 52-week and all-time high / low of net worth. They always use the full saved history, so they
  // stay the same whichever range (3M / 6M / 1Y / All) is selected above.
  const extremes = useMemo(() => {
    if (allHistory.length < 2) return null;
    const pick = (rows: Snapshot[]) => {
      let hi = rows[0];
      let lo = rows[0];
      for (const r of rows) {
        if (r.netWorth > hi.netWorth) hi = r;
        if (r.netWorth < lo.netWorth) lo = r;
      }
      return { hi, lo };
    };
    const cutoff = new Date();
    cutoff.setFullYear(cutoff.getFullYear() - 1);
    const cutoffIso = toIsoDate(cutoff);
    const lastYear = allHistory.filter((s) => s.date >= cutoffIso);
    return {
      all: pick(allHistory),
      year: lastYear.length > 0 ? pick(lastYear) : null,
      // When history is shorter than a year the "52-week" range is really "since the first day".
      yearSince: allHistory[0].date > cutoffIso ? allHistory[0].date : null,
      current: allHistory[allHistory.length - 1].netWorth,
    };
  }, [allHistory]);

  // Chart points on a real time axis (x = the day in ms). The axis covers the chosen range
  // (3M / 6M / 1Y back from today), not just the span of the saved history, so each button
  // shows a different timeline; with less history than the range the line starts part-way
  // along. "All" runs from the first saved day.
  const series = useMemo(() => data.map((d) => ({ ...d, t: isoToMs(d.date) })), [data]);
  const xAxisInfo = useMemo(() => {
    if (series.length === 0) return { min: 0, max: 1, ticks: [] as number[] };
    const lo = series[0].t;
    const hi = series[series.length - 1].t;
    let start = lo;
    if (range !== 'ALL') {
      const d = new Date();
      d.setMonth(d.getMonth() - (range === '3M' ? 3 : range === '6M' ? 6 : 12));
      start = Math.min(lo, isoToMs(toIsoDate(d)));
    }
    const min = lo === hi && start === lo ? lo - DAY_MS : start;
    const max = lo === hi ? hi + DAY_MS : hi;
    return { min, max, ticks: niceTimeTicks(min, max, 6) };
  }, [series, range]);

  // Pixel x (relative to the chart box) → nearest data point, or null when the
  // pointer is outside the plot (e.g. on the y-axis labels).
  const pointAt = (clientX: number, box: DOMRect) => {
    const area = plotAreaRef.current;
    if (!area || data.length === 0 || area.width <= 0) return null;
    const relX = clientX - box.left;
    if (relX < area.x - 8 || relX > area.x + area.width + 8) return null;
    const ratio = Math.min(Math.max((relX - area.x) / area.width, 0), 1);
    // Pointer position -> time -> nearest saved day (the axis is a real time scale).
    const span = xAxisInfo.max - xAxisInfo.min;
    const tAt = xAxisInfo.min + ratio * span;
    let idx = 0;
    for (let i = 1; i < series.length; i++) {
      if (Math.abs(series[i].t - tAt) < Math.abs(series[idx].t - tAt)) idx = i;
    }
    const x = span > 0 ? area.x + ((series[idx].t - xAxisInfo.min) / span) * area.width : area.x + area.width / 2;
    return { label: data[idx].date, x };
  };

  // Mouse click → nearest data point (toggles). Touch is handled by the
  // pointer handlers below so a finger can also be dragged along the line.
  const justTouchedRef = useRef(false);
  const handleChartTap = (e: ReactMouseEvent<HTMLDivElement>) => {
    // Taps on the pinned tooltip itself are handled by its own onClick (close).
    if ((e.target as HTMLElement).closest('[data-pinned-tip]')) return;
    // Touch is handled entirely by the pointer handlers. Ignoring touch clicks here
    // stops a stray one (e.g. the last tap on the PIN pad landing on the chart as
    // the lock screen closes) from pinning a value nobody touched.
    if (isTouchDevice() || (e.nativeEvent as PointerEvent).pointerType === 'touch') return;
    // The click that follows a touch was already handled on pointer up.
    if (justTouchedRef.current) {
      justTouchedRef.current = false;
      return;
    }
    const pt = pointAt(e.clientX, e.currentTarget.getBoundingClientRect());
    if (!pt) {
      pin.hidePinned();
      return;
    }
    pin.setPinned((prev) => (prev?.label === pt.label ? null : pt));
  };

  // Touch / pen: the values show only while the finger is on the chart. Press
  // (or start sliding sideways) to see a point's values, slide to move along the
  // line, and lift the finger to hide them again. A quick tap flashes the value
  // for a moment. Vertical swipes scroll the page (touch-action: pan-y); the
  // browser then cancels the gesture and nothing is shown, so scrolling stays smooth.
  const dragRef = useRef<{
    startX: number;
    startY: number;
    pointerId: number;
    scrubbing: boolean;
    shown: boolean;
  } | null>(null);
  const rafRef = useRef(0);
  const holdRef = useRef(0);
  const hideRef = useRef(0);
  const latestXRef = useRef(0);
  const clearTimers = () => {
    cancelAnimationFrame(rafRef.current);
    window.clearTimeout(holdRef.current);
    rafRef.current = 0;
    holdRef.current = 0;
  };
  useEffect(() => () => { clearTimers(); window.clearTimeout(hideRef.current); }, []);

  const showAt = (clientX: number, el: HTMLElement) => {
    const pt = pointAt(clientX, el.getBoundingClientRect());
    if (pt) pin.setPinned((prev) => (prev?.label === pt.label && prev.x === pt.x ? prev : pt));
    return pt;
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('[data-pinned-tip]')) return;
    justTouchedRef.current = true;
    window.clearTimeout(hideRef.current);
    const drag = { startX: e.clientX, startY: e.clientY, pointerId: e.pointerId, scrubbing: false, shown: false };
    dragRef.current = drag;
    latestXRef.current = e.clientX;
    const el = e.currentTarget;
    // Show after a short press so a swipe that is really a scroll never flashes it.
    holdRef.current = window.setTimeout(() => {
      holdRef.current = 0;
      if (dragRef.current !== drag) return;
      drag.shown = !!showAt(latestXRef.current, el);
    }, 120);
  };
  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || e.pointerType === 'mouse') return;
    latestXRef.current = e.clientX;
    if (!drag.scrubbing) {
      const dx = Math.abs(e.clientX - drag.startX);
      const dy = Math.abs(e.clientY - drag.startY);
      if (dx < 6 || dx < dy) return; // not (yet) a sideways drag
      drag.scrubbing = true;
      try { e.currentTarget.setPointerCapture(drag.pointerId); } catch { /* ignore */ }
    }
    // At most one state update per frame, however fast the finger moves.
    if (rafRef.current) return;
    const el = e.currentTarget;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      if (dragRef.current === drag) drag.shown = !!showAt(latestXRef.current, el) || drag.shown;
    });
  };
  const handlePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || e.pointerType === 'mouse') return;
    const wasPending = holdRef.current !== 0;
    clearTimers();
    window.clearTimeout(hideRef.current);
    if (e.type === 'pointerup' && wasPending && !drag.scrubbing) {
      // Quick tap: flash the value briefly, then hide it.
      if (showAt(e.clientX, e.currentTarget)) hideRef.current = window.setTimeout(pin.hidePinned, 1200);
    } else {
      pin.hidePinned(); // finger lifted (or the browser took over to scroll)
    }
    window.setTimeout(() => { justTouchedRef.current = false; }, 400);
  };

  const first = data[0];
  const last = data[data.length - 1];
  // While a point is pinned / being dragged, the figure above the chart follows it.
  const selected = pin.pinned ? data.find((d) => d.date === pin.pinned!.label) : undefined;
  const shown = selected ?? last;
  const isDown = data.length >= 2 && last.netWorth - first.netWorth < 0;
  const lineColor = isDown ? chart.negative : chart.primary;
  const fillColor = isDown ? chart.negativeSoft : chart.primarySoft;

  // Y-axis: the gridlines/labels sit exactly on the data's real LOW and HIGH
  // (plus evenly spaced ones between), with a little room above and below so
  // the line is never clipped. Not forced to start at 0, so real movement is
  // legible, but a floor on the span stops a handful of rupees of noise between
  // snapshots from being stretched into a dramatic-looking cliff.
  const yAxis = useMemo((): { domain: [number, number]; ticks: number[] } | undefined => {
    if (data.length === 0) return undefined;
    const values = data.map((d) => d.netWorth);
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    const mid = (lo + hi) / 2 || 1;
    // 0.5% floor so day-to-day market volatility is visible instead of being
    // flattened into a straight line.
    const minSpan = Math.max(Math.abs(mid) * 0.005, 1);
    if (hi - lo < minSpan) {
      lo = mid - minSpan / 2;
      hi = mid + minSpan / 2;
    }
    const pad = (hi - lo) * 0.08;
    const ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * i) / 3);
    return { domain: [lo - pad, hi + pad], ticks };
  }, [data]);
  // The line used to leave the left of the chart empty when history starts part-way into the range
  // (e.g. 3M with the first snapshot on 8 Sept). Pad that stretch with a flat baseline at the bottom of
  // the axis, rising to the first real point. Padding is drawing-only: hover, pinning and the figure
  // above the chart still use the real snapshots (`series`).
  const plotSeries = useMemo(() => {
    if (series.length === 0 || !yAxis) return series;
    const firstT = series[0].t;
    if (xAxisInfo.min >= firstT) return series;
    const base = yAxis.ticks[0];
    const pad = (t: number) => ({ t, netWorth: base, pad: true as const });
    const rampStart = Math.max(xAxisInfo.min, firstT - DAY_MS);
    return [pad(xAxisInfo.min), ...(rampStart > xAxisInfo.min ? [pad(rampStart)] : []), ...series];
  }, [series, yAxis, xAxisInfo]);
  // Axis labels keep 2 decimals in lakhs (₹1.67L, not ₹1.7L) so the high and
  // low read as the real figures.
  const formatNetWorthTick = (v: number) => {
    if (privacyMode) return PRIVACY_DOTS;
    const abs = Math.abs(v);
    if (abs >= 1e5 && abs < 1e7) return `${v < 0 ? '-' : ''}₹${(abs / 1e5).toFixed(2).replace(/\.?0+$/, '')}L`;
    if (abs >= 1e7 && abs < 1e12) return `${v < 0 ? '-' : ''}₹${(abs / 1e7).toFixed(2).replace(/\.?0+$/, '')}Cr`;
    return formatAxisAmount(v);
  };

  return (
    <Card padding="lg" className="h-full">
      <CardHeader
        title="Net worth over time"
        actions={
          allHistory.length >= 2 ? (
            <SegmentedControl<Range>
              size="sm"
              value={range}
              onChange={setRange}
              items={[
                { key: '3M', label: '3M' },
                { key: '6M', label: '6M' },
                { key: '1Y', label: '1Y' },
                { key: 'ALL', label: 'All' },
              ]}
            />
          ) : undefined
        }
      />

      {!ready ? (
        <div className="nw-chart-skeleton" aria-busy="true" aria-label="Loading net worth chart">
          <Skeleton className="h-4 w-44 mb-3" />
          <div className="relative h-[220px] rounded-xl overflow-hidden">
            <Skeleton className="absolute inset-0 h-full w-full rounded-xl opacity-60" />
            <svg className="absolute inset-0 h-full w-full text-slate-300 dark:text-slate-600" viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden>
              <path d="M0 95 C40 90 60 60 100 62 S160 50 200 40 S260 20 300 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" strokeDasharray="4 6" />
            </svg>
          </div>
        </div>
      ) : (
      <div className="nw-chart-in">
      {data.length > 0 && (
        <div className="flex items-baseline gap-2 mb-3">
          <span className="text-xs text-muted">
            {selected ? 'Selected' : data.length === 1 ? 'Only data point' : 'Latest'} · {formatDate(shown.date)}
          </span>
          <span className="font-numeric text-lg font-semibold text-ink">
            {!ready && !selected ? <LoadingDots /> : privacyMode ? PRIVACY_DOTS : formatPreciseCurrency(shown.netWorth)}
          </span>
        </div>
      )}

      {data.length === 0 ? (
        <EmptyState
          compact
          icon={<TrendingUp size={18} />}
          title="No history yet"
          description="Your net-worth history will appear here as you build your financial timeline."
        />
      ) : (
        <div
          className="h-[220px] -ml-2 relative cursor-pointer select-none"
          style={{ touchAction: 'pan-y', WebkitTapHighlightColor: 'transparent', WebkitUserSelect: 'none' }}
          ref={pin.containerRef}
          onClick={handleChartTap}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={plotSeries} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
              <PlotAreaProbe areaRef={plotAreaRef} />
              <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={[xAxisInfo.min, xAxisInfo.max]}
                ticks={xAxisInfo.ticks}
                tickFormatter={makeTickFormatter(xAxisInfo.min, xAxisInfo.max)}
                tick={chart.tick}
                axisLine={false}
                tickLine={false}
                padding={{ left: 4, right: 12 }}
              />
              <YAxis
                tickFormatter={formatNetWorthTick}
                tick={chart.tick}
                axisLine={false}
                tickLine={false}
                width={56}
                domain={yAxis?.domain ?? ['auto', 'auto']}
                ticks={yAxis?.ticks}
                allowDecimals={false}
              />
              {/* Recharts' own cursor/active dot follow its hover state, which a
                  finger doesn't drive reliably. So they're off whenever a point is
                  pinned or on touch devices, and the pinned point gets its own
                  line + dot below, so what's highlighted always matches the value
                  shown above the chart. */}
              <Tooltip
                cursor={pin.pinned || isTouchDevice() ? false : chart.tooltip.cursor}
                content={(p) =>
                  pin.pinned || isTouchDevice() || (p.payload?.[0]?.payload as { pad?: boolean } | undefined)?.pad ? null : (
                    <NetWorthTooltip
                      active={p.active}
                      payload={p.payload}
                      label={(p.payload?.[0]?.payload as { date?: string } | undefined)?.date}
                      privacyMode={privacyMode}
                      data={data}
                    />
                  )
                }
              />
              <Area
                type="monotone"
                dataKey="netWorth"
                stroke={lineColor}
                strokeWidth={2}
                fill={fillColor}
                dot={(dp: { cx?: number; cy?: number; index?: number; payload?: { pad?: boolean } }) => {
                  if (dp.payload?.pad || dp.cx === undefined || dp.cy === undefined) return <g key={`pad-${dp.index}`} />;
                  // Last point of the line: a live, blinking dot (pulsing ring + softly blinking core).
                  if (dp.index === plotSeries.length - 1) {
                    return (
                      <g key="nw-live-dot" className="nw-live-dot" pointerEvents="none">
                        <circle className="nw-live-ring" cx={dp.cx} cy={dp.cy} r={5} fill={lineColor} />
                        <circle className="nw-live-core" cx={dp.cx} cy={dp.cy} r={4.5} strokeWidth={2} stroke="var(--color-surface)" fill={lineColor} />
                      </g>
                    );
                  }
                  if (data.length > 6) return <g key={`dot-${dp.index}`} />;
                  return <circle key={`dot-${dp.index}`} cx={dp.cx} cy={dp.cy} r={4} strokeWidth={2} stroke="var(--color-surface)" fill={lineColor} />;
                }}
                activeDot={
                  pin.pinned || isTouchDevice()
                    ? false
                    : { r: 5, strokeWidth: 2, stroke: 'var(--color-surface)', fill: lineColor }
                }
                isAnimationActive={data.length > 1}
              />
              {selected && (
                <ReferenceLine
                  x={isoToMs(selected.date)}
                  stroke={chart.tooltip.cursor.stroke}
                  strokeWidth={1}
                  ifOverflow="visible"
                />
              )}
              {selected && (
                <ReferenceDot
                  x={isoToMs(selected.date)}
                  y={selected.netWorth}
                  r={5}
                  fill={lineColor}
                  stroke="var(--color-surface)"
                  strokeWidth={2}
                  ifOverflow="visible"
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
          {pin.pinned && (
            <PinnedChartTooltip containerRef={pin.containerRef} x={pin.pinned.x} onHide={pin.hidePinned}>
              <NetWorthTooltip
                active
                payload={[{}]}
                label={pin.pinned.label}
                privacyMode={privacyMode}
                data={data}
              />
            </PinnedChartTooltip>
          )}
        </div>
      )}
      {data.length > 0 && extremes && (
        <div className="mt-4 pt-4 border-t border-line-soft grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
          {extremes.year && (
            <NetWorthRange
              title="52-week range"
              note={extremes.yearSince ? `Since ${formatDate(extremes.yearSince)}` : undefined}
              low={extremes.year.lo}
              high={extremes.year.hi}
              current={extremes.current}
              privacyMode={privacyMode}
            />
          )}
          <NetWorthRange
            title="All-time range"
            low={extremes.all.lo}
            high={extremes.all.hi}
            current={extremes.current}
            privacyMode={privacyMode}
          />
        </div>
      )}
      </div>
      )}
    </Card>
  );
}

/** Low ... High bar for the Net worth chart: where today's net worth sits between the lowest and highest saved day. */
function NetWorthRange({
  title,
  note,
  low,
  high,
  current,
  privacyMode,
}: {
  title: string;
  note?: string;
  low: Snapshot;
  high: Snapshot;
  current: number;
  privacyMode: boolean;
}) {
  const span = high.netWorth - low.netWorth;
  const pct = span > 0 ? Math.min(100, Math.max(0, ((current - low.netWorth) / span) * 100)) : 50;
  const atHigh = span > 0 && current >= high.netWorth;
  const fromHigh = high.netWorth > 0 ? ((current - high.netWorth) / high.netWorth) * 100 : 0;
  const money = (v: number) => (privacyMode ? PRIVACY_DOTS : formatPreciseCurrency(v).replace(/\.00$/, ''));
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <p className="text-xs font-semibold text-ink">{title}</p>
        <p className="text-[11px] text-muted truncate">
          {note ?? (privacyMode ? '' : atHigh ? 'At a new high' : `${Math.abs(fromHigh).toFixed(1)}% below the high`)}
        </p>
      </div>
      <div className="relative h-1.5 rounded-full bg-gradient-to-r from-red-400/70 via-amber-300/70 to-emerald-500/80">
        <span
          className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-surface shadow-sm"
          style={{ left: `${pct}%`, borderColor: 'var(--color-ink, #0f172a)' }}
          aria-label={`Current net worth is ${pct.toFixed(0)}% of the way from the low to the high`}
        />
      </div>
      <div className="mt-2.5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] text-muted">Low</p>
          <p className="font-numeric text-sm font-semibold text-red-500 truncate">{money(low.netWorth)}</p>
          <p className="text-[11px] text-muted">{formatDate(low.date)}</p>
        </div>
        <div className="min-w-0 text-right">
          <p className="text-[11px] text-muted">High</p>
          <p className="font-numeric text-sm font-semibold text-emerald-600 dark:text-emerald-400 truncate">{money(high.netWorth)}</p>
          <p className="text-[11px] text-muted">{formatDate(high.date)}</p>
        </div>
      </div>
    </div>
  );
}

function AllocationCard({
  data,
  loading,
  hasWealth,
  privacyMode,
}: {
  data: { key: string; label: string; color: string; value: number }[];
  loading: boolean;
  hasWealth: boolean;
  privacyMode: boolean;
}) {
  const sum = data.reduce((s, d) => s + d.value, 0);
  const [active, setActive] = useState<string | null>(null);
  // Mirror the rings: biggest first, and anything past the 5th folds into one "Other" row (matches maxRings=6).
  const legend = (() => {
    const sorted = [...data].filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
    if (sorted.length <= 6) return sorted;
    const rest = sorted.slice(5).reduce((s, d) => s + d.value, 0);
    return [...sorted.slice(0, 5), { key: '__other', label: 'Other', color: '#94a3b8', value: rest }];
  })();
  return (
    <Card padding="lg" className="h-full">
      <CardHeader
        title="Asset allocation"
        description="By asset category"
        actions={
          <Link to="/wealth?tab=allocation" className="text-[13px] font-medium text-primary-ink hover:underline">
            Details
          </Link>
        }
      />
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-36 w-36 rounded-full mx-auto" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ) : !hasWealth || data.length === 0 ? (
        <EmptyState
          compact
          icon={<Wallet size={18} />}
          title="No assets yet"
          description="Add holdings to see how your wealth is spread out."
          action={
            <Link to="/wealth" className="text-[13px] font-medium text-primary-ink hover:underline">
              Add an asset
            </Link>
          }
        />
      ) : (
        <div>
          <ConcentricRings
            items={data}
            size={176}
            maxRings={6}
            activeKey={active}
            onActiveChange={setActive}
            centerExtra={(r) => (privacyMode ? PRIVACY_DOTS : maskAmount(r.value, 'INR', false, { fractionDigits: 0 }))}
            formatPercent={(p) => (privacyMode ? PRIVACY_DOTS : `${p >= 10 ? p.toFixed(0) : p.toFixed(1)}%`)}
          />
          <ul
            className="mt-4 space-y-2"
            onMouseLeave={() => setActive(null)}
            // Touch: the row highlights while pressed and clears when the finger lifts.
            onPointerUp={(e) => { if (e.pointerType !== 'mouse') window.setTimeout(() => setActive(null), 250); }}
            onPointerCancel={(e) => { if (e.pointerType !== 'mouse') setActive(null); }}
          >
            {legend.map((d) => (
              <li
                key={d.key}
                onMouseEnter={() => setActive(d.key)}
                onPointerDown={(e) => { if (e.pointerType !== 'mouse') setActive(d.key); }}
                className={`flex items-center gap-2.5 text-sm transition-opacity ${active && active !== d.key ? 'opacity-40' : ''}`}
              >
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: d.color }} />
                <span className="text-ink-2 truncate flex-1">{d.label}</span>
                <span className="font-numeric font-medium text-ink">{(privacyMode ? PRIVACY_DOTS : `${sum > 0 ? ((d.value / sum) * 100).toFixed(1) : '0.0'}%`)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function CashflowCard({
  loading,
  income,
  expense,
  saved,
  savingsRate,
  trend,
  hasTransactions,
  privacyMode,
}: {
  loading: boolean;
  income: number;
  expense: number;
  saved: number;
  savingsRate: number | null;
  trend: { month: string; label: string; income: number; expense: number }[];
  hasTransactions: boolean;
  privacyMode: boolean;
}) {
  const m = (v: number) => (privacyMode ? PRIVACY_DOTS : maskAmount(v, 'INR', false, { fractionDigits: 0 }));
  return (
    <Card padding="lg" className="h-full">
      <CardHeader
        title="Income & expenses"
        description="This month, with the last six months for context"
        actions={
          <Link to="/transactions" className="text-[13px] font-medium text-primary-ink hover:underline">
            View all
          </Link>
        }
      />
      {loading ? (
        <Skeleton className="h-48 w-full" />
      ) : !hasTransactions ? (
        <EmptyState
          compact
          icon={<Receipt size={18} />}
          title="No income or spending logged yet"
          description="Log an income or expense with Add to see your cash flow here."
        />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div>
              <p className="text-xs text-muted">Income</p>
              <p className="font-numeric text-base font-semibold text-positive mt-0.5">{m(income)}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Expenses</p>
              <p className="font-numeric text-base font-semibold text-ink mt-0.5">{m(expense)}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Saved</p>
              <p className={`font-numeric text-base font-semibold mt-0.5 ${saved >= 0 ? 'text-ink' : 'text-negative'}`}>
                {m(saved)}
                {savingsRate !== null && (
                  <span className="ml-1.5 text-xs font-medium text-muted">{(privacyMode ? PRIVACY_DOTS : `${savingsRate.toFixed(0)}%`)}</span>
                )}
              </p>
            </div>
          </div>
          {trend.length > 1 && (
            <div className="h-[190px] -ml-2 relative">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={trend}
                  margin={{ top: 4, right: 4, left: 0, bottom: 0 }}
                  barGap={3}
                >
                  <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={chart.tick} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v: number) => (privacyMode ? PRIVACY_DOTS : formatAxisAmount(v))}
                    tick={chart.tick}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--color-surface-hover)' }}
                    content={(p) => (
                      <ChartTooltip
                        {...(p as object)}
                        privacyMode={privacyMode}
                        labels={{ income: 'Income', expense: 'Expenses' }}
                      />
                    )}
                  />
                  <Bar dataKey="income" fill={chart.primary} radius={[3, 3, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                  <Bar dataKey="expense" fill="#d6b06b" radius={[3, 3, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function GoalsCard({
  goals,
  netWorth,
  loading,
  privacyMode,
}: {
  goals: Goal[];
  netWorth: number;
  loading: boolean;
  privacyMode: boolean;
}) {
  return (
    <Card padding="lg" className="h-full flex flex-col">
      <CardHeader
        title="Goals"
        description={goals.length > 0 ? `${goals.length} ${goals.length === 1 ? 'goal' : 'goals'} in progress` : undefined}
        actions={
          <Link to="/essentials?tab=goals" className="text-[13px] font-medium text-primary-ink hover:underline">
            Manage
          </Link>
        }
      />
      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : goals.length === 0 ? (
        <EmptyState
          compact
          icon={<Target size={18} />}
          title="No goals yet"
          description="Set a target to track your progress here."
          action={
            <Link to="/essentials?tab=goals" className="text-[13px] font-medium text-primary-ink hover:underline">
              Add a goal
            </Link>
          }
        />
      ) : (
        <>
          <ul className="space-y-5">
            {goals.slice(0, 4).map((g) => {
              // Same rule as the Goals tab: every goal's progress follows live
              // net worth (never a stale manual entry).
              const current = Math.max(0, netWorth);
              const pct = g.targetAmount > 0 ? Math.min(100, Math.max(0, Math.round((current / g.targetAmount) * 100))) : 0;
              const remaining = Math.max(0, g.targetAmount - current);
              return (
                <li key={g.id}>
                  <div className="flex items-center gap-4">
                    <ProgressRing percent={pct} size={64} stroke={8}>
                      {privacyMode ? PRIVACY_DOTS : `${pct}%`}
                    </ProgressRing>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink truncate">{g.name}</p>
                      <p className="text-xs text-muted mt-0.5 font-numeric font-normal">
                        {privacyMode ? PRIVACY_DOTS : `${maskAmount(current, g.currency, false, { fractionDigits: 0 })} of ${maskAmount(g.targetAmount, g.currency, false, { fractionDigits: 0 })}`}
                      </p>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-line overflow-hidden" aria-hidden="true">
                        <div className="h-full rounded-full bg-brand-600" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-[11px] text-muted mt-1.5 font-numeric font-normal">
                        {remaining > 0
                          ? (privacyMode ? PRIVACY_DOTS : `${maskAmount(remaining, g.currency, false, { fractionDigits: 0 })} to go`)
                          : 'Goal reached'}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {/* Sits at the bottom of the card, so a card stretched to match its neighbour is not left blank. */}
          <div className="mt-auto pt-5">
            <Link
              to="/essentials?tab=goals"
              className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-line py-3 text-[13px] font-medium text-primary-ink hover:bg-surface-hover/70"
            >
              <Target size={14} />
              {goals.length >= 4 ? 'See all goals' : 'Add a goal'}
            </Link>
          </div>
        </>
      )}
    </Card>
  );
}

/** A row in Recent transactions: a saved transaction, or a buy derived from a holding's lots. */
type RecentRow = Transaction & { isBuy?: boolean };

function RecentTransactionsCard({
  rows,
  loading,
  privacyMode,
}: {
  rows: RecentRow[];
  loading: boolean;
  privacyMode: boolean;
}) {
  return (
    <Card padding="none" className="h-full overflow-hidden">
      <CardHeader
        padded
        divided
        title="Recent transactions"
        actions={
          <Link to="/transactions" className="text-[13px] font-medium text-primary-ink hover:underline">
            View all
          </Link>
        }
      />
      {loading ? (
        <div className="p-5 space-y-3">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState compact icon={<Receipt size={18} />} title="No transactions yet" description="Income and expenses you log will appear here." />
      ) : (
        <TableContainer>
          <Table>
            <THead>
              <tr>
                <Th>Date</Th>
                <Th>Category</Th>
                <Th className="hidden sm:table-cell">Note</Th>
                <Th align="right">Amount</Th>
              </tr>
            </THead>
            <TBody>
              {rows.map((t) => (
                <Tr key={t.id}>
                  <Td className="text-muted whitespace-nowrap">{shortDate(t.date)}</Td>
                  <Td className="font-medium">{t.category}</Td>
                  <Td className="hidden sm:table-cell text-muted max-w-[16rem] truncate">{t.note || '—'}</Td>
                  <Td numeric className={t.type === 'income' ? 'text-positive' : undefined}>
                    {privacyMode
                      ? PRIVACY_DOTS
                      : `${t.type === 'income' ? '+' : '−'}${maskAmount(t.amount, t.currency, false, { fractionDigits: 0 })}`}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </TableContainer>
      )}
    </Card>
  );
}

function TopHoldingsCard({
  rows,
  loading,
  privacyMode,
}: {
  rows: (ReturnType<typeof resolveAssetValues> & { asset: ReturnType<typeof useAssetsStore.getState>['assets'][number] })[];
  loading: boolean;
  privacyMode: boolean;
}) {
  return (
    <Card padding="lg" className="h-full">
      <CardHeader
        title="Top holdings"
        description="By current value"
        actions={
          <Link to="/wealth?tab=assets" className="text-[13px] font-medium text-primary-ink hover:underline inline-flex items-center gap-0.5">
            All assets <ArrowUpRight size={13} />
          </Link>
        }
      />
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          compact
          icon={<TrendingUp size={18} />}
          title="No investments yet"
          description="Stocks, funds and crypto you add show up here."
        />
      ) : (
        <ul className="divide-y divide-line-soft -my-2">
          {rows.map(({ asset, value, pnlPercent }) => (
            <li key={asset.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink truncate">{asset.name}</p>
                <p className="text-xs text-muted truncate">{ASSET_CLASS_LABELS[asset.assetClass]}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-numeric text-sm font-semibold text-ink">
                  {(privacyMode ? PRIVACY_DOTS : maskAmount(value, asset.currency, false, { fractionDigits: 0 }))}
                </p>
                {pnlPercent !== undefined && !privacyMode ? (
                  <p className={`font-numeric text-xs font-medium ${pnlPercent >= 0 ? 'text-positive' : 'text-negative'}`}>
                    <TrendArrow up={pnlPercent >= 0} className="mr-1" />
                    {formatPercentMagnitude(pnlPercent, 1)}
                  </p>
                ) : (
                  <Badge className="invisible">–</Badge>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
