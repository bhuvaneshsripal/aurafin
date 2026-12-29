import { exportSheet } from '../utils/exportSheet';
import { nextSort } from '../utils/sortCycle';
import { Fragment, Suspense, useState, useEffect, useLayoutEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent, type ReactNode, type Dispatch, type SetStateAction } from 'react';
import { useHorizontalSwipe } from '../hooks/useHorizontalSwipe';
import { setReordering } from '../hooks/useCardReorder';
import { dropRow, followPointer, restingTop, slideRows } from '../utils/rowDrag';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Layers,
  Trash2,
  Pencil,
  Copy,
  Download,
  TrendingUp,
  TrendingDown,
  ArrowLeft,
  Check,
  Search,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  Loader2,
  CheckCircle2,
  Link2Off,
  AlertTriangle,
  EyeOff,
  Eye,
  MoreVertical,
  RotateCcw,
  BarChart2,
  GripVertical,
  ListFilter,
  SlidersHorizontal,
  ArrowDown,
  ArrowUp,
  Pause,
  Play,
  PlusCircle,
  Banknote,
  Wallet,
  Camera,
  Save,
  type LucideIcon,
} from 'lucide-react';
import {
  ResponsiveContainer,
  Tooltip,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import { useAssetsStore } from '../store/assetsStore';
import { useSnapshotsStore } from '../store/snapshotsStore';
import SplitAmount from '../components/SplitAmount';
import ProfileAvatar from '../components/ProfileAvatar';
import { useLivePricesStore, resolvePreviousClose } from '../store/livePricesStore';
import { formatDate, formatLocaleDate, toIsoDate } from '../utils/date';
import { AreaGradient, ChartTooltipCard, isoToMs, liveEndDot, makeTickFormatter, niceTimeTicks, paddedDomain, DAY_MS } from '../components/ui/chartKit';
import { newId } from '../utils/id';
import LoanInsights from '../components/loan/LoanInsights';
import { isLoanKind, type LoanDetails } from '../utils/loanMath';
import { goldPricePerGram22k } from '../utils/goldPrice';
import { computeHoldingPnl, isFullySold, isInvestmentHolding, previewSaleCost } from '../utils/investmentPnl';
import { buildSectorAllocation, classifyAsset, customSectorDefs, isSectorAsset, SECTOR_BY_KEY } from '../utils/sectors';
import { addToReach, planBuckets, planStockCaps, splitAdd, splitTrim } from '../utils/rebalanceMath';
import { SINGLE_STOCK_LIMIT_PCT } from '../utils/portfolioScore';
import { useSectorProfiles } from '../hooks/useSectorProfiles';
import { useSectorTargetsStore } from '../store/sectorTargetsStore';
import { computeBreakdown, BREAKDOWN_GROUPS } from '../utils/snapshotBreakdown';
import { dropBadAutoSnapshots } from '../utils/netWorthHistory';
import { fifoMatch, summariseFy, financialYearOf, taxGroupOf, TAX_RULES } from '../utils/capitalGains';
import { useAnalyticsSettingsStore } from '../store/analyticsSettingsStore';
import { useSyncStatusStore } from '../store/syncStatusStore';
import { useLiabilitiesStore } from '../store/liabilitiesStore';
import { useAuthStore } from '../store/authStore';
import { isViewOnly } from '../utils/viewOnly';
import { useUiStore } from '../store/uiStore';
import SectorAllocationCard from '../components/SectorAllocationCard';
import SuggestInput from '../components/SuggestInput';
import MarketCapCard from '../components/MarketCapCard';
import PortfolioScoreCard from '../components/PortfolioScoreCard';
import HeaderPills from '../components/HeaderPills';
import { computeIpo } from '../utils/ipo';
import ProfileSwitcher from '../components/ProfileSwitcher';
import { motion } from 'framer-motion';
import MoveRowHint from '../components/MoveRowHint';
import PullToRefresh, { UpdatedStamp, useQuotesUpdatedAt } from '../components/PullToRefresh';
import LastUpdated from '../components/ui/LastUpdated';
import MiniPriceChart from '../components/stock/MiniPriceChart';
import { showSuccessFlash } from '../utils/successFlash';
import { useHouseholdProfilesStore, allSlotOf } from '../store/householdProfilesStore';
import { useAvatarUrl } from '../hooks/useAvatarUrl';
import { upsertDoc, removeDoc, saveWealthFilters, saveWealthFilterExtras, saveWealthSort } from '../hooks/useFirestoreSync';
import { useWealthFilterStore, type WealthExtraFilterField } from '../store/wealthFilterStore';
import { useHoldingsExport } from '../hooks/useHoldingsExport';
import ExportButton from '../components/ExportButton';
import { combineAcrossProfiles, crossProfileKeys, holdingKeys, sameStockHoldings } from '../utils/mergeHoldings';
import Modal from '../components/Modal';
import InfoTip from '../components/ui/InfoTip';
import LoadingDots from '../components/LoadingDots';
import { cn } from '../components/ui/cn';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  IconButton,
  Input,
  PageHeader,
  StatCard,
  Table,
  TableContainer,
  TBody,
  Td,
  Th,
  THead,
  Tabs,
  SegmentedControl,
  inputClasses,
  inputClassesFit,
  fieldBase,
  chart,
  DateInput,
  TrendArrow,
  ConcentricRings,
  RequiredMark,
  ContentSkeleton,
  PageSkeleton,
} from '../components/ui';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import CurrencySelect from '../components/CurrencySelect';
import CustomSelect from '../components/CustomSelect';
import IpoAllotmentActions from '../components/IpoAllotmentActions';
import { searchCurrentIpos, ipoStatusLabel, gmpHint, IPO_CATALOG, type IpoCatalogEntry } from '../utils/ipoCatalog';
import IpoListPicker from '../components/IpoListPicker';
import IpoDetailView from '../components/IpoDetailView';
import IpoBidView from '../components/IpoBidView';
import { parseBids, topBid, type IpoBid } from '../utils/ipoBid';
import IpoPanel, { IpoSummary, catalogToIpoForm, emptyIpoForm, formToIpo, ipoToForm, type IpoForm } from '../components/IpoPanel';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useHideBottomNav } from '../hooks/useHideBottomNav';
import { useSheetSwipeClose } from '../hooks/useSheetSwipeClose';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { ACCOUNT_TYPES, resolveAccountIcon, type AccountType } from '../utils/accountVisuals';
import type { Asset, AssetClass, IpoCategory, EpfDetails, PpfDetails, PropertyDetails, EsopDetails, FundDetails, DividendKind, Liability, LiabilityClass, Snapshot, Transaction } from '../types';
import { useTransactionsStore } from '../store/transactionsStore';
import { PRIVACY_DOTS, maskPreciseAmount as sharedMaskPreciseAmount, maskAmount as sharedMaskAmount, formatLocaleNumber, formatSignedCurrency as rawSignedCurrency, formatPercentMagnitude as rawPercentMagnitude } from '../utils/currency';
import { formatPreciseCurrency, formatAxisAmount, formatPercentMagnitude, formatSignedCurrency, hideNumber } from '../utils/privateFormat';
import {
  ASSET_TAXONOMY,
  LIABILITY_TAXONOMY,
  ASSET_CLASS_LABELS,
  ASSET_CLASS_TO_CATEGORY,
  LIABILITY_CLASS_LABELS,
  LIABILITY_CLASS_TO_CATEGORY,
  SYMBOL_ENABLED_CLASSES,
  DEPOSIT_LIKE_CLASSES,
  RECURRING_DEPOSIT_CLASSES,
  SIP_CLASSES,
  WEIGHT_TRACKED_CLASSES,
  MARKET_SELECTABLE_CLASSES,
  RECURRING_ELIGIBLE_CLASSES,
  COMMON_ASSET_TYPES,
  TYPE_ICONS,
  searchTypes,
  type CategoryDef,
} from '../utils/taxonomy';
import { isKnownHolding, isUnknownHolding, withDefaultKnown } from '../utils/holdingKnown';
import { SHORTCUT_HINT } from '../config/shortcuts';
import {
  resolveAssetValues,
  computeMaturityInfo,
  computeSipProgress,
  listSipInstallments,
} from '../utils/assetValues';
import {
  searchMutualFunds,
  fetchFundNavHistory,
  computeSipLiveValue,
  type MfSearchResult,
} from '../utils/mutualFunds';
import { fetchLivePrices, fetchFxRate, searchStockSymbols, shortCompanyName, type StockSearchResult } from '../utils/marketPrices';
import { buildCategoryBreakdown, type CategoryBreakdown } from '../utils/portfolioAnalytics';
import { useAnalyticsData } from './analytics/useAnalyticsData';
import CategoryBreakdownList from './analytics/CategoryBreakdown';
import { useDayChangeResetWindow } from '../utils/marketHours';
import { useUrlTab } from '../hooks/useUrlTab';
import CompanyLogo from '../components/CompanyLogo';
import { lazyWithRetry } from '../utils/lazyWithRetry';

// Wealth page only: with the eye closed, zero values are masked like every other
// figure (the shared helpers leave zeros readable on other pages).
const maskAmount = (...args: Parameters<typeof sharedMaskAmount>) =>
  args[2] ? PRIVACY_DOTS : sharedMaskAmount(...args);
const maskPreciseAmount = (...args: Parameters<typeof sharedMaskPreciseAmount>) =>
  args[2] ? PRIVACY_DOTS : sharedMaskPreciseAmount(...args);
const AnalyticsContent = lazyWithRetry(() => import('./Analytics'));
const IpoContent = lazyWithRetry(() => import('./IpoPage'));
const Trades = lazyWithRetry(() => import('./Trades'));
import { useModalBackClose } from '../hooks/useModalBackClose';
import { useUrlRestore } from '../hooks/useUrlRestore';
import { useBackState } from '../hooks/useBackState';
import WeeklyAvg from './WeeklyAvg';
import { computeBookDayChange } from '../utils/dayChange';
import { toast } from '../store/toastStore';
import {
  LivePreview,
  FundDetailsSection,
  FUND_DETAIL_CLASSES,
  EsopSection,
  PriceLevelsSection,
  DuplicateWarning,
} from '../components/assetForm/AssetFormExtras';
import EpfSection from '../components/assetForm/EpfSection';
import PpfSection from '../components/assetForm/PpfSection';
import PropertySection from '../components/assetForm/PropertySection';
import { propertyCost, rateBasedValue, summarizeProperty } from '../utils/property';
import { computePpfNow, migrateLegacyPpf, ppfMaturityDate, ppfRate, ppfStatus, yearAdvice } from '../utils/ppf';
import { inToast } from '../utils/toastGuard';
import { confirmAction } from '../store/confirmStore';

type Tab = 'assets' | 'liabilities' | 'performs' | 'weekly' | 'trades' | 'networth' | 'allocation' | 'analytics' | 'ipo';
const SORT_KEYS = ['recent', 'manual', 'name', 'qty', 'avgCost', 'perUnit', 'invested', 'value', 'pnl', 'pnlPct', 'alloc', 'dayChange'] as const;
type SortKey = 'recent' | 'manual' | 'name' | 'qty' | 'avgCost' | 'perUnit' | 'invested' | 'value' | 'pnl' | 'pnlPct' | 'alloc' | 'dayChange';
type EntryType = 'asset' | 'liability';
type NetWorthRange = '3M' | '6M' | '1Y' | 'ALL';

/** Default manual-order tie-break for holdings that have never been
 *  explicitly reordered (same `order` value, typically 0/unset) — puts
 *  Stock, ETF, SIP, Commodities, FD/RD and Cash & Savings in that fixed order (anything else follows) — this rank is
 *  consulted first, so holdings always group by asset class in this order
 *  regardless of any stored drag `order`. Within a class, the stored
 *  `order` (set by dragging or the row menu) decides relative position, so
 *  manual reordering still freely moves a holding anywhere within its own
 *  class, it just can no longer jump into a different class's block. */
const DEFAULT_ASSET_CLASS_ORDER: Partial<Record<AssetClass, number>> = {
  stock: 0,
  etf: 1,
  sip: 2,
  gold: 3,
  silver: 3,
  platinum: 3,
  other_commodity: 3,
  fixed_deposit: 4,
  recurring_deposit: 4,
  cash: 5,
};
const DEFAULT_ASSET_CLASS_ORDER_FALLBACK = 6;

/** When this holding was most recently bought (ms since epoch), for the default
 *  "Recently bought" order. Uses the newest buy-lot date (stocks/ETFs/funds, gold/silver),
 *  then the start / purchase date (deposits, property). Holdings with no dated buy fall back
 *  to when they were last saved, so a freshly added one still lands on top. */
function latestBuyTime(a: Asset): number {
  let best = 0;
  const consider = (d?: string) => {
    if (!d) return;
    const t = Date.parse(d);
    if (!Number.isNaN(t) && t > best) best = t;
  };
  a.shareLots?.forEach((l) => consider(l.date));
  a.purchaseLots?.forEach((l) => consider(l.date));
  consider(a.startDate);
  consider(a.property?.purchaseDate);
  return best || a.updatedAt || 0;
}

/** Holdings table order: asset-class rank first; within a class, anything
 *  never manually ordered (e.g. a newly added holding) comes first, newest
 *  on top, followed by manually ordered ones in their saved order. */
function compareAssetsDefault(a: Asset, b: Asset): number {
  return (
    defaultAssetClassRank(a) - defaultAssetClassRank(b) ||
    (a.order ?? -1) - (b.order ?? -1) ||
    b.updatedAt - a.updatedAt
  );
}

/** Where a brand-new holding goes. When the person has arranged that class A-Z by hand,
 *  it is slotted in alphabetically; otherwise it goes after the class's existing holdings
 *  (see handleSaveAsset), not on top. Returns the
 *  class's new sequence (including `incoming`), or null to keep the default. */
function planNewHoldingOrder(incoming: Asset, existing: Asset[]): Asset[] | null {
  const rank = defaultAssetClassRank(incoming);
  const group = existing
    .filter((a) => defaultAssetClassRank(a) === rank && !isFullySold(a))
    .sort(compareAssetsDefault);
  const byName = (a: Asset, b: Asset) => a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  // Holdings added after the last manual arrangement have no `order` yet; only
  // the arranged ones tell us whether the person keeps this class A-Z.
  const arranged = group.filter((a) => typeof a.order === 'number');
  if (arranged.length < 2 || arranged.some((a, i) => i > 0 && byName(arranged[i - 1], a) > 0)) return null;
  return [...group, incoming].sort(byName);
}

/** Common Indian/US brokers for the "Held in account" dropdown on Stock/ETF
 *  holdings — stored in the same `institution` field the Bank/Institution
 *  field already uses for deposits, so no schema change was needed. */
const COMMON_BROKERS = [
  'Zerodha',
  'Groww',
  'Upstox',
  'ICICI Direct',
  'HDFC Securities',
  'Kotak Securities',
  'Angel One',
  '5paisa',
  'Charles Schwab',
  'Fidelity',
  'Robinhood',
  'Interactive Brokers',
];

const GEOGRAPHY_OPTIONS: { value: Asset['geography']; label: string }[] = [
  { value: 'INDIA', label: 'India' },
  { value: 'USA', label: 'USA' },
  { value: 'CANADA', label: 'Canada' },
  { value: 'EUROPE', label: 'Europe' },
  { value: 'UK', label: 'UK' },
  { value: 'SINGAPORE', label: 'Singapore' },
  { value: 'JAPAN', label: 'Japan' },
  { value: 'CHINA', label: 'China' },
  { value: 'TAIWAN', label: 'Taiwan' },
  { value: 'KOREA', label: 'Korea' },
  { value: 'BRAZIL', label: 'Brazil' },
  { value: 'GLOBAL', label: 'Global' },
  { value: 'OTHER', label: 'Other' },
];
function defaultAssetClassRank(a: Asset): number {
  return DEFAULT_ASSET_CLASS_ORDER[a.assetClass] ?? DEFAULT_ASSET_CLASS_ORDER_FALLBACK;
}

/** Reads the Assets tab's Category/Type/Currency filter selection from
 *  wealthFilterStore, which useWealthFilterSync (mounted at the app root)
 *  keeps synced with users/{uid}/meta/wealthFilters — so a filter chosen on
 *  one device shows up already applied on another, instead of resetting
 *  per-device the way a plain localStorage-backed filter would. */

/**
 * Renders a weight-tracked quantity (grams) safely. Rounds to 4 decimal
 * places (0.1 mg precision) so older records saved before that rounding was
 * applied at write-time — e.g. "0.454099999999999995" from floating-point
 * addition — never render their raw float, and trims trailing zeros so
 * "5.0000" shows as "5".
 */
function formatGrams(qty: number): string {
  return (Math.round(qty * 10000) / 10000).toString();
}

export default function Wealth() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useUrlTab<Tab>(['assets', 'liabilities', 'performs', 'weekly', 'trades', 'networth', 'allocation', 'analytics', 'ipo'], 'assets');
  const [startCategoryKey, setStartCategoryKey] = useState<string | undefined>();
  // A holding opened from the Performance tab keeps the URL on ?tab=performs. Its details page is drawn by
  // AssetsTab, and once it is closed (Back / arrow) the Performance tab itself is shown again, not the Assets list.
  const [perfDismissedKey, setPerfDismissedKey] = useState<string | null>(null);
  const openedFromPerforms = tab === 'performs' && !!(location.state as { fromPerforms?: boolean } | null)?.fromPerforms && perfDismissedKey !== location.key;

  // Phones: swipe sideways to move between the tabs (Assets -> Liabilities -> Performance -> ...), and the
  // page slides in from the side it lives on (same feel as the Watchlist tabs).
  const WEALTH_TAB_ORDER: Tab[] = ['assets', 'liabilities', 'performs', 'weekly', 'trades', 'networth', 'allocation', 'analytics', 'ipo'];
  const swipeRootRef = useRef<HTMLDivElement>(null);
  const tabSlide = useRef<{ tab: Tab; idx: number; dir: 'next' | 'prev'; animate: boolean }>({
    tab,
    idx: WEALTH_TAB_ORDER.indexOf(tab),
    dir: 'next',
    animate: false,
  });
  if (tabSlide.current.tab !== tab) {
    const idx = WEALTH_TAB_ORDER.indexOf(tab);
    tabSlide.current = { tab, idx, dir: idx >= tabSlide.current.idx ? 'next' : 'prev', animate: true };
  }
  const tabSlideCls = tabSlide.current.animate ? (tabSlide.current.dir === 'next' ? 'animate-tab-slide-next' : 'animate-tab-slide-prev') : '';
  const swipeLive = useRef({ tab, blocked: false });

  const addFlow: EntryType | null =
    !isViewOnly() && searchParams.get('add') === '1'
      ? searchParams.get('entry') === 'liability'
        ? 'liability'
        : 'asset'
      : null;

  // Onboarding's "Add your assets" step hands off a chosen asset category
  // via navigation state so this page can jump straight into Step 2 of the
  // add flow instead of making the person pick the category again.
  useEffect(() => {
    const navState = location.state as { startAddAsset?: string; startStep?: 'type' | 'details' } | null;
    const startAddAsset = navState?.startAddAsset;
    if (startAddAsset) {
      // Arrived from the onboarding wizard: it is finished now.
      useAuthStore.getState().completeOnboarding();
      setStartCategoryKey(startAddAsset);
      const next = new URLSearchParams(searchParams);
      next.set('add', '1');
      next.set('entry', 'asset');
      next.set('step', navState?.startStep ?? 'details');
      next.set('cat', startAddAsset);
      navigate({ pathname: location.pathname, search: next.toString() }, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Opening the Add Asset/Liability flow pushes a fresh history entry, so the
  // browser Back button (or the flow's own Back link) steps out of it one
  // screen at a time instead of leaving the whole Wealth page.
  const openAdd = (entryType: EntryType) => {
    const next = new URLSearchParams(searchParams);
    next.set('add', '1');
    next.set('entry', entryType);
    next.set('step', 'category');
    next.delete('cat');
    next.delete('type');
    next.delete('ipo');
    next.delete('inv');
    next.delete('ipoStep');
    next.delete('bid');
    next.delete('ipoTab');
    setSearchParams(next);
  };

  const closeAdd = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('add');
    next.delete('entry');
    next.delete('step');
    next.delete('cat');
    next.delete('type');
    setSearchParams(next, { replace: true });
    setStartCategoryKey(undefined);
  };

  const handleAddAsset = () => {
    openAdd('asset');
  };

  swipeLive.current = { tab, blocked: addFlow !== null };
  useHorizontalSwipe(swipeRootRef, {
    enabled: () => !swipeLive.current.blocked,
    onSwipe: (dir) => {
      const i = WEALTH_TAB_ORDER.indexOf(swipeLive.current.tab);
      const next = WEALTH_TAB_ORDER[i + (dir === 'next' ? 1 : -1)];
      if (next) setTab(next);
    },
  });

  if (addFlow) {
    return (
      <div ref={swipeRootRef}>
      <AddWealthPage
        initialEntryType={addFlow}
        initialCategoryKey={startCategoryKey}
        onClose={closeAdd}
      />
      </div>
    );
  }

  return (
    <div ref={swipeRootRef} className="min-h-[calc(100dvh-15rem)]">
    <div key={tab} className={`space-y-4 ${tabSlideCls}`}>
      {(tab === 'assets' || openedFromPerforms) && (
        <AssetsTab
          tab={tab}
          setTab={setTab}
          onAdd={handleAddAsset}
          onHoldingClosed={openedFromPerforms ? () => setPerfDismissedKey(location.key) : undefined}
        />
      )}
      {tab === 'liabilities' && (
        <LiabilitiesTab tab={tab} setTab={setTab} onAdd={() => openAdd('liability')} />
      )}
      {tab === 'performs' && !openedFromPerforms && <PerformsTab tab={tab} setTab={setTab} />}
      {tab === 'weekly' && <WeeklyAvg tabNav={<TabNav tab={tab} setTab={setTab} />} />}
      {tab === 'trades' && (
        <Suspense fallback={<PageSkeleton />}>
          <Trades tabNav={<TabNav tab={tab} setTab={setTab} />} />
        </Suspense>
      )}
      {tab === 'networth' && <NetWorthTab tab={tab} setTab={setTab} />}
      {tab === 'allocation' && <AllocationTab tab={tab} setTab={setTab} />}
      {tab === 'analytics' && <AnalyticsTab tab={tab} setTab={setTab} />}
      {tab === 'ipo' && <IpoTabPage tab={tab} setTab={setTab} />}
    </div>
    </div>
  );
}

/** Full-page "Add Asset / Add Liability" flow: Step 1 picks a type, Step 2 fills in details. */
function AddWealthPage({
  initialEntryType,
  initialCategoryKey,
  onClose,
}: {
  initialEntryType: EntryType;
  initialCategoryKey?: string;
  onClose: () => void;
}) {
  const user = useAuthStore((s) => s.user);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const [searchParams, setSearchParams] = useSearchParams();

  const entryType: EntryType = searchParams.get('entry') === 'liability' ? 'liability' : initialEntryType;
  const step = (searchParams.get('step') as 'category' | 'type' | 'details' | null) ??
    (initialCategoryKey ? 'details' : 'category');
  const categoryKey = searchParams.get('cat') ?? initialCategoryKey ?? undefined;
  const urlPickedType = searchParams.get('type') ?? undefined;
  // IPO type: the IPO list comes first; picking a row (ipo=<ticker>) or "add manually" (ipo=manual) opens the form.
  const ipoParam = searchParams.get('ipo');
  const invParam = searchParams.get('inv');
  const ipoInvestor: IpoCategory = invParam === 'employee' || invParam === 'shareholder' ? invParam : 'retail';
  const ipoFormStep = searchParams.get('ipoStep') === 'form';
  // Apply opens the bid screen first (ipoStep=bid); its slide-to-submit continues to the tracker form.
  const ipoBidStep = searchParams.get('ipoStep') === 'bid';
  const ipoBids = parseBids(searchParams.get('bid'));
  const ipoPreset: IpoCatalogEntry | 'manual' | undefined =
    ipoParam === 'manual' ? 'manual' : ipoParam ? IPO_CATALOG.find((e) => e.symbol === ipoParam) : undefined;

  const taxonomy = entryType === 'asset' ? ASSET_TAXONOMY : LIABILITY_TAXONOMY;
  const category = taxonomy.find((c) => c.key === categoryKey);
  const pickedType =
    urlPickedType ?? (categoryKey ? taxonomy.find((c) => c.key === categoryKey)?.types[0]?.value : undefined);

  // Every transition pushes a fresh history entry, so the browser Back
  // button (and this flow's own "Back" links) step out one screen at a time
  // — category list -> type tiles -> details form — instead of leaving the
  // whole Add Asset/Liability flow in one go. Refreshing mid-flow re-reads
  // the same state straight from the URL above.
  const pushParams = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams);
    // Moving to another screen of the add flow drops the IPO list's investor type and form step.
    if ('step' in patch || 'entry' in patch) {
      next.delete('inv');
      next.delete('ipoStep');
      next.delete('bid');
      next.delete('ipoTab');
    }
    Object.entries(patch).forEach(([k, v]) => {
      if (v === undefined) next.delete(k);
      else next.set(k, v);
    });
    setSearchParams(next);
  };

  const resetToCategory = () => pushParams({ step: 'category', cat: undefined, type: undefined, via: undefined, ipo: undefined });

  const switchEntryType = (next: EntryType) => {
    if (next === entryType) return;
    setQuery('');
    pushParams({ entry: next, step: 'category', cat: undefined, type: undefined, via: undefined, ipo: undefined });
  };

  // Step 1 picks a broad category (Equity, Commodities, ...). If it only has
  // one possible type (Cash, Other), there's nothing to choose so we skip
  // straight to the details form; otherwise show the type tiles for that
  // category (grouped tiles when the category defines `groups`, otherwise
  // one tile per raw type) before moving on to Step 2.
  const selectCategory = (cat: CategoryDef<string>) => {
    if (cat.types.length <= 1) {
      pushParams({ cat: cat.key, type: cat.types[0]?.value, step: 'details', via: undefined, ipo: undefined });
    } else {
      pushParams({ cat: cat.key, type: undefined, step: 'type', via: undefined, ipo: undefined });
    }
  };

  const selectType = (value: string) => {
    pushParams({ type: value, step: 'details', via: undefined, ipo: undefined });
  };

  // Used by the Common section and by search results (both asset and
  // liability): jump straight to Step 2 with a specific type already
  // chosen, regardless of how many sibling types its category has.
  const selectDirectType = (cat: CategoryDef<string>, value: string) => {
    pushParams({ cat: cat.key, type: value, step: 'details', via: 'direct', ipo: undefined });
  };

  const [query, setQuery] = useState('');
  const trimmedQuery = query.trim();
  const assetSearchResults = useMemo(
    () => (entryType === 'asset' && trimmedQuery ? searchTypes(ASSET_TAXONOMY, trimmedQuery) : []),
    [entryType, trimmedQuery]
  );

  // From the details form's "Back", return to the type tiles when the
  // category actually has a choice to make, otherwise back to Step 1.
  // Picked from the Common list / search ("via=direct")? Then Back returns
  // to that same first screen, not to the category's type tiles.
  const backFromDetails = () => {
    // On an IPO's details form, Back returns to the IPO list first.
    if (ipoPreset) {
      // Form -> bid screen -> details screen -> IPO list.
      if (ipoPreset !== 'manual' && ipoFormStep) pushParams({ ipoStep: 'bid' });
      else if (ipoPreset !== 'manual' && ipoBidStep) pushParams({ ipoStep: undefined, bid: undefined });
      else pushParams({ ipo: undefined, inv: undefined, ipoStep: undefined, bid: undefined });
      return;
    }
    if (searchParams.get('via') !== 'direct' && category && category.types.length > 1) {
      pushParams({ step: 'type', type: undefined });
    } else {
      resetToCategory();
    }
  };

  const existingAssets = useAssetsStore((s) => s.assets);
  const handleSaveAsset = async (asset: Asset, afterSave: () => void = onClose) => {
    if (!user) return;
    try {
      // A newly added stock/ETF starts as "Known" so its marker is never empty.
      // The form always sends a profileId key; an empty one means "common" (All profiles) on purpose.
      const withProfile = asset.profileId || 'profileId' in asset ? asset : { ...asset, profileId: activeProfileId ?? undefined };
      const toSave = withDefaultKnown(withProfile);
      // Each add is its own entry. To add to an existing holding (and re-average the
      // cost), the user opens that holding from the duplicate notice and adds a purchase.
      // If this asset class is arranged A-Z by hand, slot the new holding in
      // alphabetically instead of leaving it on top.
      const scope = toSave.profileId
        ? existingAssets.filter((a) => a.profileId === toSave.profileId)
        : existingAssets;
      const plan = planNewHoldingOrder(toSave, scope);
      if (plan) {
        await upsertDoc(user, 'assets', { ...toSave, order: plan.indexOf(toSave) });
        await Promise.all(
          plan.map((a, i) =>
            a !== toSave && a.order !== i ? upsertDoc(user, 'assets', { ...a, order: i }) : null
          )
        ).catch((err) => console.error('Failed to reorder assets', err));
      } else {
        // No A-Z arrangement to follow: a new holding no longer jumps to the top of its class.
        // It takes the next place after the holdings already in that class. (With a Sort option
        // active, the list orders it by that sort anyway, so it lands where the sort puts it.)
        const rank = defaultAssetClassRank(toSave);
        const lastOrder = scope
          .filter((a) => defaultAssetClassRank(a) === rank && typeof a.order === 'number')
          .reduce((m, a) => Math.max(m, a.order as number), -1);
        await upsertDoc(user, 'assets', { ...toSave, order: lastOrder + 1 });
      }
      afterSave();
    } catch (err) {
      console.error('Failed to save asset', err);
      toast.error('Could not save this asset. Please check your connection and try again.');
    }
  };

  /** Bid screen submitted: save the IPO as Applied right away (no tracker form) and show the Applied tab. */
  const handleBidSubmit = async (bids: IpoBid[]) => {
    if (!ipoPreset || ipoPreset === 'manual') return;
    const best = topBid(bids);
    if (!best) return;
    const lots = ipoPreset.lotSize ? Math.round(best.qty / ipoPreset.lotSize) : undefined;
    const form = catalogToIpoForm(ipoPreset, ipoInvestor, { lots, price: best.price });
    await handleSaveAsset(
      {
        id: newId(),
        name: ipoPreset.name,
        assetClass: 'ipo_pre_ipo',
        value: 0, // a pending bid holds nothing until allotment
        currency: 'INR',
        symbol: ipoPreset.symbol,
        market: 'IN',
        ipo: { ...formToIpo(form), stage: 'applied' },
        updatedAt: Date.now(),
      },
      () => {
        toast.success(`${ipoPreset.symbol} marked as applied.`);
        pushParams({ ipo: undefined, inv: undefined, ipoStep: undefined, bid: undefined, ipoTab: 'applied' });
      },
    );
  };

  const handleSaveLiability = async (liability: Liability) => {
    if (!user) return;
    try {
      await upsertDoc(
        user,
        'liabilities',
        liability.profileId ? liability : { ...liability, profileId: activeProfileId ?? undefined }
      );
      onClose();
    } catch (err) {
      console.error('Failed to save liability', err);
      toast.error('Could not save this liability. Please check your connection and try again.');
    }
  };

  const noun = entryType === 'asset' ? 'Asset' : 'Liability';
  const nounPlural = entryType === 'asset' ? 'Assets' : 'Liabilities';

  return (
    <div className="max-w-[720px] space-y-4">
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={onClose}
          aria-label={`Back to ${nounPlural}`}
          title={`Back to ${nounPlural}`}
          className="mt-1 h-9 w-9 shrink-0 flex items-center justify-center rounded-full border border-line text-slate-500 hover:text-brand-600 hover:border-brand-600 transition-colors"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-ink">{`Add ${noun}`}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {`Step ${step === 'details' ? 2 : 1} of 2: ${
              step === 'category'
                ? `Select ${entryType} type`
                : step === 'type'
                  ? category?.label ?? `Select ${entryType} type`
                  : (category?.types.find((t) => t.value === pickedType)?.label ?? 'Enter details')
            }`}
          </p>
        </div>
      </div>

      <div className="w-full flex items-stretch rounded-xl border border-line divide-x divide-line bg-slate-50 dark:bg-slate-800 overflow-hidden">
        {(
          [
            { key: 'asset' as const, label: 'Asset', Icon: Wallet },
            { key: 'liability' as const, label: 'Liability', Icon: TrendingDown },
          ]
        ).map(({ key, label, Icon }) => {
          const active = entryType === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => switchEntryType(key)}
              className={`flex-1 h-11 text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                active ? 'bg-surface text-ink' : 'bg-slate-50 dark:bg-slate-800 text-slate-500 hover:text-ink'
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          );
        })}
      </div>

      <div className="bg-surface rounded-xl border border-line p-4 sm:p-5">
        {step === 'category' && entryType === 'asset' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold text-ink">Select Asset Type</h3>
              <TypeSearchInput value={query} onChange={setQuery} placeholder="Search types" />
            </div>

            {trimmedQuery ? (
              assetSearchResults.length > 0 ? (
                <TypeTileGrid>
                  {assetSearchResults.map(({ type, category: cat }) => (
                    <TypeTile
                      key={type.value}
                      label={type.label}
                      Icon={TYPE_ICONS[type.value] ?? cat.icon}
                      accentKey={cat.key}
                      onClick={() => selectDirectType(cat, type.value)}
                    />
                  ))}
                </TypeTileGrid>
              ) : (
                <NoTypeResults query={trimmedQuery} onClear={() => setQuery('')} />
              )
            ) : (
              <>
                <div>
                  <p className="text-xs font-semibold text-slate-500 tracking-wide uppercase mb-3">Common</p>
                  <TypeTileGrid>
                    {COMMON_ASSET_TYPES.map((value) => {
                      const cat = ASSET_CLASS_TO_CATEGORY[value];
                      const t = cat?.types.find((ty) => ty.value === value);
                      if (!cat || !t) return null;
                      return (
                        <TypeTile
                          key={value}
                          label={t.label}
                          Icon={TYPE_ICONS[value] ?? cat.icon}
                          accentKey={cat.key}
                          onClick={() => selectDirectType(cat, value)}
                        />
                      );
                    })}
                  </TypeTileGrid>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-500 tracking-wide uppercase mb-3">All Categories</p>
                  <TypeTileGrid>
                    {taxonomy.map((cat) => (
                      <TypeTile
                        key={cat.key}
                        label={cat.label}
                        subtitle={cat.types.length > 1 ? `${cat.types.length} types` : undefined}
                        Icon={cat.icon}
                        accentKey={cat.key}
                        onClick={() => selectCategory(cat)}
                      />
                    ))}
                  </TypeTileGrid>
                </div>
              </>
            )}
          </div>
        ) : step === 'category' && entryType === 'liability' ? (
          <div className="space-y-4">
            <h3 className="text-base sm:text-lg font-bold text-ink">Select Loan Type</h3>

            <TypeTileGrid>
              {LIABILITY_TAXONOMY.flatMap((cat) =>
                cat.types.map((type) => (
                  <TypeTile
                    key={type.value}
                    label={type.label}
                    Icon={TYPE_ICONS[type.value] ?? cat.icon}
                    tone="red"
                    onClick={() => selectDirectType(cat, type.value)}
                  />
                ))
              )}
            </TypeTileGrid>
          </div>
        ) : step === 'type' && category ? (
          <div className="space-y-4">
            <button
              onClick={resetToCategory}
              className="flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600"
            >
              <ArrowLeft size={14} /> All categories
            </button>
            <h3 className="font-semibold text-ink">{category.label}</h3>
            <TypeTileGrid>
              {(category.groups
                ? category.groups.map((g) => ({ value: g.defaultValue, label: g.label }))
                : category.types
              ).map((t) => (
                <TypeTile
                  key={t.value}
                  label={t.label}
                  Icon={TYPE_ICONS[t.value] ?? category.icon}
                  accentKey={entryType === 'liability' ? undefined : category.key}
                  tone={entryType === 'liability' ? 'red' : undefined}
                  onClick={() => selectType(t.value)}
                />
              ))}
            </TypeTileGrid>
          </div>
        ) : entryType === 'asset' && pickedType === 'ipo_pre_ipo' && !ipoPreset ? (
          <IpoListPicker
            initialTab={searchParams.get('ipoTab') === 'applied' ? 'applied' : undefined}
            onPick={(e, investor) => pushParams({ ipo: e.symbol, inv: investor })}
            onManual={() => pushParams({ ipo: 'manual' })}
          />
        ) : entryType === 'asset' && pickedType === 'ipo_pre_ipo' && ipoPreset && ipoPreset !== 'manual' && ipoBidStep ? (
          <IpoBidView
            entry={ipoPreset}
            investor={ipoInvestor}
            initialBids={ipoBids}
            onSubmit={handleBidSubmit}
            onBack={backFromDetails}
          />
        ) : entryType === 'asset' && pickedType === 'ipo_pre_ipo' && ipoPreset && ipoPreset !== 'manual' && !ipoFormStep ? (
          <IpoDetailView
            entry={ipoPreset}
            investor={ipoInvestor}
            onInvestorChange={(c) => pushParams({ inv: c })}
            onContinue={() => pushParams({ ipoStep: 'bid' })}
            onBack={backFromDetails}
          />
        ) : entryType === 'asset' ? (
          <AssetDetailsForm
            key={ipoParam ?? 'form'}
            category={category as CategoryDef<AssetClass> | undefined}
            initial={null}
            initialType={pickedType as AssetClass}
            presetIpo={pickedType === 'ipo_pre_ipo' ? ipoPreset : undefined}
            presetInvestor={ipoInvestor}
            presetBid={(() => {
              const t = topBid(ipoBids);
              const lot = ipoPreset && ipoPreset !== 'manual' ? ipoPreset.lotSize : undefined;
              return t ? { lots: lot ? Math.round(t.qty / lot) : undefined, price: t.price } : undefined;
            })()}
            onBack={backFromDetails}
            onSave={handleSaveAsset}
          />
        ) : (
          <LiabilityDetailsForm
            category={category as CategoryDef<LiabilityClass> | undefined}
            initial={null}
            initialType={pickedType as LiabilityClass}
            onBack={backFromDetails}
            onSave={handleSaveLiability}
          />
        )}
      </div>
    </div>
  );
}

/** Search box used at the top of the asset/liability type-selection screens. Clears instantly via the trailing X once there's a query. */
function TypeSearchInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative w-full sm:w-64">
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        leftIcon={<Search size={15} />}
        placeholder={placeholder}
        aria-label={placeholder}
        className={value ? 'pr-8' : undefined}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute inset-y-0 right-2 flex items-center text-slate-400 hover:text-slate-600"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}

/** Icon-tile accent per asset category — mirrors the reference design's per-category tint (blue for equity, teal for debt, gold for commodities, ...). Purely a picker-UI concern, kept separate from `CategoryDef.color` (used for allocation charts elsewhere) so this never touches chart colors. Liability tiles don't use this — they stay uniformly red/pink via `tone="red"`. */
const CATEGORY_ACCENT: Record<string, { bg: string; text: string; hoverBorder: string; ring: string }> = {
  equity: { bg: 'bg-accent-50 dark:bg-accent-900/40', text: 'text-accent-600 dark:text-accent-300', hoverBorder: 'hover:border-accent-300', ring: 'focus-visible:ring-accent-400' },
  debt: { bg: 'bg-teal-50 dark:bg-teal-950/40', text: 'text-teal-600 dark:text-teal-300', hoverBorder: 'hover:border-teal-300', ring: 'focus-visible:ring-teal-400' },
  real_estate: { bg: 'bg-orange-50 dark:bg-orange-900/40', text: 'text-orange-600 dark:text-orange-300', hoverBorder: 'hover:border-orange-300', ring: 'focus-visible:ring-orange-400' },
  commodities: { bg: 'bg-gold-50 dark:bg-gold-900/40', text: 'text-gold-700 dark:text-gold-300', hoverBorder: 'hover:border-gold-300', ring: 'focus-visible:ring-gold-400' },
  cash: { bg: 'bg-slate-100 dark:bg-slate-800/60', text: 'text-slate-600 dark:text-slate-300', hoverBorder: 'hover:border-slate-300', ring: 'focus-visible:ring-slate-400' },
  crypto: { bg: 'bg-violet-50 dark:bg-violet-950/40', text: 'text-violet-600 dark:text-violet-300', hoverBorder: 'hover:border-violet-300', ring: 'focus-visible:ring-violet-400' },
  alternatives: { bg: 'bg-purple-50 dark:bg-purple-950/40', text: 'text-purple-600 dark:text-purple-300', hoverBorder: 'hover:border-purple-300', ring: 'focus-visible:ring-purple-400' },
  other: { bg: 'bg-slate-100 dark:bg-slate-800/60', text: 'text-slate-500 dark:text-slate-400', hoverBorder: 'hover:border-slate-300', ring: 'focus-visible:ring-slate-400' },
};
const DEFAULT_ACCENT = CATEGORY_ACCENT.other;
const LIABILITY_ACCENT = { bg: 'bg-red-50 dark:bg-red-950/30', text: 'text-red-600 dark:text-red-300', hoverBorder: 'hover:border-red-300', ring: 'focus-visible:ring-red-400' };

/** Responsive 2-column grid shared by every type-selection screen (Common, All Categories, search results, and the per-category subtype tiles) — matches the reference's compact 2-up layout at every width. */
function TypeTileGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-2.5">{children}</div>;
}

/** One selectable icon + label (+ optional subtitle) tile — the basic unit of every type-selection screen. Keyboard accessible as a real <button>. `accentKey` looks up a per-category tint (blue/teal/gold/...) from `CATEGORY_ACCENT`; `tone="red"` overrides that with the uniform red/pink treatment used for every liability tile. */
function TypeTile({
  label,
  subtitle,
  Icon,
  tone,
  accentKey,
  onClick,
}: {
  label: string;
  subtitle?: string;
  Icon: LucideIcon;
  tone?: 'red';
  accentKey?: string;
  onClick: () => void;
}) {
  const accent = tone === 'red' ? LIABILITY_ACCENT : (accentKey && CATEGORY_ACCENT[accentKey]) || DEFAULT_ACCENT;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2.5 border border-line rounded-xl px-2.5 py-2.5 min-h-[56px] text-left bg-slate-50/80 dark:bg-slate-800/40 transition-all hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 ${accent.hoverBorder} ${accent.ring}`}
    >
      <span className={`flex items-center justify-center w-8 h-8 rounded-lg shrink-0 ${accent.bg} ${accent.text}`}>
        <Icon size={16} />
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-ink leading-snug break-words">{label}</span>
        {subtitle && <span className="block text-[11px] text-slate-500 truncate leading-tight mt-0.5">{subtitle}</span>}
      </span>
    </button>
  );
}

/** Empty-state shown when a type search returns nothing. */
function NoTypeResults({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className="text-center py-10">
      <p className="text-sm text-slate-500">
        {query ? (
          <>No types match "{query}".</>
        ) : (
          <>No types available.</>
        )}
      </p>
      {query && (
        <button onClick={onClear} className="mt-2 text-sm font-medium text-brand-600 hover:text-brand-700">
          Clear search
        </button>
      )}
    </div>
  );
}

function useOutsideClose(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    // Listen for 'pointerdown' in the CAPTURE phase on the document. The
    // earlier 'click' listener never fired when the tap landed on something
    // that calls stopPropagation() (React stops the native event before it
    // reaches document), on a scroll gesture, or on a row whose long-press
    // drag logic swallows the click — so the menu stayed open. Capture-phase
    // pointerdown always runs first, regardless of what the target does.
    // Taps inside the menu itself, or on any "..." trigger button
    // (data-menu-trigger, which toggles the menu on its own), are ignored.
    const handler = (e: Event) => {
      if (inToast(e.target)) return;
      const el = ref.current;
      if (!el) return; // menu not open
      const target = e.target as Element | null;
      if (target && el.contains(target)) return;
      if (target && target.closest?.('[data-menu-trigger]')) return;
      onCloseRef.current();
    };
    // The menu is position:fixed, so it would drift away from its row when
    // the page scrolls — close it instead.
    const scrollHandler = () => {
      if (ref.current) onCloseRef.current();
    };
    document.addEventListener('pointerdown', handler, true);
    window.addEventListener('scroll', scrollHandler, true);
    return () => {
      document.removeEventListener('pointerdown', handler, true);
      window.removeEventListener('scroll', scrollHandler, true);
    };
  }, []);
  return ref;
}

function TabNav({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <Tabs<Tab>
      value={tab}
      onChange={setTab}
      items={[
        { key: 'assets', label: 'Assets' },
        { key: 'liabilities', label: 'Liabilities' },
        { key: 'performs', label: 'Performance' },
        { key: 'weekly', label: 'Weekly AVG' },
        { key: 'trades', label: 'Trades' },
        { key: 'networth', label: 'Net worth' },
        { key: 'allocation', label: 'Allocation' },
        { key: 'analytics', label: 'Analytics' },
        { key: 'ipo', label: 'IPO' },
      ]}
      className="-mx-4 px-4 sm:mx-0 sm:px-0"
    />
  );
}

/** Advanced filters on the Assets tab (Advanced button next to Currency). */
const NO_ACCOUNT = '__none__';
const PNL_OPTIONS = [
  { value: 'gain', label: 'In profit' },
  { value: 'loss', label: 'In loss' },
  { value: 'flat', label: 'Break-even' },
];
const MOVE_OPTIONS = [
  { value: 'up', label: 'Up today' },
  { value: 'down', label: 'Down today' },
];
const PERIOD_OPTIONS = [
  { value: 'short', label: 'Short-term (under 1 year)' },
  { value: 'long', label: 'Long-term (over 1 year)' },
];
const sectorLabel = (key: string, customs: { key: string; label: string }[]) =>
  SECTOR_BY_KEY.get(key)?.label ??
  customs.find((c) => c.key === key)?.label ??
  (key === 'unclassified' ? 'Unclassified' : key === 'diversified' ? 'Diversified' : key);

function FilterDropdown({
  label,
  placeholder,
  options,
  selected,
  onChange,
  closeOnSelect = false,
  extra,
}: {
  label: string;
  placeholder: string;
  options: { value: string; label: string; icon?: ReactNode }[];
  selected: string[];
  onChange: (next: string[]) => void;
  /** A second group of checkboxes inside the same menu, under its own heading
   *  (used for Type → Analysis). Its choices show as chips in the button too. */
  extra?: {
    /** Option value the group sits directly under (indented, like a sub-filter). */
    afterValue: string;
    heading: string;
    options: { value: string; label: string; icon?: ReactNode }[];
    selected: string[];
    onChange: (next: string[]) => void;
  };
  /** Close just this dropdown after an option is picked (the parent
   *  filter sheet stays open). */
  closeOnSelect?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose(() => setOpen(false));

  const toggleOption = (value: string) => {
    if (selected.includes(value)) onChange(selected.filter((v) => v !== value));
    else onChange([...selected, value]);
    if (closeOnSelect) setOpen(false);
  };
  const toggleExtra = (value: string) => {
    if (!extra) return;
    if (extra.selected.includes(value)) extra.onChange(extra.selected.filter((v) => v !== value));
    else extra.onChange([...extra.selected, value]);
    // Picking Known / Unknown applies the filter and closes the popup right away.
    setOpen(false);
  };
  const extraSelected = extra?.selected ?? [];
  const anySelected = selected.length > 0 || extraSelected.length > 0;

  return (
    <div className={`relative w-full min-w-0 sm:min-w-[150px] ${anySelected ? 'sm:flex-[2]' : 'sm:flex-1'}`} ref={ref}>
      <span className="text-xs font-medium text-muted mb-1 block">{label}</span>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`w-full min-h-10 flex items-center justify-between gap-2 border rounded-xl px-3 py-1 bg-surface text-left shadow-sm transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-brand-400/50 ${
          open ? 'border-brand-500 ring-2 ring-brand-500/15' : 'border-line hover:border-slate-300'
        }`}
      >
        <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap sm:overflow-hidden flex-1 min-w-0">
          {!anySelected ? (
            <span className="text-faint text-sm truncate">{placeholder}</span>
          ) : (
            <>
            {selected.map((v) => {
              const opt = options.find((o) => o.value === v);
              return (
                <span
                  key={v}
                  className="inline-flex items-center gap-1 bg-primary-soft text-primary-ink text-xs font-semibold pl-2.5 pr-1 py-1 rounded-full max-w-full truncate sm:shrink-0"
                >
                  {opt?.icon}
                  {opt?.label ?? v}
                  <span
                    role="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleOption(v);
                    }}
                    className="hover:bg-brand-100 dark:hover:bg-brand-800/40 rounded-sm p-0.5 shrink-0"
                  >
                    <X size={11} />
                  </span>
                </span>
              );
            })}
            {extra && extraSelected.map((v) => {
              const opt = extra.options.find((o) => o.value === v);
              return (
                <span
                  key={`x-${v}`}
                  className="inline-flex items-center gap-1 bg-primary-soft text-primary-ink text-xs font-semibold pl-2.5 pr-1 py-1 rounded-full max-w-full truncate sm:shrink-0"
                >
                  {opt?.icon}
                  {opt?.label ?? v}
                  <span
                    role="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleExtra(v);
                    }}
                    className="hover:bg-brand-100 dark:hover:bg-brand-800/40 rounded-sm p-0.5 shrink-0"
                  >
                    <X size={11} />
                  </span>
                </span>
              );
            })}
            </>
          )}
        </div>
        <div className="flex items-center gap-1 text-slate-600 shrink-0">
          {anySelected && (
            <span
              role="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
                extra?.onChange([]);
              }}
              className="hover:text-slate-600"
            >
              <X size={13} />
            </span>
          )}
          <ChevronDown size={15} className={`transition-transform duration-200 ${open ? 'rotate-180 text-brand-600' : ''}`} />
        </div>
      </button>
      {open && (
        <div className="animate-menu-in absolute z-20 mt-2 w-full min-w-[220px] bg-surface border border-line rounded-2xl shadow-xl shadow-slate-900/10 max-h-80 overflow-y-auto p-1.5">
          {options.length === 0 ? (
            <p className="px-3 py-2 text-sm text-slate-600">No options yet</p>
          ) : (
            options.map((opt) => (
              <Fragment key={opt.value}>
                <label
                  className={`flex items-center gap-2.5 px-3 py-2.5 text-sm rounded-lg cursor-pointer transition-colors ${
                    selected.includes(opt.value)
                      ? 'bg-primary-soft text-primary-ink font-semibold'
                      : 'text-ink-2 hover:bg-surface-hover'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(opt.value)}
                    onChange={() => toggleOption(opt.value)}
                    className="h-4 w-4 rounded border-slate-300 accent-brand-600 cursor-pointer"
                  />
                  {opt.icon}
                  {opt.label}
                </label>
                {extra && extra.afterValue === opt.value && (
                  <div className="ml-4 mt-0.5 mb-1.5 pl-3 pr-1 py-1">
                    <p className="pb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-muted">{extra.heading}</p>
                    <div className="grid grid-cols-2 gap-2">
                      {extra.options.map((x) => {
                        const on = extra.selected.includes(x.value);
                        const unknown = x.value === 'without';
                        return (
                          <button
                            key={`x-${x.value}`}
                            type="button"
                            role="checkbox"
                            aria-checked={on}
                            onClick={() => toggleExtra(x.value)}
                            className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-sm font-medium transition-all ${
                              on
                                ? unknown
                                  ? 'border-red-500 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 shadow-sm'
                                  : 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 shadow-sm'
                                : 'border-line bg-surface text-ink-2 hover:bg-surface-hover'
                            }`}
                          >
                            {x.icon}
                            {x.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </Fragment>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone,
  loading,
}: {
  label: string;
  value: string;
  tone: 'brand' | 'red' | 'slate';
  loading?: boolean;
}) {
  return (
    <StatCard
      label={label}
      value={value}
      loading={loading}
      tone={tone === 'red' ? 'negative' : tone === 'brand' ? 'positive' : 'default'}
    />
  );
}

/** Assets list scroll spot carried across a remount of the tab (see listScrollPosRef in AssetsTab). */
let handoffListScroll = 0;

function AssetsTab({
  tab,
  setTab,
  onAdd,
  onHoldingClosed,
}: {
  tab: Tab;
  setTab: (t: Tab) => void;
  onAdd: () => void;
  /** Set when this tab is only hosting a holding opened from the Performance tab: called once it is closed. */
  onHoldingClosed?: () => void;
}) {
  const allAssets = useAssetsStore((s) => s.assets);
  const householdProfiles = useHouseholdProfilesStore((s) => s.profiles);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const assets = useMemo(
    () => (activeProfileId ? allAssets.filter((a) => a.profileId === activeProfileId) : allAssets),
    [allAssets, activeProfileId]
  );
  // What the list shows. In "All profiles" the same stock held in several profiles is ONE row at the
  // weighted-average cost (display only: `assets` above stays the real, saved holdings, and every save /
  // delete / reorder below still works on those). With a single profile selected nothing is combined.
  const viewAssets = useMemo(() => (activeProfileId ? assets : combineAcrossProfiles(assets)), [assets, activeProfileId]);
  const livePrices = useLivePricesStore((s) => s.prices);
  const previousCloses = useLivePricesStore((s) => s.previousCloses);
  const dayChangeResetActive = useDayChangeResetWindow();
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const pricesAttempted = useLivePricesStore((s) => s.pricesAttempted);
  const sipValuesAttempted = useLivePricesStore((s) => s.sipValuesAttempted);
  const liveGoldPricePerGram = useLivePricesStore((s) => s.goldPricePerGram);
  const goldPriceError = useLivePricesStore((s) => s.goldPriceError);
  const assetsServerConfirmed = useSyncStatusStore((s) => s.assetsServerConfirmed);
  // Same rule as the Dashboard's Net Worth card: totals appear only once THIS session's fresh
  // prices (equity, SIP NAV, gold rate) have been fetched. Saved prices from an earlier visit are
  // never shown as current, so there is no wrong number first and a correction a few seconds later.
  const liveEquityAssets = allAssets.filter((a) => a.symbol && a.quantity && a.quantity > 0);
  const hasLivePriced = liveEquityAssets.length > 0;
  const hasSipLinked = allAssets.some((a) => a.assetClass === 'sip' && a.symbol && /^\d+$/.test(a.symbol));
  const hasLiveGold = allAssets.some((a) => a.assetClass === 'gold' && a.quantity && a.quantity > 0);
  const goldAttemptedList = useLivePricesStore((s) => s.goldAttempted);
  const totalsReady =
    assetsServerConfirmed &&
    (!hasLivePriced || pricesAttempted) &&
    (!hasSipLinked || sipValuesAttempted) &&
    (!hasLiveGold || goldAttemptedList || goldPriceError);
  // Per-row version of the same readiness check — an asset only needs to
  // wait on totalsReady if it's actually live-priced (a market symbol with
  // quantity, a linked SIP, or a Gold holding with grams tracked, which is
  // priced off the live per-gram rate). Everything else (FDs, cash, etc.)
  // never depends on a price fetch, so it should never sit behind a
  // loading skeleton.
  const isAssetLivePriced = (a: Asset) =>
    (!!a.symbol && !!a.quantity && a.quantity > 0) ||
    (a.assetClass === 'sip' && !!a.symbol && /^\d+$/.test(a.symbol)) ||
    (a.assetClass === 'gold' && !!a.quantity && a.quantity > 0);
  const user = useAuthStore((s) => s.user);
  const privacyMode = useUiStore((s) => s.privacyMode);
  // Privacy-aware wrappers for the figures that used to be hidden by CSS only.
  const signedP = (n: number, c?: string, d?: number) => (privacyMode ? PRIVACY_DOTS : rawSignedCurrency(n, c, d));
  const pctP = (n: number) => (privacyMode ? PRIVACY_DOTS : rawPercentMagnitude(n));
  const togglePrivacy = useUiStore((s) => s.togglePrivacy);
  // Long holdings list: stop rows re-running hover while the page scrolls.
  // Build only the layout that is on screen (phone list OR desktop table), not both.
  const isSmUp = useMediaQuery('(min-width: 40rem)');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  // When Edit was opened from a holding's detail page, closing it (phone Back, the arrow, or
  // after saving) returns to that detail page instead of dropping to the assets list.
  const editReturnRef = useRef<Asset | null>(null);
  // True when the edit page was opened by "Buy" on Holding details, so the form
  // starts with a new purchase row added.
  const [editAddPurchase, setEditAddPurchase] = useState(false);
  const closeEdit = () => {
    setModalOpen(false);
    setEditAddPurchase(false);
    const back = editReturnRef.current;
    editReturnRef.current = null;
    if (back) {
      setListReturning(false);
      setViewingAsset(back);
    }
  };
  useModalBackClose(modalOpen, closeEdit);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useBackState('assets.search', () => searchParams.get('q') ?? '');
  const isSearching = search.trim().length > 0;
  // Ctrl/Cmd + F jumps to the "Search assets" box instead of the browser's find bar.
  // Only while this box is on screen and no dialog is open; otherwise the browser's own find still works.
  const searchInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyF' || e.shiftKey || e.altKey || !(e.ctrlKey || e.metaKey)) return;
      const input = searchInputRef.current;
      if (!input || !input.isConnected) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      input.focus();
      input.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // Start from the synced sort (kept in the filter store, which follows the
  // account across devices) so coming back to this page doesn't reset it.
  const [sortKey, setSortKey] = useState<SortKey>(() => {
    const k = useWealthFilterStore.getState().sortKey;
    return (SORT_KEYS as readonly string[]).includes(k) ? (k as SortKey) : 'recent';
  });
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>(() => useWealthFilterStore.getState().sortDir);
  // Filter selection, synced across devices via wealthFilterStore /
  // useWealthFilterSync (mounted at the app root, see App.tsx) instead of
  // localStorage — so choosing a filter here shows up already applied the
  // next time the account is opened on another device.
  const selectedCategories = useWealthFilterStore((s) => s.categories);
  const selectedTypes = useWealthFilterStore((s) => s.types);
  const selectedCurrencies = useWealthFilterStore((s) => s.currencies);
  const filtersLoaded = useWealthFilterStore((s) => s.loaded);
  const setCategoriesInStore = useWealthFilterStore((s) => s.setCategories);
  const setTypesInStore = useWealthFilterStore((s) => s.setTypes);
  const setCurrenciesInStore = useWealthFilterStore((s) => s.setCurrencies);

  // Wrapped so every change updates the store immediately (for a responsive
  // UI) and also persists the full selection — but only once the synced
  // value has actually loaded, so a change made in the brief window before
  // that happens can't overwrite an already-saved selection with defaults.
  const setSelectedCategories = (categories: string[]) => {
    setCategoriesInStore(categories);
    if (user && filtersLoaded) {
      saveWealthFilters(user, { categories, types: selectedTypes, currencies: selectedCurrencies });
    }
  };
  const setSelectedTypes = (types: string[]) => {
    setTypesInStore(types);
    if (user && filtersLoaded) {
      saveWealthFilters(user, { categories: selectedCategories, types, currencies: selectedCurrencies });
    }
  };
  const setSelectedCurrencies = (currencies: string[]) => {
    setCurrenciesInStore(currencies);
    if (user && filtersLoaded) {
      saveWealthFilters(user, { categories: selectedCategories, types: selectedTypes, currencies });
    }
  };
  // Sort sync. Remote -> local: a sort chosen on another device (or loaded
  // at login) is applied here. Local -> remote: a sort chosen here is saved.
  // Each side only acts when the two differ, so they can't ping-pong.
  const remoteSortKey = useWealthFilterStore((s) => s.sortKey);
  const remoteSortDir = useWealthFilterStore((s) => s.sortDir);
  useEffect(() => {
    if (!filtersLoaded) return;
    if ((SORT_KEYS as readonly string[]).includes(remoteSortKey)) {
      setSortKey((prev) => (prev === remoteSortKey ? prev : (remoteSortKey as SortKey)));
    }
    setSortDir((prev) => (prev === remoteSortDir ? prev : remoteSortDir));
  }, [filtersLoaded, remoteSortKey, remoteSortDir]);
  useEffect(() => {
    if (!user || !filtersLoaded) return;
    if (sortKey === remoteSortKey && sortDir === remoteSortDir) return;
    void saveWealthSort(user, { sortKey, sortDir });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortKey, sortDir]);
  // Tags, Analysis and the "Advanced" filters (Demat account / Profit-loss / Today's move / Holding period /
  // Sector) live in the same synced store as Category/Type/Currency, so they survive a refresh and follow the
  // account to other devices. Tags are typed per asset in the edit form ("Show details"), so the Tag filter
  // just lists whatever tags exist. "Analysis" shows only while the "Direct Stock" type is picked.
  const selectedTags = useWealthFilterStore((s) => s.tags);
  const selectedAnalysis = useWealthFilterStore((s) => s.analysis);
  const selectedAccounts = useWealthFilterStore((s) => s.accounts);
  const selectedPnl = useWealthFilterStore((s) => s.pnl);
  const selectedMoves = useWealthFilterStore((s) => s.moves);
  const selectedPeriods = useWealthFilterStore((s) => s.periods);
  const selectedSectors = useWealthFilterStore((s) => s.sectors);
  const setExtraInStore = useWealthFilterStore((s) => s.setExtra);
  const extraSetter =
    (field: WealthExtraFilterField, current: string[]): Dispatch<SetStateAction<string[]>> =>
    (v) => {
      const next = typeof v === 'function' ? v(current) : v;
      if (next.length === current.length && next.every((x, i) => x === current[i])) return;
      setExtraInStore({ [field]: next });
      // Saved only once the synced value has loaded, so an early change can't overwrite what's saved.
      if (user && filtersLoaded) void saveWealthFilterExtras(user, { [field]: next });
    };
  const setSelectedTags = extraSetter('tags', selectedTags);
  const setSelectedAnalysis = extraSetter('analysis', selectedAnalysis);
  const setSelectedAccounts = extraSetter('accounts', selectedAccounts);
  const setSelectedPnl = extraSetter('pnl', selectedPnl);
  const setSelectedMoves = extraSetter('moves', selectedMoves);
  const setSelectedPeriods = extraSetter('periods', selectedPeriods);
  const setSelectedSectors = extraSetter('sectors', selectedSectors);
  const [advancedOpen, setAdvancedOpen] = useBackState('assets.advancedOpen', false);
  // Mobile Filter sheet: the Advanced filters stay hidden until its Advanced button is tapped.
  const [mobileAdvancedOpen, setMobileAdvancedOpen] = useState(false);
  const analysisOptions = [
    {
      value: 'without',
      label: 'Unknown',
      icon: (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-50 dark:bg-red-950/40">
          <AlertTriangle size={13} strokeWidth={2.25} className="text-red-500" />
        </span>
      ),
    },
    {
      value: 'analysed',
      label: 'Known',
      icon: (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950/40">
          <CheckCircle2 size={13} strokeWidth={2.25} className="text-emerald-600" />
        </span>
      ),
    },
  ];
  const [viewingAsset, setViewingAsset] = useState<Asset | null>(null);
  // Viewing an asset swaps the whole tab into a full detail page (like a
  // pushed screen), so the phone/PWA Back button should close it and land
  // back on the list — not skip past it to whatever page was open before
  // Wealth. Same guard-history-entry trick already used for the modals below.
  // Closing plays a short slide-out before the detail page is unmounted;
  // opening plays the matching slide-in (see .animate-detail-in/out in index.css).
  const [detailClosing, setDetailClosing] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [listReturning, setListReturning] = useState(false);
  const closeViewing = () => {
    if (closeTimerRef.current) return;
    setDetailClosing(true);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setDetailClosing(false);
      setListReturning(true);
      setViewingAsset(null);
    }, 200);
  };
  useEffect(() => () => { if (closeTimerRef.current) clearTimeout(closeTimerRef.current); }, []);
  useModalBackClose(!!viewingAsset, closeViewing);
  // Opened from the Performance tab: when the holding is closed (and no edit screen took over), hand back to Performance.
  const hostedHoldingSeenRef = useRef(false);
  useEffect(() => {
    if (!onHoldingClosed) return;
    if (viewingAsset || modalOpen) {
      hostedHoldingSeenRef.current = true;
      return;
    }
    if (hostedHoldingSeenRef.current) onHoldingClosed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewingAsset, modalOpen]);
  // Remembers where the list was scrolled to right before opening a
  // holding, so coming back (via the detail page's Back button or the
  // phone/PWA back gesture) restores that exact spot instead of resetting
  // to the top of a long list.
  // Going from Holding details to the stock chart page and Back remounts this whole tab, which would
  // reset this ref to 0 and drop the person at the top of the list when they close the holding. So the
  // spot is handed over through a module-level variable, and picked up again only when the page is being
  // restored onto a holding / edit screen (?holding= / ?edit=). A fresh visit to the list starts clean.
  // Only a Back/Forward arrival (POP) may pick the handed-over spot up. Any other way in (sidebar, a link,
  // opening a holding from another page) starts at the top, and the leftover spot is cleared so a stale
  // "bottom of the list" from an earlier visit can never carry over.
  const listNavType = useNavigationType();
  const [initialListScroll] = useState(() =>
    (() => {
      try {
        const q = new URLSearchParams(window.location.search);
        const carried = (q.has('holding') || q.has('edit')) && listNavType === 'POP' ? handoffListScroll : 0;
        handoffListScroll = 0;
        return carried;
      } catch {
        return 0;
      }
    })(),
  );
  const listScrollPosRef = useRef(initialListScroll);
  useEffect(
    () => () => {
      handoffListScroll = listScrollPosRef.current;
    },
    [],
  );
  const openHolding = (a: Asset) => {
    listScrollPosRef.current = window.scrollY;
    setListReturning(false);
    setDetailClosing(false);
    setViewingAsset(a);
  };
  // Opening a holding's detail page should always land at the top of that
  // page, not wherever the list happened to be scrolled to (e.g. after
  // scrolling down to tap a holding near the bottom of a long list).
  // Going back restores the list's previous scroll position instead.
  // useLayoutEffect (not useEffect) so this runs before the browser paints
  // the new content. With useEffect, the list briefly paints at whatever
  // scroll position it happens to re-render at (often the top) and only
  // *then* jumps to the restored position on the next tick — a visible
  // flash-then-jump that looks like the scroll position isn't being kept.
  // Setting it pre-paint lands directly on the right spot with no flash.
  const inSubPage = !!viewingAsset || (modalOpen && !!editing);
  // Keep the open holding / edit screen across a browser refresh by
  // mirroring it into the URL (?holding=<id> / ?edit=<id>).
  useUrlRestore('holding', viewingAsset, viewAssets, (a) => {
    setListReturning(false);
    setViewingAsset(a);
  });
  // Sold the whole quantity? The holding is no longer active (it moves to Profit & Loss →
  // Sold Investments), so don't leave its empty detail page open — go back to the main
  // Wealth list instead. Also covers opening/refreshing a ?holding= link to a sold-out holding.
  const viewingFullySold = (() => {
    if (!viewingAsset) return false;
    const live = viewAssets.find((x) => x.id === viewingAsset.id);
    return !!live && isFullySold(live);
  })();
  // Switching profile (sidebar switcher) while a holding is open: re-point Holding details at that same
  // stock in the newly selected profile (or the combined row for "All profiles"), so quantity, average,
  // invested and returns follow the profile. If that profile doesn't hold it, return to the list.
  const prevProfileRef = useRef(activeProfileId);
  useEffect(() => {
    if (prevProfileRef.current === activeProfileId) return;
    prevProfileRef.current = activeProfileId;
    if (!viewingAsset) return;
    const sameId = viewAssets.find((x) => x.id === viewingAsset.id);
    const sources = viewingAsset.combinedFrom
      ? allAssets.filter((a) => viewingAsset.combinedFrom!.some((c) => c.id === a.id))
      : [viewingAsset];
    const keys = new Set(sources.flatMap((a) => crossProfileKeys(a)));
    const match =
      sameId ??
      (keys.size > 0
        ? viewAssets.find((x) => !isFullySold(x) && crossProfileKeys(x).some((k) => keys.has(k)))
        : undefined);
    if (match) {
      setViewingAsset(match);
      return;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setDetailClosing(false);
    setListReturning(true);
    setViewingAsset(null);
  }, [activeProfileId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!viewingFullySold) return;
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setDetailClosing(false);
    setListReturning(true);
    setViewingAsset(null);
  }, [viewingFullySold]);
  useUrlRestore('edit', modalOpen ? editing : null, assets, (a) => {
    setEditing(a);
    setModalOpen(true);
  });
  useLayoutEffect(() => {
    if (inSubPage) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else {
      window.scrollTo({ top: listScrollPosRef.current, behavior: 'instant' });
    }
  }, [inSubPage]);
  const [holdingsMenuOpenId, setHoldingsMenuOpenId] = useState<string | null>(null);
  // Whether the currently-open row menu should render above its "..." button
  // instead of below. Rows near the bottom of the screen (e.g. the last
  // holding in the list) don't have enough space below them for the full
  // 5-item menu, so it used to get clipped by the bottom nav / FAB and
  // options like "Move down" / "Delete" were impossible to reach.
  const [holdingsMenuUpward, setHoldingsMenuUpward] = useState(false);
  // Viewport-relative coordinates for the currently-open row menu, captured
  // from the "..." button at the moment it's clicked. The menu itself is
  // rendered through a portal straight onto <body> (see the render below)
  // instead of as a child of the row, positioned with these fixed
  // coordinates — a plain `absolute` child would get clipped by the
  // desktop table's `overflow-x-auto` wrapper (needed for horizontal
  // scrolling on narrow windows), which made the menu render cut off for
  // holdings near the top or bottom of the table instead of showing all 5
  // options.
  const [holdingsMenuAnchor, setHoldingsMenuAnchor] = useState<{
    top: number;
    bottom: number;
    right: number;
  } | null>(null);
  const holdingsMenuRef = useOutsideClose(() => {
    setHoldingsMenuOpenId(null);
    setHoldingsMenuAnchor(null);
    // Reuse the same "swallow the very next row click" pattern already used
    // after a drag-reorder: closing the menu shouldn't also let that same
    // tap fall through and open whatever row happens to be underneath it.
    // Unlike stopping propagation at the document level, this only affects
    // the row's own "open this asset" click — it doesn't block a tap on a
    // *different* row's "..." button, so switching straight from one row's
    // menu to another still works in a single click.
    // The closing tap's own click fires after pointerup, so keep the
    // suppression alive briefly rather than clearing it on the next tick.
    suppressRowClickRef.current = true;
    setTimeout(() => {
      suppressRowClickRef.current = false;
    }, 350);
  });

  // Decide, at the moment the menu is opened, whether there's enough room
  // below the trigger button to fit the menu — and flip it upward if not.
  const openHoldingsMenu = (id: string, triggerEl: HTMLElement) => {
    setHoldingsMenuOpenId((current) => {
      if (current === id) {
        setHoldingsMenuAnchor(null);
        return null;
      }
      const MENU_HEIGHT_ESTIMATE = 200; // ~5 rows incl. padding
      const rect = triggerEl.getBoundingClientRect();
      const upward = window.innerHeight - rect.bottom < MENU_HEIGHT_ESTIMATE;
      setHoldingsMenuUpward(upward);
      setHoldingsMenuAnchor({
        top: rect.top,
        bottom: rect.bottom,
        right: window.innerWidth - rect.right,
      });
      return id;
    });
  };


  // Clicking "Wealth" in the sidebar/bottom nav while already on this page
  // re-navigates to the same route — React Router doesn't unmount/remount
  // AssetsTab for that, so any open overlay here (edit modal, asset detail
  // view, delete confirm, etc.) would otherwise just stay open, making the
  // nav click look like it did nothing. `location.key` changes on every
  // navigation (even to the same URL), so it's a reliable signal that the
  // person just "arrived" here again and any open overlay should close,
  // landing them back on the plain holdings list like a fresh visit would.
  const location = useLocation();
  const isFirstLocationRef = useRef(true);
  useEffect(() => {
    if (isFirstLocationRef.current) {
      isFirstLocationRef.current = false;
      return;
    }
    setModalOpen(false);
    setViewingAsset(null);
    setHoldingsMenuOpenId(null);
    setSortSheetOpen(false);
    // Tapping Wealth again also clears the search box, so the list is the full main view.
    setSearch('');
    setDetailClosing(false);
    setListReturning(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  /** A combined "All profiles" row is a display-only sum of real holdings in different profiles, so it can't
   *  be edited, sold or deleted as one. Returns true (after telling the person) when `a` is such a row. */
  const blockIfCombined = (a: Asset | undefined) => {
    if (!a?.combinedFrom) return false;
    toast.info(`This holding combines ${a.combinedFrom.length} profiles. Switch to a profile to edit, buy, sell or delete it.`);
    return true;
  };

  // `realHolding`: `id` is one profile's own holding (a combined row reuses its lead holding's id, so the
  // combined-row guard must be skipped when the person chose a profile's holding to delete).
  const handleDelete = async (id: string, realHolding = false) => {
    if (!realHolding && blockIfCombined(viewAssets.find((x) => x.id === id))) return;
    if (!user) {
      toast.error('You need to be logged in to delete an asset. Please reload the app and try again.');
      return;
    }
    try {
      const original = allAssets.find((a) => a.id === id);
      await removeDoc(user, 'assets', id);
      if (original) {
        toast.undo('Asset deleted', () => {
          void upsertDoc(user, 'assets', original).catch(() => toast.error('Could not restore the asset.'));
        });
      }
    } catch (err) {
      console.error('Failed to delete asset', err);
      toast.error('Could not delete this asset. Please check your connection and try again.');
    }
  };

  // Holdings-list delete: no confirm dialog. Remove straight away and offer Undo,
  // which writes the same holding back.
  const deleteWithUndo = async (asset: Asset) => {
    if (blockIfCombined(asset)) return;
    if (!user) {
      toast.error('You need to be logged in to delete an asset. Please reload the app and try again.');
      return;
    }
    try {
      await removeDoc(user, 'assets', asset.id);
      toast.undo('Holding deleted', () => {
        void upsertDoc(user, 'assets', asset).catch(() => toast.error('Could not restore the holding.'));
      });
    } catch (err) {
      console.error('Failed to delete asset', err);
      toast.error('Could not delete this asset. Please check your connection and try again.');
    }
  };

  // Lightweight save used by the SIP Pause/Resume/Buy More quick actions —
  // unlike handleSave (used by the full edit form), this never touches
  // modalOpen/editing state since it's triggered straight from the detail
  // screen, not the edit modal.
  const handleQuickUpdate = async (asset: Asset) => {
    if (asset.combinedFrom) {
      // "All profiles" row: switching Known / Unknown applies to this stock in EVERY profile it is held in.
      // Anything else on a combined row is still display-only, so that keeps the "switch profile" notice.
      const live = viewAssets.find((x) => x.id === asset.id);
      const flagChanged = !!live && live.boughtWithoutAnalysis !== asset.boughtWithoutAnalysis;
      if (!flagChanged) {
        blockIfCombined(asset);
        return;
      }
      if (!user) {
        toast.error('You need to be logged in to update this holding. Please reload the app and try again.');
        return;
      }
      try {
        const ids = new Set(asset.combinedFrom.map((c) => c.id));
        const now = Date.now();
        await Promise.all(
          allAssets
            .filter((a) => ids.has(a.id))
            .map((a) => upsertDoc(user, 'assets', { ...a, boughtWithoutAnalysis: asset.boughtWithoutAnalysis, updatedAt: now }))
        );
      } catch (err) {
        console.error('Failed to update Known/Unknown', err);
        toast.error('Could not save this change. Please check your connection and try again.');
      }
      return;
    }
    if (!user) {
      toast.error('You need to be logged in to update this SIP. Please reload the app and try again.');
      return;
    }
    try {
      await upsertDoc(user, 'assets', asset);
    } catch (err) {
      console.error('Failed to update SIP', err);
      toast.error('Could not save this change. Please check your connection and try again.');
    }
  };

  // Records a Sell / Dividend as a Money > Transactions entry so it shows up
  // in the person's income history, not just as a silent balance bump on
  // the receiving account.
  const handleLogTransaction = async (t: Transaction) => {
    if (!user) return;
    try {
      await upsertDoc(user, 'transactions', t.profileId ? t : { ...t, profileId: activeProfileId ?? undefined });
    } catch (err) {
      console.error('Failed to log transaction', err);
      toast.error('The holding was updated, but logging the transaction failed. Please check your connection.');
    }
  };

  // Removes a dividend entry and, if its net amount was credited to a cash
  // account, takes that amount back out so balances stay truthful.
  const handleDeleteDividend = async (t: Transaction) => {
    if (!user) return;
    try {
      const acct = t.dividend?.accountId
        ? allAssets.find((a) => a.id === t.dividend!.accountId)
        : undefined;
      if (acct) {
        await upsertDoc(user, 'assets', { ...acct, value: (acct.value ?? 0) - t.amount, updatedAt: Date.now() });
      }
      await removeDoc(user, 'transactions', t.id);
      toast.undo('Dividend deleted', () => {
        void (async () => {
          if (acct) await upsertDoc(user, 'assets', { ...acct, updatedAt: Date.now() });
          await upsertDoc(user, 'transactions', t);
        })().catch(() => toast.error('Could not restore the dividend.'));
      });
    } catch (err) {
      console.error('Failed to delete dividend', err);
      toast.error('Could not delete this dividend. Please check your connection and try again.');
    }
  };

  const handleDuplicate = async (a: Asset) => {
    if (blockIfCombined(a)) return;
    if (!user) {
      toast.error('You need to be logged in to duplicate an asset. Please reload the app and try again.');
      return;
    }
    try {
      await upsertDoc(user, 'assets', {
        ...a,
        id: newId(),
        name: `${a.name} (Copy)`,
        updatedAt: Date.now(),
      });
    } catch (err) {
      console.error('Failed to duplicate asset', err);
      toast.error('Could not duplicate this asset. Please check your connection and try again.');
    }
  };

  // --- Order baseline (for the "Reset order" button) -------------------
  // Sorting is only a temporary view, but a manual move IS saved. To let the
  // person undo moves, the saved order from just before the first move is
  // remembered here; "Reset order" puts it back. It is also saved on this
  // device (per login and profile), so the Reset button is still there after a
  // refresh or after leaving the page — it shows whenever the order differs
  // from that remembered one, not only until the page is reloaded.
  const orderBaselineKey = `aurafin-order-baseline:${user?.uid ?? 'anon'}:${activeProfileId ?? 'all'}`;
  const readStoredBaseline = (): string[] | null => {
    try {
      const raw = localStorage.getItem(orderBaselineKey);
      const v = raw ? JSON.parse(raw) : null;
      return Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : null;
    } catch {
      return null;
    }
  };
  const [orderBaseline, setOrderBaselineState] = useState<string[] | null>(readStoredBaseline);
  const orderBaselineRef = useRef<string[] | null>(orderBaseline);
  const setOrderBaseline = (v: string[] | null) => {
    orderBaselineRef.current = v;
    setOrderBaselineState(v);
    try {
      if (v) localStorage.setItem(orderBaselineKey, JSON.stringify(v));
      else localStorage.removeItem(orderBaselineKey);
    } catch {
      /* storage unavailable: still works until the page is reloaded */
    }
  };
  // Signed in late, or switched profile: pick up that profile's remembered order.
  useEffect(() => {
    const v = readStoredBaseline();
    orderBaselineRef.current = v;
    setOrderBaselineState(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderBaselineKey]);
  // True when the saved order is no longer the one remembered from before the moves.
  const orderChanged = useMemo(() => {
    if (!orderBaseline) return false;
    const live = new Set(assets.map((a) => a.id));
    const was = new Set(orderBaseline);
    const current = [...assets].sort(compareAssetsDefault).map((a) => a.id).filter((id) => was.has(id));
    const before = orderBaseline.filter((id) => live.has(id));
    return current.length !== before.length || current.some((id, i) => id !== before[i]);
  }, [orderBaseline, assets]);
  const showResetOrder = sortKey !== 'recent' || orderChanged;
  /** Remembers the saved order once; returns true if this call created it. */
  const rememberOrderBaseline = () => {
    if (orderBaselineRef.current) return false;
    setOrderBaseline([...assets].sort(compareAssetsDefault).map((x) => x.id));
    return true;
  };
  /** The full holdings order that matches what is on screen right now.
   *  Rows may be filtered (category/type) and/or sorted, so only the visible
   *  holdings trade places: they reuse the slots they already occupy in the
   *  full stored order, in their on-screen sequence. Hidden holdings keep
   *  their position. */
  const orderFromVisible = (visibleIds: string[]) => {
    const full = [...assets].sort(compareAssetsDefault).map((x) => x.id);
    const slots = visibleIds.map((x) => full.indexOf(x)).filter((n) => n !== -1).sort((m, n) => m - n);
    const finalIds = [...full];
    visibleIds
      .filter((x) => full.includes(x))
      .forEach((x, i) => {
        finalIds[slots[i]] = x;
      });
    return finalIds;
  };

  /** Manual reorder from the Holdings table — swaps this asset's position
   *  with its neighbor above/below. Falls back to each asset's current
   *  index as its order the first time it's moved. */
  const handleMove = async (id: string, direction: 'up' | 'down') => {
    if (!user) return;
    // Move relative to what's on screen right now — including when a sort
    // (Current, Invested, Returns, ...) is active — not relative to the
    // stored manual order. The visible arrangement becomes the new manual
    // order, with the chosen holding shifted one step from where it's shown.
    const ids = displayRows.map((r) => r.asset.id);
    const idx = ids.indexOf(id);
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || swapIdx < 0 || swapIdx >= ids.length) return;
    [ids[idx], ids[swapIdx]] = [ids[swapIdx], ids[idx]];
    rememberOrderBaseline();
    setSortKey('manual');
    const finalIds = orderFromVisible(ids);
    try {
      await Promise.all(
        finalIds.map((x, i) => {
          const asset = assets.find((y) => y.id === x);
          return asset && asset.order !== i ? upsertDoc(user, 'assets', { ...asset, order: i }) : null;
        })
      );
    } catch (err) {
      console.error('Failed to reorder assets', err);
    }
  };

  // --- Long-press-to-drag reordering for the Holdings table -------------
  // Press and hold a row for LONG_PRESS_MS without moving more than
  // DRAG_MOVE_CANCEL_PX (so a scroll/tap isn't mistaken for a drag start).
  // Once active, the row follows the pointer between the other rows and,
  // on release, the new order is written back via the same `order` field
  // the Move up/down menu items already use.
  const LONG_PRESS_MS = 350;
  const DRAG_MOVE_CANCEL_PX = 8;
  const DOUBLE_TAP_MS = 300;
  const rowRefs = useRef<Record<string, HTMLElement | null>>({});
  const dragRef = useRef<{
    id: string;
    startY: number;
    lastY: number;
    /** Distance from the pointer to the top of the held row. */
    grab: number;
    timer: ReturnType<typeof setTimeout> | null;
    dragging: boolean;
  } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [manualDragIds, setManualDragIdsState] = useState<string[] | null>(null);
  // Mirror of manualDragIds that the window-level drag listeners can read without going stale.
  const manualIdsRef = useRef<string[] | null>(null);
  const setManualDragIds = (updater: string[] | null | ((ids: string[] | null) => string[] | null)) => {
    const next = typeof updater === 'function' ? updater(manualIdsRef.current) : updater;
    if (next && manualIdsRef.current && next !== manualIdsRef.current) {
      slideFromRef.current = new Map(
        next.flatMap((x) => (rowRefs.current[x] ? [[x, rowRefs.current[x]!.getBoundingClientRect().top] as const] : []))
      );
    }
    manualIdsRef.current = next;
    setManualDragIdsState(next);
  };
  const suppressRowClickRef = useRef(false);
  const slideFromRef = useRef<Map<string, number> | null>(null);
  useLayoutEffect(() => {
    const from = slideFromRef.current;
    slideFromRef.current = null;
    if (from) slideRows(rowRefs.current, from, dragRef.current?.id ?? null);
    const info = dragRef.current;
    const el = info?.dragging ? rowRefs.current[info.id] : null;
    if (info && el) followPointer(el, info.lastY, info.grab);
  }, [manualDragIds]);

  // In place before any finger lands, so a picked-up row moves instead of the page scrolling.
  useEffect(() => {
    const block = (e: TouchEvent) => {
      if (dragRef.current?.dragging && e.cancelable) e.preventDefault();
    };
    document.addEventListener('touchmove', block, { passive: false });
    return () => {
      document.removeEventListener('touchmove', block);
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current.timer);
      setReordering(false);
    };
  }, []);

  // Double tap picks a row up (armed); a single tap still opens it, after a short wait.
  const [armedId, setArmedId] = useState<string | null>(null);
  const clickTimerRef = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const handleRowClick = (a: Asset) => {
    if (suppressRowClickRef.current) return;
    const pending = clickTimerRef.current;
    if (pending) clearTimeout(pending.timer);
    clickTimerRef.current = null;
    if (armedId === a.id) return setArmedId(null);
    if (isViewOnly()) return openHolding(a);
    if (pending?.id === a.id) return setArmedId(a.id);
    clickTimerRef.current = {
      id: a.id,
      timer: setTimeout(() => {
        clickTimerRef.current = null;
        openHolding(a);
      }, DOUBLE_TAP_MS),
    };
  };
  useEffect(() => {
    if (!armedId) return;
    const down = (e: PointerEvent) => {
      if (!rowRefs.current[armedId]?.contains(e.target as Node)) setArmedId(null);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setArmedId(null);
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', esc);
    };
  }, [armedId]);

  const dragSeedRef = useRef<{ ids: string[]; createdBaseline: boolean; wasSorted: boolean } | null>(null);

  const handleRowPointerDown = (e: ReactPointerEvent<HTMLElement>, id: string) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isViewOnly() || (e.target as Element).closest('button, a, input, select, textarea')) return;
    const startY = e.clientY;
    const pickUp = () => {
      if (!dragRef.current || dragRef.current.id !== id) return;
      dragRef.current.dragging = true;
      setReordering(true);
      const el = rowRefs.current[id];
      if (el) dragRef.current.grab = dragRef.current.lastY - restingTop(el);
      setArmedId(null);
      window.getSelection()?.removeAllRanges();
      // Seed the drag from what is ON SCREEN (including an active sort such
      // as Stock name A-Z), not from the saved order — otherwise the list
      // jumps back to the saved order the moment a row is picked up.
      dragSeedRef.current = {
        ids: orderFromVisible(displayRows.map((r) => r.asset.id)),
        createdBaseline: rememberOrderBaseline(),
        wasSorted: sortKey !== 'manual',
      };
      if (sortKey !== 'manual') setSortKey('manual');
      setManualDragIds(dragSeedRef.current.ids);
      setDraggingId(id);
      navigator.vibrate?.(12);
    };
    const armed = armedId === id;
    dragRef.current = { id, startY, lastY: startY, grab: 0, timer: armed ? null : setTimeout(pickUp, LONG_PRESS_MS), dragging: false };
    if (armed) pickUp();
  };

  // Before the long-press fires: moving more than a few pixels means scroll/tap, so cancel it.
  // Once dragging, the window-level listeners below take over (the row itself is re-ordered in
  // the DOM while dragging, which makes row-level pointer events unreliable).
  const handleRowPointerMove = (e: ReactPointerEvent<HTMLElement>, id: string) => {
    const info = dragRef.current;
    if (!info || info.id !== id || info.dragging) return;
    info.lastY = e.clientY;
    if (Math.abs(e.clientY - info.startY) > DRAG_MOVE_CANCEL_PX && info.timer) {
      clearTimeout(info.timer);
      dragRef.current = null;
    }
  };

  /** Moves the dragged holding to wherever the pointer is now, in either direction. */
  const updateDragTarget = (clientY: number) => {
    const info = dragRef.current;
    if (!info || !info.dragging) return;
    const id = info.id;
    setManualDragIds((ids) => {
      if (!ids) return ids;
      const currentIndex = ids.indexOf(id);
      if (currentIndex === -1) return ids;
      // Position among the OTHER rows: the dragged row's own midpoint must not count,
      // otherwise moving up and moving down are measured differently.
      const others = ids.filter((x) => x !== id);
      let targetIndex = others.length;
      for (let i = 0; i < others.length; i++) {
        const el = rowRefs.current[others[i]];
        if (!el) continue;
        if (clientY < restingTop(el) + el.getBoundingClientRect().height / 2) {
          targetIndex = i;
          break;
        }
      }
      // Rows only move inside their own type (Stock, ETF, SIP...), which keeps a fixed block.
      const rankOf = (x: string) => {
        const asset = assets.find((y) => y.id === x);
        return asset ? defaultAssetClassRank(asset) : -1;
      };
      const rank = rankOf(id);
      const first = others.findIndex((x) => rankOf(x) === rank);
      if (first === -1) return ids;
      const end = first + others.filter((x) => rankOf(x) === rank).length;
      targetIndex = Math.min(end, Math.max(first, targetIndex));
      if (targetIndex === currentIndex) return ids;
      const next = [...others];
      next.splice(targetIndex, 0, id);
      return next;
    });
  };

  const finishDrag = async () => {
    const info = dragRef.current;
    if (info?.timer) clearTimeout(info.timer);
    const wasDragging = info?.dragging;
    dragRef.current = null;
    if (!wasDragging || !info) return;
    setReordering(false);
    const dropped = rowRefs.current[info.id];
    if (dropped) dropRow(dropped);
    suppressRowClickRef.current = true;
    setTimeout(() => {
      suppressRowClickRef.current = false;
    }, 0);
    const ids = manualIdsRef.current;
    const seed = dragSeedRef.current;
    dragSeedRef.current = null;
    setDraggingId(null);
    // Picked up and dropped in the same place: nothing changed, so there is
    // nothing to reset (unless a sort was active — that view stays as shown).
    const unchanged = !!ids && !!seed && ids.length === seed.ids.length && ids.every((x, i) => x === seed.ids[i]);
    if (unchanged && seed?.createdBaseline && !seed.wasSorted) setOrderBaseline(null);
    if (ids && user) {
      // Saved together, so a long list doesn't wait for one write at a time.
      await Promise.all(
        ids.map((x, i) => {
          const asset = assets.find((y) => y.id === x);
          return asset && (asset.order ?? -1) !== i ? upsertDoc(user, 'assets', { ...asset, order: i }) : null;
        })
      ).catch((err) => console.error('Failed to reorder assets', err));
    }
    // Keep showing the dropped order until it is saved (no flash back to the
    // old order), unless another drag has already started.
    if (manualIdsRef.current === ids) setManualDragIds(null);
  };

  const handleRowPointerCancel = () => {
    const info = dragRef.current;
    if (info?.timer) clearTimeout(info.timer);
    dragRef.current = null;
    if (info?.dragging) {
      setReordering(false);
      const el = rowRefs.current[info.id];
      if (el) dropRow(el);
    }
    const seed = dragSeedRef.current;
    dragSeedRef.current = null;
    if (seed?.createdBaseline && !seed.wasSorted) setOrderBaseline(null);
    setDraggingId(null);
    setManualDragIds(null);
  };

  // While a drag is active: follow the pointer on the WINDOW (not the row), stop touch screens
  // from scrolling instead, and auto-scroll the page when the pointer nears the top or bottom
  // edge -- without that, a holding could not be dragged up past the sticky header.
  const finishDragRef = useRef(finishDrag);
  finishDragRef.current = finishDrag;
  const updateDragTargetRef = useRef(updateDragTarget);
  updateDragTargetRef.current = updateDragTarget;
  useEffect(() => {
    if (!draggingId) return;
    const TOP_EDGE_PX = 230; // below the sticky top bar
    const BOTTOM_EDGE_PX = 90; // above the bottom nav
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current) return;
      dragRef.current.lastY = e.clientY;
      if (e.cancelable) e.preventDefault();
      updateDragTargetRef.current(e.clientY);
    };
    const onUp = () => {
      void finishDragRef.current();
    };
    const onCancel = () => handleRowPointerCancel();
    const onTouchMove = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    let raf = 0;
    const tick = () => {
      const y = dragRef.current?.lastY;
      if (y !== undefined) {
        const el = rowRefs.current[draggingId];
        if (el) followPointer(el, y, dragRef.current!.grab);
        const bottomStart = window.innerHeight - BOTTOM_EDGE_PX;
        let dy = 0;
        if (y < TOP_EDGE_PX) dy = -Math.min(22, (TOP_EDGE_PX - y) / 6 + 3);
        else if (y > bottomStart) dy = Math.min(22, (y - bottomStart) / 6 + 3);
        if (dy !== 0) {
          window.scrollBy(0, dy);
          updateDragTargetRef.current(y); // rows moved under a still pointer
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      document.removeEventListener('touchmove', onTouchMove);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draggingId]);

  // Sorting (column headers / Sort sheet) is only a temporary view: it is
  // never saved, so a refresh always brings back the saved manual order.
  // This returns to that saved order without refreshing.
  const resetOrder = async () => {
    setSortKey('recent');
    setSortDir('desc');
    const baseline = orderBaselineRef.current;
    setOrderBaseline(null);
    if (!baseline || !user) return;
    // Put the order from before the manual moves back. Holdings added since
    // then go to the end.
    const current = [...assets].sort(compareAssetsDefault).map((x) => x.id);
    const restore = [...baseline.filter((x) => current.includes(x)), ...current.filter((x) => !baseline.includes(x))];
    await Promise.all(
      restore.map((x, i) => {
        const asset = assets.find((y) => y.id === x);
        return asset && (asset.order ?? -1) !== i ? upsertDoc(user, 'assets', { ...asset, order: i }) : null;
      })
    ).catch((err) => console.error('Failed to restore order', err));
  };

  // Same rule as every table: High → Low, then Low → High, then back to the default order
  // (A → Z, Z → A for the name).
  const toggleSort = (key: SortKey) => {
    const next = nextSort<SortKey>({ key: sortKey, dir: sortDir }, key, { key: 'recent', dir: 'desc' }, ['name']);
    setSortKey(next.key);
    setSortDir(next.dir);
  };

  // Compact "Sort  < Current (Invested) > " control above the Holdings
  // table. This is purely a DISPLAY toggle — it switches which figure is
  // shown per row on mobile (mirrors the three data columns of the desktop
  // table: Current/Invested value, Returns, and Market price), but never
  // touches sortKey/sortDir, so the holdings stay in their existing order
  // when you flip it. Actual re-sorting is still done via the clickable
  // column headers below (toggleSort).
  const DISPLAY_METRIC_OPTIONS: { key: 'valueInvested' | 'returns' | 'marketPrice'; label: string }[] = [
    { key: 'valueInvested', label: 'Current (Invested)' },
    { key: 'returns', label: 'Returns (%)' },
    { key: 'marketPrice', label: 'Market price (1D%)' },
  ];
  const [displayMetric, setDisplayMetric] = useState<'valueInvested' | 'returns' | 'marketPrice'>('valueInvested');
  const compactSortIndex = DISPLAY_METRIC_OPTIONS.findIndex((o) => o.key === displayMetric);
  const compactSortLabel = DISPLAY_METRIC_OPTIONS[compactSortIndex].label;
  const cycleCompactSort = (direction: 1 | -1) => {
    const nextIndex = (compactSortIndex + direction + DISPLAY_METRIC_OPTIONS.length) % DISPLAY_METRIC_OPTIONS.length;
    setDisplayMetric(DISPLAY_METRIC_OPTIONS[nextIndex].key);
  };

  // "Sort by" bottom sheet — tapping the "Sort" label opens this instead of
  // re-sorting directly. Choices are staged in draftSortKey/draftSortDir and
  // only committed to the real sortKey/sortDir (which actually reorders the
  // holdings list) when the user taps Apply, mirroring the Kite-style sheet.
  const SORT_BY_OPTIONS: { key: SortKey; label: string }[] = [
    { key: 'recent', label: 'Recently bought' },
    { key: 'value', label: 'Current Value' },
    { key: 'pnlPct', label: 'Returns %' },
    { key: 'dayChange', label: 'Day Change %' },
    { key: 'name', label: 'Stock name' },
  ];
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const sortSheetRef = useSheetSwipeClose(() => setSortSheetOpen(false));
  useBodyScrollLock(sortSheetOpen);
  useHideBottomNav(sortSheetOpen);
  // The sheet opens on the sort that is really active. A sort that isn't one of its choices (manual order,
  // or a column like Qty) selects nothing, rather than pretending it is something else.
  const [draftSortKey, setDraftSortKey] = useState<SortKey>(sortKey);
  const [draftSortDir, setDraftSortDir] = useState<'asc' | 'desc'>(sortDir);
  // When the sheet opened. A second tap / double-tap right after opening lands on the dimmed
  // backdrop and used to close the sheet again immediately ("Sort doesn't open").
  const sortSheetOpenedAtRef = useRef(0);
  const closeSortSheetFromBackdrop = () => {
    if (performance.now() - sortSheetOpenedAtRef.current < 350) return;
    setSortSheetOpen(false);
  };
  const openSortSheet = () => {
    sortSheetOpenedAtRef.current = performance.now();
    setDraftSortKey(sortKey === 'pnl' ? 'pnlPct' : sortKey);
    setDraftSortDir(sortDir);
    setSortSheetOpen(true);
  };
  const applySortSheet = () => {
    setSortKey(draftSortKey);
    setSortDir(draftSortDir);
    setSortSheetOpen(false);
  };

  // Mobile-only "Filter" sheet — on small screens the four filter dropdowns
  // (Category/Type/Tags/Currency) shown inline on desktop would otherwise
  // stack into a tall 2x2 grid above the list, eating most of the screen
  // before you even see a holding. Below `sm` they collapse into a single
  // compact button that opens this sheet with the same controls instead.
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const filterSheetRef = useSheetSwipeClose(() => setFilterSheetOpen(false));
  useBodyScrollLock(filterSheetOpen);
  useHideBottomNav(filterSheetOpen);
  useEffect(() => {
    if (!filtersLoaded) return;
    if (!selectedTypes.includes('stock') && selectedAnalysis.length) setSelectedAnalysis([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTypes, filtersLoaded]);
  const advancedFilterCount =
    selectedAccounts.length + selectedPnl.length + selectedMoves.length + selectedPeriods.length + selectedSectors.length;
  const activeFilterCount =
    selectedCategories.length + selectedTypes.length + selectedCurrencies.length + selectedTags.length + selectedAnalysis.length + advancedFilterCount;
  const clearAllFilters = () => {
    setSelectedAccounts([]);
    setSelectedPnl([]);
    setSelectedMoves([]);
    setSelectedPeriods([]);
    setSelectedSectors([]);
    setSelectedCategories([]);
    setSelectedTypes([]);
    setSelectedCurrencies([]);
    setSelectedTags([]);
    setSelectedAnalysis([]);
  };


  // The five Advanced filters, shared by the desktop row and the mobile Filter sheet.
  const advancedFilters = (closeOnSelect = false) => (
    <>
      <FilterDropdown
        closeOnSelect={closeOnSelect}
        label="Demat account"
        placeholder="Account"
        options={advancedMeta.accountOptions}
        selected={selectedAccounts}
        onChange={setSelectedAccounts}
      />
      <FilterDropdown
        closeOnSelect={closeOnSelect}
        label="Profit / loss"
        placeholder="Any"
        options={PNL_OPTIONS}
        selected={selectedPnl}
        onChange={setSelectedPnl}
      />
      <FilterDropdown
        closeOnSelect={closeOnSelect}
        label="Today's move"
        placeholder="Any"
        options={MOVE_OPTIONS}
        selected={selectedMoves}
        onChange={setSelectedMoves}
      />
      <FilterDropdown
        closeOnSelect={closeOnSelect}
        label="Holding period"
        placeholder="Any"
        options={PERIOD_OPTIONS}
        selected={selectedPeriods}
        onChange={setSelectedPeriods}
      />
      <FilterDropdown
        closeOnSelect={closeOnSelect}
        label="Sector"
        placeholder="Sector"
        options={advancedMeta.sectorOptions}
        selected={selectedSectors}
        onChange={setSelectedSectors}
      />
    </>
  );

  const handleSave = async (asset: Asset) => {
    if (!user) return;
    if (blockIfCombined(asset)) return;
    try {
      await upsertDoc(user, 'assets', asset);
      closeEdit();
    } catch (err) {
      console.error('Failed to save asset', err);
      toast.error('Could not save this asset. Please check your connection and try again.');
    }
  };

  const { exportHoldings: handleExport, fileName: exportBaseName } = useHoldingsExport();

  // Per-holding facts the Advanced filters match on, and the options they offer.
  const { profiles: sectorProfiles, loading: sectorsLoading } = useSectorProfiles(useMemo(() => viewAssets.filter(isSectorAsset), [viewAssets]));
  const customSectorMap = useSectorTargetsStore((st) => st.customSectors);
  const customSectorList = useMemo(() => customSectorDefs(customSectorMap ?? {}), [customSectorMap]);
  const advancedMeta = useMemo(() => {
    const byId = new Map<string, { accounts: string[]; periods: string[]; sector?: string }>();
    const accountLabels = new Map<string, string>();
    const sectorKeys = new Set<string>();
    const now = Date.now();
    for (const a of viewAssets) {
      if (isFullySold(a)) continue;
      const meta: { accounts: string[]; periods: string[]; sector?: string } = { accounts: [], periods: [] };
      if (isInvestmentHolding(a)) {
        const h = computeHoldingPnl(a, undefined, false);
        // Demat accounts that still hold units of this stock. Commodities (gold, silver…) are held by
        // weight, not in a demat account, so they never match the Demat account filter.
        for (const pos of WEIGHT_TRACKED_CLASSES.has(a.assetClass) ? [] : h.accounts) {
          const k = pos.key || NO_ACCOUNT;
          meta.accounts.push(k);
          if (!accountLabels.has(k)) accountLabels.set(k, pos.label || 'No account set');
        }
        // Holding period of the lots still held (FIFO, same as the tax report): a holding with an old and
        // a recent lot counts as both short-term and long-term.
        for (const lot of fifoMatch(h).open) {
          if (!lot.date) continue;
          const days = (now - Date.parse(lot.date)) / 86400000;
          if (!Number.isFinite(days)) continue;
          const period = days > 365 ? 'long' : 'short';
          if (!meta.periods.includes(period)) meta.periods.push(period);
        }
      }
      if (isSectorAsset(a)) {
        meta.sector = classifyAsset(a, sectorProfiles, customSectorList);
        sectorKeys.add(meta.sector);
      }
      byId.set(a.id, meta);
    }
    const accountOptions = [...accountLabels.entries()]
      .map(([value, label]) => ({ value, label }))
      .sort((x, y) => x.label.localeCompare(y.label));
    const sectorOptions = [...sectorKeys]
      .map((value) => ({ value, label: sectorLabel(value, customSectorList) }))
      .sort((x, y) => x.label.localeCompare(y.label));
    return { byId, accountOptions, sectorOptions };
  }, [viewAssets, sectorProfiles, customSectorList]);

  // A choice that no longer exists on any holding (e.g. its last holding was sold) shouldn't keep filtering silently.
  // Skipped until the saved filters AND the holdings have loaded: with the saved selection now surviving a
  // refresh, cleaning up against a still-empty holdings list would wipe it.
  useEffect(() => {
    if (!filtersLoaded || assets.length === 0) return;
    const validAcc = new Set(advancedMeta.accountOptions.map((o) => o.value));
    if (selectedAccounts.some((v) => !validAcc.has(v))) setSelectedAccounts((cur) => cur.filter((v) => validAcc.has(v)));
    // Sector options come from company profiles that load a moment later, so wait for those too.
    if (sectorsLoading || advancedMeta.sectorOptions.length === 0) return;
    const validSec = new Set(advancedMeta.sectorOptions.map((o) => o.value));
    if (selectedSectors.some((v) => !validSec.has(v))) setSelectedSectors((cur) => cur.filter((v) => validSec.has(v)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [advancedMeta, filtersLoaded, sectorsLoading]);

  // Header pills (count / value / invested / P&L): always the WHOLE account, every profile together, whichever
  // profile or filter is active below. Same counting rules as the list's own totals (INR only; a market holding
  // with no live price is left out so value - invested = P&L still holds).
  const headerTotals = useMemo(() => {
    const all = combineAcrossProfiles(allAssets);
    let count = 0;
    let invested = 0;
    let value = 0;
    for (const a of all) {
      if (isFullySold(a)) continue;
      count += 1;
      const c = resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram);
      if (a.currency !== 'INR') continue;
      const marketHolding = !!a.symbol && (a.quantity ?? 0) > 0;
      if (marketHolding && !c.isLive) continue;
      invested += c.invested ?? c.value;
      value += c.value;
    }
    const pnl = value - invested;
    return { count, invested, value, pnl, pnlPercent: invested > 0 ? (pnl / invested) * 100 : 0 };
  }, [allAssets, livePrices, sipValues, liveGoldPricePerGram]);
  const activeAssetCount = viewAssets.filter((a) => !isFullySold(a)).length;
  // The whole holdings book (filter -> value every holding once -> totals -> sort)
  // is recomputed only when its inputs change. It used to re-run on EVERY render
  // of this 2,000-line component -- opening a menu, typing in search, a drag
  // tick -- and valued each asset twice.
  const book = useMemo(() => {
    const q = search.trim().toLowerCase();
    // Value every holding of the active profile ONCE; the filters, the allocation
    // denominator and the visible rows all read from this map.
    const resolvedById = new Map<string, ReturnType<typeof resolveAssetValues>>();
    const resolveOnce = (a: Asset) => {
      let c = resolvedById.get(a.id);
      if (!c) {
        c = resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram);
        resolvedById.set(a.id, c);
      }
      return c;
    };
    // Per-unit 1D change (only meaningful for symbol-priced holdings that
    // have a previous close — e.g. direct stocks; undefined for everything
    // else, which the Holdings table below renders as "—" rather than 0).
    // Between 8:00 AM and market open (9:15 AM) IST, this is pinned to 0
    // instead of showing last night's now-stale change — see
    // useDayChangeResetWindow / isDayChangeResetWindow for why.
    const dayChangeFor = (a: Asset, computed: ReturnType<typeof resolveAssetValues>) => {
      const previousClose = resolvePreviousClose(a.symbol, previousCloses);
      const hasDayChangeData = previousClose !== undefined && computed.currentPrice !== undefined;
      const dayChangePerUnit = hasDayChangeData
        ? dayChangeResetActive
          ? 0
          : Math.round((computed.currentPrice! - previousClose!) * 100) / 100 // paise: no float-noise arrows
        : undefined;
      const dayChangePercent =
        dayChangePerUnit !== undefined && previousClose
          ? dayChangeResetActive
            ? 0
            : ((computed.currentPrice! - previousClose) / previousClose) * 100 // exact values, not the paise-rounded change
          : undefined;
      return { previousClose, dayChangePerUnit, dayChangePercent };
    };
    const filtered = viewAssets
      .filter((a) => {
        // Once a holding has been completely sold out it moves to
        // Investments → Profit & Loss → Sold Investments instead of
        // lingering here as a "0 shares" ghost card — it isn't deleted,
        // just no longer an active position. See utils/investmentPnl.ts.
        if (isFullySold(a)) return false;
        const matchesSearch =
          !q || a.name.toLowerCase().includes(q) || (a.symbol ?? '').toLowerCase().includes(q);
        const category = ASSET_CLASS_TO_CATEGORY[a.assetClass];
        const matchesCategory =
          selectedCategories.length === 0 || (category && selectedCategories.includes(category.key));
        const matchesType = selectedTypes.length === 0 || selectedTypes.includes(a.assetClass);
        const matchesCurrency = selectedCurrencies.length === 0 || selectedCurrencies.includes(a.currency);
        const matchesTags = selectedTags.length === 0 || (a.tags ?? []).some((t) => selectedTags.includes(t));
        const matchesAnalysis =
          selectedAnalysis.length === 0 ||
          a.assetClass !== 'stock' ||
          selectedAnalysis.includes(a.boughtWithoutAnalysis ? 'without' : 'analysed');
        if (!(matchesSearch && matchesCategory && matchesType && matchesCurrency && matchesTags && matchesAnalysis)) return false;

        // Advanced filters.
        const meta = advancedMeta.byId.get(a.id);
        if (selectedAccounts.length > 0 && !(meta?.accounts ?? []).some((k) => selectedAccounts.includes(k))) return false;
        if (selectedPeriods.length > 0 && !(meta?.periods ?? []).some((k) => selectedPeriods.includes(k))) return false;
        if (selectedSectors.length > 0 && !(meta?.sector !== undefined && selectedSectors.includes(meta.sector))) return false;
        if (selectedPnl.length > 0) {
          const pnl = resolveOnce(a).pnl;
          const kind = pnl === undefined ? undefined : pnl > 0.005 ? 'gain' : pnl < -0.005 ? 'loss' : 'flat';
          if (!kind || !selectedPnl.includes(kind)) return false;
        }
        if (selectedMoves.length > 0) {
          const d = dayChangeFor(a, resolveOnce(a)).dayChangePerUnit;
          const kind = d === undefined || d === 0 ? undefined : d > 0 ? 'up' : 'down';
          if (!kind || !selectedMoves.includes(kind)) return false;
        }
        return true;
      })
      .sort(compareAssetsDefault);

    // Allocation % is based on money put in (cost basis), not current
    // market value — so a holding's slice of the pie stays put day to day
    // and only moves when you actually buy/sell, instead of shifting every
    // time prices move (which used to make winners look "more allocated"
    // and losers look "less allocated" with no actual trade behind it).
    const totalInvestedForAlloc = viewAssets.reduce((s, a) => {
      const c = resolveOnce(a);
      return s + (c.invested ?? c.value);
    }, 0);

    const rows = filtered.map((a) => {
      const computed = resolveOnce(a);
      const allocBasis = computed.invested ?? computed.value;
      const alloc = totalInvestedForAlloc > 0 ? (allocBasis / totalInvestedForAlloc) * 100 : 0;
      const { previousClose, dayChangePerUnit, dayChangePercent } = dayChangeFor(a, computed);
      return { asset: a, ...computed, alloc, previousClose, dayChangePerUnit, dayChangePercent };
    });

    // Only holdings whose figures can be trusted go into the headline totals:
    //  - a market holding (symbol + quantity) with NO live price would be valued from the old
    //    number saved when it was added, which made "Total returns" jump to a wrong figure;
    //  - holdings in another currency (e.g. USD) cannot be added to a rupee total as-is.
    // Both are left out of the three totals together, so value - invested = returns always
    // holds, and the card says how many were left out.
    const isCounted = (r: (typeof rows)[number]) => {
      if (r.asset.currency !== 'INR') return false;
      const marketHolding = !!r.asset.symbol && (r.asset.quantity ?? 0) > 0;
      return !marketHolding || r.isLive;
    };
    const countedRows = rows.filter(isCounted);
    const excludedCount = rows.length - countedRows.length;
    const totalInvested = countedRows.reduce((s, r) => s + (r.invested ?? r.value), 0);
    const totalCurrentValue = countedRows.reduce((s, r) => s + r.value, 0);
    const totalPnl = totalCurrentValue - totalInvested;
    const totalPnlPercent = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;

    // 1D return on the filtered book: sum of each holding's per-unit change ×
    // quantity, expressed as a % of what the book was worth at yesterday's
    // close (not today's) — the standard way brokers compute this, so a
    // holding you bought today at a gain doesn't inflate "how much did my
    // *existing* portfolio move today". Only holdings with a known previous
    // close (i.e. actual live symbol quotes) contribute.
    // Same function the Overview's Net worth card uses, so the two screens always agree.
    const bookDay = computeBookDayChange(
      filtered, livePrices, sipValues, liveGoldPricePerGram, previousCloses, dayChangeResetActive, resolveOnce
    );
    const has1dData = bookDay !== null;
    const total1dAbs = bookDay?.amount ?? 0;
    const total1dPercent = bookDay?.percent ?? 0;

    const sortedRows =
      sortKey === 'manual'
        ? rows
        : [...rows].sort((a, b) => {
            // Whatever the sort, the asset-class blocks keep their fixed order (Stock, ETF, SIP,
            // Commodities, FD/RD, Cash & Savings at the very bottom). The chosen sort only orders
            // the holdings inside each block, so e.g. Cash & Savings never climbs above stocks.
            const classDiff = defaultAssetClassRank(a.asset) - defaultAssetClassRank(b.asset);
            if (classDiff !== 0) return classDiff;
            const dir = sortDir === 'asc' ? 1 : -1;
            const getVal = (r: (typeof rows)[number]): string | number => {
              switch (sortKey) {
                case 'recent':
                  return latestBuyTime(r.asset);
                case 'name':
                  return r.asset.name.toLowerCase();
                case 'qty':
                  return r.asset.quantity ?? 0;
                case 'avgCost':
                  return r.asset.avgCost ?? 0;
                case 'perUnit':
                  return r.currentPrice ?? 0;
                case 'invested':
                  return r.invested ?? 0;
                case 'value':
                  return r.value;
                case 'pnl':
                  return r.pnl ?? 0;
                case 'pnlPct':
                  // Return in percent. Holdings with no return figure (no cost) go last either way.
                  return r.pnlPercent ?? (sortDir === 'asc' ? Infinity : -Infinity);
                case 'alloc':
                  return r.alloc;
                case 'dayChange':
                  // No day-change figure (no live price): always last, whichever way it is sorted.
                  return r.dayChangePercent ?? (sortDir === 'asc' ? Infinity : -Infinity);
                default:
                  return 0;
              }
            };
            const av = getVal(a);
            const bv = getVal(b);
            if (typeof av === 'string' || typeof bv === 'string') {
              return String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: 'base' }) * dir;
            }
            // Equal (or both missing): newest purchase first, then by name, so the order is always the same.
            if (av === bv) return latestBuyTime(b.asset) - latestBuyTime(a.asset) || a.asset.name.localeCompare(b.asset.name);
            return (av - bv) * dir;
          });

    return { filtered, rows, sortedRows, totalInvested, totalCurrentValue, totalPnl, totalPnlPercent, has1dData, total1dAbs, total1dPercent, excludedCount };
  }, [
    viewAssets,
    search,
    selectedCategories,
    selectedTypes,
    selectedCurrencies,
    selectedTags,
    selectedAnalysis,
    selectedAccounts,
    selectedPnl,
    selectedMoves,
    selectedPeriods,
    selectedSectors,
    advancedMeta,
    livePrices,
    sipValues,
    liveGoldPricePerGram,
    previousCloses,
    dayChangeResetActive,
    sortKey,
    sortDir,
  ]);
  const { filtered, rows, sortedRows, totalInvested, totalCurrentValue, totalPnl, totalPnlPercent, has1dData, total1dAbs, total1dPercent } = book;

  const categoryOptions = ASSET_TAXONOMY.filter((cat) =>
    viewAssets.some((a) => (ASSET_CLASS_TO_CATEGORY[a.assetClass] ?? cat).key === cat.key)
  ).map((cat) => ({ value: cat.key, label: cat.label }));

  const typeOptions = Array.from(
    new Set(
      viewAssets
        .filter((a) => {
          const category = ASSET_CLASS_TO_CATEGORY[a.assetClass];
          return (
            selectedCategories.length === 0 || (category && selectedCategories.includes(category.key))
          );
        })
        .map((a) => a.assetClass)
    )
  ).map((cls) => ({ value: cls, label: ASSET_CLASS_LABELS[cls] ?? cls }));

  const tagOptions = Array.from(new Set<string>(viewAssets.flatMap((a): string[] => a.tags ?? [])))
    .sort((x, y) => x.localeCompare(y))
    .map((t) => ({ value: t, label: t }));

  // A tag that no longer exists on any holding (removed or renamed) shouldn't keep filtering silently.
  useEffect(() => {
    if (!filtersLoaded || assets.length === 0) return;
    const valid = new Set(tagOptions.map((o) => o.value));
    if (selectedTags.some((t) => !valid.has(t))) setSelectedTags((cur) => cur.filter((t) => valid.has(t)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tagOptions.map((o) => o.value).join(','), filtersLoaded]);

  const currencyOptions = Array.from(new Set(viewAssets.map((a) => a.currency))).map((c) => ({
    value: c,
    label: c,
  }));

  useEffect(() => {
    const valid = new Set<string>(typeOptions.map((o) => o.value));
    const filtered = selectedTypes.filter((t) => valid.has(t));
    if (filtered.length !== selectedTypes.length) {
      setSelectedTypes(filtered);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategories.join(',')]);

  // While a long-press drag is in progress, render rows in the live drag
  // order instead of sortedRows, so the row visibly moves as you drag it.
  const displayRows = manualDragIds
    ? (manualDragIds
        .map((id) => sortedRows.find((r) => r.asset.id === id))
        .filter((r): r is (typeof sortedRows)[number] => !!r))
    : sortedRows;

  const openEdit = (a: Asset, fromDetail = false, addPurchase = false) => {
    if (isViewOnly()) return;
    editReturnRef.current = fromDetail ? a : null;
    setEditAddPurchase(addPurchase);
    // Remember the list's scroll spot (unless we came from a detail page,
    // which already saved it) so Back returns to the same place.
    if (!viewingAsset) listScrollPosRef.current = window.scrollY;
    setEditing(a);
    setModalOpen(true);
  };

  // Edit Asset is a normal page inside the content area (sidebar and top bar
  // stay in place), not an overlay.
  if (modalOpen && editing) {
    return (
      <div className="animate-detail-in">
        {householdProfiles.length >= 2 && (editing.combinedFrom || (editing.profileId && holdingKeys(editing).length > 0)) ? (
          <ProfileScopedAssetEdit
            key={editing.id}
            editing={editing}
            allAssets={allAssets}
            onSave={handleSave}
            onClose={closeEdit}
            onDeleteHolding={async (id) => {
              await handleDelete(id, true);
              closeEdit();
            }}
            addPurchaseOnOpen={editAddPurchase}
          />
        ) : (
          <AssetDetailsForm
            key={editing.id}
            initial={editing}
            onSave={handleSave}
            onClose={closeEdit}
            addPurchaseOnOpen={editAddPurchase}
          />
        )}
      </div>
    );
  }

  if (viewingAsset && !viewingFullySold) {
    const live = viewAssets.find((x) => x.id === viewingAsset.id) ?? viewingAsset;
    // "Holding"-style assets (equities/funds/crypto priced per-unit, or
    // weight-tracked metals) get the brokerage-style Holding details
    // screen; everything else (FDs, real estate, cash, etc.) keeps the
    // simpler DETAILS-grid layout, since Mkt price/Avg price/XIRR/
    // Breakdown don't apply to them.
    const isHoldingStyle =
      (SYMBOL_ENABLED_CLASSES.has(live.assetClass) || WEIGHT_TRACKED_CLASSES.has(live.assetClass)) &&
      (live.quantity ?? 0) > 0 &&
      buildHoldingLots(live).length > 0;
    const detailProps = {
      asset: live,
      onBack: closeViewing,
      onEdit: (a: Asset) => {
        setViewingAsset(null);
        openEdit(a, true);
      },
      // Holding details "Buy": open the same edit form with a new purchase row ready.
      onBuy: (a: Asset) => {
        setViewingAsset(null);
        openEdit(a, true, true);
      },
      onDelete: async (id: string) => {
        await handleDelete(id, true);
        setViewingAsset(null);
      },
      onQuickUpdate: handleQuickUpdate,
      // Only meaningful for HoldingDetailView's Buy/Sell/Dividend action,
      // but harmless to pass through to AssetDetailPage too since it just
      // won't use them.
      // Cash/bank accounts are household-wide (same accounts everyone in
      // the household can pay into/out of), not scoped to whichever family
      // member profile happens to be active — mirrors the Accounts tab on
      // the Money page, which also lists every cash account regardless of
      // the active profile. Using the profile-filtered `assets` here would
      // hide perfectly good accounts whenever a specific profile is active.
      accounts: allAssets.filter((a) => a.assetClass === 'cash'),
      onLogTransaction: handleLogTransaction,
      onDeleteDividend: handleDeleteDividend,
    };
    return (
      <div className={detailClosing ? 'animate-detail-out' : 'animate-detail-in'}>
        {isHoldingStyle ? <HoldingDetailView {...detailProps} /> : <AssetDetailPage {...detailProps} />}
      </div>
    );
  }

  function SortHeader({
    label,
    sortKeyName,
    align = 'left',
    className,
  }: {
    label: string;
    sortKeyName: SortKey;
    align?: 'left' | 'right';
    className?: string;
  }) {
    const active = sortKey === sortKeyName || (sortKeyName === 'pnl' && sortKey === 'pnlPct');
    return (
      <Th
        sortable
        align={align}
        active={active}
        dir={sortDir}
        textSort={sortKeyName === 'name'}
        onSort={() => toggleSort(sortKeyName)}
        className={className}
      >
        {label}
      </Th>
    );
  }

  return (
    <div className={`space-y-4${listReturning ? ' animate-list-return' : ''}`}>
      <PageHeader
        title="Assets"
        titleAccessory={
          // Phones: same overlapping profile circles as Overview, at the end of the title row.
          <span className="md:hidden">
            <ProfileSwitcher stack />
          </span>
        }
        description={
          <HeaderPills
            singleLine
            pills={[
              { value: headerTotals.count, label: headerTotals.count === 1 ? 'asset' : 'assets' },
              { value: privacyMode ? PRIVACY_DOTS : formatPreciseCurrency(headerTotals.value), label: 'current value', shortLabel: 'value', tone: 'neutral' },
              ...(headerTotals.invested > 0
                ? [
                    {
                      value: privacyMode ? PRIVACY_DOTS : `${rawSignedCurrency(headerTotals.pnl, 'INR', 0)} (${rawPercentMagnitude(headerTotals.pnlPercent)})`,
                      label: 'overall P&L',
                      shortLabel: 'P&L',
                      tone: (headerTotals.pnl >= 0 ? 'brand' : 'red') as 'brand' | 'red',
                      valueTone: (headerTotals.pnl >= 0 ? 'positive' : 'negative') as 'positive' | 'negative',
                    },
                  ]
                : []),
            ]}
          />
        }
        actions={
          <>
            <div className="relative flex-1 min-w-[140px] sm:flex-none sm:w-56">
              <Input
                ref={searchInputRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search assets"
                aria-label="Search assets"
                title={`Search assets (${SHORTCUT_HINT.findAssets})`}
                aria-keyshortcuts="Control+F Meta+F"
                leftIcon={<Search size={16} />}
              />
            </div>
            <Button
              variant="secondary"
              className="max-md:hidden"
              leftIcon={<BarChart2 size={15} />}
              onClick={() => setTab('allocation')}
            >
              Analyse
            </Button>
            <ExportButton onExport={handleExport} fileName={`${exportBaseName}.xlsx`} disabled={assets.length === 0} />
            <Button onClick={onAdd} leftIcon={<Plus size={16} />} className="flex-1 sm:flex-none">
              Add asset
            </Button>
          </>
        }
      />

      {/* Typing a search query hides the tabs, filter row, and the holdings
          summary card so the list of matches gets the space — nothing here
          affects what's actually being filtered, just what's shown above
          the results while a query is active. */}
      {!isSearching && (
        <>
          <TabNav tab={tab} setTab={setTab} />

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Desktop/tablet: Category, Type, Tags, Currency and Advanced all on one line. */}
            <div className="hidden sm:flex sm:items-end gap-3 flex-1">
              <FilterDropdown
                label="Filter"
                placeholder="Category"
                options={categoryOptions}
                selected={selectedCategories}
                onChange={setSelectedCategories}
              />
              <FilterDropdown
                label="Type"
                placeholder="Type"
                options={typeOptions}
                selected={selectedTypes}
                onChange={setSelectedTypes}
                extra={
                  selectedTypes.includes('stock')
                    ? { afterValue: 'stock', heading: 'Analysis', options: analysisOptions, selected: selectedAnalysis, onChange: setSelectedAnalysis }
                    : undefined
                }
              />
              <FilterDropdown label="Tags" placeholder="Tag" options={tagOptions} selected={selectedTags} onChange={setSelectedTags} />
              <FilterDropdown
                label="Currency"
                placeholder="Currency"
                options={currencyOptions}
                selected={selectedCurrencies}
                onChange={setSelectedCurrencies}
              />
              <button
                type="button"
                onClick={() => setAdvancedOpen((o) => !o)}
                aria-expanded={advancedOpen}
                className={`shrink-0 min-h-10 inline-flex items-center gap-1.5 border rounded-xl px-3.5 bg-surface text-sm font-medium shadow-sm transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-brand-400/50 ${
                  advancedOpen || advancedFilterCount > 0 ? 'border-brand-500 text-brand-700 dark:text-brand-400' : 'border-line text-ink hover:border-slate-300'
                }`}
              >
                <SlidersHorizontal size={15} strokeWidth={2.25} />
                Advanced
                {advancedFilterCount > 0 && (
                  <span className="inline-flex items-center justify-center h-4 min-w-4 px-1 rounded-full bg-brand-600 text-white text-[10px] font-semibold">
                    {advancedFilterCount}
                  </span>
                )}
                <ChevronDown size={14} className={`transition-transform ${advancedOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {/* Mobile: a single compact button opens a bottom sheet with
               the same filters, instead of stacking all four inline. */}
            <button
              type="button"
              onClick={() => setFilterSheetOpen(true)}
              className="sm:hidden inline-flex items-center gap-1.5 border border-line rounded-lg px-3.5 py-2 bg-surface text-sm font-medium text-ink hover:border-slate-300 transition-colors"
            >
              <ListFilter size={15} strokeWidth={2.25} />
              Filter
              {activeFilterCount > 0 && (
                <span className="inline-flex items-center justify-center h-4 min-w-4 px-1 rounded-full bg-brand-600 text-white text-[10px] font-semibold">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Desktop/tablet: the five Advanced filters, opened by the Advanced button. */}
          {advancedOpen && (
            <div className="hidden sm:grid sm:grid-cols-5 gap-3">
              {advancedFilters()}
            </div>
          )}
        </>
      )}

      {filterSheetOpen && createPortal(
        <div
          className="animate-backdrop-in fixed inset-0 z-50 bg-slate-900/40 flex items-end sm:justify-center"
          onClick={() => setFilterSheetOpen(false)}
        >
          <div
            ref={filterSheetRef}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-in w-full sm:max-w-sm bg-surface rounded-t-2xl sm:rounded-2xl sm:mb-6 sm:shadow-2xl max-md:pb-[calc(8px_+_env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] max-h-[85vh] sm:max-h-[75vh] overflow-y-auto overscroll-contain"
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600 sm:hidden" aria-hidden />
            <div className="px-5 pt-5 pb-1 flex items-center justify-between">
              <h3 className="text-lg font-bold text-ink">Filters</h3>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-sm font-medium text-brand-700 dark:text-brand-400"
                >
                  Clear all
                </button>
              )}
            </div>
            <div className="px-5 pb-2 pt-3 space-y-4">
              <FilterDropdown
                closeOnSelect
                label="Category"
                placeholder="Category"
                options={categoryOptions}
                selected={selectedCategories}
                onChange={setSelectedCategories}
              />
              <FilterDropdown
                closeOnSelect
                label="Type"
                placeholder="Type"
                options={typeOptions}
                selected={selectedTypes}
                onChange={setSelectedTypes}
                extra={
                  selectedTypes.includes('stock')
                    ? { afterValue: 'stock', heading: 'Analysis', options: analysisOptions, selected: selectedAnalysis, onChange: setSelectedAnalysis }
                    : undefined
                }
              />
              <FilterDropdown closeOnSelect label="Tags" placeholder="Tag" options={tagOptions} selected={selectedTags} onChange={setSelectedTags} />
              <FilterDropdown
                closeOnSelect
                label="Currency"
                placeholder="Currency"
                options={currencyOptions}
                selected={selectedCurrencies}
                onChange={setSelectedCurrencies}
              />
              <div className="pt-2 border-t border-line-soft">
                <button
                  type="button"
                  onClick={() => setMobileAdvancedOpen((o) => !o)}
                  aria-expanded={mobileAdvancedOpen}
                  className={`w-full min-h-11 inline-flex items-center justify-between gap-2 border rounded-xl px-4 bg-surface text-sm font-medium transition-colors ${
                    mobileAdvancedOpen || advancedFilterCount > 0 ? 'border-brand-500 text-brand-700 dark:text-brand-400' : 'border-line text-ink'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <SlidersHorizontal size={15} strokeWidth={2.25} />
                    Advanced
                    {advancedFilterCount > 0 && (
                      <span className="inline-flex items-center justify-center h-4 min-w-4 px-1 rounded-full bg-brand-600 text-white text-[10px] font-semibold">
                        {advancedFilterCount}
                      </span>
                    )}
                  </span>
                  <ChevronDown size={16} className={`transition-transform ${mobileAdvancedOpen ? 'rotate-180' : ''}`} />
                </button>
                {mobileAdvancedOpen && <div className="space-y-4 mt-4">{advancedFilters(true)}</div>}
              </div>
            </div>
            <div className="px-5 pt-4 pb-5">
              <button
                type="button"
                onClick={() => setFilterSheetOpen(false)}
                className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-semibold py-3 rounded-xl transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {filtered.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={<TrendingUp size={22} />}
            title={activeAssetCount === 0 ? 'No holdings yet' : 'No assets match your filters'}
            description={
              activeAssetCount === 0
                ? 'Add your first stock to see your net worth'
                : 'Try a different search term or clear a filter.'
            }
            action={
              activeAssetCount === 0 ? (
                <Button onClick={onAdd} leftIcon={<Plus size={16} />}>
                  Add holding
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {/* Unified holdings summary card — the figures shown here all
              derive from the same totals the old five-card KPI strip used
              (current value, invested, overall P&L, 1D returns), just laid
              out as one card. Realized P&L still lives on the linked
              Performance page (chart icon, right). Hidden while a search
              query is active, same as the tabs and filter row above. */}
          {!isSearching && (
          <Card padding="none" className="rounded-[26px] p-5 sm:p-6 border-line/70">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-muted uppercase">
                  Holdings ({rows.length})
                  <ChevronDown size={13} strokeWidth={2.5} />
                </span>
                <div className="mt-1.5 min-h-[36px] sm:min-h-[40px] flex items-center">
                  {!totalsReady ? (
                    <LoadingDots />
                  ) : (
                    <span className="font-numeric text-[26px] sm:text-[32px] font-bold tracking-tight text-ink whitespace-nowrap animate-value-in">
                      {/* Paise are dropped on phones: the figure never splits across two lines. */}
                      <SplitAmount text={maskAmount(totalCurrentValue, 'INR', privacyMode, { fractionDigits: 2 })} decimalClassName="text-[0.62em] font-semibold hidden sm:inline" />
                    </span>
                  )}
                </div>
              </div>
              {/* Below lg: icon-only circular buttons, unchanged. */}
              <div className="flex lg:hidden items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={togglePrivacy}
                  aria-label={privacyMode ? 'Show amounts' : 'Hide amounts'}
                  className={`keep-round h-9 w-9 rounded-full border flex items-center justify-center hover:text-ink transition-colors ${
                    privacyMode
                      ? 'border-transparent bg-slate-200 dark:bg-slate-700 text-ink'
                      : 'border-line text-muted hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {privacyMode ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
                </button>
                <Link
                  to="/wealth/performance"
                  aria-label="View performance"
                  className="keep-round h-9 w-9 rounded-full border border-line flex items-center justify-center text-muted hover:text-ink hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
                >
                  <BarChart2 size={16} strokeWidth={1.75} />
                </Link>
                <ExportButton variant="round" onExport={handleExport} fileName={`${exportBaseName}.xlsx`} disabled={assets.length === 0} />
              </div>
              {/* lg and up: labelled "Analyse" pill first, then the two
                  circular icon buttons — same actions, laptop layout. */}
              <div className="hidden lg:flex items-center gap-2 shrink-0">
                <Link
                  to="/wealth/performance"
                  className="inline-flex items-center gap-1.5 keep-round h-9 px-3.5 rounded-full border border-line text-sm font-medium text-ink hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
                >
                  <BarChart2 size={15} strokeWidth={1.75} />
                  Analyse
                </Link>
                <button
                  type="button"
                  onClick={togglePrivacy}
                  aria-label={privacyMode ? 'Show amounts' : 'Hide amounts'}
                  className={`keep-round h-9 w-9 rounded-full border flex items-center justify-center hover:text-ink transition-colors ${
                    privacyMode
                      ? 'border-transparent bg-slate-200 dark:bg-slate-700 text-ink'
                      : 'border-line text-muted hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  {privacyMode ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
                </button>
                <ExportButton variant="round" onExport={handleExport} fileName={`${exportBaseName}.xlsx`} disabled={assets.length === 0} />
              </div>
            </div>

            <div className="my-4 sm:my-5 border-t border-dashed border-line" />

            {/* Below lg: stacked rows, label left / value right. */}
            <div className="lg:hidden space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[13px] sm:text-sm text-muted">1D returns</span>
                {!totalsReady ? (
                  <LoadingDots />
                ) : (
                  <span
                    className={cn(
                      'font-numeric text-sm sm:text-base font-semibold text-right',
                      !has1dData ? 'text-ink' : total1dAbs >= 0 ? 'text-positive' : 'text-negative'
                    )}
                  >
                    {!has1dData
                      ? '—'
                      : (privacyMode ? PRIVACY_DOTS : `${rawSignedCurrency(total1dAbs, 'INR', 2)} (${rawPercentMagnitude(total1dPercent)})`)}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[13px] sm:text-sm text-muted">Total returns</span>
                {!totalsReady ? (
                  <LoadingDots />
                ) : (
                  <span
                    className={cn(
                      'font-numeric text-sm sm:text-base font-semibold text-right',
                      totalPnl >= 0 ? 'text-positive' : 'text-negative'
                    )}
                  >
                    {(privacyMode ? PRIVACY_DOTS : `${rawSignedCurrency(totalPnl, 'INR', 2)} (${rawPercentMagnitude(totalPnlPercent)})`)}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[13px] sm:text-sm text-muted">Invested</span>
                {!totalsReady ? (
                  <LoadingDots />
                ) : (
                  <span className="font-numeric text-sm sm:text-base font-semibold text-ink text-right">
                    {maskAmount(totalInvested, 'INR', privacyMode, { fractionDigits: 2 })}
                  </span>
                )}
              </div>
            </div>

            {/* lg and up: three columns — Invested value (left), 1D returns
                (centre), Total returns (right) — label above value. */}
            <div className="hidden lg:grid lg:grid-cols-3 lg:gap-6">
              <div className="text-left">
                <p className="text-sm text-muted">Invested value</p>
                {!totalsReady ? (
                  <LoadingDots className="mt-1.5" />
                ) : (
                  <p className="mt-1.5 font-numeric text-sm font-semibold text-ink">
                    {maskAmount(totalInvested, 'INR', privacyMode, { fractionDigits: 2 })}
                  </p>
                )}
              </div>
              <div className="text-center">
                <p className="text-sm text-muted">1D returns</p>
                {!totalsReady ? (
                  <LoadingDots className="mt-1.5 justify-center" />
                ) : (
                  <p
                    className={cn(
                      'mt-1.5 font-numeric text-sm font-semibold',
                      !has1dData ? 'text-ink' : total1dAbs >= 0 ? 'text-positive' : 'text-negative'
                    )}
                  >
                    {!has1dData
                      ? '—'
                      : (privacyMode ? PRIVACY_DOTS : `${rawSignedCurrency(total1dAbs, 'INR', 2)} (${rawPercentMagnitude(total1dPercent)})`)}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-sm text-muted">Total returns</p>
                {!totalsReady ? (
                  <LoadingDots className="mt-1.5 justify-end" />
                ) : (
                  <p
                    className={cn(
                      'mt-1.5 font-numeric text-sm font-semibold',
                      totalPnl >= 0 ? 'text-positive' : 'text-negative'
                    )}
                  >
                    {(privacyMode ? PRIVACY_DOTS : `${rawSignedCurrency(totalPnl, 'INR', 2)} (${rawPercentMagnitude(totalPnlPercent)})`)}
                  </p>
                )}
              </div>
            </div>
          </Card>
          )}

          {/* Compact display toggle — cycles which figure is shown per row
              in the mobile list below (mirrors the three data columns of
              the desktop table). Purely cosmetic — never re-sorts. */}
          <div className="flex items-center justify-between gap-2 px-1 sm:hidden">
            {/* Reset order sits right next to Sort (both are about row order) so the
                display switcher on the right keeps the row to itself. */}
            <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={openSortSheet}
              aria-haspopup="dialog"
              // The visible label is only ~20px tall; on a phone a thumb often lands just
              // outside it and the tap does nothing. The padding enlarges the tappable area
              // (to ~44px) and the matching negative margins keep the row looking the same.
              className="inline-flex items-center gap-1 w-fit -ml-2 -mr-3 -my-3 py-3 pl-2 pr-3 touch-manipulation select-none"
            >
              <span className="text-sm font-semibold text-ink">Sort</span>
              <ListFilter size={15} strokeWidth={2.25} className="text-ink" />
            </button>
            {showResetOrder && (
              <button
                type="button"
                onClick={resetOrder}
                className="ml-auto inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-line text-xs font-medium text-ink whitespace-nowrap shrink-0"
              >
                <RotateCcw size={12} strokeWidth={2.25} /> Reset order
              </button>
            )}
            </div>
            <div
              role="button"
              tabIndex={0}
              onClick={() => cycleCompactSort(1)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  cycleCompactSort(1);
                }
              }}
              className="inline-flex items-center gap-1 w-fit shrink-0 cursor-pointer select-none"
            >
              <div className="flex items-center text-ink">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    cycleCompactSort(-1);
                  }}
                  aria-label="Previous display option"
                  className="h-5 w-4 flex items-center justify-center hover:text-slate-500 dark:hover:text-slate-300 transition-colors"
                >
                  <ChevronLeft size={15} strokeWidth={2.5} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    cycleCompactSort(1);
                  }}
                  aria-label="Next display option"
                  className="h-5 w-4 flex items-center justify-center hover:text-slate-500 dark:hover:text-slate-300 transition-colors"
                >
                  <ChevronRight size={15} strokeWidth={2.5} />
                </button>
              </div>
              <span
                key={compactSortLabel}
                className="text-sm font-semibold text-ink animate-value-in whitespace-nowrap"
              >
                {compactSortLabel}
              </span>
            </div>
          </div>

          {/* Mobile holdings list — shows a single value per row (Current or
              Invested, driven by the Sort control above) instead of the
              wide multi-column table, so nothing gets cut off on small
              screens. The full table below is for sm+ screens where there's
              room for every column. */}
          {!isSmUp && (
          <div className="bg-surface divide-y divide-line-soft -mx-4">
            {displayRows.map((r) => {
              const a = r.asset;
              const invested = r.invested ?? r.value;
              const qty = a.quantity ?? 0;
              const subtitle =
                a.assetClass === 'stock' && qty > 0
                  ? `${qty} share${qty === 1 ? '' : 's'}`
                  : WEIGHT_TRACKED_CLASSES.has(a.assetClass) && qty > 0
                    ? `${formatGrams(qty)}g`
                    : qty > 0
                      ? `${qty} unit${qty === 1 ? '' : 's'}`
                      : ASSET_CLASS_LABELS[a.assetClass];
              const loading = isAssetLivePriced(a) && !totalsReady;
              const isBeingDragged = draggingId === a.id;
              return (
                <div
                  key={a.id}
                  ref={(el) => {
                    rowRefs.current[a.id] = el;
                  }}
                  role="button"
                  tabIndex={0}
                  // Long press or double tap a holding, then drag it up or down.
                  onPointerDown={(e) => handleRowPointerDown(e, a.id)}
                  onPointerMove={(e) => handleRowPointerMove(e, a.id)}
                  onPointerUp={finishDrag}
                  onPointerCancel={handleRowPointerCancel}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={() => handleRowClick(a)}
                  onKeyDown={(e) => {
                    // Ignore keys pressed on the buttons inside the row (e.g. its "..." menu).
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openHolding(a);
                    }
                  }}
                  style={{ touchAction: armedId === a.id ? 'none' : undefined, WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
                  className={`grid grid-cols-[1fr_auto] items-center gap-2 px-4 py-3 active:bg-slate-50 dark:active:bg-slate-800/40 cursor-pointer select-none ${
                    isBeingDragged ? 'relative z-10 bg-surface rounded-xl shadow-2xl ring-2 ring-brand-400 touch-none' : armedId === a.id ? 'ring-2 ring-inset ring-brand-400' : ''
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    {MARKET_SELECTABLE_CLASSES.has(a.assetClass) && (a.symbol || a.assetClass === 'etf') && (
                      <CompanyLogo symbol={a.symbol} name={a.name} market={a.market ?? 'IN'} isin={a.isin} size={30} />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink leading-snug break-words">{a.name}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5 truncate flex items-center gap-1">
                        <span className="truncate">{subtitle}{a.combinedFrom ? ` · ${a.combinedFrom.length} profiles` : ''}</span>
                        {isUnknownHolding(a) && (
                          <span title="Unknown" aria-label="Unknown" className="shrink-0 inline-flex">
                            <AlertTriangle size={13} className="text-red-500" />
                          </span>
                        )}
                        {isKnownHolding(a) && (
                          <span title="Known" aria-label="Known" className="shrink-0 inline-flex">
                            <CheckCircle2 size={13} className="text-emerald-600" />
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-0.5">
                    {/* Tapping the values cycles Current(Invested) → Returns →
                        Market price for every row (same as the header
                        toggle) instead of opening the holding. */}
                    <div
                      className="text-right shrink-0 cursor-pointer -my-3 py-3 pl-3"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (suppressRowClickRef.current) return;
                        cycleCompactSort(1);
                      }}
                    >
                      {loading ? (
                        <span className="inline-block h-3 w-12 rounded skeleton-shimmer ml-auto" />
                      ) : displayMetric === 'returns' ? (
                        <>
                          <div className={`text-sm font-semibold animate-value-in ${(r.pnl ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                            {r.pnl !== undefined && !privacyMode && r.pnl !== 0 && <TrendArrow up={r.pnl > 0} className="mr-1" />}
                            {r.pnl !== undefined ? (privacyMode ? PRIVACY_DOTS : formatSignedCurrency(r.pnl, a.currency)) : '—'}
                          </div>
                          <div className={`text-[11px] mt-0.5 ${(r.pnl ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                            {r.pnlPercent !== undefined && !privacyMode ? formatPercentMagnitude(r.pnlPercent) : ''}
                          </div>
                        </>
                      ) : displayMetric === 'marketPrice' ? (
                        <>
                          <div className="text-sm font-semibold text-ink animate-value-in">
                            {r.currentPrice !== undefined ? maskPreciseAmount(r.currentPrice, a.currency, privacyMode) : '—'}
                          </div>
                          <div className={`text-[11px] mt-0.5 ${(r.dayChangePerUnit ?? 0) >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                            {r.dayChangePerUnit !== undefined && !privacyMode && r.dayChangePerUnit !== 0 && <TrendArrow up={r.dayChangePerUnit > 0} className="mr-1" />}
                            {r.dayChangePerUnit !== undefined && r.dayChangePercent !== undefined
                              ? privacyMode
                                ? PRIVACY_DOTS
                                : `${formatSignedCurrency(r.dayChangePerUnit, a.currency)} (${formatPercentMagnitude(r.dayChangePercent)})`
                              : '—'}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm font-semibold text-ink animate-value-in">
                            <SplitAmount text={maskPreciseAmount(r.value, a.currency, privacyMode)} decimalClassName="text-[0.78em] font-medium text-faint" />
                          </div>
                          <div className="text-[11px] mt-0.5 text-slate-600">
                            (<SplitAmount text={maskPreciseAmount(invested, a.currency, privacyMode)} decimalClassName="text-faint" />)
                          </div>
                        </>
                      )}
                    </div>
                    <div className="relative shrink-0">
                      <button
                        data-menu-trigger
                        type="button"
                        aria-label={`Actions for ${a.name}`}
                        aria-haspopup="menu"
                        onClick={(e) => {
                          e.stopPropagation();
                          openHoldingsMenu(a.id, e.currentTarget);
                        }}
                        className="h-8 w-8 -mr-1 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600"
                      >
                        <MoreVertical size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}

          {/* Per-holding table (sm and up). Column headers are clickable and
              sort the rows (click again to flip direction). Rows still
              support press-and-drag manual ordering + click-through. */}
          {isSmUp && (
            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                onClick={openSortSheet}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-line text-sm font-semibold text-ink hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
              >
                Sort
                <ListFilter size={15} strokeWidth={2.25} />
              </button>
              {!isViewOnly() && displayRows.length > 1 && <MoveRowHint className="ml-auto mr-3" />}
              {showResetOrder && (
                <button
                  type="button"
                  onClick={resetOrder}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-line text-xs font-medium text-ink hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
                >
                  <RotateCcw size={13} strokeWidth={2.25} /> Reset order
                </button>
              )}
            </div>
          )}
          {isSmUp && (
          <Card
            padding="none"
            className={cn('overflow-hidden', !draggingId && 'scroll-pause-hover')}
          >
            <TableContainer>
              <Table className="min-w-[1020px]">
                <THead>
                  <tr>
                    <SortHeader label="Name" sortKeyName="name" className="sticky left-0 z-[1] bg-surface-muted" />
                    <SortHeader label="Qty" sortKeyName="qty" align="right" />
                    <SortHeader label="Avg. cost" sortKeyName="avgCost" align="right" />
                    <SortHeader label="Current/1D" sortKeyName="perUnit" align="right" />
                    <SortHeader label="Invested" sortKeyName="invested" align="right" />
                    <SortHeader label="Current value" sortKeyName="value" align="right" />
                    <SortHeader label="P&L" sortKeyName="pnl" align="right" />
                    <SortHeader label="Allocation" sortKeyName="alloc" align="right" />
                    <th className="w-10 px-2" aria-hidden="true" />
                  </tr>
                </THead>
                <TBody>
                  {displayRows.map((r) => {
                    const a = r.asset;
                    const invested = r.invested ?? r.value;
                    const qty = a.quantity ?? 0;
                    const qtyLabel =
                      qty > 0
                        ? WEIGHT_TRACKED_CLASSES.has(a.assetClass)
                          ? `${formatGrams(qty)} g`
                          : formatLocaleNumber(qty, 'en-IN', { maximumFractionDigits: 4 })
                        : '—';
                    const isBeingDragged = draggingId === a.id;
                    const pending = isAssetLivePriced(a) && !totalsReady;
                    const tone = (n: number | undefined) => ((n ?? 0) >= 0 ? 'text-positive' : 'text-negative');
                    const skeleton = <span className="inline-block h-4 w-16 rounded skeleton-shimmer" />;
                    return (
                      <tr
                        key={a.id}
                        ref={(el) => {
                          rowRefs.current[a.id] = el;
                        }}
                        className={`group border-b border-line-soft last:border-b-0 transition-colors duration-150 hover:bg-surface-hover/70 cursor-pointer select-none ${
                          isBeingDragged
                            ? 'relative z-10 shadow-2xl ring-2 ring-brand-400 bg-surface touch-none cursor-grabbing'
                            : armedId === a.id
                              ? 'ring-2 ring-inset ring-brand-400'
                              : ''
                        }`}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openHolding(a);
                          }
                        }}
                        onClick={() => handleRowClick(a)}
                        onContextMenu={(e) => e.preventDefault()}
                        style={{ touchAction: armedId === a.id ? 'none' : undefined, WebkitTouchCallout: 'none' }}
                        onPointerDown={(e) => handleRowPointerDown(e, a.id)}
                        onPointerMove={(e) => handleRowPointerMove(e, a.id)}
                        onPointerUp={finishDrag}
                        onPointerCancel={handleRowPointerCancel}
                      >
                        <Td className="pr-2 sticky left-0 z-[1] bg-surface group-hover:bg-surface-hover transition-colors duration-150">
                          <div className="relative flex items-center gap-2 min-w-0">
                            <GripVertical
                              size={14}
                              className={`absolute -left-[17px] top-1/2 -translate-y-1/2 text-slate-300 dark:text-slate-600 cursor-grab ${
                                isBeingDragged ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                              }`}
                            />
                            {MARKET_SELECTABLE_CLASSES.has(a.assetClass) && (a.symbol || a.assetClass === 'etf') && (
                              <CompanyLogo symbol={a.symbol} name={a.name} market={a.market ?? 'IN'} isin={a.isin} size={34} />
                            )}
                            <div className="min-w-0">
                              <p className="font-medium text-ink truncate max-w-[16rem]">{a.name}</p>
                              <p className="text-xs text-muted mt-0.5 truncate max-w-[16rem]">
                                {ASSET_CLASS_LABELS[a.assetClass]}
                                {a.symbol ? ` · ${a.symbol}` : ''}
                                {a.combinedFrom ? ` · ${a.combinedFrom.length} profiles` : ''}
                              </p>
                            </div>
                          </div>
                        </Td>
                        <Td numeric className="font-normal text-ink-2">
                          {privacyMode ? PRIVACY_DOTS : qtyLabel}
                          {isUnknownHolding(a) && (
                            <AlertTriangle size={13} className="inline ml-1 text-red-500" aria-label="Unknown" />
                          )}
                          {isKnownHolding(a) && (
                            <CheckCircle2 size={13} className="inline ml-1 text-emerald-600" aria-label="Known" />
                          )}
                        </Td>
                        <Td numeric className="font-normal text-ink-2">
                          {a.avgCost ? maskPreciseAmount(a.avgCost, a.currency, privacyMode) : '—'}
                        </Td>
                        <Td numeric>
                          {pending ? (
                            skeleton
                          ) : (
                            <div className="flex items-center justify-end gap-3">
                              <div>
                                <div className="font-normal text-ink">
                                  {r.currentPrice !== undefined
                                    ? maskPreciseAmount(r.currentPrice, a.currency, privacyMode)
                                    : '—'}
                                </div>
                                {r.dayChangePerUnit !== undefined && r.dayChangePercent !== undefined ? (
                                  <div className={`text-xs mt-0.5 font-normal ${tone(r.dayChangePerUnit)}`}>
                                    {r.dayChangePerUnit !== 0 && <TrendArrow up={r.dayChangePerUnit > 0} className="mr-1" />}
                                    {(privacyMode ? PRIVACY_DOTS : `${rawSignedCurrency(r.dayChangePerUnit, a.currency)} (${rawPercentMagnitude(r.dayChangePercent)})`)}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          )}
                        </Td>
                        <Td numeric className="font-normal text-ink-2">
                          {maskPreciseAmount(invested, a.currency, privacyMode)}
                        </Td>
                        <Td numeric>
                          {pending ? (
                            skeleton
                          ) : (
                            <span className="font-semibold text-[15px] text-ink">
                              {maskPreciseAmount(r.value, a.currency, privacyMode)}
                            </span>
                          )}
                        </Td>
                        <Td numeric>
                          {pending ? (
                            skeleton
                          ) : r.pnl !== undefined ? (
                            <div className={tone(r.pnl)}>
                              <div className="font-semibold">
                                {r.pnl !== 0 && <TrendArrow up={r.pnl > 0} className="mr-1" />}
                                {signedP(r.pnl, a.currency)}
                              </div>
                              <div className="text-xs mt-0.5 font-medium">
                                {r.pnlPercent !== undefined
                                  ? (privacyMode ? PRIVACY_DOTS : `${r.pnl >= 0 ? '+' : '−'}${pctP(r.pnlPercent)}`)
                                  : ''}
                              </div>
                            </div>
                          ) : (
                            <span className="text-faint">—</span>
                          )}
                        </Td>
                        <Td numeric>
                          {pending ? (
                            skeleton
                          ) : (
                            <div className="flex flex-col items-end gap-1.5">
                              <span className="font-normal text-ink-2">{(privacyMode ? PRIVACY_DOTS : `${r.alloc.toFixed(1)}%`)}</span>
                              <span className="block h-1 w-16 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <span
                                  className="block h-full rounded-full bg-brand-500"
                                  style={{ width: `${Math.min(100, Math.max(0, r.alloc))}%` }}
                                />
                              </span>
                            </div>
                          )}
                        </Td>
                        <td className="px-2 py-3 relative">
                          <div data-menu-trigger className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
                            <IconButton
                              label="Row actions"
                              onClick={(e) => {
                                e.stopPropagation();
                                openHoldingsMenu(a.id, e.currentTarget);
                              }}
                            >
                              <MoreVertical size={16} />
                            </IconButton>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </TBody>
                {totalsReady && (
                  <tfoot>
                    <tr className="border-t border-line bg-surface-muted">
                      <Td className="font-semibold sticky left-0 z-[1] bg-surface-muted">Total</Td>
                      <Td />
                      <Td />
                      <Td />
                      <Td numeric className="font-semibold">
                        {maskAmount(totalInvested, 'INR', privacyMode, { fractionDigits: 0 })}
                      </Td>
                      <Td numeric className="font-semibold">
                        {maskAmount(totalCurrentValue, 'INR', privacyMode, { fractionDigits: 0 })}
                      </Td>
                      <Td numeric className={`font-semibold ${totalPnl >= 0 ? 'text-positive' : 'text-negative'}`}>
                        {signedP(totalPnl, 'INR', 0)}
                      </Td>
                      <Td />
                      <Td />
                    </tr>
                  </tfoot>
                )}
              </Table>
            </TableContainer>
          </Card>
          )}
        </div>
      )}

      {/* The open row menu (Edit/Duplicate/Move/Delete), portaled straight
          onto <body> and positioned with fixed viewport coordinates
          captured in openHoldingsMenu. A plain absolutely-positioned child
          of the row would get clipped by the desktop table's
          `overflow-x-auto` wrapper — necessary for horizontal scrolling on
          narrow windows — which cut the menu off (only "Move down"/
          "Delete" visible) for holdings near the top or bottom of the
          table. Portaling escapes that clipping entirely. */}
      {holdingsMenuOpenId && holdingsMenuAnchor && (() => {
        const menuRowIdx = displayRows.findIndex((r) => r.asset.id === holdingsMenuOpenId);
        if (menuRowIdx === -1) return null;
        const menuAsset = displayRows[menuRowIdx].asset;
        const closeMenu = () => {
          setHoldingsMenuOpenId(null);
          setHoldingsMenuAnchor(null);
        };
        return createPortal(
          <div
            ref={holdingsMenuRef}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              right: holdingsMenuAnchor.right,
              ...(holdingsMenuUpward
                ? { bottom: window.innerHeight - holdingsMenuAnchor.top + 4 }
                : { top: holdingsMenuAnchor.bottom + 4 }),
            }}
            className="z-[70] w-40 bg-white dark:bg-slate-800 border border-line rounded-lg shadow-lg py-1"
          >
            <button
              onClick={() => {
                closeMenu();
                openEdit(menuAsset);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-ink-2 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <Pencil size={14} /> Edit
            </button>
            <button
              onClick={() => {
                closeMenu();
                handleDuplicate(menuAsset);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-ink-2 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <Copy size={14} /> Duplicate
            </button>
            <button
              onClick={() => {
                closeMenu();
                handleMove(menuAsset.id, 'up');
              }}
              disabled={menuRowIdx === 0}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-ink-2 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <ChevronUp size={14} /> Move up
            </button>
            <button
              onClick={() => {
                closeMenu();
                handleMove(menuAsset.id, 'down');
              }}
              disabled={menuRowIdx === displayRows.length - 1}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-ink-2 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <ChevronDown size={14} /> Move down
            </button>
            <button
              onClick={() => {
                const target = menuAsset;
                closeMenu();
                void confirmAction({ title: 'Delete this holding?', confirmLabel: 'Delete' }).then((ok) => { if (ok) void deleteWithUndo(target); });
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Trash2 size={14} /> Delete
            </button>
          </div>,
          document.body
        );
      })()}

      {sortSheetOpen && createPortal(
        <div
          className="animate-backdrop-in fixed inset-0 z-50 bg-slate-900/40 flex items-end sm:justify-center"
          onClick={closeSortSheetFromBackdrop}
        >
          <div
            ref={sortSheetRef}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-in w-full sm:max-w-sm bg-surface rounded-t-2xl sm:rounded-2xl sm:mb-6 sm:shadow-2xl max-md:pb-[calc(8px_+_env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] max-h-[85vh] sm:max-h-[75vh] overflow-y-auto overscroll-contain"
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600 sm:hidden" aria-hidden />
            <div className="px-5 pt-5 pb-1">
              <h3 className="text-lg font-bold text-ink">Sort by</h3>
            </div>
            <div className="px-5 pb-2">
              {SORT_BY_OPTIONS.map((opt, idx) => {
                const selected = draftSortKey === opt.key;
                const isName = opt.key === 'name';
                return (
                  <div
                    key={opt.key}
                    className={idx > 0 ? 'border-t border-line-soft pt-3 mt-3' : 'pt-1'}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (draftSortKey !== opt.key) {
                          setDraftSortKey(opt.key);
                          // A stock name starts A to Z; every number starts High to low.
                          setDraftSortDir(isName ? 'asc' : 'desc');
                        }
                      }}
                      className="w-full flex items-center gap-3 py-1"
                    >
                      <span
                        className={`shrink-0 h-5 w-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                          selected
                            ? 'border-emerald-500'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {selected && <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />}
                      </span>
                      <span className="text-[15px] text-ink">{opt.label}</span>
                    </button>
                    {selected && (
                      <div className="flex items-center gap-2.5 pl-8 pt-3">
                        <button
                          type="button"
                          onClick={() => setDraftSortDir('desc')}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                            draftSortDir === 'desc'
                              ? 'border-slate-800 text-slate-900 dark:border-white dark:text-white'
                              : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'
                          }`}
                        >
                          <ArrowDown size={14} />
                          {isName ? 'Z to A' : 'High to low'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraftSortDir('asc')}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                            draftSortDir === 'asc'
                              ? 'border-slate-800 text-slate-900 dark:border-white dark:text-white'
                              : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'
                          }`}
                        >
                          <ArrowUp size={14} />
                          {isName ? 'A to Z' : 'Low to high'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="px-5 pt-4 pb-5">
              <button
                type="button"
                onClick={applySortSheet}
                className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-semibold py-3 rounded-xl transition-colors"
              >
                Apply
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

/**
 * Full-page asset detail view shown when a row is tapped in the mobile list.
 * Note: ISIN / sector / geography aren't in the current `Asset` type, so they're
 * read defensively via an `any` cast and only rendered when present — extend the
 * schema with those fields to have them show up here for real.
 */
/** One row of the "Holding details" breakdown / order history — unifies
 *  the two different lot shapes the schema keeps (unit-tracked shareLots
 *  vs weight-tracked purchaseLots) into a single qty/price/amount/date
 *  shape, and synthesizes a single lot from the legacy quantity+avgCost
 *  fields for older assets saved before per-lot tracking existed. */
interface HoldingLot {
  id: string;
  date?: string;
  qty: number;
  price: number;
  amount: number;
}

function buildHoldingLots(asset: Asset): HoldingLot[] {
  if (asset.shareLots && asset.shareLots.length > 0) {
    return asset.shareLots
      .filter((l) => l.quantity > 0)
      .map((l) => ({ id: l.id, date: l.date, qty: l.quantity, price: l.price, amount: l.quantity * l.price }));
  }
  if (asset.purchaseLots && asset.purchaseLots.length > 0) {
    return asset.purchaseLots
      .filter((l) => l.grams > 0)
      .map((l) => ({ id: l.id, date: l.date, qty: l.grams, price: l.amount / l.grams, amount: l.amount }));
  }
  if (asset.quantity && asset.quantity > 0 && (asset.avgCost || asset.investedValue)) {
    const price = asset.avgCost ?? asset.investedValue! / asset.quantity;
    return [
      {
        id: asset.id,
        date: asset.startDate,
        qty: asset.quantity,
        price,
        amount: asset.investedValue ?? asset.quantity * price,
      },
    ];
  }
  return [];
}

/**
 * Annualized return (XIRR) for a single holding, using every dated lot as
 * an outflow and today's Current Value as the final inflow. Same
 * Newton-Raphson solver as the standalone XIRR calculator (see
 * Calculators.tsx's xirrRate) — duplicated locally rather than shared
 * since the cashflow shape here (derived from lots) is specific to this
 * page. Returns null when there isn't enough dated history to solve for
 * a rate (e.g. a legacy asset with no purchase date at all).
 */
function computeHoldingXirr(lots: HoldingLot[], currentValue: number): number | null {
  const outflows = lots
    .filter((l): l is HoldingLot & { date: string } => !!l.date && l.amount > 0)
    .map((l) => ({ date: new Date(l.date), amount: -l.amount }));
  if (outflows.length === 0) return null;

  const cashflows = [...outflows, { date: new Date(), amount: currentValue }].sort(
    (a, b) => a.date.getTime() - b.date.getTime()
  );
  if (cashflows[0].date.getTime() === cashflows[cashflows.length - 1].date.getTime()) return null;

  const t0 = cashflows[0].date.getTime();
  const years = cashflows.map((c) => (c.date.getTime() - t0) / (365 * 24 * 3600 * 1000));
  const npv = (rate: number) =>
    cashflows.reduce((sum, c, i) => sum + c.amount / Math.pow(1 + rate, years[i]), 0);
  const dnpv = (rate: number) =>
    cashflows.reduce((sum, c, i) => sum - (years[i] * c.amount) / Math.pow(1 + rate, years[i] + 1), 0);

  let rate = 0.1;
  for (let i = 0; i < 100; i++) {
    const f = npv(rate);
    const df = dnpv(rate);
    if (Math.abs(df) < 1e-10) break;
    const next = rate - f / df;
    if (!Number.isFinite(next)) break;
    if (Math.abs(next - rate) < 1e-7) {
      rate = next;
      break;
    }
    rate = next;
  }
  return Number.isFinite(rate) ? rate * 100 : null;
}

/** Pause/Resume + Buy More action bar shown on a Mutual Fund SIP's detail
 *  screen (assetClass 'sip' only). Pausing stops future installments from
 *  being counted (see computeSipProgress/listSipInstallments) until
 *  resumed; Buy More either logs a one-time top-up investment or steps the
 *  regular installment amount up (or down) from a chosen date. Both
 *  persist straight through `onUpdate` — no need to open the full edit
 *  form for either action. */
function SipQuickActions({
  asset,
  onUpdate,
}: {
  asset: Asset;
  onUpdate: (a: Asset) => void | Promise<void>;
}) {
  const [buyMoreOpen, setBuyMoreOpen] = useState(false);
  const [pauseModalOpen, setPauseModalOpen] = useState(false);
  const isPaused = !!asset.sipPausedAt;

  return (
    <>
      <div className="flex items-center justify-between gap-3 flex-wrap bg-surface rounded-2xl border border-line p-4">
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${isPaused ? 'bg-amber-500' : 'bg-emerald-500'}`} />
          <span className="text-sm font-medium text-ink-2">
            {isPaused ? `Paused since ${formatDate(asset.sipPausedAt!)}` : 'SIP active'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPauseModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-line text-ink-2 hover:bg-surface-hover"
          >
            {isPaused ? <Play size={14} /> : <Pause size={14} />}
            {isPaused ? 'Resume SIP' : 'Pause SIP'}
          </button>
          <button
            type="button"
            onClick={() => setBuyMoreOpen(true)}
            className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors bg-brand-600 hover:bg-brand-700 text-white"
          >
            <PlusCircle size={14} />
            Buy More
          </button>
        </div>
      </div>

      <SipPauseModal open={pauseModalOpen} asset={asset} onClose={() => setPauseModalOpen(false)} onUpdate={onUpdate} />
      <SipBuyMoreModal open={buyMoreOpen} asset={asset} onClose={() => setBuyMoreOpen(false)} onUpdate={onUpdate} />
    </>
  );
}

/** Lists the one-off top-ups ("Buy More" lumpsums) on a SIP so a mistaken
 *  or cancelled one can be corrected: edit its date or amount, or remove it
 *  entirely. Invested value, units and returns are all derived from
 *  `sipTopUps`, so removing one updates them straight away. */
function SipTopUpsCard({
  asset,
  onUpdate,
}: {
  asset: Asset;
  onUpdate: (a: Asset) => void | Promise<void>;
}) {
  const [editing, setEditing] = useState<{ id: string; date: string; amount: string } | null>(null);
  const [removing, setRemoving] = useState<{ id: string; date: string; amount: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const topUps = asset.sipTopUps ?? [];
  if (topUps.length === 0) return null;

  const total = topUps.reduce((sum, t) => sum + t.amount, 0);
  const sorted = [...topUps].sort((a, b) => a.date.localeCompare(b.date));

  const saveEdit = async () => {
    if (!editing) return;
    const amt = Number(editing.amount);
    if (!editing.date || !amt || amt <= 0) return;
    setBusy(true);
    try {
      const sipTopUps = topUps.map((t) =>
        t.id === editing.id ? { ...t, date: editing.date, amount: amt } : t
      );
      await onUpdate({ ...asset, sipTopUps, updatedAt: Date.now() });
      setEditing(null);
    } finally {
      setBusy(false);
    }
  };

  const confirmRemove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      const sipTopUps = topUps.filter((t) => t.id !== removing.id);
      await onUpdate({ ...asset, sipTopUps, updatedAt: Date.now() });
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-surface rounded-2xl border border-line p-5">
      <div className="flex items-center justify-between gap-3 mb-2">
        <p className="text-xs font-semibold tracking-wide text-slate-600">TOP-UPS (BUY MORE)</p>
        <p className="text-xs text-slate-500">
          Total{' '}
          <span className="font-semibold text-ink">{formatPreciseCurrency(total, asset.currency)}</span>
        </p>
      </div>
      <ul className="divide-y divide-line-soft">
        {sorted.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">{formatPreciseCurrency(t.amount, asset.currency)}</p>
              <p className="text-xs text-slate-500">{formatDate(t.date)}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Edit top-up"
                onClick={() => setEditing({ id: t.id, date: t.date, amount: String(t.amount) })}
                className="h-9 w-9 flex items-center justify-center rounded-lg text-slate-500 hover:bg-surface-hover"
              >
                <Pencil size={15} />
              </button>
              <button
                type="button"
                aria-label="Remove top-up"
                onClick={() => setRemoving({ id: t.id, date: t.date, amount: t.amount })}
                className="h-9 w-9 flex items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
              >
                <Trash2 size={15} />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <Modal open={!!editing} onClose={() => !busy && setEditing(null)} title="Edit top-up">
        {editing && (
          <div className="space-y-4">
            <Field label="Date" required>
              <DateInput
                value={editing.date}
                onChange={(v) => setEditing({ ...editing, date: v })}
                max={toIsoDate()}
                className="mt-1 w-full border border-line bg-transparent rounded-lg px-3 py-2.5 text-sm"
              />
            </Field>
            <Field label="Amount" required>
              <input
                type="number"
                step="any"
                inputMode="decimal"
                value={editing.amount}
                onChange={(e) => setEditing({ ...editing, amount: e.target.value })}
                className={inputClass}
              />
            </Field>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                disabled={busy}
                className="flex-1 border border-line text-slate-600 dark:text-slate-300 py-2.5 rounded-lg text-sm font-medium hover:bg-surface-hover"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveEdit}
                disabled={busy || !editing.amount || Number(editing.amount) <= 0}
                className="flex-1 inline-flex items-center justify-center h-10 sm:h-9 px-4 text-sm font-medium rounded-lg bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDeleteModal
        open={!!removing}
        onClose={() => !busy && setRemoving(null)}
        onConfirm={confirmRemove}
        busy={busy}
        title="Remove this top-up?"
        description={
          removing
            ? `${formatPreciseCurrency(removing.amount, asset.currency)} added on ${formatDate(removing.date)} will be taken out of this SIP's invested value and returns. Use this if the top-up was cancelled or entered by mistake.`
            : ''
        }
        confirmLabel="Remove top-up"
        busyLabel="Removing…"
      />
    </div>
  );
}

/** Pause/Resume for a Mutual Fund SIP, with a date the person can backdate —
 *  e.g. "I skipped August, it's September now" isn't "pause as of today",
 *  it's "paused from 1 Aug". Missed months already in the past just need
 *  the pause date set correctly; nothing is counted for any month from
 *  that date up to today (or up to the resume date, once resumed). */
function SipPauseModal({
  open,
  asset,
  onClose,
  onUpdate,
}: {
  open: boolean;
  asset: Asset;
  onClose: () => void;
  onUpdate: (a: Asset) => void | Promise<void>;
}) {
  const isPaused = !!asset.sipPausedAt;
  const todayIso = toIsoDate();
  const [date, setDate] = useState(todayIso);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setDate(todayIso);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isPaused]);

  const close = () => {
    if (saving) return;
    onClose();
  };

  const confirm = async () => {
    if (!date) return;
    setSaving(true);
    try {
      if (isPaused) {
        // Resume: close the currently-open pause out into history, using
        // whatever resume date was picked (can be backdated too).
        const history = [...(asset.sipPauseHistory ?? [])];
        if (asset.sipPausedAt) history.push({ pausedAt: asset.sipPausedAt, resumedAt: date });
        await onUpdate({ ...asset, sipPausedAt: undefined, sipPauseHistory: history, updatedAt: Date.now() });
      } else {
        await onUpdate({ ...asset, sipPausedAt: date, updatedAt: Date.now() });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={close} title={isPaused ? 'Resume SIP' : 'Pause SIP'}>
      <div className="space-y-4">
        <p className="text-sm text-muted">
          {isPaused
            ? "Pick the date you started investing again — installments before this date stay skipped, and regular installments resume counting from here."
            : "Pick the date this SIP stopped getting debited — you can backdate this to a month you already missed, e.g. the 1st of last month. No installments are counted from this date onward until you resume."}
        </p>
        <div>
          <label className="text-xs font-medium text-muted">
            {isPaused ? 'Resumed from' : 'Paused from'}<RequiredMark />
          </label>
          <DateInput
            value={date}
            onChange={(v) => setDate(v)}
            max={todayIso}
            min={isPaused ? asset.sipPausedAt : asset.startDate}
            className="mt-1 w-full border border-line bg-transparent rounded-lg px-3 py-2.5 text-sm"
            autoFocus
          />
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={close}
            className="flex-1 border border-line text-slate-600 dark:text-slate-300 py-2.5 rounded-lg text-sm font-medium hover:bg-surface-hover"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || !date}
            onClick={confirm}
            className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors flex-1 bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-50"
          >
            {saving ? 'Saving…' : isPaused ? 'Resume' : 'Pause'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** "Buy More" flow for a Mutual Fund SIP — lets the person either record a
 *  one-time top-up investment (priced, like a regular installment, at the
 *  NAV in effect on the date they pick) or step the regular installment
 *  amount up/down from a chosen date onward, without opening the full
 *  edit form for either. */
function SipBuyMoreModal({
  open,
  asset,
  onClose,
  onUpdate,
}: {
  open: boolean;
  asset: Asset;
  onClose: () => void;
  onUpdate: (a: Asset) => void | Promise<void>;
}) {
  const [mode, setMode] = useState<'choose' | 'topup' | 'increase'>('choose');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(toIsoDate());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setMode('choose');
      setAmount('');
      setDate(toIsoDate());
    }
  }, [open]);

  const close = () => {
    if (saving) return;
    onClose();
  };

  const submitTopUp = async () => {
    const amt = Number(amount);
    if (!amt || amt <= 0) return;
    if (!date) {
      toast.error('Please enter the date before saving.');
      return;
    }
    setSaving(true);
    try {
      const topUps = [...(asset.sipTopUps ?? []), { id: newId(), date, amount: amt }];
      await onUpdate({ ...asset, sipTopUps: topUps, updatedAt: Date.now() });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const submitIncrease = async () => {
    const newAmount = Number(amount);
    if (!newAmount || newAmount <= 0 || !asset.sipAmount) return;
    setSaving(true);
    try {
      const schedule = [...(asset.sipAmountSchedule ?? [])];
      if (schedule.length === 0) {
        schedule.push({ amount: asset.sipAmount, effectiveFrom: asset.startDate ?? date });
      }
      schedule.push({ amount: newAmount, effectiveFrom: date });
      await onUpdate({ ...asset, sipAmount: newAmount, sipAmountSchedule: schedule, updatedAt: Date.now() });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={close} title="Buy more">
      {mode === 'choose' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setMode('topup')}
            className="w-full text-left p-4 rounded-xl border border-line hover:border-brand-400 hover:bg-brand-50/50 dark:hover:bg-brand-900/20"
          >
            <p className="font-semibold text-ink">One-time top-up</p>
            <p className="text-sm text-muted mt-0.5">
              Invest an extra lumpsum now, on top of your regular installment.
            </p>
          </button>
          <button
            type="button"
            onClick={() => setMode('increase')}
            className="w-full text-left p-4 rounded-xl border border-line hover:border-brand-400 hover:bg-brand-50/50 dark:hover:bg-brand-900/20"
          >
            <p className="font-semibold text-ink">Increase installment</p>
            <p className="text-sm text-muted mt-0.5">
              Step up (or down) the regular {asset.sipFrequency === 'quarterly' ? 'quarterly' : 'monthly'} amount
              from a chosen date onward.
            </p>
          </button>
        </div>
      )}

      {mode === 'topup' && (
        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium text-muted">Top-up amount<RequiredMark /></label>
            <input
              type="number"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 10000"
              className="mt-1 w-full border border-line bg-transparent rounded-lg px-3 py-2.5 text-sm"
              autoFocus
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted">Date<RequiredMark /></label>
            <DateInput
              value={date}
              onChange={(v) => setDate(v)}
              className="mt-1 w-full border border-line bg-transparent rounded-lg px-3 py-2.5 text-sm"
            />
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setMode('choose')}
              className="flex-1 border border-line text-slate-600 dark:text-slate-300 py-2.5 rounded-lg text-sm font-medium hover:bg-surface-hover"
            >
              Back
            </button>
            <button
              type="button"
              disabled={saving || !amount || Number(amount) <= 0}
              onClick={submitTopUp}
              className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors flex-1 bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Invest'}
            </button>
          </div>
        </div>
      )}

      {mode === 'increase' && (
        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium text-muted">
              New {asset.sipFrequency === 'quarterly' ? 'quarterly' : 'monthly'} amount<RequiredMark />
            </label>
            <input
              type="number"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={asset.sipAmount ? `Currently ${asset.sipAmount}` : 'e.g. 5000'}
              className="mt-1 w-full border border-line bg-transparent rounded-lg px-3 py-2.5 text-sm"
              autoFocus
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted">Effective from<RequiredMark /></label>
            <DateInput
              value={date}
              onChange={(v) => setDate(v)}
              className="mt-1 w-full border border-line bg-transparent rounded-lg px-3 py-2.5 text-sm"
            />
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setMode('choose')}
              className="flex-1 border border-line text-slate-600 dark:text-slate-300 py-2.5 rounded-lg text-sm font-medium hover:bg-surface-hover"
            >
              Back
            </button>
            <button
              type="button"
              disabled={saving || !amount || Number(amount) <= 0}
              onClick={submitIncrease}
              className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors flex-1 bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Update'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Broker-app-style "Holding details" screen — mirrors the layout of a
 *  Kite/Groww holding page (Current/Invested, Unrealised/1D returns, Mkt
 *  price/Avg price/Qty, XIRR, per-lot breakdown, order history, and a
 *  SIP/Sell/Buy action bar) for assets that behave like a tradable
 *  holding (quantity + a per-unit price). Everything else (FDs, real
 *  estate, cash, etc.) keeps the simpler DETAILS-grid layout below. */
function HoldingDetailView({
  asset,
  onBack,
  onEdit,
  onBuy,
  onDelete,
  onQuickUpdate,
  accounts,
  onLogTransaction,
  onDeleteDividend,
}: {
  asset: Asset;
  onBack: () => void;
  onEdit: (a: Asset) => void;
  /** Opens the edit form with a new purchase row added (the "Buy" action). */
  onBuy?: (a: Asset) => void;
  onDelete: (id: string) => void;
  onQuickUpdate: (a: Asset) => void | Promise<void>;
  /** Bank/cash/wallet accounts (assetClass 'cash') a Sell or Dividend can be credited into. */
  accounts: Asset[];
  onLogTransaction: (t: Transaction) => void | Promise<void>;
  onDeleteDividend?: (t: Transaction) => void | Promise<void>;
}) {
  const navigate = useNavigate();
  // Tapping the stock's logo/name opens its full quote page (live price + chart),
  // the same /stock page that search and the Watchlist open.
  const canOpenQuote = !!asset.symbol && MARKET_SELECTABLE_CLASSES.has(asset.assetClass);
  const openQuote = () => {
    const market = asset.market ?? 'IN';
    const exch = market === 'US' ? 'US market' : /\.BO$/i.test(asset.symbol ?? '') ? 'BSE' : 'NSE';
    navigate(
      `/stock?symbol=${encodeURIComponent(asset.symbol ?? '')}&market=${market}&name=${encodeURIComponent(asset.name)}&ex=${encodeURIComponent(exch)}`
    );
  };
  const livePrices = useLivePricesStore((s) => s.prices);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const previousCloses = useLivePricesStore((s) => s.previousCloses);
  const liveGoldPricePerGram = useLivePricesStore((s) => s.goldPricePerGram);
  const privacyMode = useUiStore((s) => s.privacyMode);
  const quotesUpdatedAt = useQuotesUpdatedAt();
  const trackedLoans = useLiabilitiesStore((s) => s.liabilities);
  // Eye closed => every figure on this page is hidden, not just the totals.
  const HIDDEN = '';
  const mPrecise = (v: number, c: string) => (privacyMode ? HIDDEN : formatPreciseCurrency(v, c));
  const mSigned = (v: number, c: string, d?: number) => (privacyMode ? HIDDEN : formatSignedCurrency(v, c, d));
  const mPct = (v: number, d?: number) => (privacyMode ? PRIVACY_DOTS : formatPercentMagnitude(v, d));
  const mNum = (v: ReactNode) => (privacyMode ? PRIVACY_DOTS : v);
  const dayChangeResetActive = useDayChangeResetWindow();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  // "All profiles" combined row: a display-only sum of the same stock held in several profiles.
  const combinedFrom = asset.combinedFrom;
  const householdProfiles = useHouseholdProfilesStore((s) => s.profiles);
  const allTransactions = useTransactionsStore((s) => s.transactions);
  const dividends = useMemo(
    () =>
      allTransactions
        .filter(
          (t) =>
            t.type === 'income' &&
            t.category === 'Dividend' &&
            (t.assetId === asset.id || (!t.assetId && t.note === `Dividend from ${asset.name}`))
        )
        .sort((a, b) => b.date.localeCompare(a.date)),
    [allTransactions, asset.id, asset.name]
  );
  const [dividendToDelete, setDividendToDelete] = useState<Transaction | null>(null);
  // Buy / Sell / Dividend buttons sit right under the header card. `txMode` drives which form the
  // modal below shows (Buy opens the edit form with a new purchase row when `onBuy` is given).
  const [txMode, setTxMode] = useState<'buy' | 'sell' | 'dividend' | null>(null);
  // "All profiles" holding only: which action is waiting for a profile, and which profile's own holding it acts on.
  const [pickMode, setPickMode] = useState<'delete' | 'sell' | 'dividend' | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const storeAssets = useAssetsStore((s) => s.assets);
  const actingAsset = actingId ? storeAssets.find((a) => a.id === actingId) : undefined;
  const BREAKDOWN_MODES: { key: 'avg' | 'current' | 'returns'; label: string }[] = [
    { key: 'avg', label: 'Avg price (Invested)' },
    { key: 'current', label: 'Current price (Current value)' },
    { key: 'returns', label: 'Returns (Age)' },
  ];
  const [breakdownModeIdx, setBreakdownModeIdx] = useState(0);
  // Breakdown is always collapsed on open; only the arrow expands it.
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  useEffect(() => setBreakdownOpen(false), [asset.id]);
  const cycleBreakdownMode = (dir: 1 | -1) =>
    setBreakdownModeIdx((i) => (i + dir + BREAKDOWN_MODES.length) % BREAKDOWN_MODES.length);
  const breakdownMode = BREAKDOWN_MODES[breakdownModeIdx].key;

  const { invested, value, pnl, currentPrice } = resolveAssetValues(
    asset,
    livePrices,
    sipValues,
    liveGoldPricePerGram
  );
  const positive = (pnl ?? 0) >= 0;
  const qty = asset.quantity ?? 0;

  const previousClose = resolvePreviousClose(asset.symbol, previousCloses);
  const hasDayChangeData = previousClose !== undefined && currentPrice !== undefined;
  const dayChangePerUnit = hasDayChangeData
    ? dayChangeResetActive
      ? 0
      : Math.round((currentPrice! - previousClose!) * 100) / 100
    : undefined;
  const dayChangePercent =
    dayChangePerUnit !== undefined && previousClose
      ? dayChangeResetActive
        ? 0
        : ((currentPrice! - previousClose) / previousClose) * 100
      : undefined;
  const dayChangeTotal = dayChangePerUnit !== undefined ? dayChangePerUnit * qty : undefined;

  const lots = buildHoldingLots(asset);
  const xirr = computeHoldingXirr(lots, value);

  const orderedLots = [...lots].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));

  // Position-size guide. Same numbers as the Portfolio score and Sector allocation cards
  // (all of them come from utils/rebalanceMath):
  //  - base = CURRENT value of your single stocks (ETFs are funds, left out), not invested money;
  //  - selling takes money out of the pool and adding puts new money in, so the total moves;
  //  - every stock above the limit is trimmed TOGETHER to limit% of the new total;
  //  - if this stock's sector is off target, its share of the sector's all-together plan is shown too.
  const { allocItems: poolItems } = useAnalyticsData();
  const sectorTargetMap = useSectorTargetsStore((s) => s.targets);
  const customSectorMap = useSectorTargetsStore((s) => s.customSectors);
  const guideCustoms = useMemo(() => customSectorDefs(customSectorMap ?? {}), [customSectorMap]);
  const guideEligible = useMemo(() => poolItems.filter((i) => isSectorAsset(i.asset)), [poolItems]);
  const { profiles: guideProfiles } = useSectorProfiles(useMemo(() => guideEligible.map((i) => i.asset), [guideEligible]));
  const weightGuide = useMemo(() => {
    if (!isSectorAsset(asset) || asset.assetClass === 'etf') return null;
    const stocks = guideEligible.filter((i) => i.asset.assetClass !== 'etf' && i.value > 0);
    const me = stocks.find((i) => i.asset.id === asset.id);
    if (!me) return null;
    const limit = SINGLE_STOCK_LIMIT_PCT;
    const caps = planStockCaps(stocks.map((i) => ({ id: i.asset.id, label: i.asset.name, value: i.value })), limit);
    const row = caps.byId.get(asset.id);
    if (!row) return null;
    const over = row.trim > 0;
    const addAmt = over ? 0 : addToReach(row.value, caps.total, limit);
    const amount = over ? row.trim : addAmt;
    const overCount = caps.rows.filter((r) => r.trim > 0).length;
    const overTrim = caps.rows.reduce((n, r) => n + r.trim, 0);

    // This stock's slice of its sector's all-together plan.
    const { total: poolTotal, rows } = buildSectorAllocation(guideEligible, guideProfiles, Object.keys(sectorTargetMap), guideCustoms);
    const plan = planBuckets(rows.map((r) => ({ key: r.key, label: r.label, value: r.value, range: sectorTargetMap[r.key] })));
    const sectorKey = classifyAsset(asset, guideProfiles, guideCustoms);
    const sb = plan.byKey.get(sectorKey);
    const sectorRow = rows.find((r) => r.key === sectorKey);
    let sector:
      | { label: string; kind: 'add' | 'trim'; pct: number; limitPct: number; amount: number; share: number; endsAt: number; newTotal: number; totalAdd: number; totalTrim: number; leftover: number }
      | undefined;
    if (sb && sb.kind !== 'none' && sectorRow && sb.limitPct !== undefined) {
      const amt = Math.round(sb.amount);
      let share = 0;
      let leftover = 0;
      if (sb.kind === 'trim') share = splitTrim(sectorRow.holdings, amt).find((x) => x.id === asset.id)?.trim ?? 0;
      else {
        const sp = splitAdd(sectorRow.holdings, amt, (limit / 100) * plan.finalTotal);
        share = sp.rows.find((x) => x.id === asset.id)?.add ?? 0;
        leftover = sp.leftover;
      }
      sector = {
        label: sb.label,
        kind: sb.kind,
        pct: sb.pct,
        limitPct: sb.limitPct,
        amount: amt,
        share,
        endsAt: me.value + (sb.kind === 'trim' ? -share : share),
        newTotal: plan.finalTotal,
        totalAdd: plan.totalAdd,
        totalTrim: plan.totalTrim,
        leftover,
      };
      void poolTotal;
    }
    return {
      currentPct: row.pct,
      value: row.value,
      total: caps.total,
      finalTotal: caps.finalTotal,
      limit,
      feasible: caps.feasible,
      amount,
      action: over ? ('trim' as const) : ('add' as const),
      onTarget: !over && Math.abs(addAmt) < 1,
      overCount,
      overTrim,
      sector,
    };
  }, [asset, guideEligible, guideProfiles, sectorTargetMap, guideCustoms]);
  // The sector this holding is counted under (same classification as Sector allocation).
  const sectorName = useMemo(() => {
    if (!isSectorAsset(asset)) return null;
    const key = classifyAsset(asset, guideProfiles, guideCustoms);
    if (key === 'unclassified') return null;
    return SECTOR_BY_KEY.get(key)?.label ?? guideCustoms.find((c) => c.key === key)?.label ?? null;
  }, [asset, guideProfiles, guideCustoms]);

  return (
    <>
      <BuySellDividendModal
        mode={txMode}
        currentPrice={currentPrice}
        asset={combinedFrom ? (actingAsset ?? asset) : asset}
        accounts={accounts}
        onClose={() => { setTxMode(null); setActingId(null); }}
        onQuickUpdate={onQuickUpdate}
        onLogTransaction={onLogTransaction}
      />
    <PullToRefresh className={`space-y-4 ${PHONE_BOTTOM_CLEARANCE}${txMode ? " hidden" : ""}`}>
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="p-2 -ml-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-muted shrink-0">
          <ArrowLeft size={18} />
        </button>
        <h2 className="text-lg font-semibold text-ink flex-1">Holding details</h2>
        <button
          onClick={() => onEdit(asset)}
          title="Edit"
          className="h-9 w-9 flex items-center justify-center rounded-lg border border-line hover:bg-surface-hover text-slate-600 dark:text-slate-300 shrink-0"
        >
          <Pencil size={16} />
        </button>
        <button
          onClick={() => (combinedFrom ? setPickMode('delete') : setConfirmDeleteOpen(true))}
          title="Delete"
          className="h-9 w-9 flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
        >
          <Trash2 size={16} />
        </button>
      </div>

      {/* "All profiles" holding: Sell / Dividend / Delete act on one profile's own holding, so ask which. */}
      <Modal
        open={!!pickMode}
        onClose={() => setPickMode(null)}
        title={pickMode === 'delete' ? "Delete which profile's holding?" : pickMode === 'sell' ? 'Sell from which profile?' : 'Dividend for which profile?'}
      >
        <div className="space-y-2">
          {combinedFrom?.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setActingId(c.id);
                if (pickMode === 'delete') setConfirmDeleteOpen(true);
                else if (pickMode) setTxMode(pickMode);
                setPickMode(null);
              }}
              className="w-full flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-sm hover:bg-surface-hover"
            >
              <span className="font-medium text-ink">{householdProfiles.find((p) => p.id === c.profileId)?.name ?? 'No profile'}</span>
              <span className="text-muted">
                {privacyMode ? PRIVACY_DOTS : `${formatLocaleNumber(c.quantity, 'en-IN', { maximumFractionDigits: 4 })} × ${formatPreciseCurrency(c.avgCost, asset.currency)}`}
              </span>
            </button>
          ))}
        </div>
      </Modal>


      <Modal open={confirmDeleteOpen} onClose={() => { setConfirmDeleteOpen(false); setActingId(null); }} title="Delete this holding?">
        <p className="text-sm text-muted mb-6">
          This will permanently delete <strong>{asset.name}</strong>
          {combinedFrom && actingId ? <> from <strong>{householdProfiles.find((p) => p.id === combinedFrom.find((c) => c.id === actingId)?.profileId)?.name ?? 'this profile'}</strong></> : null}. This can't be undone.
        </p>
        <div className="flex gap-3">
          <button
            onClick={() => { setConfirmDeleteOpen(false); setActingId(null); }}
            className="flex-1 border border-line text-slate-600 dark:text-slate-300 py-2.5 rounded-lg text-sm font-medium hover:bg-surface-hover"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              setConfirmDeleteOpen(false);
              const delId = actingId ?? asset.id;
              setActingId(null);
              onDelete(delId);
            }}
            className="flex-1 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-lg text-sm font-medium"
          >
            Delete
          </button>
        </div>
      </Modal>

      {/* Symbol row — name + last price/day-change, styled after a
          brokerage app's holding header. */}
      {canOpenQuote ? (
        // Stocks / ETFs: company name + "SYMBOL · EXCHANGE", a chevron that opens the stock page, and the price with today's move.
        <div className="bg-surface rounded-2xl border border-line p-4">
          <div
            role="button"
            tabIndex={0}
            onClick={openQuote}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openQuote(); } }}
            title="Open stock page"
            className="flex items-center gap-3 cursor-pointer rounded-lg active:opacity-70"
          >
            <CompanyLogo symbol={asset.symbol} name={asset.name} market={asset.market ?? 'IN'} isin={asset.isin} size={44} />
            <div className="min-w-0 flex-1">
              <p className="text-base sm:text-lg font-semibold text-ink truncate">{asset.name || asset.symbol}</p>
              <p className="text-xs text-muted truncate">
                {(asset.symbol ?? '').replace(/\.(NS|BO)$/i, '').toUpperCase()}
                {' · '}
                {(asset.market ?? 'IN') === 'US' ? 'US' : /\.BO$/i.test(asset.symbol ?? '') ? 'BSE' : 'NSE'}
              </p>
            </div>
            <ChevronRight size={18} className="text-muted shrink-0" />
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 mt-3 pt-3 border-t border-line-soft">
            {currentPrice !== undefined && (
              <span className="text-xl font-semibold text-ink">{mPrecise(currentPrice, asset.currency)}</span>
            )}
            {dayChangePercent !== undefined ? (
              <span className={`text-sm font-medium ${dayChangePercent >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                {dayChangePercent >= 0 ? '+' : '−'}
                {mPct(Math.abs(dayChangePercent))} today
              </span>
            ) : (
              pnl !== undefined && (
                <span className={`text-sm font-medium ${positive ? 'text-emerald-600' : 'text-red-500'}`}>
                  {mSigned(pnl, asset.currency)}
                  {invested ? ` (${mPct((pnl / invested) * 100)})` : ''}
                </span>
              )
            )}
            <UpdatedStamp className="ml-auto self-center" />
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 px-1">
          {(asset.symbol || asset.assetClass === 'etf') && MARKET_SELECTABLE_CLASSES.has(asset.assetClass) && (
            <CompanyLogo symbol={asset.symbol} name={asset.name} market={asset.market ?? 'IN'} isin={asset.isin} size={44} />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-lg sm:text-xl font-semibold text-ink truncate">{asset.symbol || asset.name}</p>
            <p className="text-sm mt-0.5">
              {currentPrice !== undefined && <span className="text-slate-600">{mPrecise(currentPrice, asset.currency)}</span>}
              {/* Overall profit/loss on the whole holding (not the 1-day move — that stays in the card below). */}
              {pnl !== undefined && (
                <span className={`ml-1.5 font-medium ${positive ? 'text-emerald-600' : 'text-red-500'}`}>
                  {mSigned(pnl, asset.currency)}
                  {invested ? ` (${mPct((pnl / invested) * 100)})` : ''}
                </span>
              )}
            </p>
          </div>
        </div>
      )}

      {/* Quick actions: the same Buy / Sell / Dividend that used to sit inside the green "+" menu. */}
      {(
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Quick actions">
        <button
          type="button"
          onClick={() => (onBuy ? onBuy(asset) : setTxMode('buy'))}
          className="tap-scale inline-flex h-12 items-center justify-center gap-1.5 rounded-full border border-line bg-surface pl-1.5 pr-2 text-[13px] sm:text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-surface-hover active:scale-[0.97]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-positive text-surface"><TrendingUp size={15} aria-hidden /></span>
          Buy
        </button>
        <button
          type="button"
          onClick={() => (combinedFrom ? setPickMode('sell') : setTxMode('sell'))}
          disabled={(asset.quantity ?? 0) <= 0}
          className="tap-scale inline-flex h-12 items-center justify-center gap-1.5 rounded-full border border-line bg-surface pl-1.5 pr-2 text-[13px] sm:text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-surface-hover active:scale-[0.97] disabled:opacity-40 disabled:shadow-none disabled:hover:bg-surface"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-negative text-white"><TrendingDown size={15} aria-hidden /></span>
          Sell
        </button>
        <button
          type="button"
          onClick={() => (combinedFrom ? setPickMode('dividend') : setTxMode('dividend'))}
          className="tap-scale inline-flex h-12 items-center justify-center gap-1.5 rounded-full border border-line bg-surface pl-1.5 pr-2 text-[13px] sm:text-sm font-semibold text-ink shadow-sm transition-colors hover:bg-surface-hover active:scale-[0.97]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-500 text-white dark:bg-slate-600"><Banknote size={15} aria-hidden /></span>
          Dividend
        </button>
      </div>
      )}

      {/* Price line for this stock (stocks / ETFs with a ticker), with 1D / 1M / 1Y. */}
      {canOpenQuote && asset.symbol && (
        <MiniPriceChart
          symbol={asset.symbol.replace(/\.(NS|BO)$/i, '')}
          market={asset.market ?? 'IN'}
          exchange={/\.BO$/i.test(asset.symbol) ? 'BSE' : 'NSE'}
        />
      )}

      <div className="bg-surface rounded-2xl border border-line p-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs text-slate-600">Current</p>
            <p className="text-2xl sm:text-3xl font-bold text-ink mt-0.5">
              {maskPreciseAmount(value, asset.currency, privacyMode)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-600">Invested</p>
            <p className="text-lg font-normal text-ink -mt-0.5">
              {maskPreciseAmount(invested ?? value, asset.currency, privacyMode)}
            </p>
          </div>
        </div>

        <div className="border-t border-dashed border-line my-4" />

        <div className="space-y-3">
          {pnl !== undefined && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600 dark:text-slate-300">Unrealised returns</span>
              <span className={`font-semibold ${positive ? 'text-emerald-600' : 'text-red-500'}`}>
                {mSigned(pnl, asset.currency)}
                {invested ? ` (${mPct((pnl / invested) * 100)})` : ''}
              </span>
            </div>
          )}
          {/* Daily interest breakdown for deposit-like assets */}
          {DEPOSIT_LIKE_CLASSES.has(asset.assetClass) && asset.startDate && pnl !== undefined && pnl > 0 && (
            <>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600 dark:text-slate-300">Days elapsed</span>
                <span className="font-semibold text-ink">
                  {Math.floor((Date.now() - new Date(asset.startDate).getTime()) / (24 * 60 * 60 * 1000))} days
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600 dark:text-slate-300">Daily interest (avg)</span>
                <span className="font-semibold text-emerald-600">
                  {mSigned(
                    pnl / Math.max(1, Math.floor((Date.now() - new Date(asset.startDate).getTime()) / (24 * 60 * 60 * 1000))),
                    asset.currency
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600 dark:text-slate-300">Total interest earned</span>
                <span className="font-semibold text-emerald-600">{mSigned(pnl, asset.currency)}</span>
              </div>
            </>
          )}
          {/* PPF: term, maturity and this year's deposit room */}
          {asset.assetClass === 'ppf' && asset.ppf && (() => {
            const matDate = ppfMaturityDate(asset.ppf.openingDate ?? asset.startDate);
            const ppfNowCard = computePpfNow(asset.ppf, ppfRate(asset.interestRate));
            const adv = ppfNowCard ? yearAdvice(ppfNowCard.fyDeposited) : null;
            if (!matDate && !adv) return null;
            return (
              <>
                {matDate && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600 dark:text-slate-300">Matures on</span>
                    <span className="font-semibold text-ink">{formatDate(matDate)}</span>
                  </div>
                )}
                {adv && matDate && matDate >= toIsoDate() && (
                  <>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600 dark:text-slate-300">Deposited in FY {adv.fyLabel}</span>
                      <span className="font-semibold text-ink">{maskPreciseAmount(adv.deposited, asset.currency, privacyMode)}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600 dark:text-slate-300">Room left this year</span>
                      <span className="font-semibold text-ink">{maskPreciseAmount(adv.headroom, asset.currency, privacyMode)}</span>
                    </div>
                  </>
                )}
              </>
            );
          })()}
          {/* IPO tracker: stage, GMP-implied listing, listing gain, upcoming dates, lock-in */}
          {asset.ipo && <IpoSummary ipo={asset.ipo} currency={asset.currency} />}
          {asset.ipo?.stage === 'applied' && <IpoAllotmentActions asset={asset} onSave={onQuickUpdate} />}
          {/* Residential property: use, size, growth, rental yield, loan equity and lease */}
          {asset.assetClass === 'residential_property' && asset.property && (() => {
            const pd = asset.property;
            const sum = summarizeProperty(asset, trackedLoans, value);
            if (!sum) return null;
            const row = (label: string, val: ReactNode, tone?: 'good' | 'bad') => (
              <div key={label} className="flex items-center justify-between text-sm">
                <span className="text-slate-600 dark:text-slate-300">{label}</span>
                <span className={`font-semibold ${tone === 'good' ? 'text-emerald-600' : tone === 'bad' ? 'text-red-500' : 'text-ink'}`}>{val}</span>
              </div>
            );
            const usageLabel = { self_occupied: 'Self-occupied', rented: 'Rented out', vacant: 'Vacant', under_construction: 'Under construction' }[pd.usage ?? 'self_occupied'];
            const { appreciation: ap, rental: rt, loan: ln } = sum;
            return (
              <>
                {row('Use', usageLabel)}
                {pd.city && row('Location', [pd.projectName, pd.city].filter(Boolean).join(', '))}
                {pd.areaSqft ? row('Area', `${mNum(pd.areaSqft.toLocaleString('en-IN'))} sq ft`) : null}
                {ap?.nowPerSqft !== undefined && row('Value per sq ft', mPrecise(ap.nowPerSqft, asset.currency))}
                {ap?.cagr !== undefined && row('Growth per year', mPct(ap.cagr), ap.cagr >= 0 ? 'good' : 'bad')}
                {rt.earnsRent && pd.monthlyRent ? row('Monthly rent', mPrecise(pd.monthlyRent, asset.currency)) : null}
                {rt.grossYieldPct !== undefined && row('Gross rental yield', mPct(rt.grossYieldPct))}
                {rt.netYieldPct !== undefined && row('Net yield', mPct(rt.netYieldPct), rt.netYieldPct >= 0 ? 'good' : 'bad')}
                {rt.hasAnyFigures && row('Net monthly income', mSigned(rt.yourNetMonthly, asset.currency), rt.yourNetMonthly >= 0 ? 'good' : 'bad')}
                {ln && row('Loan outstanding', mPrecise(ln.outstanding, asset.currency))}
                {ln && row('Your equity', mPrecise(ln.equity, asset.currency))}
                {sum.monthlyAfterEmi !== undefined && row('Net rent after EMI / month', mSigned(sum.monthlyAfterEmi, asset.currency), sum.monthlyAfterEmi >= 0 ? 'good' : 'bad')}
                {rt.earnsRent && pd.leaseEnd && row('Lease ends', formatDate(pd.leaseEnd), rt.leaseDaysLeft !== undefined && rt.leaseDaysLeft <= 60 ? 'bad' : undefined)}
              </>
            );
          })()}
          {dayChangeTotal !== undefined && dayChangePercent !== undefined && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600 dark:text-slate-300">1D returns</span>
              <span className={`font-semibold ${dayChangeTotal >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                {dayChangeTotal !== 0 && <TrendArrow up={dayChangeTotal > 0} className="mr-1" />}
                {mSigned(dayChangeTotal, asset.currency)} ({mPct(dayChangePercent)})
              </span>
            </div>
          )}
        </div>

        <div className="space-y-3 mt-5">
          {currentPrice !== undefined && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600 dark:text-slate-300">Mkt price</span>
              <span className="font-semibold text-ink">
                {mPrecise(currentPrice, asset.currency)}
              </span>
            </div>
          )}
          {asset.avgCost !== undefined && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600 dark:text-slate-300">Avg price</span>
              <span className="font-semibold text-ink">
                {mPrecise(asset.avgCost, asset.currency)}
              </span>
            </div>
          )}
          {qty > 0 && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600 dark:text-slate-300">Total qty</span>
              <span className="font-semibold text-ink">
                {mNum(WEIGHT_TRACKED_CLASSES.has(asset.assetClass) ? `${formatGrams(qty)} g` : qty)}
              </span>
            </div>
          )}
          {sectorName && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600 dark:text-slate-300">Sector</span>
              <span className="font-semibold text-ink text-right">{sectorName}</span>
            </div>
          )}
        </div>

        {xirr !== null && (
          <>
            <div className="space-y-3 mt-5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1">
                  XIRR <InfoTip size={12}>XIRR is your annualised return, accounting for the dates of each purchase and sale.</InfoTip>
                </span>
                <span className="font-semibold text-ink">{mNum(`${xirr.toFixed(2)}%`)}</span>
              </div>
            </div>
          </>
        )}
      </div>

      {asset.assetClass === 'sip' && <SipQuickActions asset={asset} onUpdate={onQuickUpdate} />}
      {asset.assetClass === 'sip' && <SipTopUpsCard asset={asset} onUpdate={onQuickUpdate} />}

      {orderedLots.length > 0 && (
        <div className="bg-surface rounded-2xl border border-line p-5">
          <button
            type="button"
            onClick={() => setBreakdownOpen((v) => !v)}
            aria-expanded={breakdownOpen}
            aria-label={breakdownOpen ? 'Collapse breakdown' : 'Expand breakdown'}
            className="w-full flex items-center justify-between"
          >
            <h3 className="font-bold text-ink">Breakdown</h3>
            <ChevronDown
              size={18}
              className={`text-muted transition-transform ${breakdownOpen ? 'rotate-180' : ''}`}
            />
          </button>
          {breakdownOpen && (
          <>
          <div className="flex items-center justify-end mb-1 mt-2">
            <div
              role="button"
              tabIndex={0}
              onClick={() => cycleBreakdownMode(1)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') cycleBreakdownMode(1);
              }}
              className="inline-flex items-center gap-1 w-fit cursor-pointer select-none"
            >
              <div className="flex items-center text-muted">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    cycleBreakdownMode(-1);
                  }}
                  aria-label="Previous breakdown mode"
                  className="h-5 w-4 flex items-center justify-center hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <ChevronLeft size={15} strokeWidth={2.5} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    cycleBreakdownMode(1);
                  }}
                  aria-label="Next breakdown mode"
                  className="h-5 w-4 flex items-center justify-center hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <ChevronRight size={15} strokeWidth={2.5} />
                </button>
              </div>
              <span
                key={breakdownMode}
                className="text-xs font-semibold text-slate-600 dark:text-slate-300 underline underline-offset-2 animate-value-in whitespace-nowrap"
              >
                {BREAKDOWN_MODES[breakdownModeIdx].label}
              </span>
            </div>
          </div>
          <div className="divide-y divide-line-soft">
            {orderedLots.map((lot, i) => {
              const isWeight = WEIGHT_TRACKED_CLASSES.has(asset.assetClass);
              const qtyLabel = privacyMode ? PRIVACY_DOTS : isWeight ? `${formatGrams(lot.qty)}g` : `${lot.qty} qty`;

              if (breakdownMode === 'returns') {
                const lotCurrentPrice = currentPrice ?? lot.price;
                const lotPnl = (lotCurrentPrice - lot.price) * lot.qty;
                const lotPnlPercent = lot.price > 0 ? ((lotCurrentPrice - lot.price) / lot.price) * 100 : 0;
                const lotPositive = lotPnl >= 0;
                const ageDays = lot.date
                  ? Math.max(0, Math.floor((Date.now() - new Date(lot.date).getTime()) / (24 * 3600 * 1000)))
                  : undefined;
                return (
                  <div key={lot.id + i} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                    <div>
                      <p className="text-sm font-semibold text-ink">{qtyLabel}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{lot.date ? formatDate(lot.date) : '—'}</p>
                    </div>
                    <div className="text-right">
                      <p className={`text-sm font-semibold ${lotPositive ? 'text-emerald-600' : 'text-red-500'}`}>
                        {mSigned(lotPnl, asset.currency)} ({mPct(lotPnlPercent)})
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {ageDays !== undefined ? `${ageDays} day${ageDays === 1 ? '' : 's'}` : '—'}
                      </p>
                    </div>
                  </div>
                );
              }

              const displayPrice = breakdownMode === 'avg' ? lot.price : (currentPrice ?? lot.price);
              const displayAmount = breakdownMode === 'avg' ? lot.amount : lot.qty * (currentPrice ?? lot.price);
              return (
                <div key={lot.id + i} className="flex items-center justify-between py-3 first:pt-0 last:pb-0">
                  <div>
                    <p className="text-sm font-semibold text-ink">{qtyLabel}</p>
                    <p className="text-xs text-slate-600 mt-0.5">{lot.date ? formatDate(lot.date) : '—'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-ink">
                      {mPrecise(displayPrice, asset.currency)}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      ({mPrecise(displayAmount, asset.currency)})
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
          </>
          )}
        </div>
      )}

      {dividends.length > 0 && (() => {
        const grossOf = (t: Transaction) => t.dividend?.gross ?? t.amount;
        const totalNet = dividends.reduce((n, t) => n + t.amount, 0);
        const yearAgo = new Date();
        yearAgo.setFullYear(yearAgo.getFullYear() - 1);
        const cutoff = toIsoDate(yearAgo);
        const ttmGross = dividends.filter((t) => t.date >= cutoff).reduce((n, t) => n + grossOf(t), 0);
        const costBasis = asset.investedValue ?? 0;
        const ttmYield = costBasis > 0 ? (ttmGross / costBasis) * 100 : undefined;
        return (
          <div className="bg-surface rounded-2xl border border-line p-5">
            <h3 className="font-bold text-ink mb-3">Dividends</h3>
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div>
                <p className="text-xs text-muted">Total received</p>
                <p className="text-sm font-semibold text-emerald-600">{mPrecise(totalNet, asset.currency)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Last 12 months</p>
                <p className="text-sm font-semibold text-ink">{mPrecise(ttmGross, asset.currency)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Yield on cost</p>
                <p className="text-sm font-semibold text-ink">{ttmYield !== undefined ? mNum(`${ttmYield.toFixed(2)}%`) : '—'}</p>
              </div>
            </div>
            <div className="divide-y divide-line">
              {dividends.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-3 first:pt-0 last:pb-0 gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">
                      {formatDate(t.date)}
                      {t.dividend && <span className="ml-2 text-xs font-medium text-muted capitalize">{t.dividend.kind}</span>}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">
                      {t.dividend?.perShare !== undefined
                        ? `${mPrecise(t.dividend.perShare, asset.currency)} × ${privacyMode ? PRIVACY_DOTS : t.dividend.qty}`
                        : 'Total amount'}
                      {t.dividend && t.dividend.tds > 0 ? ` · TDS ${mPrecise(t.dividend.tds, asset.currency)}` : ''}
                      {t.dividend?.exDate ? ` · Ex ${formatDate(t.dividend.exDate)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <p className="text-sm font-semibold text-emerald-600">+{mPrecise(t.amount, asset.currency)}</p>
                    {onDeleteDividend && (
                      <button
                        type="button"
                        onClick={() => setDividendToDelete(t)}
                        title="Delete dividend"
                        className="h-7 w-7 flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {asset.symbol && (asset.assetClass === 'stock' || asset.assetClass === 'etf' || asset.assetClass === 'international_equity') && (
        <div className="bg-slate-100 dark:bg-slate-800/60 rounded-xl p-1 grid grid-cols-2 gap-1 mt-2" role="group" aria-label="Known or unknown holding">
          {/* One compact switch: the picked side is raised (white) and carries its icon colour. */}
          <button
            type="button"
            aria-pressed={asset.boughtWithoutAnalysis === true}
            onClick={() => {
              // Marks the holding (red warning icon in the Wealth list) and stays on this page.
              // It does not open the add-purchase screen; use the + button at the top for that.
              if (asset.boughtWithoutAnalysis !== true) void onQuickUpdate({ ...asset, boughtWithoutAnalysis: true, updatedAt: Date.now() });
            }}
            className={`flex items-center justify-center gap-2 rounded-lg py-2.5 px-3 text-sm font-semibold transition ${
              asset.boughtWithoutAnalysis === true ? 'bg-surface text-ink border border-line shadow-xs' : 'text-muted border border-transparent hover:text-ink'
            }`}
          >
            <AlertTriangle size={15} strokeWidth={2.25} className={asset.boughtWithoutAnalysis === true ? 'text-red-500' : 'text-muted'} />
            Unknown
          </button>
          <button
            type="button"
            aria-pressed={asset.boughtWithoutAnalysis !== true}
            onClick={() => {
              // Remember the choice (false = known) so it stays picked until "Unknown" is
              // tapped again, and remove the red icon. Stays on this page.
              if (asset.boughtWithoutAnalysis !== false) void onQuickUpdate({ ...asset, boughtWithoutAnalysis: false, updatedAt: Date.now() });
            }}
            className={`flex items-center justify-center gap-2 rounded-lg py-2.5 px-3 text-sm font-semibold transition ${
              asset.boughtWithoutAnalysis !== true ? 'bg-surface text-ink border border-line shadow-xs' : 'text-muted border border-transparent hover:text-ink'
            }`}
          >
            <CheckCircle2 size={15} strokeWidth={2.25} className={asset.boughtWithoutAnalysis !== true ? 'text-emerald-600' : 'text-muted'} />
            Known
          </button>
        </div>
      )}

      {weightGuide && (() => {
        const g = weightGuide;
        const rs = (v: number) => maskAmount(Math.round(v), asset.currency, privacyMode, { fractionDigits: 0 });
        const pct = (v: number) => mNum(`${v.toFixed(2)}%`);
        return (
          <div
            className={`rounded-2xl border p-4 text-sm ${
              g.onTarget
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                : g.action === 'trim'
                  ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                  : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
            }`}
          >
            <div className="flex items-baseline justify-between text-xs opacity-90">
              <span>Share of your stocks</span>
              <span className="font-semibold">
                {pct(g.currentPct)} of {g.limit}%
              </span>
            </div>
            <div className="mt-1.5 mb-2.5 h-1.5 rounded-full bg-current/15 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={g.limit} aria-valuenow={privacyMode ? undefined : Math.round(g.currentPct * 100) / 100}>
              <div className="h-full rounded-full bg-current" style={{ width: privacyMode ? '0%' : `${Math.max(2, Math.min(100, (g.currentPct / g.limit) * 100))}%` }} />
            </div>
            <p className="font-semibold">
              {g.onTarget
                ? `On target — about ${g.limit}% of your stocks`
                : g.action === 'trim'
                  ? `Trim ${rs(g.amount)} to reach ${g.limit}%`
                  : `Add ${rs(g.amount)} to reach ${g.limit}%`}
            </p>
          </div>
        );
      })()}

      <Modal open={dividendToDelete !== null} onClose={() => setDividendToDelete(null)} title="Delete this dividend?">
        <p className="text-sm text-muted mb-6">
          {dividendToDelete?.dividend?.accountId
            ? 'The amount credited to your account will be taken back out.'
            : 'This only removes the record.'}
        </p>
        <div className="flex gap-3">
          <button
            onClick={() => setDividendToDelete(null)}
            className="flex-1 border border-line text-slate-600 dark:text-slate-300 py-2.5 rounded-lg text-sm font-medium hover:bg-surface-hover"
          >
            Cancel
          </button>
          <button
            onClick={async () => {
              if (dividendToDelete) await onDeleteDividend?.(dividendToDelete);
              setDividendToDelete(null);
            }}
            className="flex-1 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-lg text-sm font-medium"
          >
            Delete
          </button>
        </div>
      </Modal>

      {/* Pull-down hint at the foot (the time sits in the price row above). */}
      {canOpenQuote && <LastUpdated updatedAt={quotesUpdatedAt} hideTime />}
    </PullToRefresh>
    </>
  );
}

/**
 * Buy / Sell / Dividend action for a Holding-style asset (equities, funds,
 * crypto with shareLots, or weight-tracked metals with purchaseLots).
 *
 * - Buy adds a new lot and recomputes quantity/avg cost/invested value from
 *   all lots — same math the full Edit form uses when lots change.
 * - Sell removes/reduces lots FIFO (oldest first) by the quantity sold,
 *   recomputes the holding's totals the same way, and credits the sale
 *   proceeds (qty × sell price) to whichever bank/cash/wallet account the
 *   person picks — those accounts are just assets with assetClass 'cash',
 *   so crediting them is a normal balance (`value`) update.
 * - Dividend doesn't touch the holding's quantity or cost basis at all —
 *   it just credits the chosen account with the dividend amount.
 * Both Sell and Dividend also log a Money > Transactions "income" entry so
 * there's a record of where the credited amount came from.
 */
function BuySellDividendModal({
  mode,
  currentPrice,
  asset,
  accounts,
  onClose,
  onQuickUpdate,
  onLogTransaction,
}: {
  mode: 'buy' | 'sell' | 'dividend' | null;
  /** Live market price per unit, used to prefill the sell price. */
  currentPrice?: number;
  asset: Asset;
  accounts: Asset[];
  onClose: () => void;
  onQuickUpdate: (a: Asset) => void | Promise<void>;
  onLogTransaction: (t: Transaction) => void | Promise<void>;
}) {
  const open = mode !== null;
  useModalBackClose(open, onClose);
  const privacyHidden = useUiStore((st) => st.privacyMode);
  // Success screen text: amounts stay hidden while the eye is closed.
  const flashAmt = (v: number, c: string) => (privacyHidden ? '•••' : formatPreciseCurrency(v, c));
  useEffect(() => {
    if (open) window.scrollTo(0, 0);
  }, [open]);

  const isWeightTracked = WEIGHT_TRACKED_CLASSES.has(asset.assetClass);
  const unitLabel = isWeightTracked ? 'grams' : 'units';
  const currentQty = asset.quantity ?? 0;

  // The same stock can sit in several demat accounts at different costs. Each account keeps its own
  // average cost, so a sale has to say which account it comes from (see utils/investmentPnl.ts).
  const positions = useMemo(() => computeHoldingPnl(asset, undefined, false).accounts, [asset]);
  const multiAccount = !isWeightTracked && positions.length > 1;
  const accountLabel = (label: string) => label || 'No account set';
  // Sell: which account to sell from ('' = not chosen yet). Buy: which account the new lot goes into.
  const [sellFrom, setSellFrom] = useState('');
  const [buyAccount, setBuyAccount] = useState(asset.institution ?? '');
  const sellPosition = multiAccount ? positions.find((p) => p.key === sellFrom) : positions[0];
  // How many units this sale can take: the chosen account's units when there are several accounts.
  const sellLimit = multiAccount ? (sellPosition?.qty ?? 0) : currentQty;

  const [qty, setQty] = useState('');
  const [price, setPrice] = useState('');
  const [amount, setAmount] = useState('');
  // Sell-only extras.
  const [sellFees, setSellFees] = useState('');
  const [sellNote, setSellNote] = useState('');
  // Profit fields: auto-filled from qty/price/charges, but editable. Whichever one the user is typing in
  // keeps its raw text; the other is derived. Editing either back-solves the sell price.
  const [profitField, setProfitField] = useState<'amt' | 'pct' | null>(null);
  const [profitText, setProfitText] = useState('');
  // Profit typed in by the person (e.g. from the broker). The sell price is NOT changed by it.
  const [profitManualAmt, setProfitManualAmt] = useState<number | null>(null);
  const slabRate = useAnalyticsSettingsStore((st) => st.slabRate);
  // Dividend-only extras.
  const [divEntry, setDivEntry] = useState<'total' | 'perShare'>(currentQty > 0 ? 'perShare' : 'total');
  const [divPerShare, setDivPerShare] = useState('');
  const [divKind, setDivKind] = useState<DividendKind>('interim');
  const [tdsPct, setTdsPct] = useState('0');
  const [exDate, setExDate] = useState('');
  const [divNote, setDivNote] = useState('');
  const [date, setDate] = useState(() => toIsoDate());
  // '' = "No cash account (position only)" — crediting proceeds/dividends to
  // a bank account is opt-in, since some people track buys/sells purely at
  // the holding level and don't want every sale to nudge a cash balance.
  const [accountId, setAccountId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Inline "+ New account" mini-form, opened from the "Credited to" dropdown
  // so someone can add a bank/cash/wallet account without leaving this modal.
  const [newAccountOpen, setNewAccountOpen] = useState(false);
  const [newAccountName, setNewAccountName] = useState('');
  const [newAccountType, setNewAccountType] = useState<Exclude<AccountType, 'credit_card'>>('bank');
  const [newAccountBalance, setNewAccountBalance] = useState('');
  const [newAccountError, setNewAccountError] = useState('');
  const [creatingAccount, setCreatingAccount] = useState(false);

  // Fresh form every time a new mode is picked from the + menu.
  useEffect(() => {
    if (open) {
      setQty('');
      setPrice('');
      setAmount('');
      setSellFees('');
      setSellNote('');
      setProfitField(null);
      setProfitText('');
      if (mode === 'sell' && currentPrice) setPrice(String(Math.round(currentPrice * 100) / 100));
      setDivEntry(currentQty > 0 ? 'perShare' : 'total');
      setDivPerShare('');
      setDivKind('interim');
      setTdsPct('0');
      setExDate('');
      setDivNote('');
      setDate(toIsoDate());
      setAccountId('');
      setSellFrom('');
      setBuyAccount(asset.institution ?? '');
      setError('');
      setNewAccountOpen(false);
      setNewAccountName('');
      setNewAccountType('bank');
      setNewAccountBalance('');
      setNewAccountError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  const handleCreateAccount = async () => {
    if (!newAccountName.trim()) {
      setNewAccountError('Give the account a name.');
      return;
    }
    setCreatingAccount(true);
    setNewAccountError('');
    try {
      const newAccount: Asset = {
        id: newId(),
        name: newAccountName.trim(),
        assetClass: 'cash',
        value: Number(newAccountBalance) || 0,
        currency: asset.currency,
        accountType: newAccountType,
        updatedAt: Date.now(),
        // Cash accounts are household-wide (not tied to one family member's
        // profile) — same as accounts created from Money → Accounts — so
        // they keep showing up here no matter which profile is active.
      };
      await onQuickUpdate(newAccount);
      setAccountId(newAccount.id);
      setNewAccountOpen(false);
    } catch (err) {
      console.error('Failed to create account', err);
      setNewAccountError('Could not create this account. Please check your connection and try again.');
    } finally {
      setCreatingAccount(false);
    }
  };

  const close = () => {
    if (saving) return;
    onClose();
  };

  const submitBuy = async () => {
    const qtyNum = Number(qty);
    const priceNum = Number(price);
    if (!Number.isFinite(qtyNum) || !Number.isFinite(priceNum) || !qtyNum || qtyNum <= 0 || !priceNum || priceNum <= 0) {
      setError('Enter a valid quantity and price.');
      return;
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Please enter the buy date.');
      toast.error('Please enter the buy date before saving.');
      return;
    }
    if (date > toIsoDate()) {
      setError('Purchase date cannot be in the future.');
      toast.error('Purchase date cannot be in the future.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      // Quantity/avg cost/invested value always reflect what's REMAINING
      // after every buy AND sell ever recorded (moving weighted-average —
      // see utils/investmentPnl.ts), not just the sum of buy lots, so a
      // purchase made after a previous partial sell doesn't silently
      // resurrect quantity that was already sold.
      if (isWeightTracked) {
        const newLot = { id: newId(), date, grams: qtyNum, amount: qtyNum * priceNum };
        const lots = [...(asset.purchaseLots ?? []), newLot];
        const { remainingQty, avgBuyCost, investedValue } = computeHoldingPnl(
          { ...asset, purchaseLots: lots },
          undefined,
          false
        );
        await onQuickUpdate({
          ...asset,
          purchaseLots: lots,
          quantity: remainingQty,
          avgCost: avgBuyCost,
          investedValue,
          updatedAt: Date.now(),
        });
      } else {
        // Firestore rejects undefined, so only include the account when one is set.
        const newLot = { id: newId(), date, quantity: qtyNum, price: priceNum, ...(buyAccount.trim() ? { heldIn: buyAccount.trim() } : {}) };
        const lots = [...(asset.shareLots ?? []), newLot];
        const { remainingQty, avgBuyCost, investedValue } = computeHoldingPnl(
          { ...asset, shareLots: lots },
          undefined,
          false
        );
        await onQuickUpdate({
          ...asset,
          shareLots: lots,
          quantity: remainingQty,
          avgCost: avgBuyCost,
          investedValue,
          updatedAt: Date.now(),
        });
      }
      onClose();
    } catch (err) {
      console.error('Buy failed', err);
      setError('Could not save this purchase. Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  // Live sell preview: proceeds, realised P&L vs average cost, and an
  // estimated capital-gains tax using FIFO lot matching (same engine as the
  // Tax report). Tax is incremental: FY tax with this sale minus without.
  const sellQtyNum = Number(qty) || 0;
  const sellPriceNum = Number(price) || 0;
  const sellFeesNum = Math.max(0, Number(sellFees) || 0);
  // Cost of the units being sold (average cost of the chosen account), used by the profit fields.
  const sellCostTotal = previewSaleCost(asset, sellQtyNum, sellPosition?.label);
  const sellProfitComputed = sellQtyNum > 0 && sellPriceNum > 0 ? sellQtyNum * sellPriceNum - sellFeesNum - sellCostTotal : undefined;
  // A profit the person typed wins over the one computed from the average cost.
  const sellProfitAuto = profitManualAmt !== null && sellProfitComputed !== undefined ? profitManualAmt : sellProfitComputed;
  const sellNetProceeds = sellQtyNum * sellPriceNum - sellFeesNum;
  // Cost the profit is measured against: the real average cost, or (with a typed profit) what makes it fit.
  const sellCostForPct = profitManualAmt !== null ? sellNetProceeds - profitManualAmt : sellCostTotal;
  const fmtProfit = (n: number) => String(Math.round(n * 100) / 100);
  const profitAmtValue =
    profitField === 'amt' ? profitText : sellProfitAuto !== undefined ? fmtProfit(sellProfitAuto) : '';
  const profitPctValue =
    profitField === 'pct'
      ? profitText
      : sellProfitAuto !== undefined && sellCostForPct > 0
        ? fmtProfit((sellProfitAuto / sellCostForPct) * 100)
        : '';
  const canSolveProfit = sellQtyNum > 0 && sellPriceNum > 0 && sellCostTotal > 0;
  // Editing the profit never touches the sell price; the typed profit is saved with the sale.
  const onProfitAmtChange = (v: string) => {
    setProfitField('amt');
    setProfitText(v);
    const n = Number(v);
    if (v.trim() === '' || !Number.isFinite(n)) {
      setProfitManualAmt(null);
      return;
    }
    setProfitManualAmt(n);
  };
  const onProfitPctChange = (v: string) => {
    setProfitField('pct');
    setProfitText(v);
    const n = Number(v);
    if (v.trim() === '' || !Number.isFinite(n) || !canSolveProfit) {
      setProfitManualAmt(null);
      return;
    }
    // Percent of the cost of the units sold, so the amount matches what the broker shows.
    const cost = sellNetProceeds / (1 + n / 100);
    setProfitManualAmt(Math.round((sellNetProceeds - cost) * 100) / 100);
  };
  // Changing quantity, price or charges starts the profit fresh (auto) again.
  useEffect(() => {
    setProfitManualAmt(null);
  }, [qty, price, sellFees]);

  const sellPreview = useMemo(() => {
    if (mode !== 'sell' || sellQtyNum <= 0 || sellPriceNum <= 0 || sellQtyNum > sellLimit + 0.0001) return null;
    if (multiAccount && !sellPosition) return null;
    const gross = sellQtyNum * sellPriceNum;
    const net = gross - sellFeesNum;
    // Cost of what's sold = the average cost of the account it's sold from (not a blend of all accounts).
    const costOfSold = previewSaleCost(asset, sellQtyNum, sellPosition?.label);
    const avgBuyCost = sellQtyNum > 0 ? costOfSold / sellQtyNum : 0;
    const pnl = profitManualAmt !== null ? profitManualAmt : net - costOfSold;
    const hypothetical: Asset = {
      ...asset,
      saleLots: [
        ...(asset.saleLots ?? []),
        {
          id: '__preview__',
          date,
          quantity: sellQtyNum,
          price: sellPriceNum,
          costBasis: avgBuyCost,
          fees: sellFeesNum,
          ...(sellPosition?.label ? { heldIn: sellPosition.label } : {}),
        },
      ],
    };
    const fy = financialYearOf(date);
    const group = taxGroupOf(asset.assetClass);
    const sliceFor = (a: Asset) =>
      fifoMatch(computeHoldingPnl(a, undefined, false)).realised.filter((x) => x.fy === fy);
    const before = sliceFor(asset);
    const after = sliceFor(hypothetical);
    const tax = summariseFy(fy, after, slabRate).totalTax - summariseFy(fy, before, slabRate).totalTax;
    const added = after.length - before.length;
    // The new sale's slices are the ones present only in `after`; since both
    // lists are chronological, compare aggregate qty by term instead.
    const termQty = (list: typeof after, t: 'short' | 'long') =>
      list.filter((x) => x.term === t).reduce((n, x) => n + x.qty, 0);
    const shortQty = termQty(after, 'short') - termQty(before, 'short');
    const longQty = termQty(after, 'long') - termQty(before, 'long');
    const rule = TAX_RULES[group];
    return {
      gross,
      net,
      pnl,
      pnlPct: (profitManualAmt !== null ? net - pnl : costOfSold) > 0 ? (pnl / (profitManualAmt !== null ? net - pnl : costOfSold)) * 100 : undefined,
      tax: added > 0 ? Math.max(0, tax) : 0,
      shortQty: Math.max(0, shortQty),
      longQty: Math.max(0, longQty),
      slab: rule.stcgRate === null && shortQty > 0.0001,
      taxable: group !== 'slab',
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, sellQtyNum, sellPriceNum, sellFeesNum, date, asset, sellLimit, sellPosition, multiAccount, slabRate, profitManualAmt]);

  const submitSell = async () => {
    const qtyNum = Number(qty);
    const priceNum = Number(price);
    const feesNum = sellFeesNum;
    const account = accounts.find((a) => a.id === accountId);
    if (!Number.isFinite(qtyNum) || !Number.isFinite(priceNum) || !qtyNum || qtyNum <= 0 || !priceNum || priceNum <= 0) {
      setError('Enter a valid quantity and price.');
      return;
    }
    if (sellProfitAuto === undefined || !Number.isFinite(sellProfitAuto)) {
      setError('Enter the profit or loss for this sale.');
      return;
    }
    if (feesNum >= qtyNum * priceNum) {
      setError('Charges cannot be more than the sale value.');
      return;
    }
    if (date > toIsoDate()) {
      setError('Sale date cannot be in the future.');
      return;
    }
    if (multiAccount && !sellPosition) {
      setError('Pick the demat account you are selling from.');
      return;
    }
    if (qtyNum > sellLimit + 0.0001) {
      setError(
        multiAccount
          ? `You only hold ${sellLimit} ${unitLabel} in ${accountLabel(sellPosition?.label ?? '')}.`
          : `You only hold ${currentQty} ${unitLabel}.`
      );
      return;
    }
    if (accountId && !account) {
      setError('Pick an account to credit the sale proceeds to, or set it back to position only.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      // Record the sale as a permanent, append-only entry instead of
      // reducing/removing buy lots — a holding's full purchase history
      // must survive selling, even once it's sold down to zero (it then
      // moves to Investments → Profit & Loss → Sold Investments instead
      // of disappearing). Realized P&L for this sale is locked in against
      // the moving weighted-average cost basis *as of right now* (see
      // src/utils/investmentPnl.ts), which stays fixed forever afterward
      // even if later buys change the holding's current average.
      const proceeds = qtyNum * priceNum - feesNum;
      // The sale is priced at the average cost of the demat account it is sold from.
      const avgBuyCost = qtyNum > 0 ? previewSaleCost(asset, qtyNum, sellPosition?.label) / qtyNum : 0;
      const saleLots = [
        ...(asset.saleLots ?? []),
        {
          id: newId(),
          date,
          quantity: qtyNum,
          price: priceNum,
          costBasis: avgBuyCost,
          ...(sellPosition?.label ? { heldIn: sellPosition.label } : {}),
          // Firestore rejects undefined, so only include optional fields when set.
          ...(feesNum > 0 ? { fees: feesNum } : {}),
          ...(profitManualAmt !== null ? { realizedPnlOverride: Math.round(profitManualAmt * 100) / 100 } : {}),
          ...(account ? { accountId: account.id } : {}),
        },
      ];
      // Recompute the holding's live-facing summary fields (quantity/avg
      // cost/invested value) from the *permanent* lot history + the sale
      // ledger above — same moving-average math used everywhere else in
      // the app (Dashboard net worth, the Wealth grid, CSV export, etc.
      // all read these three fields directly) — while shareLots/
      // purchaseLots themselves are left completely untouched, so the
      // original buy history never shrinks even once every share is sold.
      const { remainingQty, avgBuyCost: remainingAvgCost, investedValue } = computeHoldingPnl(
        { ...asset, saleLots },
        undefined,
        false
      );
      await onQuickUpdate({
        ...asset,
        saleLots,
        quantity: remainingQty,
        avgCost: remainingAvgCost,
        investedValue,
        updatedAt: Date.now(),
      });

      if (account) {
        await onQuickUpdate({ ...account, value: (account.value ?? 0) + proceeds, updatedAt: Date.now() });
      }
      const saleTx: Transaction = {
        id: newId(),
        type: 'income',
        category: 'Investments',
        amount: proceeds,
        currency: asset.currency,
        date,
        note: sellNote.trim() || `Sold ${qtyNum} ${unitLabel} of ${asset.name}`,
        assetId: asset.id,
      };
      if (asset.profileId) saleTx.profileId = asset.profileId;
      await onLogTransaction(saleTx);
      const soldPnl = sellProfitAuto;
      showSuccessFlash({
        title: `Sold ${qtyNum} ${qtyNum === 1 ? unitLabel.replace(/s$/, '') : unitLabel}`,
        subtitle: `at ${flashAmt(priceNum, asset.currency)} · ${soldPnl >= 0 ? 'profit' : 'loss'} ${flashAmt(Math.abs(soldPnl), asset.currency)}`,
        note: account ? `Credited ${flashAmt(proceeds, asset.currency)} to ${account.name}` : undefined,
      });
      onClose();
    } catch (err) {
      console.error('Sell failed', err);
      setError('Could not complete this sale. Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  // Live dividend maths — shared by the summary box and the submit handler.
  const divGross =
    divEntry === 'perShare' ? (Number(divPerShare) || 0) * currentQty : Number(amount) || 0;
  const divTdsRate = Math.min(100, Math.max(0, Number(tdsPct) || 0));
  const divTds = Math.round(divGross * divTdsRate) / 100;
  const divNet = Math.round((divGross - divTds) * 100) / 100;
  const divInvested = asset.investedValue ?? 0;
  const divYieldOnCost = divInvested > 0 ? (divGross / divInvested) * 100 : undefined;

  const submitDividend = async () => {
    const account = accounts.find((a) => a.id === accountId);
    if (!divGross || divGross <= 0) {
      setError(divEntry === 'perShare' ? 'Enter the dividend per share.' : 'Enter a valid amount.');
      return;
    }
    if (divNet <= 0) {
      setError('TDS cannot be 100% of the dividend.');
      return;
    }
    if (exDate && exDate > date) {
      setError('Ex-date cannot be after the payment date.');
      return;
    }
    if (accountId && !account) {
      setError('Pick an account to credit the dividend to, or set it back to position only.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (account) {
        await onQuickUpdate({ ...account, value: (account.value ?? 0) + divNet, updatedAt: Date.now() });
      }
      // Firestore rejects `undefined`, so only add optional fields that exist.
      const details: NonNullable<Transaction['dividend']> = { kind: divKind, gross: divGross, tds: divTds };
      if (divEntry === 'perShare') {
        details.perShare = Number(divPerShare);
        details.qty = currentQty;
      }
      if (exDate) details.exDate = exDate;
      if (account) details.accountId = account.id;
      const tx: Transaction = {
        id: newId(),
        type: 'income',
        category: 'Dividend',
        amount: divNet,
        currency: asset.currency,
        date,
        note: divNote.trim() || `Dividend from ${asset.name}`,
        assetId: asset.id,
        dividend: details,
      };
      if (asset.profileId) tx.profileId = asset.profileId;
      await onLogTransaction(tx);
      showSuccessFlash({
        title: 'Dividend recorded',
        subtitle: `${flashAmt(divNet, asset.currency)} from ${asset.name}`,
        note: account ? `Credited ${flashAmt(divNet, asset.currency)} to ${account.name}` : undefined,
      });
      onClose();
    } catch (err) {
      console.error('Dividend failed', err);
      setError('Could not save this dividend. Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass = `mt-1 ${inputClasses}`;
  const title = mode === 'buy' ? 'Buy' : mode === 'sell' ? 'Sell' : 'Dividend';

  if (!open) return null;
  const submitNow = mode === 'buy' ? submitBuy : mode === 'sell' ? submitSell : submitDividend;

  return (
    <div className={`space-y-5 animate-detail-in ${PHONE_BOTTOM_CLEARANCE}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={close}
            aria-label="Back to holding"
            title="Back"
            className="mt-1 h-9 w-9 shrink-0 flex items-center justify-center rounded-full border border-line text-slate-500 hover:text-brand-600 hover:border-brand-600 transition-colors"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <h2 className="text-2xl font-bold text-ink tracking-tight">{title}</h2>
            <p className="text-muted text-sm mt-0.5 truncate">{asset.name}</p>
          </div>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={submitNow}
          aria-label={`Save ${title.toLowerCase()}`}
          title="Save"
          className="h-9 w-9 shrink-0 flex items-center justify-center rounded-full bg-brand-600 hover:bg-brand-700 text-white shadow-sm transition-colors disabled:opacity-60"
        >
          <Save size={16} />
        </button>
      </div>
      <div className="bg-surface border border-line rounded-2xl p-4 sm:p-6 max-w-[860px]">
      <div className="space-y-4">
        {mode === 'buy' && (
          <>
            <div>
              <label className="text-xs font-medium text-muted">Quantity ({unitLabel})<RequiredMark /></label>
              <input type="number" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="e.g. 10" className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted">Price per {isWeightTracked ? 'gram' : 'unit'}<RequiredMark /></label>
              <input type="number" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 150" className={inputClass} />
            </div>
            {!isWeightTracked && (
              <div>
                <label className="text-xs font-medium text-muted">Held in account (optional)</label>
                <SuggestInput
                  value={buyAccount}
                  onChange={setBuyAccount}
                  suggestions={[...new Set([...positions.map((p) => p.label), asset.institution ?? '', ...COMMON_BROKERS].filter(Boolean))]}
                  placeholder="e.g. Zerodha, Groww"
                  className={inputClass}
                />
                {positions.length > 0 && (
                  <p className="mt-1 text-xs text-muted">Each demat account keeps its own average cost.</p>
                )}
              </div>
            )}
          </>
        )}

        {mode === 'sell' && (
          <>
            {multiAccount && (
              <div>
                <label className="text-xs font-medium text-muted">Sell from account<RequiredMark /></label>
                <CustomSelect
                  value={sellFrom}
                  onChange={(v) => {
                    setSellFrom(v);
                    setQty('');
                  }}
                  className={`${inputClass} bg-surface text-ink-2`}
                  placeholder="Choose the demat account"
                  options={positions.map((p) => ({
                    value: p.key,
                    label: `${accountLabel(p.label)} — ${p.qty} ${unitLabel} @ avg ${formatPreciseCurrency(p.avgCost, asset.currency)}`,
                  }))}
                />
                <p className="mt-1 text-xs text-muted">
                  The sale is priced at that account&apos;s own average cost, not a blend of all your accounts.
                </p>
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-muted">
                Quantity to sell ({unitLabel}) — you hold {multiAccount ? (sellPosition ? sellLimit : 'units across several accounts') : currentQty}<RequiredMark />
              </label>
              <input type="number" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="e.g. 5" className={inputClass} />
              <div className="mt-2 flex flex-wrap gap-2">
                {[25, 50, 75, 100].map((pct) => {
                  const pctQty = String(Math.round(sellLimit * pct * 1e4 / 100) / 1e4);
                  const selected = qty === pctQty;
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setQty(pctQty)}
                      disabled={multiAccount && !sellPosition}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border disabled:opacity-40 text-slate-600 dark:text-slate-300 hover:bg-surface-hover outline-none transition-colors focus-visible:border-brand-500 focus-visible:ring-2 focus-visible:ring-brand-500/25 active:border-brand-500 ${
                        selected ? 'border-brand-500 ring-2 ring-brand-500/25 text-brand-700' : 'border-line'
                      }`}
                    >
                      {pct === 100 ? 'Sell all' : `${pct}%`}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-muted">Sell price per {isWeightTracked ? 'gram' : 'unit'}<RequiredMark /></label>
                {currentPrice !== undefined && (
                  <button
                    type="button"
                    onClick={() => setPrice(String(Math.round(currentPrice * 100) / 100))}
                    className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    Use market price ({formatPreciseCurrency(currentPrice, asset.currency)})
                  </button>
                )}
              </div>
              <input type="number" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 160" className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted">Brokerage &amp; charges (optional)</label>
              <input type="number" inputMode="decimal" min={0} value={sellFees} onChange={(e) => setSellFees(e.target.value)} placeholder="e.g. 20" className={inputClass} />
            </div>

            <div>
              <label className="text-xs font-medium text-muted">
                Profit / loss on this sale<RequiredMark />
              </label>
              <div className="mt-1 grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-muted">Amount ({asset.currency})</span>
                    {!profitAmtValue && <span className="text-[11px] text-muted">auto</span>}
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={profitAmtValue}
                    onChange={(e) => onProfitAmtChange(e.target.value)}
                    onBlur={() => setProfitField(null)}
                    disabled={!canSolveProfit}
                    className={`${inputClass} !mt-0.5 disabled:opacity-60`}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-muted">Percent (%)</span>
                    {!profitPctValue && <span className="text-[11px] text-muted">auto</span>}
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={profitPctValue}
                    onChange={(e) => onProfitPctChange(e.target.value)}
                    onBlur={() => setProfitField(null)}
                    disabled={!canSolveProfit}
                    className={`${inputClass} !mt-0.5 disabled:opacity-60`}
                  />
                </div>
              </div>
              <p className="mt-1 text-xs text-muted">
                Auto-filled from quantity, price and charges. Type your own profit (e.g. from your broker) and it is saved with the sale; the sell price stays as you entered it.
              </p>
            </div>

            {sellPreview && (
              <div className="rounded-lg border border-line bg-slate-50 dark:bg-slate-800/40 p-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted">Sale value</span>
                  <span className="font-medium text-ink">{formatPreciseCurrency(sellPreview.gross, asset.currency)}</span>
                </div>
                {sellFeesNum > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted">Charges</span>
                    <span className="font-medium text-red-500">−{formatPreciseCurrency(sellFeesNum, asset.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-line pt-1.5">
                  <span className="font-semibold text-ink">Net proceeds</span>
                  <span className="font-semibold text-ink">{formatPreciseCurrency(sellPreview.net, asset.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Realised P&amp;L{profitManualAmt !== null ? ' (as entered)' : ' (vs avg cost)'}</span>
                  <span className={`font-semibold ${sellPreview.pnl >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                    {formatSignedCurrency(sellPreview.pnl, asset.currency)}
                    {sellPreview.pnlPct !== undefined ? ` (${formatPercentMagnitude(sellPreview.pnlPct)})` : ''}
                  </span>
                </div>
                {sellPreview.taxable && (
                  <div className="border-t border-line pt-1.5 space-y-1">
                    <p className="text-xs text-muted">
                      Tax lots (FIFO):{' '}
                      {sellPreview.shortQty > 0 && `${hideNumber(+sellPreview.shortQty.toFixed(4))} short-term`}
                      {sellPreview.shortQty > 0 && sellPreview.longQty > 0 && ' · '}
                      {sellPreview.longQty > 0 && `${hideNumber(+sellPreview.longQty.toFixed(4))} long-term`}
                    </p>
                    <div className="flex justify-between">
                      <span className="text-muted">Est. capital-gains tax</span>
                      <span className="font-medium text-ink">
                        {sellPreview.tax > 0 ? formatPreciseCurrency(sellPreview.tax, asset.currency) : 'Nil'}
                      </span>
                    </div>
                    {sellPreview.slab && (
                      <p className="text-xs text-muted">Short-term part is taxed at your slab rate ({slabRate}%).</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {mode === 'dividend' && (
          <>
            <div className="flex gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/60">
              {([
                ['perShare', 'Per share'],
                ['total', 'Total amount'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  disabled={key === 'perShare' && currentQty <= 0}
                  onClick={() => setDivEntry(key)}
                  className={cn(
                    'flex-1 py-1.5 text-xs font-medium rounded-md transition-colors disabled:opacity-40',
                    divEntry === key ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {divEntry === 'perShare' ? (
              <div>
                <label className="text-xs font-medium text-muted">
                  Dividend per share — you hold {currentQty}<RequiredMark />
                </label>
                <input type="number" inputMode="decimal" value={divPerShare} onChange={(e) => setDivPerShare(e.target.value)} placeholder="e.g. 2.5" className={inputClass} />
              </div>
            ) : (
              <div>
                <label className="text-xs font-medium text-muted">Dividend amount (before tax)<RequiredMark /></label>
                <input type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 250" className={inputClass} />
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-muted">Type</label>
              <div className="mt-1 flex flex-wrap gap-2">
                {(['interim', 'final', 'special'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setDivKind(k)}
                    className={cn(
                      'px-3 py-1.5 rounded-full text-xs font-medium border capitalize transition-colors',
                      divKind === k
                        ? 'bg-brand-600 border-brand-600 text-white'
                        : 'border-line text-slate-600 dark:text-slate-300 hover:bg-surface-hover'
                    )}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-muted">TDS deducted (%)</label>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={100}
                  value={tdsPct}
                  onChange={(e) => setTdsPct(e.target.value)}
                  className={`${inputClassesFit} w-24 min-w-0`}
                />
                {['0', '10', '20'].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setTdsPct(v)}
                    className={cn(
                      'px-2.5 py-1.5 rounded-full text-xs font-medium border transition-colors',
                      tdsPct === v
                        ? 'bg-brand-50 border-brand-600 text-brand-700 dark:bg-brand-950/40 dark:text-brand-400'
                        : 'border-line text-slate-600 dark:text-slate-300 hover:bg-surface-hover'
                    )}
                  >
                    {v === '0' ? 'None' : `${v}%`}
                  </button>
                ))}
              </div>
            </div>

            {divGross > 0 && (
              <div className="rounded-lg border border-line bg-slate-50 dark:bg-slate-800/40 p-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted">Gross dividend</span>
                  <span className="font-medium text-ink">{formatPreciseCurrency(divGross, asset.currency)}</span>
                </div>
                {divTds > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted">TDS ({divTdsRate}%)</span>
                    <span className="font-medium text-red-500">−{formatPreciseCurrency(divTds, asset.currency)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-line pt-1.5">
                  <span className="font-semibold text-ink">Net received</span>
                  <span className="font-semibold text-emerald-600">{formatPreciseCurrency(divNet, asset.currency)}</span>
                </div>
                {divYieldOnCost !== undefined && (
                  <p className="text-xs text-muted pt-0.5">
                    Adds {hideNumber(`${divYieldOnCost.toFixed(2)}%`)} yield on your invested cost.
                  </p>
                )}
              </div>
            )}
          </>
        )}

        {(mode === 'sell' || mode === 'dividend') && (
          <div>
            <label className="text-xs font-medium text-muted">
              {mode === 'dividend' ? 'Credit net amount to (optional)' : 'Credit net proceeds to (optional)'}
            </label>
            {newAccountOpen ? (
              <div className="mt-1 border border-line rounded-lg p-3 space-y-2.5 bg-slate-50 dark:bg-slate-800/40">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">New account</p>
                  <button
                    type="button"
                    onClick={() => setNewAccountOpen(false)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                  >
                    <X size={14} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newAccountName}
                    onChange={(e) => setNewAccountName(e.target.value)}
                    placeholder="e.g. HDFC Savings"
                    className="border border-line bg-surface rounded-lg px-2.5 py-2 text-sm"
                    autoFocus
                  />
                  <CustomSelect
                    value={newAccountType}
                    onChange={(v) => setNewAccountType(v as Exclude<AccountType, 'credit_card'>)}
                    className="border border-line bg-surface rounded-lg px-2.5 py-2 text-sm"
                    options={ACCOUNT_TYPES.filter((t) => t.key !== 'credit_card').map((t) => ({ value: t.key, label: t.label }))}
                  />
                </div>
                <input
                  type="number"
                  inputMode="decimal"
                  value={newAccountBalance}
                  onChange={(e) => setNewAccountBalance(e.target.value)}
                  placeholder="Opening balance (optional)"
                  className="w-full border border-line bg-surface rounded-lg px-2.5 py-2 text-sm"
                />
                {newAccountError && <p className="text-xs text-red-600">{newAccountError}</p>}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setNewAccountOpen(false)}
                    className="flex-1 border border-line text-slate-600 dark:text-slate-300 py-2 rounded-lg text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={creatingAccount}
                    onClick={handleCreateAccount}
                    className="flex-1 bg-brand-600 text-white py-2 rounded-lg text-xs font-medium hover:bg-brand-700 disabled:opacity-60"
                  >
                    {creatingAccount ? 'Adding…' : 'Add account'}
                  </button>
                </div>
              </div>
            ) : (
              <CustomSelect
                value={accountId}
                onChange={(v) => (v === '__new__' ? setNewAccountOpen(true) : setAccountId(v))}
                className={inputClass}
                options={[
                  { value: '', label: 'No cash account (position only)' },
                  ...accounts.map((a) => {
                    const type = (a.accountType ?? 'cash') as AccountType;
                    const Icon = resolveAccountIcon(a.icon, type);
                    const colour = a.colour || '#334155';
                    const groupLabel = ACCOUNT_TYPES.find((t) => t.key === type)?.label ?? 'Account';
                    return {
                      value: a.id,
                      group: groupLabel.toUpperCase(),
                      label: (
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-5 w-5 rounded-md flex items-center justify-center shrink-0"
                            style={{ backgroundColor: `${colour}1a`, color: colour }}
                          >
                            <Icon size={12} />
                          </span>
                          <span className="truncate">
                            {a.name}
                            {a.institution && <span className="text-slate-400"> · {a.institution}</span>}
                          </span>
                        </span>
                      ),
                    };
                  }),
                  {
                    value: '__new__',
                    label: (
                      <span className="flex items-center gap-2 text-brand-600 dark:text-brand-400 font-medium">
                        <Plus size={14} />
                        New account
                      </span>
                    ),
                  },
                ]}
              />
            )}
          </div>
        )}

        {mode === 'dividend' ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted">Ex-date (optional)</label>
              <DateInput value={exDate} onChange={(v) => setExDate(v)} className={inputClass} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted">Payment date<RequiredMark /></label>
              <DateInput value={date} onChange={(v) => setDate(v)} className={inputClass} />
            </div>
          </div>
        ) : (
          <div>
            <label className="text-xs font-medium text-muted">Date<RequiredMark /></label>
            <DateInput value={date} onChange={(v) => setDate(v)} className={inputClass} />
          </div>
        )}

        {mode === 'sell' && (
          <div>
            <label className="text-xs font-medium text-muted">Note (optional)</label>
            <input type="text" value={sellNote} onChange={(e) => setSellNote(e.target.value)} placeholder={`Sold ${asset.name}`} className={inputClass} />
          </div>
        )}

        {mode === 'dividend' && (
          <div>
            <label className="text-xs font-medium text-muted">Note (optional)</label>
            <input type="text" value={divNote} onChange={(e) => setDivNote(e.target.value)} placeholder={`Dividend from ${asset.name}`} className={inputClass} />
          </div>
        )}

        {error && <p className="text-xs text-red-600">{error}</p>}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={close}
            className="flex-1 border border-line text-slate-600 dark:text-slate-300 py-2.5 rounded-lg text-sm font-medium hover:bg-surface-hover"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={mode === 'buy' ? submitBuy : mode === 'sell' ? submitSell : submitDividend}
            className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors flex-1 bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-50"
          >
            {saving ? 'Saving…' : title}
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}

function AssetDetailPage({
  asset,
  onBack,
  onEdit,
  onDelete,
  onQuickUpdate,
}: {
  asset: Asset;
  onBack: () => void;
  onEdit: (a: Asset) => void;
  onDelete: (id: string) => void;
  onQuickUpdate: (a: Asset) => void | Promise<void>;
}) {
  const livePrices = useLivePricesStore((s) => s.prices);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const pricesAttempted = useLivePricesStore((s) => s.pricesAttempted);
  const sipValuesAttempted = useLivePricesStore((s) => s.sipValuesAttempted);
  const liveGoldPricePerGram = useLivePricesStore((s) => s.goldPricePerGram);
  const goldPriceError = useLivePricesStore((s) => s.goldPriceError);
  const privacyMode = useUiStore((s) => s.privacyMode);
  const trackedLoans = useLiabilitiesStore((s) => s.liabilities);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const extra = asset as unknown as {
    isin?: string;
    sector?: string;
    geography?: string;
    notes?: string;
  };

  const { invested, value, pnl } = resolveAssetValues(asset, livePrices, sipValues, liveGoldPricePerGram);
  // Same reasoning as the list view: Current Value/P&L for a live-priced
  // asset (market symbol, or linked SIP) shouldn't show a stale cached
  // number while this session's price fetch is still in flight — Invested
  // is pure cost-basis and is never gated by this.
  const isGoldAsset = asset.assetClass === 'gold' && !!asset.quantity && asset.quantity > 0;
  const isLivePricedAsset =
    (!!asset.symbol && !!asset.quantity && asset.quantity > 0) ||
    (asset.assetClass === 'sip' && !!asset.symbol && /^\d+$/.test(asset.symbol)) ||
    isGoldAsset;
  const isSipLinked = asset.assetClass === 'sip' && !!asset.symbol && /^\d+$/.test(asset.symbol);
  const goldAttemptedDetail = useLivePricesStore((s) => s.goldAttempted);
  const priceReady = isSipLinked ? sipValuesAttempted : isGoldAsset ? goldAttemptedDetail || goldPriceError : pricesAttempted;
  const valuePending = isLivePricedAsset && !priceReady;
  const category = ASSET_CLASS_TO_CATEGORY[asset.assetClass];
  const positive = (pnl ?? 0) >= 0;
  const recurringSip = asset.recurringInvestment ? computeSipProgress(asset) : undefined;
  const mfSipProgress = asset.assetClass === 'sip' ? computeSipProgress(asset) : undefined;

  const notesLine = [
    extra.isin ? `ISIN: ${extra.isin}` : null,
    extra.sector ? `Sector: ${extra.sector.toUpperCase()}` : null,
    pnl !== undefined
      ? `P&L: ${privacyMode ? PRIVACY_DOTS : `${pnl >= 0 ? '+' : ''}${formatPreciseCurrency(pnl, asset.currency)}`}`
      : null,
    extra.notes ?? null,
  ]
    .filter(Boolean)
    .join(' | ');

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-500 shrink-0">
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1 min-w-0">
          <h2 className="text-2xl sm:text-3xl font-bold text-ink truncate">{asset.name}</h2>
          <p className="text-slate-600 text-sm">{category?.label ?? ASSET_CLASS_LABELS[asset.assetClass]}</p>
        </div>
        <button
          onClick={() => onEdit(asset)}
          title="Edit"
          className="h-9 w-9 flex items-center justify-center rounded-lg border border-line hover:bg-slate-50 text-slate-600 shrink-0"
        >
          <Pencil size={16} />
        </button>
        <button
          onClick={() => setConfirmDeleteOpen(true)}
          title="Delete"
          className="h-9 w-9 flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50 shrink-0"
        >
          <Trash2 size={16} />
        </button>
      </div>

      <Modal open={confirmDeleteOpen} onClose={() => setConfirmDeleteOpen(false)} title="Delete this asset?">
        <p className="text-sm text-slate-500 mb-6">
          This will permanently delete <strong>{asset.name}</strong>. This can't be undone.
        </p>
        <div className="flex gap-3">
          <button
            onClick={() => setConfirmDeleteOpen(false)}
            className="flex-1 border border-line text-slate-600 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              setConfirmDeleteOpen(false);
              onDelete(asset.id);
            }}
            className="flex-1 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-lg text-sm font-medium"
          >
            Delete
          </button>
        </div>
      </Modal>

      <div className="bg-surface rounded-2xl border border-line p-5">
        <div className="flex items-start justify-between gap-3">
          <span className="inline-block bg-blue-50 text-blue-600 text-xs font-medium px-2.5 py-1 rounded-full">
            {category?.label ?? ASSET_CLASS_LABELS[asset.assetClass]}
          </span>
          <div className="text-right">
            <p className="text-xs text-slate-600 font-medium">INVESTED</p>
            <p className="text-base font-semibold text-ink">
              {maskPreciseAmount(invested ?? value, asset.currency, privacyMode)}
            </p>
          </div>
        </div>
        <p className="text-4xl sm:text-5xl font-bold text-ink mt-3">
          {valuePending ? (
            <span className="inline-block h-8 w-32 rounded-lg bg-slate-100 animate-pulse align-middle" />
          ) : (
            maskPreciseAmount(value, asset.currency, privacyMode)
          )}
        </p>
        {valuePending ? (
          <span className="inline-block h-4 w-20 mt-1 rounded bg-slate-100 animate-pulse" />
        ) : (
          pnl !== undefined && (
            <p className={`flex items-center gap-1 text-sm font-medium mt-1 ${positive ? 'text-brand-600 dark:text-brand-300' : 'text-red-500 dark:text-red-400'}`}>
              {positive ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
              {privacyMode ? PRIVACY_DOTS : `${positive ? '+' : ''}${formatPreciseCurrency(pnl, asset.currency)}`}
            </p>
          )
        )}
      </div>

      <div className="bg-surface rounded-2xl border border-line p-5">
        <p className="text-xs font-semibold tracking-wide text-slate-600 mb-4">DETAILS</p>
        <div className="grid grid-cols-2 gap-y-4 gap-x-4">
          <DetailField label="PRODUCT TYPE" value={ASSET_CLASS_LABELS[asset.assetClass]} />
          <DetailField label="CURRENCY" value={asset.currency} />
          {asset.market && (
            <DetailField label="MARKET" value={asset.market === 'US' ? 'United States' : 'India'} />
          )}
          {asset.quantity !== undefined && (
            <DetailField
              label="QUANTITY"
              value={
                WEIGHT_TRACKED_CLASSES.has(asset.assetClass)
                  ? `${formatGrams(asset.quantity)} g`
                  : `${asset.quantity}`
              }
            />
          )}
          {asset.avgCost !== undefined && (
            <DetailField label="PURCHASE PRICE" value={maskPreciseAmount(asset.avgCost, asset.currency, privacyMode)} />
          )}
          {extra.geography && <DetailField label="GEOGRAPHY" value={extra.geography} />}
          {asset.institution && <DetailField label="INSTITUTION" value={asset.institution} />}
          {asset.interestRate !== undefined && (
            <DetailField label="INTEREST RATE" value={`${asset.interestRate}% p.a.`} />
          )}
          {asset.maturityDate && <DetailField label="MATURITY DATE" value={formatDate(asset.maturityDate)} />}
        </div>
      </div>

      {asset.assetClass === 'ppf' && <PpfDetailCard asset={asset} privacyMode={privacyMode} />}
      {asset.assetClass === 'residential_property' && (
        <PropertyDetailCard asset={asset} value={value} loans={trackedLoans} privacyMode={privacyMode} />
      )}

      {asset.assetClass === 'sip' && mfSipProgress && (
        <div className="bg-surface rounded-2xl border border-line p-5">
          <p className="text-xs font-semibold tracking-wide text-slate-600 mb-4">SIP DETAILS</p>
          <div className="grid grid-cols-2 gap-y-4 gap-x-4">
            {asset.sipAmount !== undefined && (
              <DetailField
                label="INSTALLMENT"
                value={`${maskPreciseAmount(asset.sipAmount, asset.currency, privacyMode)} / ${asset.sipFrequency === 'quarterly' ? 'quarter' : 'month'}`}
              />
            )}
            {asset.startDate && <DetailField label="STARTED" value={formatDate(asset.startDate)} />}
            <DetailField label="INSTALLMENTS SO FAR" value={`${mfSipProgress.installmentsElapsed}`} />
            <DetailField label="STATUS" value={mfSipProgress.isPaused ? 'Paused' : 'Active'} />
            {mfSipProgress.nextInstallmentDate && (
              <DetailField label="NEXT DUE" value={formatDate(mfSipProgress.nextInstallmentDate)} />
            )}
            {(asset.sipTopUps?.length ?? 0) > 0 && (
              <DetailField
                label="TOP-UPS SO FAR"
                value={maskPreciseAmount(
                  asset.sipTopUps!.reduce((s, t) => s + t.amount, 0),
                  asset.currency,
                  privacyMode
                )}
              />
            )}
          </div>
        </div>
      )}

      {asset.assetClass === 'sip' && <SipQuickActions asset={asset} onUpdate={onQuickUpdate} />}
      {asset.assetClass === 'sip' && <SipTopUpsCard asset={asset} onUpdate={onQuickUpdate} />}

      {asset.recurringInvestment && recurringSip && (
        <div className="bg-surface rounded-2xl border border-line p-5">
          <p className="text-xs font-semibold tracking-wide text-slate-600 mb-4">RECURRING INVESTMENT (SIP)</p>
          <div className="grid grid-cols-2 gap-y-4 gap-x-4">
            {asset.sipAmount !== undefined && (
              <DetailField
                label="INSTALLMENT"
                value={`${maskPreciseAmount(asset.sipAmount, asset.currency, privacyMode)} / ${asset.sipFrequency === 'quarterly' ? 'quarter' : 'month'}`}
              />
            )}
            {asset.startDate && <DetailField label="STARTED" value={formatDate(asset.startDate)} />}
            <DetailField label="INSTALLMENTS SO FAR" value={`${recurringSip.installmentsElapsed}`} />
            {recurringSip.nextInstallmentDate && (
              <DetailField label="NEXT DUE" value={formatDate(recurringSip.nextInstallmentDate)} />
            )}
          </div>
          <p className="text-xs text-slate-600 mt-4">
            This is a reminder only — log each purchase as a new lot when editing this asset so
            quantity and average cost stay accurate.
          </p>
        </div>
      )}

      {notesLine && (
        <div className="bg-surface rounded-2xl border border-line p-5">
          <p className="text-xs font-semibold tracking-wide text-slate-600 mb-3">NOTES</p>
          <p className="text-sm text-slate-600 leading-relaxed">{notesLine}</p>
        </div>
      )}
    </div>
  );
}

/** PPF summary for the asset page: term, passbook figures, this year's deposit room, loan and withdrawal windows. */
function PpfDetailCard({ asset, privacyMode }: { asset: Asset; privacyMode: boolean }) {
  const d = asset.ppf;
  if (!d) return null;
  const now = computePpfNow(d, ppfRate(asset.interestRate));
  const status = ppfStatus(d.openingDate ?? asset.startDate, now);
  if (!status && !now) return null;
  const adv = now && status && !status.isMatured ? yearAdvice(now.fyDeposited) : null;
  const money = (n: number) => maskPreciseAmount(n, asset.currency, privacyMode);
  const windowText = (w: { state: 'before' | 'open' | 'closed'; from: string; max?: number }) =>
    w.state === 'open'
      ? `Available${w.max !== undefined ? ` · up to ${money(w.max)}` : ''}`
      : w.state === 'before'
        ? `From ${formatDate(w.from)}`
        : 'Window closed';
  return (
    <div className="bg-surface rounded-2xl border border-line p-5">
      <p className="text-xs font-semibold tracking-wide text-slate-600 mb-4">PPF DETAILS</p>
      <div className="grid grid-cols-2 gap-y-4 gap-x-4">
        {d.accountNumber && <DetailField label="ACCOUNT NO." value={privacyMode ? PRIVACY_DOTS : d.accountNumber} />}
        {d.nominee && <DetailField label="NOMINEE" value={d.nominee} />}
        {status && <DetailField label="OPENED" value={formatDate(d.openingDate ?? asset.startDate ?? '')} />}
        {status && <DetailField label="MATURES ON" value={formatDate(status.maturityDate)} />}
        {status && (
          <DetailField
            label="TIME LEFT"
            value={status.isMatured ? 'Matured' : `${Math.floor(status.monthsLeft / 12)} yr ${status.monthsLeft % 12} mo`}
          />
        )}
        {now && <DetailField label="PASSBOOK BALANCE" value={money(now.creditedBalance)} />}
        {now && <DetailField label="INTEREST THIS YEAR" value={money(now.accruedInterest)} />}
        {adv && <DetailField label={`DEPOSITED IN FY ${adv.fyLabel}`} value={money(adv.deposited)} />}
        {adv && <DetailField label="ROOM LEFT THIS YEAR" value={money(adv.headroom)} />}
        {status && !status.isMatured && <DetailField label="LOAN AGAINST PPF" value={windowText(status.loan)} />}
        {status && !status.isMatured && <DetailField label="PARTIAL WITHDRAWAL" value={windowText(status.withdrawal)} />}
      </div>
      {adv?.belowMinimum && (
        <p className="text-xs text-amber-600 mt-4">
          No minimum deposit made yet this financial year — {adv.daysLeftInFy} days left to keep the account active.
        </p>
      )}
      <p className="text-xs text-slate-600 mt-4">Estimated from your deposits and the rate saved on this asset — your passbook is the final word.</p>
    </div>
  );
}

/** Residential-property summary for the asset page: use, size, growth, rent yield, loan equity and lease. */
function PropertyDetailCard({
  asset,
  value,
  loans,
  privacyMode,
}: {
  asset: Asset;
  value: number;
  loans: Liability[];
  privacyMode: boolean;
}) {
  const pd = asset.property;
  if (!pd) return null;
  const sum = summarizeProperty(asset, loans, value);
  if (!sum) return null;
  const { appreciation: ap, rental: rt, loan: ln } = sum;
  const money = (n: number) => maskPreciseAmount(n, asset.currency, privacyMode);
  const signed = (n: number) => (privacyMode ? PRIVACY_DOTS : formatSignedCurrency(n, asset.currency));
  const pct = (n: number) => (privacyMode ? PRIVACY_DOTS : formatPercentMagnitude(n));
  const usageLabel = { self_occupied: 'Self-occupied', rented: 'Rented out', vacant: 'Vacant', under_construction: 'Under construction' }[
    pd.usage ?? 'self_occupied'
  ];
  const fields: { label: string; value: string }[] = [{ label: 'USE', value: usageLabel }];
  const where = [pd.projectName, pd.city].filter(Boolean).join(', ');
  if (where) fields.push({ label: 'LOCATION', value: where });
  if (pd.areaSqft) fields.push({ label: 'AREA', value: `${pd.areaSqft.toLocaleString('en-IN')} sq ft` });
  if (pd.ownershipPct !== undefined && pd.ownershipPct > 0 && pd.ownershipPct < 100) fields.push({ label: 'YOUR SHARE', value: `${pd.ownershipPct}%` });
  if (ap?.nowPerSqft !== undefined) fields.push({ label: 'VALUE PER SQ FT', value: money(ap.nowPerSqft) });
  if (ap) fields.push({ label: 'GAIN OVER COST', value: `${signed(ap.gain)}${privacyMode ? PRIVACY_DOTS : ` (${pct(ap.gainPct)})`}` });
  if (ap?.cagr !== undefined) fields.push({ label: 'GROWTH PER YEAR', value: `${ap.cagr < 0 && !privacyMode ? '−' : ''}${pct(Math.abs(ap.cagr))}` });
  if (rt.earnsRent && pd.monthlyRent) fields.push({ label: 'MONTHLY RENT', value: money(pd.monthlyRent) });
  if (rt.grossYieldPct !== undefined) fields.push({ label: 'GROSS RENTAL YIELD', value: pct(rt.grossYieldPct) });
  if (rt.netYieldPct !== undefined) fields.push({ label: 'NET YIELD', value: pct(rt.netYieldPct) });
  if (rt.hasAnyFigures) fields.push({ label: 'NET INCOME / MONTH', value: signed(rt.yourNetMonthly) });
  if (ln) fields.push({ label: 'LOAN OUTSTANDING', value: money(ln.outstanding) });
  if (ln) fields.push({ label: 'YOUR EQUITY', value: money(ln.equity) });
  if (sum.monthlyAfterEmi !== undefined) fields.push({ label: 'NET RENT AFTER EMI', value: signed(sum.monthlyAfterEmi) });
  if (rt.earnsRent && pd.tenantName) fields.push({ label: 'TENANT', value: pd.tenantName });
  if (rt.earnsRent && pd.leaseEnd) {
    const left = rt.leaseDaysLeft;
    fields.push({
      label: 'LEASE ENDS',
      value: `${formatDate(pd.leaseEnd)}${left !== undefined ? (left < 0 ? ' (ended)' : left <= 60 ? ` (${left} d left)` : '') : ''}`,
    });
  }
  return (
    <div className="bg-surface rounded-2xl border border-line p-5">
      <p className="text-xs font-semibold tracking-wide text-slate-600 mb-4">PROPERTY DETAILS</p>
      <div className="grid grid-cols-2 gap-y-4 gap-x-4">
        {fields.map((f) => (
          <DetailField key={f.label} label={f.label} value={f.value} />
        ))}
      </div>
    </div>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-600 mb-1">{label}</p>
      <p className="text-sm font-medium text-ink">{value}</p>
    </div>
  );
}

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

function readDraft(key: string): Record<string, unknown> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || typeof d.t !== 'number' || Date.now() - d.t > DRAFT_TTL_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return d.v ?? null;
  } catch {
    return null;
  }
}

function clearDraft(key: string | null) {
  if (!key) return;
  try { localStorage.removeItem(key); } catch { /* best-effort */ }
}

/** useState that also saves the value as a draft (only while it differs from
 *  the starting value) so an unsaved edit survives a page refresh. */
function useDraftState<T>(key: string | null, field: string, init: T | (() => T)) {
  const initRef = useRef<string>('');
  const [val, setVal] = useState<T>(() => {
    const base = typeof init === 'function' ? (init as () => T)() : init;
    try { initRef.current = JSON.stringify(base) ?? ''; } catch { initRef.current = ''; }
    if (key) {
      const d = readDraft(key);
      if (d && field in d) return d[field] as T;
    }
    return base;
  });
  useEffect(() => {
    if (!key) return;
    try {
      const d = readDraft(key) ?? {};
      if ((JSON.stringify(val) ?? '') === initRef.current) delete d[field];
      else d[field] = val;
      if (Object.keys(d).length) localStorage.setItem(key, JSON.stringify({ t: Date.now(), v: d }));
      else localStorage.removeItem(key);
    } catch { /* best-effort */ }
  }, [key, field, val]);
  return [val, setVal] as const;
}

/**
 * Shared asset details form. Used two ways:
 *  - Step 2 of the Add Asset flow: `category`/`initialType` are supplied, `onBack` returns to Step 1.
 *  - The Edit Asset modal: `initial` is supplied, category/type are derived from it, no `onBack`.
 */
function AssetDetailsForm({
  category,
  initial,
  initialType,
  presetIpo,
  presetInvestor,
  presetBid,
  onBack,
  onClose,
  onSave,
  addPurchaseOnOpen = false,
  profileSwitcher,
}: {
  category?: CategoryDef<AssetClass>;
  initial: Asset | null;
  initialType?: AssetClass;
  /** Add flow, IPO type: the IPO picked from the IPO list (pre-fills the form), or 'manual' for one not in the list. */
  presetIpo?: IpoCatalogEntry | 'manual';
  /** With `presetIpo`: the investor type chosen on the IPO details screen. */
  presetInvestor?: IpoCategory;
  /** With `presetIpo`: the largest bid entered on the bid screen (lots + price). */
  presetBid?: { lots?: number; price?: number };
  /** Opened from a holding's "Buy" action: append one blank, dated-today
   *  purchase row and scroll to it so the person can just type qty + price. */
  addPurchaseOnOpen?: boolean;
  /** Replaces the form's own profile circles (used by the profile-scoped Edit Asset page). */
  profileSwitcher?: ReactNode;
  onBack?: () => void;
  /** Present only when this form is rendered inside the Edit Asset panel
   *  (see Wealth.tsx) — renders a page-style header ("Edit Asset" + type
   *  subtitle + "Back to Assets" link, matching the Add Asset flow's own
   *  header) and a Cancel button next to Save, instead of the wizard's
   *  "Back to asset type" link. */
  onClose?: () => void;
  onSave: (a: Asset) => void | Promise<void>;
}) {
  // Some older saved assets carry an assetClass value from before the
  // taxonomy was reorganized, which no longer matches any known type. Left
  // as-is, the Asset Type <select> falls back to showing its first option
  // ("Direct Stock") purely as a browser display quirk, while the actual
  // state still holds the stale value — silently breaking checks like
  // SYMBOL_ENABLED_CLASSES.has(assetClass) and hiding the Symbol/Quantity/
  // Avg. Cost fields even though the dropdown looks like it says "Direct
  // Stock". Normalize here so state always matches what's shown.
  const isValidAssetClass = (v?: string | null): v is AssetClass => !!v && v in ASSET_CLASS_LABELS;
  const startClass: AssetClass = isValidAssetClass(initial?.assetClass)
    ? initial!.assetClass
    : initialType ?? 'stock';
  const effectiveCategory = category ?? ASSET_CLASS_TO_CATEGORY[startClass];

  // Keep what's typed while editing an existing asset across a refresh.
  const draftKey = initial ? `aurafin-asset-draft:${initial.id}:${initial.updatedAt ?? 0}` : null;
  const closeForm = onClose ? () => { clearDraft(draftKey); onClose(); } : undefined;
  const presetEntry = !initial && presetIpo && presetIpo !== 'manual' ? presetIpo : undefined;
  const [name, setName] = useDraftState(draftKey, 'name', initial?.name ?? presetEntry?.name ?? '');
  const [assetClass, setAssetClass] = useDraftState<AssetClass>(draftKey, 'assetClass', startClass);
  // EPF has its own section (passbook balance, contributions, projection) instead of the
  // generic fixed-deposit fields, and its Current Value is the passbook balance.
  const isEpf = assetClass === 'epf';
  // PPF likewise has its own section (deposit ledger, term rules, projection) instead of the
  // generic fixed-deposit fields — PPF interest isn't quarterly-compounded like an FD's.
  const isPpf = assetClass === 'ppf';
  const isDepositLike = DEPOSIT_LIKE_CLASSES.has(assetClass) && !isEpf && !isPpf;
  // Residential property has its own section (purchase cost, valuation, rent, loan, sale tax).
  const isProperty = assetClass === 'residential_property';
  const allLiabilities = useLiabilitiesStore((s) => s.liabilities);
  // Collapsed by default when editing an existing asset — shows a
  // colored preview chip with a "Change" link instead of a raw <select>;
  // clicking Change (or, for a new asset, always) reveals the real select.
  const [assetTypeEditing, setAssetTypeEditing] = useState(!initial);
  const [value, setValue] = useDraftState(draftKey, 'value', initial?.value?.toString() ?? '');
  const [currency, setCurrency] = useDraftState(draftKey, 'currency', initial?.currency ?? 'INR');
  const [symbol, setSymbol] = useDraftState(draftKey, 'symbol', initial?.symbol ?? presetEntry?.symbol ?? '');
  // IPO tracker (stage, price band, lots, GMP, dates) - optional, IPO asset type only.
  const [ipoOn, setIpoOn] = useDraftState<boolean>(draftKey, 'ipoOn', !!initial?.ipo || !!presetIpo);
  const [ipoGmpNote, setIpoGmpNote] = useState<string | undefined>(presetEntry ? gmpHint(presetEntry) : undefined);
  const [ipoForm, setIpoForm] = useDraftState<IpoForm>(draftKey, 'ipoForm', () =>
    initial?.ipo ? ipoToForm(initial.ipo) : presetEntry ? catalogToIpoForm(presetEntry, presetInvestor, presetBid) : { ...emptyIpoForm, stage: 'applied' },
  );
  const [quantity, setQuantity] = useDraftState(draftKey, 'quantity', initial?.quantity?.toString() ?? '');
  const [avgCost, setAvgCost] = useDraftState(draftKey, 'avgCost', initial?.avgCost?.toString() ?? '');
  const [investedValue, setInvestedValue] = useDraftState(draftKey, 'investedValue', initial?.investedValue?.toString() ?? '');
  const [institution, setInstitution] = useDraftState(draftKey, 'institution', initial?.institution ?? '');
  // Which household profile (me / amma / …) this holding belongs to. Untouched
  // = the asset's current profile, else the profile being viewed, else the
  // account's default profile (so "All profiles" view never saves it ownerless).
  const navigate = useNavigate();
  const householdProfiles = useHouseholdProfilesStore((s) => s.profiles);
  const viewingProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  // "common" = the combined "All profiles" circle: the holding belongs to no single person and
  // shows only in the All profiles view. Chosen explicitly, or kept as-is when editing such a holding.
  const COMMON_PROFILE = '__common__';
  const accountPhoto = useAvatarUrl();
  const [profileChoice, setProfileChoice] = useState<string | null>(null);
  const formIsCommon =
    profileChoice === COMMON_PROFILE ||
    (profileChoice === null && !!initial && !initial.profileId && householdProfiles.length > 0);
  const formProfileId = formIsCommon
    ? ''
    : (profileChoice ??
      initial?.profileId ??
      viewingProfileId ??
      (householdProfiles.find((p) => p.isDefault) ?? householdProfiles[0])?.id ??
      '');
  // "Hide details" / "Show details" — collapses the less-common fields
  // below (Geography, Sub-class, Tags, Notes, and the two flags) out of
  // the way by default. Always starts collapsed on a fresh mount (a new
  // page load / refresh), even for an asset that already has some of
  // these filled in — expanding it is a per-visit action, not a
  // remembered preference.
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [geography, setGeography] = useDraftState(draftKey, 'geography', initial?.geography ?? '');
  const [subClass, setSubClass] = useDraftState(draftKey, 'subClass', initial?.subClass ?? '');
  const [tags, setTags] = useDraftState<string[]>(draftKey, 'tags', initial?.tags ?? []);
  const [tagDraft, setTagDraft] = useState('');
  const [notes, setNotes] = useDraftState(draftKey, 'notes', initial?.notes ?? '');
  const [excludeFromAllocation, setExcludeFromAllocation] = useDraftState(draftKey, 'excludeFromAllocation', initial?.excludeFromAllocation ?? false);
  const [emergencyFund, setEmergencyFund] = useDraftState(draftKey, 'emergencyFund', initial?.emergencyFund ?? false);
  const [fundDetails, setFundDetails] = useDraftState<FundDetails>(draftKey, 'fundDetails', initial?.fundDetails ?? {});
  const [epf, setEpf] = useDraftState<EpfDetails>(draftKey, 'epf', initial?.epf ?? {});
  const [ppf, setPpf] = useDraftState<PpfDetails>(draftKey, 'ppf', initial?.ppf ?? migrateLegacyPpf(initial));
  const [property, setProperty] = useDraftState<PropertyDetails>(draftKey, 'property', initial?.property ?? {});
  const [esop, setEsop] = useDraftState<EsopDetails>(draftKey, 'esop', initial?.esop ?? {});
  const [targetPrice, setTargetPrice] = useDraftState(draftKey, 'targetPrice', initial?.targetPrice?.toString() ?? '');
  const [stopLossPrice, setStopLossPrice] = useDraftState(draftKey, 'stopLossPrice', initial?.stopLossPrice?.toString() ?? '');
  const addTag = (raw: string) => {
    const t = raw.trim().replace(/\s+/g, '-').toLowerCase();
    if (t && !tags.includes(t)) setTags((prev) => [...prev, t]);
    setTagDraft('');
  };
  const [interestRate, setInterestRate] = useDraftState(draftKey, 'interestRate', initial?.interestRate?.toString() ?? '');
  const [startDate, setStartDate] = useDraftState(draftKey, 'startDate', initial?.startDate ?? '');
  const [maturityDate, setMaturityDate] = useDraftState(draftKey, 'maturityDate', initial?.maturityDate ?? '');
  const [monthlyInstallment, setMonthlyInstallment] = useDraftState(draftKey, 'monthlyInstallment', 
    initial?.monthlyInstallment?.toString() ?? ''
  );
  const [sipAmount, setSipAmount] = useDraftState(draftKey, 'sipAmount', initial?.sipAmount?.toString() ?? '');
  const [sipFrequency, setSipFrequency] = useDraftState<'monthly' | 'quarterly'>(draftKey, 'sipFrequency', 
    initial?.sipFrequency ?? 'monthly'
  );
  const [sipDay, setSipDay] = useDraftState(draftKey, 'sipDay', initial?.sipDay?.toString() ?? '');
  // --- Market (India / US) + recurring investment (SIP) for Stocks/ETFs/
  // International Equity ---------------------------------------------------
  const [market, setMarket] = useDraftState<'IN' | 'US'>(draftKey, 'market', initial?.market ?? 'IN');
  const isMarketSelectable = MARKET_SELECTABLE_CLASSES.has(assetClass);
  const isRecurringEligible = RECURRING_ELIGIBLE_CLASSES.has(assetClass);
  const [recurringInvestment, setRecurringInvestment] = useDraftState(draftKey, 'recurringInvestment', 
    initial?.recurringInvestment ?? false
  );
  // Only auto-flip Currency to match a newly picked Market on a *new* asset —
  // never clobber a currency the person already saved or hand-picked.
  const currencyTouchedRef = useRef(!!initial);
  useEffect(() => {
    if (!isMarketSelectable || currencyTouchedRef.current) return;
    setCurrency(market === 'US' ? 'USD' : 'INR');
  }, [market, isMarketSelectable, setCurrency]);

  // --- Weight-tracked purchases (Gold / Silver / Platinum) ---------------
  // Each buy is its own lot (grams + amount); totals are summed below.
  // An older gold entry with no lots yet but existing quantity/investedValue
  // is backfilled as a single lot so no data is lost.
  const [purchaseLots, setPurchaseLots] = useDraftState<
    { id: string; date?: string; grams: string; amount: string }[]
  >(draftKey, 'purchaseLots', () => {
    if (initial?.purchaseLots?.length) {
      return initial.purchaseLots.map((l) => ({
        id: l.id,
        date: l.date,
        grams: l.grams?.toString() ?? '',
        amount: l.amount?.toString() ?? '',
      }));
    }
    if (WEIGHT_TRACKED_CLASSES.has(startClass) && (initial?.quantity || initial?.investedValue)) {
      return [
        {
          id: newId(),
          date: initial?.startDate,
          grams: initial?.quantity?.toString() ?? '',
          amount: initial?.investedValue?.toString() ?? '',
        },
      ];
    }
    return WEIGHT_TRACKED_CLASSES.has(startClass) ? [{ id: newId(), date: toIsoDate(), grams: '', amount: '' }] : [];
  });
  const isWeightTracked = WEIGHT_TRACKED_CLASSES.has(assetClass);

  // --- Unit-tracked purchases (Stocks / ETFs / Mutual Funds / Crypto, etc.) -
  // Same idea as the weight-tracked lots above, but for share/unit-based
  // holdings: each buy is its own lot (quantity + price paid per unit).
  // Bought more later at a different price? Add another row — total
  // quantity and the weighted-average cost are computed automatically.
  const isUnitTrackedClass = (c: AssetClass) => SYMBOL_ENABLED_CLASSES.has(c) && !SIP_CLASSES.has(c);
  const [shareLots, setShareLots] = useDraftState<
    { id: string; date?: string; quantity: string; price: string; heldIn?: string }[]
  >(draftKey, 'shareLots', () => {
    if (initial?.shareLots?.length) {
      // Oldest purchase first, so "Purchase 1" is always the earliest buy
      // (stable sort keeps undated rows in their saved order).
      return [...initial.shareLots]
        .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
        .map((l) => ({
        id: l.id,
        date: l.date,
        quantity: l.quantity?.toString() ?? '',
        price: l.price?.toString() ?? '',
        heldIn: l.heldIn,
      }));
    }
    if (isUnitTrackedClass(startClass) && (initial?.quantity || initial?.avgCost)) {
      return [
        {
          id: newId(),
          date: initial?.startDate,
          quantity: initial?.quantity?.toString() ?? '',
          price: initial?.avgCost?.toString() ?? '',
        },
      ];
    }
    return isUnitTrackedClass(startClass) ? [{ id: newId(), date: toIsoDate(), quantity: '', price: '' }] : [];
  });
  const isUnitTracked = isUnitTrackedClass(assetClass);
  const totalShareQty = Math.round(
    shareLots.reduce((sum, l) => sum + (Number(l.quantity) || 0), 0) * 10000
  ) / 10000;
  const totalShareInvested = shareLots.reduce(
    (sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.price) || 0),
    0
  );
  // Weighted-average cost = total paid ÷ total units — this is the "average"
  // the person ends up holding at once they've bought at more than one price.
  const weightedAvgCost = totalShareQty > 0 ? totalShareInvested / totalShareQty : 0;

  // The rows above are always the FULL lifetime buy history (this form
  // edits shareLots directly and never sees/touches saleLots), so the
  // quantity/avg-cost/invested-value actually SAVED to the asset must
  // account for anything already sold via the Sell action — otherwise
  // just opening and saving this form after a sale would silently undo
  // it by resurrecting the sold quantity. See utils/investmentPnl.ts.
  const netHoldingFromForm = computeHoldingPnl(
    {
      ...(initial ?? ({} as Partial<Asset>)),
      id: initial?.id ?? 'draft',
      name: initial?.name ?? '',
      assetClass,
      currency: initial?.currency ?? 'INR',
      institution: institution.trim() || undefined,
      value: 0,
      updatedAt: Date.now(),
      shareLots: isUnitTracked
        ? shareLots
            .filter((l) => Number(l.quantity) > 0 && Number(l.price) > 0)
            .map((l) => ({ id: l.id, date: l.date, quantity: Number(l.quantity) || 0, price: Number(l.price) || 0, ...(l.heldIn?.trim() ? { heldIn: l.heldIn.trim() } : {}) }))
        : undefined,
      purchaseLots: isWeightTracked
        ? purchaseLots
            .filter((l) => Number(l.grams) > 0 && Number(l.amount) > 0)
            .map((l) => ({ id: l.id, date: l.date, grams: Number(l.grams) || 0, amount: Number(l.amount) || 0 }))
        : undefined,
      saleLots: initial?.saleLots,
    } as Asset,
    undefined,
    false
  );
  const netShareQty = isUnitTracked ? netHoldingFromForm.remainingQty : totalShareQty;
  const netShareAvgCost = isUnitTracked ? netHoldingFromForm.avgBuyCost : weightedAvgCost;
  const netShareInvested = isUnitTracked ? netHoldingFromForm.investedValue : totalShareInvested;
  // Which purchases have been (fully or partly) sold, oldest first — the same FIFO matching the
  // Tax report uses. The sale ledger is separate from the purchases, so they all stay listed.
  const soldByLotId: Map<string, number> =
    (isUnitTracked || isWeightTracked) && initial?.saleLots?.length
      ? fifoMatch(netHoldingFromForm).soldByLot
      : new Map<string, number>();
  const lotSoldInfo = (id: string, qty: string | number) => {
    const bought = Number(qty) || 0;
    const sold = Math.min(bought, Math.round((soldByLotId.get(id) ?? 0) * 10000) / 10000);
    return { sold, bought, fully: sold > 0 && sold >= bought - 0.0001, partly: sold > 0 && sold < bought - 0.0001 };
  };
  const soldBadge = (info: { sold: number; bought: number; fully: boolean; partly: boolean }, unit: string) =>
    info.fully ? (
      <span className="shrink-0 rounded-full bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">Sold</span>
    ) : info.partly ? (
      <span className="shrink-0 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 px-2 py-0.5 text-[10px] font-semibold tracking-wide">
        {info.sold} of {info.bought} {unit} sold
      </span>
    ) : null;

  // The same stock can sit in more than one demat account at different costs, so once a holding has
  // several purchases each one can say which account it is in (each account keeps its own average
  // cost — see utils/investmentPnl.ts).
  const showLotAccounts = isUnitTracked && (shareLots.length > 1 || shareLots.some((l) => !!l.heldIn?.trim()));
  const accountSuggestions = [
    ...new Set([
      ...COMMON_BROKERS,
      institution.trim(),
      ...shareLots.map((l) => (l.heldIn ?? '').trim()),
    ].filter(Boolean)),
  ];
  const addShareLot = () =>
    setShareLots((rows) => [...rows, { id: newId(), date: toIsoDate(), quantity: '', price: '' }]);
  // "Buy" from Holding details: add a fresh purchase row (or reuse a blank
  // one left over from an unsaved draft) and scroll it into view, once.
  const autoAddPurchaseRef = useRef(false);
  useEffect(() => {
    if (!addPurchaseOnOpen || autoAddPurchaseRef.current) return;
    autoAddPurchaseRef.current = true;
    const today = toIsoDate();
    let targetId: string | null = null;
    if (isUnitTracked) {
      const last = shareLots[shareLots.length - 1];
      if (last && !last.quantity && !last.price) {
        targetId = last.id;
      } else {
        targetId = newId();
        const id = targetId;
        setShareLots((rows) => [...rows, { id, date: today, quantity: '', price: '' }]);
      }
    } else if (isWeightTracked) {
      const last = purchaseLots[purchaseLots.length - 1];
      if (last && !last.grams && !last.amount) {
        targetId = last.id;
      } else {
        targetId = newId();
        const id = targetId;
        setPurchaseLots((rows) => [...rows, { id, date: today, grams: '', amount: '' }]);
      }
    }
    if (!targetId) return;
    const id = targetId;
    // Wait a couple of frames so the new row has been rendered.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        document
          .querySelector(`[data-lot-id="${id}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const removeShareLot = (id: string) => {
    const index = shareLots.findIndex((r) => r.id === id);
    const gone = shareLots[index];
    if (!gone || shareLots.length <= 1) return;
    setShareLots((rows) => rows.filter((r) => r.id !== id));
    toast.undo('Purchase entry removed', () => setShareLots((rows) => [...rows.slice(0, index), gone, ...rows.slice(index)]));
  };
  const updateShareLot = (id: string, patch: Partial<{ date: string; quantity: string; price: string; heldIn: string }>) =>
    setShareLots((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  // --- "Invest ₹100 in a $354 stock" — per-purchase amount-in-another-
  // currency entry ---------------------------------------------------------
  // Each lot can be filled in either by Quantity (the usual way) or by an
  // Amount typed in whichever currency the person actually paid in. When a
  // lot is in "amount" mode, its Quantity is derived — never hand-typed —
  // by converting that amount into the asset's own currency at the live FX
  // rate and dividing by Price/Unit, same idea as a real fractional-share
  // brokerage order. Only offered where the "other" currency is well-defined:
  // market-selectable classes (Stock/ETF/International Equity), where it's
  // always USD vs INR.
  const otherCurrency = currency === 'USD' ? 'INR' : 'USD';
  const [lotInputMode, setLotInputMode] = useDraftState<Record<string, 'qty' | 'amount'>>(draftKey, 'lotInputMode', {});
  const [lotAmount, setLotAmount] = useDraftState<Record<string, string>>(draftKey, 'lotAmount', {});
  const [lotAmountCurrency, setLotAmountCurrency] = useDraftState<Record<string, string>>(draftKey, 'lotAmountCurrency', {});
  // Price/Unit can likewise be typed in either currency — e.g. an Indian
  // investor who paid in ₹ for a US stock and only knows the INR price per
  // share. `lotPriceRaw` is what's actually typed (in `lotPriceCurrency`);
  // `lot.price` itself always stays in the asset's own currency (converted
  // at the live FX rate), since that's what every other calculation
  // (avg. cost, invested value, live-price comparisons) assumes it's in.
  const [lotPriceRaw, setLotPriceRaw] = useDraftState<Record<string, string>>(draftKey, 'lotPriceRaw', {});
  const [lotPriceCurrency, setLotPriceCurrency] = useDraftState<Record<string, string>>(draftKey, 'lotPriceCurrency', {});
  // Once there are 2+ purchase entries, each is collapsible to a single
  // summary line (see "Purchase N" row below) so a long purchase history
  // doesn't turn the form into an endless scroll. Every purchase that was
  // already saved starts collapsed each time the form opens; only a purchase
  // being added now (a new, unsaved row) starts open, since that's the one the
  // person is filling in. Tapping a row opens or closes it for this visit.
  const [collapsedLotIds, setCollapsedLotIds] = useState<Set<string>>(
    () =>
      new Set([
        ...(initial?.shareLots?.map((l) => l.id) ?? []),
        ...(initial?.purchaseLots?.map((l) => l.id) ?? []),
      ])
  );
  const toggleLotCollapsed = (id: string) => {
    setCollapsedLotIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const [fxRate, setFxRate] = useState<number | null>(null);
  const [fxLoading, setFxLoading] = useState(false);
  const [fxFailed, setFxFailed] = useState(false);

  const anyLotNeedsFx = shareLots.some(
    (lot) =>
      (lotInputMode[lot.id] === 'amount' && (lotAmountCurrency[lot.id] ?? otherCurrency) !== currency) ||
      (lotPriceCurrency[lot.id] ?? currency) !== currency
  );

  // Fetch (and refetch on currency flip) the rate to convert the "other"
  // currency into whatever currency the asset itself is tracked in.
  useEffect(() => {
    if (!isMarketSelectable || !anyLotNeedsFx) return;
    let cancelled = false;
    setFxLoading(true);
    setFxFailed(false);
    fetchFxRate(otherCurrency, currency).then((rate) => {
      if (cancelled) return;
      setFxLoading(false);
      if (rate === null) {
        setFxFailed(true);
      } else {
        setFxFailed(false);
        setFxRate(rate);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMarketSelectable, anyLotNeedsFx, otherCurrency, currency]);

  const setLotMode = (id: string, mode: 'qty' | 'amount') => {
    setLotInputMode((m) => ({ ...m, [id]: mode }));
    if (mode === 'amount' && !lotAmountCurrency[id]) {
      setLotAmountCurrency((m) => ({ ...m, [id]: otherCurrency }));
    }
  };

  // Shared by both the simple (single-purchase) and detailed (multi-lot)
  // Price/Unit currency selects — converts the currently displayed number
  // into the newly chosen currency rather than copying the digits over
  // unconverted, which would silently corrupt the saved cost basis (e.g. a
  // $1.05 price becoming "₹1.05"). Clears the box if we can't convert
  // safely yet, so a stale, wrong number is never trusted over a blank one.
  const handleLotPriceCurrencyChange = (lotId: string, nextCurrency: string, lotPrice: string) => {
    const prevCurrency = lotPriceCurrency[lotId] ?? currency;
    setLotPriceCurrency((m) => ({ ...m, [lotId]: nextCurrency }));
    if (nextCurrency === prevCurrency) return;
    const curRaw = lotPriceRaw[lotId] !== undefined ? Number(lotPriceRaw[lotId]) : Number(lotPrice);
    if (curRaw && fxRate !== null) {
      const converted = prevCurrency === currency ? curRaw / fxRate : curRaw * fxRate;
      setLotPriceRaw((m) => ({ ...m, [lotId]: converted > 0 ? converted.toFixed(6) : '' }));
    } else {
      setLotPriceRaw((m) => ({ ...m, [lotId]: '' }));
    }
  };

  // Re-derive Quantity for every lot currently in "amount" mode whenever its
  // amount, its chosen currency, the price/unit, or the FX rate changes.
  useEffect(() => {
    if (!isMarketSelectable) return;
    shareLots.forEach((lot) => {
      if (lotInputMode[lot.id] !== 'amount') return;
      const amt = Number(lotAmount[lot.id]);
      const price = Number(lot.price);
      if (!amt || amt <= 0 || !price || price <= 0) return;
      const amtCurrency = lotAmountCurrency[lot.id] ?? otherCurrency;
      const convertedAmt = amtCurrency === currency ? amt : fxRate !== null ? amt * fxRate : null;
      if (convertedAmt === null) return; // rate hasn't loaded yet
      const qty = convertedAmt / price;
      const qtyStr = qty > 0 ? qty.toFixed(6) : '';
      if (qtyStr !== lot.quantity) updateShareLot(lot.id, { quantity: qtyStr });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMarketSelectable, shareLots, lotInputMode, lotAmount, lotAmountCurrency, fxRate, otherCurrency, currency]);

  // Re-derive Price/Unit (in the asset's own currency) whenever the raw
  // typed price, its chosen currency, or the FX rate changes.
  useEffect(() => {
    if (!isMarketSelectable) return;
    shareLots.forEach((lot) => {
      const rawStr = lotPriceRaw[lot.id];
      if (rawStr === undefined) return; // untouched — price box is still bound directly
      const priceCurrency = lotPriceCurrency[lot.id] ?? currency;
      const raw = Number(rawStr);
      if (!raw || raw <= 0) {
        if (lot.price !== '') updateShareLot(lot.id, { price: '' });
        return;
      }
      const converted = priceCurrency === currency ? raw : fxRate !== null ? raw * fxRate : null;
      if (converted === null) return; // rate hasn't loaded yet
      const priceStr = converted > 0 ? converted.toFixed(6) : '';
      if (priceStr !== lot.price) updateShareLot(lot.id, { price: priceStr });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMarketSelectable, shareLots, lotPriceRaw, lotPriceCurrency, fxRate, currency]);

  // Quantity and Avg. Cost always mirror the lot totals for unit-tracked
  // assets — they're derived, never hand-typed directly, same as grams/
  // invested are for weight-tracked assets above.
  useEffect(() => {
    if (!isUnitTracked) return;
    setQuantity(netShareQty > 0 ? String(netShareQty) : '');
    setAvgCost(netShareAvgCost > 0 ? String(Number(netShareAvgCost.toFixed(4))) : '');
    setInvestedValue(netShareInvested > 0 ? String(netShareInvested) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUnitTracked, netShareQty, netShareInvested]);
  // Round to 4 decimal places (0.1 mg precision — plenty for jewellery/coins)
  // to avoid floating-point addition artifacts like 0.454099999999999995.
  const totalGrams = Math.round(
    purchaseLots.reduce((sum, l) => sum + (Number(l.grams) || 0), 0) * 10000
  ) / 10000;
  const totalPurchaseAmount = purchaseLots.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);

  const addPurchaseLot = () =>
    setPurchaseLots((rows) => [...rows, { id: newId(), date: toIsoDate(), grams: '', amount: '' }]);
  const removePurchaseLot = (id: string) => {
    const index = purchaseLots.findIndex((r) => r.id === id);
    const gone = purchaseLots[index];
    if (!gone || purchaseLots.length <= 1) return;
    setPurchaseLots((rows) => rows.filter((r) => r.id !== id));
    toast.undo('Purchase entry removed', () => setPurchaseLots((rows) => [...rows.slice(0, index), gone, ...rows.slice(index)]));
  };
  const updatePurchaseLot = (id: string, patch: Partial<{ date: string; grams: string; amount: string }>) =>
    setPurchaseLots((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  // Quantity (grams) and Invested always mirror the lot totals — they're
  // pure sums, never hand-typed for weight-tracked assets. Current Value
  // defaults to the total paid but is left alone once the person edits it,
  // so today's market rate can differ from cost without being overwritten.
  // For existing assets, preserve the saved current value (don't overwrite with invested amount).
  // Live-priced holdings (stocks, ETFs, crypto...) are the exception: their saved
  // value is just an old quantity × price snapshot, so it must refresh from the
  // live quote instead of being treated as hand-typed (which left a stale value
  // such as 1 × price while the preview used the real quantity).
  const valueTouchedRef = useRef(
    !!initial?.value && !(isUnitTrackedClass(startClass) && !SIP_CLASSES.has(startClass))
  );
  // EPF: Current Value follows the passbook balance until the person types a value themselves.
  const epfBalanceTotal = (epf.employeeBalance ?? 0) + (epf.employerBalance ?? 0);
  useEffect(() => {
    if (!isEpf || valueTouchedRef.current) return;
    setValue(epfBalanceTotal > 0 ? String(Math.round(epfBalanceTotal * 100) / 100) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEpf, epfBalanceTotal]);
  // PPF: the start/maturity dates follow the opening date, and Current Value / Invested are
  // worked out from the passbook balance + deposit ledger (once there's anything to work from).
  const ppfNow = useMemo(
    () => (isPpf ? computePpfNow(ppf, ppfRate(interestRate)) : null),
    [isPpf, ppf, interestRate]
  );
  const ppfAuto = isPpf && !!ppfNow;
  useEffect(() => {
    if (!isPpf) return;
    setStartDate(ppf.openingDate ?? '');
    setMaturityDate(ppfMaturityDate(ppf.openingDate) ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPpf, ppf.openingDate]);
  useEffect(() => {
    if (!isPpf || !ppfNow) return;
    setValue(String(Math.round(ppfNow.currentValue * 100) / 100));
    setInvestedValue(String(Math.round(ppfNow.invested * 100) / 100));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPpf, ppfNow?.currentValue, ppfNow?.invested]);
  // Property: Invested follows the total cost (price + stamp duty + registration + improvements,
  // your share) once any of it is entered; Current Value follows area × rate when that mode is on;
  // the start date follows the purchase date so returns are measured from the right day.
  const propertyCostNow = useMemo(() => (isProperty ? propertyCost(property) : null), [isProperty, property]);
  const propertyRateValue = useMemo(
    () => (isProperty && property.valuationMode === 'rate' ? rateBasedValue(property) : undefined),
    [isProperty, property]
  );
  const propertyInvestedAuto = isProperty && !!propertyCostNow && propertyCostNow.yourTotal > 0;
  const propertyValueAuto = isProperty && propertyRateValue !== undefined;
  useEffect(() => {
    if (!isProperty || !property.purchaseDate) return;
    setStartDate(property.purchaseDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isProperty, property.purchaseDate]);
  useEffect(() => {
    if (!propertyInvestedAuto || !propertyCostNow) return;
    setInvestedValue(String(Math.round(propertyCostNow.yourTotal * 100) / 100));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyInvestedAuto, propertyCostNow?.yourTotal]);
  useEffect(() => {
    if (!propertyValueAuto || propertyRateValue === undefined) return;
    setValue(String(propertyRateValue));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyValueAuto, propertyRateValue]);
  useEffect(() => {
    if (!isWeightTracked) return;
    setQuantity(netShareQty > 0 ? String(netShareQty) : '');
    setInvestedValue(netShareInvested > 0 ? String(netShareInvested) : '');
    if (!valueTouchedRef.current) setValue(totalPurchaseAmount > 0 ? String(totalPurchaseAmount) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWeightTracked, netShareQty, netShareInvested, totalPurchaseAmount]);

  // --- Gold purity live pricing (24K / 22K) -------------------------------
  // Gold-only: lets the person pick 24K or 22K and have Current Value
  // auto-fill from the app-wide live gold rate (see useLiveGoldPrice /
  // livePricesStore, already polling in the background) × total grams
  // purchased — the same "digital gold app" style quote as the Dashboard
  // ticker. 22K is derived from the live 24K rate at the standard 22/24
  // purity ratio. This is estimate-only, but the chosen purity IS saved on
  // the asset (see onSave below) so Current Value / Return can keep
  // tracking the live rate everywhere the asset is shown afterwards
  // (resolveAssetValues), not just refresh once here while the form is
  // open. Selecting a purity re-enables auto-fill even if the person had
  // previously hand-edited Current Value, since that's a fresh, explicit
  // choice to go live.
  const isGold = assetClass === 'gold';
  const [goldPurity, setGoldPurity] = useDraftState<'24k' | '22k' | null>(draftKey, 'goldPurity', initial?.goldPurity ?? null);
  const liveGold24k = useLivePricesStore((s) => s.goldPricePerGram);
  const liveGoldLoading = useLivePricesStore((s) => s.goldPriceLoading);
  const liveGoldError = useLivePricesStore((s) => s.goldPriceError);
  const goldPurityPricePerGram =
    liveGold24k === null ? null : goldPurity === '22k' ? goldPricePerGram22k(liveGold24k) : liveGold24k;

  const selectGoldPurity = (purity: '24k' | '22k') => {
    setGoldPurity(purity);
    valueTouchedRef.current = false;
  };

  useEffect(() => {
    if (!isGold || !goldPurity || goldPurityPricePerGram === null) return;
    if (valueTouchedRef.current) return;
    if (netShareQty > 0) setValue((goldPurityPricePerGram * netShareQty).toFixed(2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGold, goldPurity, goldPurityPricePerGram, netShareQty]);

  // Whether the person tried to save at least once — required-field errors
  // only show up after this, so the form doesn't look "broken" on first view.
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);

  // --- Fund search (SIP) -------------------------------------------------
  // `symbol` doubles as the mfapi.in scheme code once a fund is linked
  // (mirrors how stocks store an NSE ticker in the same field). `fundQuery`
  // is just the text shown in the search box, which starts out as the
  // matched fund's name (or the raw legacy symbol for older entries).
  const initialSymbolIsCode = !!initial?.symbol && /^\d+$/.test(initial.symbol);
  const [fundQuery, setFundQuery] = useState(initialSymbolIsCode ? '' : initial?.symbol ?? '');
  const [fundSuggestions, setFundSuggestions] = useState<MfSearchResult[]>([]);
  const [fundSearchOpen, setFundSearchOpen] = useState(false);
  const [fundSearchLoading, setFundSearchLoading] = useState(false);
  const [fundSearchFailed, setFundSearchFailed] = useState(false);
  const [fundSearchedQuery, setFundSearchedQuery] = useState('');
  const [matchedFundName, setMatchedFundName] = useState<string | null>(null);
  const fundQueryTouched = useRef(false);

  // --- Auto-calculated Current Value (SIP) -------------------------------
  const [liveValueLoading, setLiveValueLoading] = useState(false);
  const [liveValueError, setLiveValueError] = useState(false);
  const isSip = SIP_CLASSES.has(assetClass);
  const fundIsLinked = isSip && /^\d+$/.test(symbol);

  // "Held in account" dropdown (Zerodha, Groww, …) — shared by stock/ETF holdings and mutual fund SIPs.
  const heldInAccountField = (
    <Field label="Held in account">
      <CustomSelect
        value={institution}
        onChange={setInstitution}
        className={`${inputClass} bg-surface text-ink-2`}
        placeholder="None"
        options={[
          { value: '', label: 'None' },
          ...COMMON_BROKERS.map((b) => ({ value: b, label: b })),
          ...(institution && !COMMON_BROKERS.includes(institution)
            ? [{ value: institution, label: institution }]
            : []),
        ]}
      />
    </Field>
  );

  // Resolve the fund name for an already-linked scheme code (edit mode).
  useEffect(() => {
    if (!initialSymbolIsCode || !initial?.symbol) return;
    let cancelled = false;
    fetchFundNavHistory(Number(initial.symbol), initial.startDate).then((nav) => {
      if (!cancelled && nav) {
        setMatchedFundName(nav.schemeName);
        setFundQuery(nav.schemeName);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced fund search-as-you-type.
  useEffect(() => {
    if (!isSip || !fundQueryTouched.current) return;
    if (fundIsLinked && fundQuery === matchedFundName) return; // just selected, don't re-search
    const q = fundQuery.trim();
    if (q.length < 3) {
      setFundSuggestions([]);
      return;
    }
    setFundSearchLoading(true);
    const timer = setTimeout(() => {
      searchMutualFunds(q).then((results) => {
        setFundSearchLoading(false);
        setFundSearchedQuery(q);
        if (results === null) {
          setFundSearchFailed(true);
          setFundSuggestions([]);
        } else {
          setFundSearchFailed(false);
          setFundSuggestions(results);
        }
        setFundSearchOpen(true);
      });
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fundQuery, isSip]);

  const selectFund = (fund: MfSearchResult) => {
    setSymbol(String(fund.schemeCode));
    setFundQuery(fund.schemeName);
    setMatchedFundName(fund.schemeName);
    setFundSuggestions([]);
    setFundSearchOpen(false);
    if (!name.trim()) setName(fund.schemeName);
  };

  const unlinkFund = () => {
    setSymbol('');
    setFundQuery('');
    setMatchedFundName(null);
    setLiveValueError(false);
  };

  // Pause/resume cycles, one-time top-ups and installment step-ups are managed
  // from the detail screen's quick actions, not this form — but they still
  // drive invested/Current Value, so every calculation below must include
  // them. Without these, saving the form recomputed Current Value as if the
  // SIP had never been paused/topped up and wrote that stale number back.
  const sipExtras = {
    sipPausedAt: initial?.sipPausedAt,
    sipPauseHistory: initial?.sipPauseHistory,
    sipAmountSchedule: initial?.sipAmountSchedule,
    sipTopUps: initial?.sipTopUps,
  };

  // Auto-calculate Current Value for SIPs: buy units at the NAV in effect
  // on each installment date, then price the total at the latest NAV. Falls
  // back to "invested so far" when no fund is linked yet or the fetch fails,
  // so the field is never something the person has to type in themselves.
  useEffect(() => {
    if (!isSip) return;

    if (!fundIsLinked) {
      setLiveValueError(false);
      setLiveValueLoading(false);
      const invested = investedValue ? Number(investedValue) : 0;
      const amount = sipAmount ? Number(sipAmount) : 0;
      const elapsed =
        amount > 0 && startDate
          ? computeSipProgress({
              id: '',
              name,
              assetClass,
              value: 0,
              currency,
              investedValue: invested || undefined,
              startDate,
              sipAmount: amount,
              sipFrequency,
              sipDay: sipDay ? Number(sipDay) : undefined,
              ...sipExtras,
              updatedAt: 0,
            }).totalInvested
          : invested + (sipExtras.sipTopUps ?? []).reduce((t, x) => t + (x.amount || 0), 0);
      setValue(elapsed ? String(elapsed) : '');
      return;
    }

    const installments = listSipInstallments({
      startDate: startDate || undefined,
      sipAmount: sipAmount ? Number(sipAmount) : undefined,
      sipFrequency,
      sipDay: sipDay ? Number(sipDay) : undefined,
      investedValue: investedValue ? Number(investedValue) : undefined,
      ...sipExtras,
    });
    if (installments.length === 0) {
      setValue(investedValue || '');
      return;
    }

    let cancelled = false;
    setLiveValueLoading(true);
    setLiveValueError(false);
    const timer = setTimeout(() => {
      fetchFundNavHistory(Number(symbol), startDate || undefined).then((nav) => {
        if (cancelled) return;
        setLiveValueLoading(false);
        if (!nav) {
          setLiveValueError(true);
          return;
        }
        const { value: liveValue } = computeSipLiveValue(installments, nav);
        setValue(liveValue.toFixed(2));
      });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSip, fundIsLinked, symbol, sipAmount, sipFrequency, sipDay, startDate, investedValue]);

  // --- Auto-calculated Current Value (Stocks / ETFs / Equity & Index Funds /
  // Crypto — any SYMBOL_ENABLED_CLASSES entry other than SIP, which has its
  // own NAV-based calc above). Fetches a live quote for the symbol and sets
  // Current Value to quantity × live price, same as resolveAssetValues()
  // does for the saved asset list — so what's typed while adding/editing
  // matches what the dashboard will show. Respects valueTouchedRef, so once
  // the person hand-edits Current Value themselves, auto-fill backs off.
  const [equityLiveLoading, setEquityLiveLoading] = useState(false);
  const [equityLiveError, setEquityLiveError] = useState(false);
  const [, setEquityLivePrice] = useState<number | null>(null);
  const isEquityLive = SYMBOL_ENABLED_CLASSES.has(assetClass) && !isSip && !isWeightTracked;

  // --- Symbol autocomplete (Stocks / ETFs / International Equity) --------
  // Lets people type a company name (or a misspelled/half-remembered
  // ticker, e.g. "GOOGLE") and pick the real trading symbol from a list,
  // instead of having to already know it's "GOOGL". Only offered for
  // unit-tracked, market-selectable classes — SIP has its own fund search.
  const [symbolSuggestions, setSymbolSuggestions] = useState<StockSearchResult[]>([]);
  const [symbolSearchOpen, setSymbolSearchOpen] = useState(false);
  const [symbolSearchLoading, setSymbolSearchLoading] = useState(false);
  const [symbolSearchFailed, setSymbolSearchFailed] = useState(false);
  const [symbolSearchedQuery, setSymbolSearchedQuery] = useState('');
  const symbolTouched = useRef(false);
  const nameTouched = useRef(!!presetEntry); // true once the person types in (or clears) the Name box themselves
  const symbolIsSearchable = isUnitTracked;

  useEffect(() => {
    if (!symbolIsSearchable || !symbolTouched.current) return;
    const q = symbol.trim();
    const ipoOnly = assetClass === 'ipo_pre_ipo';
    if (q.length < (ipoOnly ? 2 : 3)) {
      setSymbolSuggestions([]);
      return;
    }
    // IPO asset type: only ongoing / upcoming IPOs are suggested (no regular stocks, no network call).
    if (ipoOnly) {
      setSymbolSearchLoading(false);
      setSymbolSearchFailed(false);
      setSymbolSearchedQuery(q);
      setSymbolSuggestions(
        searchCurrentIpos(q).map((e) => ({ symbol: e.symbol, name: e.name, exchDisp: ipoStatusLabel(e), ipo: e })),
      );
      setSymbolSearchOpen(true);
      return;
    }
    setSymbolSearchLoading(true);
    const timer = setTimeout(() => {
      searchStockSymbols(q, isMarketSelectable ? market : 'IN').then((results) => {
        setSymbolSearchLoading(false);
        setSymbolSearchedQuery(q);
        if (results === null) {
          setSymbolSearchFailed(true);
          setSymbolSuggestions([]);
        } else {
          setSymbolSearchFailed(false);
          setSymbolSuggestions(results);
        }
        setSymbolSearchOpen(true);
      });
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, symbolIsSearchable, market, isMarketSelectable, assetClass]);

  // IPO tracker: once the stage is Allotted / Listed / Pre-IPO and shares + price are entered, put them in
  // Purchases (if nothing is there yet) so the holding is counted and shows up in Wealth.
  useEffect(() => {
    if (assetClass !== 'ipo_pre_ipo' || !ipoOn) return;
    if (!(ipoForm.stage === 'allotted' || ipoForm.stage === 'listed' || ipoForm.stage === 'pre_ipo')) return;
    const q = Number(ipoForm.sharesAllotted);
    const pr = Number(ipoForm.issuePrice);
    if (!(q > 0) || !(pr > 0)) return;
    if (shareLots.some((l) => Number(l.quantity) > 0 && Number(l.price) > 0)) return;
    const first = shareLots[0];
    const lot = { id: first?.id ?? newId(), date: first?.date || ipoForm.allotmentDate || toIsoDate(), quantity: String(q), price: String(pr), heldIn: first?.heldIn };
    setShareLots([lot, ...shareLots.slice(1)]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetClass, ipoOn, ipoForm.stage, ipoForm.sharesAllotted, ipoForm.issuePrice]);

  const selectSymbol = (result: StockSearchResult) => {
    symbolTouched.current = false; // selecting shouldn't immediately re-trigger a search
    setSymbol(result.symbol);
    setSymbolSuggestions([]);
    setSymbolSearchOpen(false);
    if (result.ipo) {
      // A not-yet-listed IPO: fill the name and switch the IPO tracker on with its band, lot and dates.
      const e = result.ipo;
      nameTouched.current = true;
      setName(e.name);
      setIpoOn(true);
      setIpoForm(catalogToIpoForm(e));
      setIpoGmpNote(gmpHint(e));
      return;
    }
    if (!name.trim() && result.name) setName(shortCompanyName(result.name));
  };

  // The Name box fills itself from the ticker -- even one typed in directly instead of picked from
  // the list -- with a short, readable name ("KMC SPECIALITY HOSPITALS"), so nobody has to type the
  // full registered name. Never overwrites anything the person typed.
  useEffect(() => {
    if (!symbolIsSearchable || nameTouched.current || name.trim()) return;
    const sym = symbol.trim();
    if (sym.length < 3) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchStockSymbols(sym, isMarketSelectable ? market : 'IN').then((results) => {
        if (cancelled || nameTouched.current || !results) return;
        const hit = results.find((r) => r.symbol.toUpperCase() === sym.toUpperCase());
        // NSE's autocomplete has no company name and echoes the symbol back -- nothing useful to fill.
        if (!hit?.name || hit.name.toUpperCase() === hit.symbol.toUpperCase()) return;
        setName(shortCompanyName(hit.name));
      });
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, name, symbolIsSearchable, market, isMarketSelectable]);

  // Lets someone dismiss the "no matches" / "search unreachable" dropdown
  // and keep the ticker they already typed — e.g. a same-day IPO that
  // hasn't been indexed by NSE/Yahoo yet. Without this, the dropdown just
  // sits there looking stuck even though the typed value is already the
  // real symbol being saved.
  const useSymbolAsTyped = () => {
    if (assetClass === 'ipo_pre_ipo') {
      // An IPO that isn't in the built-in list: keep the typed name and switch the IPO tracker on.
      const typed = symbol.trim();
      if (!name.trim() && typed) {
        nameTouched.current = true;
        setName(typed.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()));
      }
      setIpoOn(true);
    }
    symbolTouched.current = false;
    setSymbolSuggestions([]);
    setSymbolSearchOpen(false);
  };

  useEffect(() => {
    if (!isEquityLive) {
      setEquityLivePrice(null);
      setEquityLiveError(false);
      setEquityLiveLoading(false);
      return;
    }
    const sym = symbol.trim();
    // Default Quantity to 1 the moment a symbol is typed in, if the person
    // hasn't set a quantity yet — keeps it editable, just gives a sensible
    // starting point so Current Value can auto-calculate right away. Skipped
    // for unit-tracked assets, where Quantity is derived from the purchase
    // lots below instead of being hand-typed.
    let qty = Number(quantity);
    if (sym && (!quantity || qty <= 0) && !isUnitTracked) {
      qty = 1;
      setQuantity('1');
    }
    if (!sym || !qty || qty <= 0) {
      setEquityLivePrice(null);
      setEquityLiveError(false);
      setEquityLiveLoading(false);
      return;
    }

    let cancelled = false;
    setEquityLiveLoading(true);
    setEquityLiveError(false);
    const timer = setTimeout(() => {
      fetchLivePrices([{ key: sym, name, market: isMarketSelectable ? market : undefined }]).then((priceMap) => {
        if (cancelled) return;
        setEquityLiveLoading(false);
        const price = priceMap.get(sym.toUpperCase());
        if (price === undefined) {
          setEquityLivePrice(null);
          setEquityLiveError(true);
          return;
        }
        setEquityLivePrice(price);
        if (!valueTouchedRef.current) setValue((qty * price).toFixed(2));
      });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEquityLive, symbol, quantity, market, isMarketSelectable]);

  const estimatedMaturityValue = isDepositLike
    ? computeMaturityInfo({
        id: initial?.id ?? '',
        name,
        assetClass,
        value: Number(value) || 0,
        currency,
        investedValue: investedValue ? Number(investedValue) : undefined,
        interestRate: interestRate ? Number(interestRate) : undefined,
        startDate: startDate || undefined,
        maturityDate: maturityDate || undefined,
        updatedAt: 0,
      }).maturityAmount
    : undefined;

  const sipProgress = SIP_CLASSES.has(assetClass)
    ? computeSipProgress({
        id: initial?.id ?? '',
        name,
        assetClass,
        value: Number(value) || 0,
        currency,
        investedValue: investedValue ? Number(investedValue) : undefined,
        startDate: startDate || undefined,
        sipAmount: sipAmount ? Number(sipAmount) : undefined,
        sipFrequency,
        sipDay: sipDay ? Number(sipDay) : undefined,
        ...sipExtras,
        updatedAt: 0,
      })
    : undefined;

  // Reminder-only progress for a recurring Stock/ETF/Intl. Equity SIP —
  // unlike the Mutual Fund SIP above, this never drives Current Value
  // (no free per-day historical price feed for arbitrary stocks); it just
  // tells the person how many installments are due and when the next is.
  const stockSipProgress =
    isRecurringEligible && recurringInvestment
      ? computeSipProgress({
          id: initial?.id ?? '',
          name,
          assetClass,
          value: Number(value) || 0,
          currency,
          startDate: startDate || undefined,
          sipAmount: sipAmount ? Number(sipAmount) : undefined,
          sipFrequency,
          sipDay: sipDay ? Number(sipDay) : undefined,
          updatedAt: 0,
        })
      : undefined;

  // Cost basis + earliest date for the live preview card.
  const costBasisForPreview =
    sipProgress && sipProgress.totalInvested > 0
      ? sipProgress.totalInvested
      : Number(investedValue) || (Number(quantity) > 0 && Number(avgCost) > 0 ? Number(quantity) * Number(avgCost) : 0);
  const earliestDateForPreview = [
    ...(isUnitTracked ? shareLots.map((l) => l.date) : []),
    ...(isWeightTracked ? purchaseLots.map((l) => l.date) : []),
    startDate,
  ]
    .filter((d): d is string => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort()[0];

  // For stocks / ETFs the ticker identifies the holding, so Name is optional there.
  const nameMissing = !isUnitTracked && !name.trim();
  // A stock / ETF needs its ticker: the name, price and live value all come from it.
  const symbolMissing = isUnitTracked && !symbol.trim();
  // SIP's Current Value is auto-calculated, so it's never a required
  // hand-typed field — everything else still needs a value to save.
  // A pending IPO bid (applied / not allotted) holds nothing yet, so it needs no value or purchase.
  const ipoPending = assetClass === 'ipo_pre_ipo' && ipoOn && (ipoForm.stage === 'applied' || ipoForm.stage === 'not_allotted');
  const valueMissing = !isSip && !value.trim() && !ipoPending;
  // A deposit can't mature on or before the day it starts.
  const maturityBeforeStart = isDepositLike && !!startDate && !!maturityDate && maturityDate <= startDate;
  // Every finished purchase (stocks/ETFs/funds by units, gold-style by grams) needs its buy date:
  // returns, XIRR and tax lots are all worked out from it. Half-filled rows are dropped on save, so
  // only rows that will actually be kept are checked.
  const isRealDate = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
  // The date rule is for purchases entered from now on. A purchase that was already saved without a
  // date (or an older holding whose single lot was filled in for it) is left alone, so editing an old
  // holding never gets blocked by it.
  const legacyUndatedLotIds = useRef<Set<string> | null>(null);
  if (legacyUndatedLotIds.current === null) {
    const savedIds = new Set([
      ...(initial?.shareLots?.map((l) => l.id) ?? []),
      ...(initial?.purchaseLots?.map((l) => l.id) ?? []),
    ]);
    const hadNoLots = savedIds.size === 0;
    legacyUndatedLotIds.current = new Set(
      initial
        ? [...shareLots, ...purchaseLots]
            .filter((l) => !isRealDate(l.date) && (savedIds.has(l.id) || hadNoLots))
            .map((l) => l.id)
        : []
    );
  }
  const isLegacyLot = (id: string) => legacyUndatedLotIds.current?.has(id) ?? false;
  const lotsMissingDate: string[] = [
    ...(isUnitTracked
      ? shareLots
          .filter((l) => Number(l.quantity) > 0 && Number(l.price) > 0 && !isRealDate(l.date) && !isLegacyLot(l.id))
          .map((l) => l.id)
      : []),
    ...(isWeightTracked
      ? purchaseLots
          .filter((l) => Number(l.grams) > 0 && Number(l.amount) > 0 && !isRealDate(l.date) && !isLegacyLot(l.id))
          .map((l) => l.id)
      : []),
  ];
  const buyDateMissing = lotsMissingDate.length > 0;
  const errorCount = [nameMissing, symbolMissing, valueMissing, maturityBeforeStart, buyDateMissing].filter(Boolean).length;
  const hasErrors = errorCount > 0;

  // Guards against double taps (a second tap while the first save is still
  // going used to fire the save twice, or look like nothing happened).
  const submittingRef = useRef(false);
  // True while the save is being written, so the Save button (only) can show a spinner.
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (submittingRef.current || saving) return;
    setAttemptedSubmit(true);
    if (hasErrors) {
      if (buyDateMissing) {
        toast.error('Please add the buy date before saving.');
        // A collapsed purchase hides its date field — open the ones that need it.
        setCollapsedLotIds((prev) => {
          const next = new Set(prev);
          lotsMissingDate.forEach((id) => next.delete(id));
          return next;
        });
      }
      // The red message sits at the bottom; make sure the person actually sees why.
      // A missing buy date is highlighted right at its field, so jump there instead.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const target = buyDateMissing
            ? document.querySelector('[data-buy-date-error]')
            : document.querySelector('[data-save-error]');
          target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        })
      );
      return;
    }
    submittingRef.current = true;
    setSaving(true);
    const qty = quantity ? Number(quantity) : undefined;
    const avg = avgCost ? Number(avgCost) : undefined;
    const invested = investedValue
      ? Number(investedValue)
      : qty && avg && qty > 0 && avg > 0
        ? qty * avg
        : undefined;
    const costBasis = sipProgress && sipProgress.totalInvested > 0 ? sipProgress.totalInvested : invested;

    clearDraft(draftKey);
    try {
      await onSave({
      // Keep everything this form doesn't edit (household profile, sale history, SIP pause history,
      // account colour / icon, IPO details…) instead of dropping it on every save.
      ...(initial ?? {}),
      id: initial?.id ?? newId(),
      profileId: formIsCommon ? undefined : formProfileId || initial?.profileId,
      name: name.trim() || (isUnitTracked ? symbol.trim() : name),
      assetClass,
      value: Number(value),
      currency,
      symbol: symbol.trim().toUpperCase() || undefined,
      market: isMarketSelectable ? market : undefined,
      quantity: qty,
      avgCost: avg,
      investedValue: invested,
      // For a SIP, cost basis is the lump sum + every installment + top-ups
      // (investedValue itself stays as just the initial lump sum, since the
      // SIP math adds the rest on top of it).
      pnl: costBasis !== undefined ? Number(value) - costBasis : undefined,
      pnlPercent:
        costBasis !== undefined && costBasis > 0
          ? ((Number(value) - costBasis) / costBasis) * 100
          : undefined,
      institution: (isEpf ? epf.employer?.trim() : '') || institution.trim() || undefined,
      geography: (geography || undefined) as Asset['geography'],
      subClass: subClass.trim() || undefined,
      tags: tags.length ? tags : undefined,
      notes: notes.trim() || undefined,
      excludeFromAllocation: excludeFromAllocation || undefined,
      emergencyFund: emergencyFund || undefined,
      fundDetails: FUND_DETAIL_CLASSES.has(assetClass) && Object.values(fundDetails).some((v) => v !== undefined && v !== '')
        ? fundDetails
        : undefined,
      epf: isEpf && Object.values(epf).some((v) => v !== undefined && v !== '') ? epf : undefined,
      ppf: isPpf && Object.values(ppf).some((v) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)) ? ppf : undefined,
      property: isProperty && Object.values(property).some((v) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)) ? property : undefined,
      ipo: assetClass === 'ipo_pre_ipo' ? (ipoOn ? formToIpo(ipoForm) : undefined) : initial?.ipo,
      esop: assetClass === 'esop_rsu' && Object.values(esop).some((v) => v !== undefined && v !== '') ? esop : undefined,
      targetPrice: isUnitTracked && Number(targetPrice) > 0 ? Number(targetPrice) : undefined,
      stopLossPrice: isUnitTracked && Number(stopLossPrice) > 0 ? Number(stopLossPrice) : undefined,
      interestRate: interestRate ? Number(interestRate) : undefined,
      startDate: startDate || undefined,
      maturityDate: maturityDate || undefined,
      monthlyInstallment: monthlyInstallment ? Number(monthlyInstallment) : undefined,
      recurringInvestment: isRecurringEligible ? recurringInvestment : undefined,
      sipAmount:
        (SIP_CLASSES.has(assetClass) || (isRecurringEligible && recurringInvestment)) && sipAmount
          ? Number(sipAmount)
          : undefined,
      sipFrequency:
        SIP_CLASSES.has(assetClass) || (isRecurringEligible && recurringInvestment)
          ? sipFrequency
          : undefined,
      sipDay:
        (SIP_CLASSES.has(assetClass) || (isRecurringEligible && recurringInvestment)) && sipDay
          ? Number(sipDay)
          : undefined,
      order: initial?.order,
      goldPurity: isGold ? (goldPurity ?? initial?.goldPurity) : undefined,
      updatedAt: Date.now(),
      // Only keep purchase rows the person actually finished filling in —
      // a row with just grams or just an amount (not both) contributes
      // nothing to the totals anyway (see totalShareQty/weightedAvgCost
      // above), so saving it as quantity/amount: 0 would silently persist
      // a broken half-entered row instead of just dropping it. The inline
      // warning under each row (rendered below) tells the person why
      // before they hit Save, so nothing vanishes as a surprise.
      purchaseLots: isWeightTracked
        ? purchaseLots
            .filter((l) => Number(l.grams) > 0 && Number(l.amount) > 0)
            .map((l) => ({
              id: l.id,
              date: l.date || undefined,
              grams: Number(l.grams) || 0,
              amount: Number(l.amount) || 0,
            }))
        : undefined,
      shareLots: isUnitTracked
        ? shareLots
            .filter((l) => Number(l.quantity) > 0 && Number(l.price) > 0)
            .map((l) => ({
              id: l.id,
              date: l.date || undefined,
              quantity: Number(l.quantity) || 0,
              price: Number(l.price) || 0,
              // Firestore rejects undefined, so only keep the account when one is set.
              ...(l.heldIn?.trim() ? { heldIn: l.heldIn.trim() } : {}),
            }))
        : undefined,
      });
    } finally {
      // Re-arm so a failed save can be tapped again (on success the form closes).
      submittingRef.current = false;
      setSaving(false);
    }
  };

  // Name + Currency, shown together as a pair — positioned right after the
  // Asset Type box for classes with no purchases/shares section above it,
  // or right after that section (see isUnitTracked branch below) for
  // Stock/ETF-like classes, matching where it naturally falls once shares
  // and price are already on the screen.
  const nameCurrencyField = (
    <div className="grid grid-cols-[1fr_128px] gap-3">
      <Field
        label="Name"
        required={!isUnitTracked}
        hint={isUnitTracked ? 'Fills in from ticker — short name is enough' : undefined}
      >
        <input
          value={name}
          onChange={(e) => {
            nameTouched.current = true;
            setName(e.target.value.toUpperCase());
          }}
          className={`${inputClass} uppercase ${attemptedSubmit && nameMissing ? errorInputClass : ''}`}
          // Faint hint only (never real text): the ticker it will be saved under, or an example.
          placeholder={isUnitTracked ? symbol.trim() || 'e.g. Reliance Industries' : 'e.g. Emergency fund'}
        />
        {attemptedSubmit && nameMissing && <p className={errorTextClass}>Name is required.</p>}
      </Field>
      <Field label="Currency">
        <CurrencySelect
          value={currency}
          onChange={(c) => {
            currencyTouchedRef.current = true;
            setCurrency(c);
          }}
          className={inputClass}
        />
      </Field>
    </div>
  );

  // Same overlapping circles as Overview, including the common "All profiles" circle.
  // The chosen one sits in the middle, ringed and on top.
  const ownProfileCircles = householdProfiles.length > 0 ? (() => {
              const items: (typeof householdProfiles[number] | null)[] = [...householdProfiles];
              items.splice(allSlotOf(householdProfiles), 0, null);
              const isSel = (p: (typeof items)[number]) => (p === null ? formIsCommon : !formIsCommon && p.id === formProfileId);
              const chosen = items.find(isSel);
              const others = items.filter((p) => !isSel(p));
              const ordered = chosen === undefined
                ? items
                : [...others.slice(0, Math.floor(items.length / 2)), chosen, ...others.slice(Math.floor(items.length / 2))];
              return (
                <div className="flex items-center pl-2 pr-1 shrink-0" role="radiogroup" aria-label="Profile">
                  {ordered.map((p) => {
                    const selected = isSel(p);
                    return (
                      <motion.button
                        key={p ? p.id : 'common'}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={p ? p.name : 'All profiles (common)'}
                        title={p ? p.name : 'All profiles (common)'}
                        onClick={() => setProfileChoice(p ? p.id : COMMON_PROFILE)}
                        layout
                        initial={false}
                        animate={{ scale: selected ? 1.12 : 1 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className={`keep-round tap-scale -ml-2 h-8 w-8 rounded-full border-2 border-surface shrink-0 overflow-hidden flex items-center justify-center text-white ${
                          p ? '' : 'bg-slate-400'
                        } ${selected ? 'ring-2 ring-brand-600 z-10' : ''}`}
                      >
                        {p ? (
                          <ProfileAvatar profile={p} className="h-full w-full rounded-full text-[12px]" />
                        ) : accountPhoto ? (
                          <img src={accountPhoto} alt="" className="keep-round h-full w-full rounded-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <Layers size={14} />
                        )}
                      </motion.button>
                    );
                  })}
                </div>
              );
})() : null;
  const profileCircles = profileSwitcher ?? ownProfileCircles;

  return (
    <div className={onClose ? 'space-y-5' : 'space-y-4'}>
      {onClose && (
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <button
              type="button"
              onClick={closeForm}
              aria-label="Back to Assets"
              title="Back to Assets"
              className="mt-1 h-9 w-9 shrink-0 flex items-center justify-center rounded-full border border-line text-slate-500 hover:text-brand-600 hover:border-brand-600 transition-colors"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h2 className="text-2xl font-bold text-ink tracking-tight">Edit Asset</h2>
              <p className="text-muted text-sm mt-0.5">
                {ASSET_CLASS_LABELS[assetClass] ?? assetClass}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={submit}
              aria-label="Save asset"
              title="Save"
              className="h-9 w-9 flex items-center justify-center rounded-full bg-brand-600 hover:bg-brand-700 text-white shadow-sm transition-colors"
            >
              <Save size={16} />
            </button>
          </div>
        </div>
      )}
      <div className={onClose ? 'bg-surface border border-line rounded-2xl p-4 sm:p-6 space-y-4 max-w-[860px]' : 'space-y-4'}>
      {((!onClose && onBack) || (householdProfiles.length > 0 && !isUnitTracked)) && (
        <div className="flex items-center justify-between gap-3 -mt-1">
          {!onClose && onBack ? (
            <button
              onClick={onBack}
              className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-brand-600"
            >
              <ArrowLeft size={16} /> {presetIpo && !initial ? (presetIpo === 'manual' ? 'Back to IPO list' : 'Back to bid') : 'Back to asset type'}
            </button>
          ) : (
            <span />
          )}
          {householdProfiles.length > 0 && !isUnitTracked && profileCircles}
        </div>
      )}
      {isUnitTracked && presetEntry && (
    <div className="relative">
    {profileCircles && (
      <div className="absolute right-0 top-0 z-10 flex h-9 items-center">{profileCircles}</div>
    )}
    <Field label="IPO">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-slate-50 dark:bg-slate-800/60 px-3 py-2.5">
        <div className="min-w-0">
          <div className="text-sm text-slate-500 truncate">{presetEntry.name}</div>
          <div className="flex items-center gap-2">
            <span className="text-base font-semibold text-ink truncate">{symbol || presetEntry.symbol}</span>
            {presetEntry.board === 'sme' && <span className="text-xs text-brand-600 font-medium">SME</span>}
          </div>
        </div>
        {onBack && (
          <button type="button" onClick={onBack} className="shrink-0 text-sm font-medium text-brand-600 hover:text-brand-700">
            Change
          </button>
        )}
      </div>
    </Field>
    </div>
      )}
      {isUnitTracked && !presetEntry && (
    <div className="relative">
    {profileCircles && (
      <div className="absolute right-0 top-0 z-10 flex h-9 items-center">{profileCircles}</div>
    )}
    <Field label="Ticker" required>
      <div className="relative">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={symbol}
          onChange={(e) => {
            symbolTouched.current = true;
            setSymbol(e.target.value.toUpperCase());
          }}
          onFocus={() => symbolSuggestions.length > 0 && setSymbolSearchOpen(true)}
          onBlur={() => setTimeout(() => setSymbolSearchOpen(false), 150)}
          className={`${inputClass} uppercase pl-9 ${symbolSearchLoading ? 'pr-9' : ''} ${attemptedSubmit && symbolMissing ? errorInputClass : ''}`}
          placeholder="Search stock ticker..."
          autoComplete="off"
        autoFocus={!initial}
        />
        {symbolSearchLoading && (
          <Loader2
            size={16}
            className="animate-spin text-slate-600 absolute right-3 top-1/2 -translate-y-1/2"
          />
        )}
        {symbolSearchOpen && symbolSuggestions.length > 0 && (
          <div className="absolute z-10 mt-1 w-full max-h-64 overflow-auto bg-surface border border-line rounded-lg shadow-lg">
            {symbolSuggestions.map((s) => (
              <button
                key={s.symbol}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => selectSymbol(s)}
                className="w-full text-left px-3 py-2 text-sm hover:bg-brand-50 border-b border-line-soft last:border-0 flex items-center justify-between gap-3"
              >
                <span className="truncate">
                  <span className="font-semibold">{s.symbol}</span>
                  {s.name && s.name !== s.symbol && (
                    <span className="text-slate-500"> — {s.name}</span>
                  )}
                </span>
                {s.exchDisp && (
                  <span className="text-xs text-slate-600 shrink-0">{s.exchDisp}</span>
                )}
              </button>
            ))}
          </div>
        )}
        {symbolSearchOpen &&
          !symbolSearchLoading &&
          symbolSuggestions.length === 0 &&
          symbol.trim() === symbolSearchedQuery &&
          symbol.trim().length >= (assetClass === 'ipo_pre_ipo' ? 2 : 3) && (
            <div className="absolute z-10 mt-1 w-full bg-surface border border-line rounded-lg shadow-lg px-3 py-2 text-sm space-y-2">
              {symbolSearchFailed ? (
                <span className="text-red-500 block">
                  Couldn't reach symbol search — check your connection, or enter the ticker directly.
                </span>
              ) : (
                <span className="text-slate-600 block">
                  {assetClass === 'ipo_pre_ipo'
                    ? `"${symbolSearchedQuery}" isn't in the current IPO list yet. You can still add it as an IPO and fill in its details.`
                    : `No matches for "${symbolSearchedQuery}". Try just the company name (e.g. "Google"), or it may be a very recent listing that hasn't been indexed yet.`}
                </span>
              )}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={useSymbolAsTyped}
                className="text-brand-600 hover:text-brand-700 font-medium"
              >
                {assetClass === 'ipo_pre_ipo' ? `Add "${symbol.trim().toUpperCase()}" as an IPO` : `Use "${symbol.trim().toUpperCase()}" anyway`}
              </button>
            </div>
          )}
      </div>
    {attemptedSubmit && symbolMissing && <p className={errorTextClass}>Ticker is required.</p>}
    </Field>
    </div>
      )}
      {isUnitTracked && nameCurrencyField}
      {!initial && (
        <DuplicateWarning
          assetClass={assetClass}
          symbol={isUnitTracked ? symbol : ''}
          name={name}
          profileId={formProfileId || null}
          onOpen={(existing) => navigate(`/wealth?tab=assets&holding=${encodeURIComponent(existing.id)}`)}
        />
      )}
      <div className={isMarketSelectable ? 'grid grid-cols-2 gap-3 items-start' : ''}>
        {initial ? (
          <Field label="Asset Type">
            {assetTypeEditing ? (
              <>
                <CustomSelect
                  defaultOpen
                  value={assetClass}
                  onChange={(v) => {
                    setAssetClass(v as AssetClass);
                  }}
                  onOpenChange={(open) => {
                    if (!open) setAssetTypeEditing(false);
                  }}
                  className={`${inputClass} bg-surface text-ink-2`}
                  options={ASSET_TAXONOMY.flatMap((cat) =>
                    cat.types.map((t) => ({ value: t.value, label: t.label, group: cat.label }))
                  )}
                />
                {ASSET_CLASS_TO_CATEGORY[assetClass]?.key !== effectiveCategory?.key && (
                  <p className="text-xs text-amber-600 mt-1.5">
                    This will move the asset from {effectiveCategory?.label} to{' '}
                    {ASSET_CLASS_TO_CATEGORY[assetClass]?.label}.
                  </p>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => setAssetTypeEditing(true)}
                aria-label="Change asset type"
                title="Change asset type"
                className="w-full min-h-10 sm:min-h-9 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 text-left"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="h-6 w-6 shrink-0 rounded-md bg-white dark:bg-slate-800 flex items-center justify-center text-emerald-600">
                    {(() => {
                      const CatIcon = ASSET_CLASS_TO_CATEGORY[assetClass]?.icon ?? TrendingUp;
                      return <CatIcon size={13} />;
                    })()}
                  </span>
                  <span className="text-sm font-medium text-ink break-words leading-snug">
                    {ASSET_CLASS_LABELS[assetClass] ?? assetClass}
                  </span>
                </span>
                <ChevronDown size={16} className="text-emerald-700 dark:text-emerald-400 shrink-0 ml-auto" aria-hidden />
              </button>
            )}
          </Field>
        ) : effectiveCategory && effectiveCategory.types.length > 1 ? (
          <Field label={`${effectiveCategory.label} Type`}>
            <CustomSelect
              value={assetClass}
              onChange={(v) => setAssetClass(v as AssetClass)}
              className={`${inputClass} bg-surface text-ink-2`}
              options={[
                ...(!effectiveCategory.types.some((t) => t.value === assetClass)
                  ? [{ value: assetClass, label: ASSET_CLASS_LABELS[assetClass] ?? assetClass }]
                  : []),
                ...effectiveCategory.types.map((t) => ({ value: t.value, label: t.label })),
              ]}
            />
          </Field>
        ) : (
          <Field label="Asset Type">
            <p className="text-sm font-medium text-ink-2 border border-line rounded-lg px-3 py-2.5 bg-slate-50">
              {ASSET_CLASS_LABELS[assetClass] ?? assetClass ?? 'Unknown'}
            </p>
          </Field>
        )}
        {isMarketSelectable && (
          <Field label="Market">
            <CustomSelect
              value={market}
              onChange={(v) => setMarket(v as 'IN' | 'US')}
              className={`${inputClass} bg-surface text-ink-2`}
              options={[
                { value: 'IN', label: 'IND · NSE / BSE' },
                { value: 'US', label: 'US · NASDAQ / NYSE' },
              ]}
            />
          </Field>
        )}
      </div>
      {!isUnitTracked && nameCurrencyField}
      {isGold && (
        <FieldGroup label="Gold Purity">
          <div className="grid grid-cols-2 gap-3">
            {(['24k', '22k'] as const).map((purity) => {
              const price =
                liveGold24k === null
                  ? null
                  : purity === '22k'
                    ? goldPricePerGram22k(liveGold24k)
                    : liveGold24k;
              const selected = goldPurity === purity;
              return (
                <button
                  key={purity}
                  type="button"
                  onClick={() => selectGoldPurity(purity)}
                  className={`text-left rounded-xl border p-3.5 transition-colors ${
                    selected
                      ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                      : 'border-line bg-surface hover:border-slate-300'
                  }`}
                >
                  <span
                    className={`text-sm font-semibold ${selected ? 'text-brand-700' : 'text-ink-2'}`}
                  >
                    {purity === '24k' ? '24K (999)' : '22K (916)'}
                  </span>
                  <p className="font-numeric text-sm mt-1 text-slate-600">
                    {liveGoldLoading && price === null
                      ? <LoadingDots />
                      : price !== null
                        ? `${formatPreciseCurrency(price, 'INR')}/g`
                        : 'Unavailable'}
                  </p>
                </button>
              );
            })}
          </div>
          {liveGoldError && liveGold24k === null && (
            <p className={errorTextClass}>Couldn't fetch a live gold rate — enter Current Value manually.</p>
          )}
          {goldPurity && (
            <p className="text-xs text-slate-600 mt-1.5">
              Current Value below is set to live {goldPurity === '24k' ? '24K' : '22K'} rate × total grams —
              this is a global spot estimate, not an exact local jeweller rate. Edit it to override.
            </p>
          )}
        </FieldGroup>
      )}
      {isWeightTracked && (
        <div className="space-y-3 border border-line-soft bg-slate-50/60 rounded-xl p-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="text-sm font-medium text-ink-2 flex items-center gap-1.5">Purchases<InfoTip>Bought at a different price? Add another purchase below and the total and average cost update automatically.</InfoTip></p>
            <p className="text-xs text-slate-500">Total: <span className="font-semibold text-brand-700">{totalGrams || 0} g</span>
              {' · '}
              {formatPreciseCurrency(totalPurchaseAmount, currency)}
            </p></div>
          <div className="space-y-2.5">
            {purchaseLots.map((lot, i) => {
              const gramsFilled = Number(lot.grams) > 0;
              const amountFilled = Number(lot.amount) > 0;
              const lotIncomplete = gramsFilled !== amountFilled;
              // Every purchase gets the collapse arrow now, even a lone one —
              // collapsing it hides the input fields but keeps the summary
              // line, which is useful as soon as it's filled in, not just
              // once there's a second entry to compare it against.
              const collapsible = true;
              const collapsed = collapsible && collapsedLotIds.has(lot.id);
              const soldInfo = lotSoldInfo(lot.id, lot.grams);
              return (
                <div
                  key={lot.id}
                  data-lot-id={lot.id}
                  className={`rounded-lg border border-slate-200 bg-white dark:bg-slate-800/60 dark:border-slate-700 p-3 space-y-2 ${soldInfo.fully ? 'opacity-70' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => collapsible && toggleLotCollapsed(lot.id)}
                      disabled={!collapsible}
                      className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0 text-left ${collapsible ? 'cursor-pointer' : ''}`}
                    >
                      {collapsible && (
                        <ChevronDown
                          size={15}
                          className={`shrink-0 text-slate-400 transition-transform ${collapsed ? '-rotate-90' : ''}`}
                        />
                      )}
                      <span className="text-xs font-medium text-slate-600 shrink-0">Purchase {i + 1}</span>
                      {soldBadge(soldInfo, 'g')}
                      {collapsed && (
                        <span className="basis-full pl-[21px] text-xs text-slate-500 break-words">
                          {[
                            lot.date ? formatDate(lot.date) : null,
                            gramsFilled ? `${lot.grams} g` : null,
                            amountFilled ? formatPreciseCurrency(Number(lot.amount), currency) : null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Not filled in yet'}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void confirmAction({ title: 'Remove this purchase entry?', confirmLabel: 'Remove' }).then((ok) => { if (ok) removePurchaseLot(lot.id); });
                      }}
                      disabled={purchaseLots.length === 1 || soldInfo.sold > 0}
                      className="h-7 w-7 shrink-0 flex items-center justify-center rounded-md text-red-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                      title={soldInfo.sold > 0 ? 'Sold grams come from this purchase, so it can\'t be removed' : 'Remove this purchase'}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  {!collapsed && (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        <Field label="Date" required>
                          <DateInput
                            value={lot.date ?? ''}
                            onChange={(v) => updatePurchaseLot(lot.id, { date: v })}
                            className={`${inputClass} ${attemptedSubmit && lotsMissingDate.includes(lot.id) ? errorInputClass : ''}`}
                          />
                          {attemptedSubmit && lotsMissingDate.includes(lot.id) && <p data-buy-date-error className={errorTextClass}>Buy date is required.</p>}
                        </Field>
                        <Field label="Grams" required>
                          <input
                            type="number"
                            step="any"
                            value={lot.grams}
                            onChange={(e) => updatePurchaseLot(lot.id, { grams: e.target.value })}
                            className={inputClass}
                            placeholder="e.g. 10"
                          />
                        </Field>
                        <Field label="Amount Paid" required>
                          <input
                            type="number"
                            step="any"
                            value={lot.amount}
                            onChange={(e) => updatePurchaseLot(lot.id, { amount: e.target.value })}
                            className={inputClass}
                            placeholder="e.g. 65000"
                          />
                        </Field>
                      </div>
                      {lotIncomplete && (
                        <p className="text-xs text-amber-600 dark:text-amber-400 flex items-start gap-1">
                          <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                          {gramsFilled
                            ? "Add an Amount Paid for this purchase — it won't count toward the total until both are filled in."
                            : "Add the Grams for this purchase — it won't count toward the total until both are filled in."}
                        </p>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={addPurchaseLot}
            className="flex items-center gap-1.5 text-sm text-brand-600 hover:text-brand-700 font-medium"
          >
            <Plus size={16} /> Add another purchase
          </button>
        </div>
      )}
      {isUnitTracked && (
        <>
          {shareLots.length === 1 && (lotInputMode[shareLots[0].id] ?? 'qty') === 'qty' ? (
            // The common case — one purchase, no other-currency entry — gets
            // the plain "No. of Shares / Avg. Purchase Price" layout instead
            // of the boxed, numbered "Purchase 1" editor below. Adding a
            // second purchase (or switching to "paid in {otherCurrency}")
            // falls through to that full multi-lot editor automatically,
            // so nothing about multi-lot/FX support is actually lost.
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <Field label={assetClass === 'ipo_pre_ipo' ? 'Allotment date' : 'Date'} required>
                  <DateInput
                    value={shareLots[0].date ?? ''}
                    onChange={(v) => updateShareLot(shareLots[0].id, { date: v })}
                    className={`${inputClass} ${attemptedSubmit && lotsMissingDate.includes(shareLots[0].id) ? errorInputClass : ''}`}
                  />
                  {attemptedSubmit && lotsMissingDate.includes(shareLots[0].id) && <p data-buy-date-error className={errorTextClass}>Buy date is required.</p>}
                </Field>
                <Field label="Quantity" required>
                  <input
                    type="number"
                    step="any"
                    value={shareLots[0].quantity}
                    onChange={(e) => updateShareLot(shareLots[0].id, { quantity: e.target.value })}
                    className={inputClass}
                    placeholder="e.g. 10"
                  />
                </Field>
                <Field label={assetClass === 'ipo_pre_ipo' ? 'Issue price / Unit' : 'Price / Unit'} required className="col-span-2 sm:col-span-1">
                  {isMarketSelectable ? (
                    <div className="flex gap-1">
                      <input
                        type="number"
                        step="any"
                        value={lotPriceRaw[shareLots[0].id] ?? shareLots[0].price}
                        onChange={(e) =>
                          setLotPriceRaw((m) => ({ ...m, [shareLots[0].id]: e.target.value }))
                        }
                        className={`${fieldBaseClass} flex-1 min-w-0 px-3`}
                        placeholder="e.g. 200"
                      />
                      <CustomSelect
                        value={lotPriceCurrency[shareLots[0].id] ?? currency}
                        onChange={(v) =>
                          handleLotPriceCurrencyChange(shareLots[0].id, v, shareLots[0].price)
                        }
                        className={`${fieldBaseClass} w-[5.25rem] shrink-0`}
                        menuWidth={100}
                        options={[
                          { value: currency, label: currency },
                          { value: otherCurrency, label: otherCurrency },
                        ]}
                      />
                    </div>
                  ) : (
                    <input
                      type="number"
                      step="any"
                      value={shareLots[0].price}
                      onChange={(e) => updateShareLot(shareLots[0].id, { price: e.target.value })}
                      className={inputClass}
                      placeholder="e.g. 200"
                    />
                  )}
                </Field>
              </div>
              <div className="flex items-center gap-4 flex-wrap">
                <button
                  type="button"
                  onClick={addShareLot}
                  className="flex items-center gap-1.5 text-sm text-brand-600 hover:text-brand-700 font-medium"
                >
                  <Plus size={16} /> Add another purchase
                </button>
              </div>
            </>
          ) : (
          <div className="space-y-3 border border-line-soft bg-slate-50/60 rounded-xl p-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="text-sm font-medium text-ink-2 flex items-center gap-1.5">Purchases<InfoTip>Bought at a different price? Add another purchase below and the average cost and returns update automatically.</InfoTip></p>
              <p className="text-xs text-slate-500">
                {soldByLotId.size > 0 ? (
                  <>
                    Holding: <span className="font-semibold text-brand-700">{netShareQty || 0}</span>
                    {` of ${totalShareQty || 0} bought · Avg. Cost `}
                    <span className="font-semibold text-brand-700">
                      {formatPreciseCurrency(netShareAvgCost, currency)}
                    </span>
                  </>
                ) : (
                  <>
                    Total: <span className="font-semibold text-brand-700">{totalShareQty || 0}</span>
                    {' · Avg. Cost '}
                    <span className="font-semibold text-brand-700">
                      {formatPreciseCurrency(weightedAvgCost, currency)}
                    </span>
                  </>
                )}
              </p></div>
            <div className="space-y-2.5">
              {shareLots.map((lot, i) => {
                const mode = lotInputMode[lot.id] ?? 'qty';
                const amtCurrency = lotAmountCurrency[lot.id] ?? otherCurrency;
                const priceCurrency = lotPriceCurrency[lot.id] ?? currency;
                // A row only counts toward Quantity/Avg. Cost/Invested once
                // BOTH its "how much" field (Quantity, or Amount Invested in
                // amount mode) AND Price/Unit are filled in — see
                // totalShareQty above. Flag the common half-filled case
                // (e.g. typing a Price/Unit but leaving Quantity blank)
                // instead of just silently leaving the totals unchanged,
                // which otherwise looks like the app ignored what was typed.
                const qtyOrAmountRaw = mode === 'amount' ? lotAmount[lot.id] : lot.quantity;
                const priceRaw = isMarketSelectable ? (lotPriceRaw[lot.id] ?? lot.price) : lot.price;
                const qtyOrAmountFilled = Number(qtyOrAmountRaw) > 0;
                const priceFilled = Number(priceRaw) > 0;
                const lotIncomplete = qtyOrAmountFilled !== priceFilled;
                // Every purchase gets the collapse arrow now, even a lone
                // one — see the matching comment on the weight-tracked
                // (gold-style) purchases block above.
                const collapsible = true;
                const collapsed = collapsible && collapsedLotIds.has(lot.id);
                const soldInfo = lotSoldInfo(lot.id, lot.quantity);
                return (
                  <div
                    key={lot.id}
                    data-lot-id={lot.id}
                    className={`rounded-lg border border-slate-200 bg-white dark:bg-slate-800/60 dark:border-slate-700 p-3 space-y-2 ${soldInfo.fully ? 'opacity-70' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => collapsible && toggleLotCollapsed(lot.id)}
                        disabled={!collapsible}
                        className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0 text-left ${collapsible ? 'cursor-pointer' : ''}`}
                      >
                        {collapsible && (
                          <ChevronDown
                            size={15}
                            className={`shrink-0 text-slate-400 transition-transform ${collapsed ? '-rotate-90' : ''}`}
                          />
                        )}
                        <span className="text-xs font-medium text-slate-600 shrink-0">Purchase {i + 1}</span>
                        {soldBadge(soldInfo, 'shares')}
                        {collapsed && (
                          <span className="basis-full pl-[21px] text-xs text-slate-500 break-words">
                            {[
                              lot.date ? formatDate(lot.date) : null,
                              qtyOrAmountFilled && mode === 'qty' ? `${lot.quantity} shares` : null,
                              qtyOrAmountFilled && mode === 'amount' ? `${lotAmount[lot.id]} ${amtCurrency}` : null,
                              priceFilled ? `@ ${formatPreciseCurrency(Number(priceRaw), priceCurrency)}` : null,
                              showLotAccounts ? (lot.heldIn?.trim() || institution.trim() || null) : null,
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Not filled in yet'}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void confirmAction({ title: 'Remove this purchase entry?', confirmLabel: 'Remove' }).then((ok) => { if (ok) removeShareLot(lot.id); });
                        }}
                        disabled={shareLots.length === 1 || soldInfo.sold > 0}
                        className="h-7 w-7 shrink-0 flex items-center justify-center rounded-md text-red-500 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                        title={soldInfo.sold > 0 ? 'Sold shares come from this purchase, so it can\'t be removed' : 'Remove this purchase'}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    {!collapsed && (
                    <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <Field label={assetClass === 'ipo_pre_ipo' ? 'Allotment date' : 'Date'} required>
                        <DateInput
                          value={lot.date ?? ''}
                          onChange={(v) => updateShareLot(lot.id, { date: v })}
                          className={`${inputClass} ${attemptedSubmit && lotsMissingDate.includes(lot.id) ? errorInputClass : ''}`}
                        />
                        {attemptedSubmit && lotsMissingDate.includes(lot.id) && <p data-buy-date-error className={errorTextClass}>Buy date is required.</p>}
                      </Field>
                      {mode === 'qty' ? (
                        <Field label="Quantity" required>
                          <input
                            type="number"
                            step="any"
                            value={lot.quantity}
                            onChange={(e) => updateShareLot(lot.id, { quantity: e.target.value })}
                            className={inputClass}
                            placeholder="e.g. 10"
                          />
                        </Field>
                      ) : (
                        <Field label="Amount Invested" required>
                          <div className="flex gap-1">
                            <input
                              type="number"
                              step="any"
                              value={lotAmount[lot.id] ?? ''}
                              onChange={(e) => setLotAmount((m) => ({ ...m, [lot.id]: e.target.value }))}
                              className={`${fieldBaseClass} flex-1 min-w-0 px-3`}
                              placeholder="e.g. 100"
                            />
                            <CustomSelect
                              value={amtCurrency}
                              onChange={(v) =>
                                setLotAmountCurrency((m) => ({ ...m, [lot.id]: v }))
                              }
                              className={`${fieldBaseClass} w-[5.25rem] shrink-0`}
                              menuWidth={100}
                              options={[
                                { value: currency, label: currency },
                                { value: otherCurrency, label: otherCurrency },
                              ]}
                            />
                          </div>
                        </Field>
                      )}
                      <Field label={assetClass === 'ipo_pre_ipo' ? 'Issue price / Unit' : 'Price / Unit'} required className="col-span-2 sm:col-span-1">
                        {isMarketSelectable ? (
                          <div className="flex gap-1">
                            <input
                              type="number"
                              step="any"
                              value={lotPriceRaw[lot.id] ?? lot.price}
                              onChange={(e) => setLotPriceRaw((m) => ({ ...m, [lot.id]: e.target.value }))}
                              className={`${fieldBaseClass} flex-1 min-w-0 px-3`}
                              placeholder="e.g. 200"
                            />
                            <CustomSelect
                              value={lotPriceCurrency[lot.id] ?? currency}
                              onChange={(v) => handleLotPriceCurrencyChange(lot.id, v, lot.price)}
                              className={`${fieldBaseClass} w-[5.25rem] shrink-0`}
                              menuWidth={100}
                              options={[
                                { value: currency, label: currency },
                                { value: otherCurrency, label: otherCurrency },
                              ]}
                            />
                          </div>
                        ) : (
                          <input
                            type="number"
                            step="any"
                            value={lot.price}
                            onChange={(e) => updateShareLot(lot.id, { price: e.target.value })}
                            className={inputClass}
                            placeholder="e.g. 200"
                          />
                        )}
                      </Field>
                    </div>
                    {showLotAccounts && (
                      <Field label="Held in account">
                        <SuggestInput
                          value={lot.heldIn ?? ''}
                          onChange={(v) => updateShareLot(lot.id, { heldIn: v })}
                          suggestions={accountSuggestions}
                          className={inputClass}
                          placeholder={institution ? `${institution} (this holding's account)` : 'e.g. Zerodha, Groww'}
                        />
                      </Field>
                    )}
                    {lotIncomplete && (
                      <p className="text-xs text-amber-600 dark:text-amber-400 flex items-start gap-1">
                        <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                        {qtyOrAmountFilled
                          ? "Add a Price/Unit for this purchase — it won't count toward the total until both are filled in."
                          : mode === 'amount'
                            ? "Add an Amount Invested for this purchase — it won't count toward the total until both are filled in."
                            : "Add a Quantity for this purchase — it won't count toward the total until both are filled in."}
                      </p>
                    )}
                    {isMarketSelectable && mode === 'amount' && (
                      <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap">
                        {(
                          <>
                            <button
                              type="button"
                              onClick={() => setLotMode(lot.id, 'qty')}
                              className="text-brand-600 hover:text-brand-700 underline"
                            >
                              Enter quantity instead
                            </button>
                            {amtCurrency !== currency && (
                              <span>
                                {fxLoading && !fxRate ? (
                                  <span className="flex items-center gap-1">
                                    <Loader2 size={11} className="animate-spin" /> Fetching {otherCurrency}/
                                    {currency} rate…
                                  </span>
                                ) : fxFailed && !fxRate ? (
                                  <span className="text-red-500">
                                    Couldn't fetch a live exchange rate — enter Quantity directly instead.
                                  </span>
                                ) : lot.quantity ? (
                                  <>
                                    ≈ <span className="font-medium text-slate-500">{lot.quantity}</span> shares
                                    at 1 {otherCurrency} ≈ {fxRate?.toFixed(4)} {currency}
                                  </>
                                ) : null}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    )}
                    {isMarketSelectable && priceCurrency !== currency && (
                      <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap">
                        {fxLoading && !fxRate ? (
                          <span className="flex items-center gap-1">
                            <Loader2 size={11} className="animate-spin" /> Fetching {otherCurrency}/{currency}{' '}
                            rate…
                          </span>
                        ) : fxFailed && !fxRate ? (
                          <span className="text-red-500">
                            Couldn't fetch a live exchange rate — enter the price in {currency} directly instead.
                          </span>
                        ) : lot.price ? (
                          <>
                            Price/Unit ≈{' '}
                            <span className="font-medium text-slate-500">
                              {formatPreciseCurrency(Number(lot.price), currency)}
                            </span>{' '}
                            at 1 {otherCurrency} ≈ {fxRate?.toFixed(4)} {currency}
                          </>
                        ) : null}
                      </div>
                    )}
                    </>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={addShareLot}
              className="flex items-center gap-1.5 text-sm text-brand-600 hover:text-brand-700 font-medium"
            >
              <Plus size={16} /> Add another purchase
            </button>
          </div>
          )}
        </>
      )}
      {assetClass === 'ipo_pre_ipo' && (
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm font-medium text-ink-2 cursor-pointer">
            <input type="checkbox" checked={ipoOn} onChange={(e) => setIpoOn(e.target.checked)} />
            Track IPO details
            <InfoTip>Stage (applied / allotted / listed), price band, lots, grey-market premium (GMP), key dates and lock-in. Feeds the IPO tab in Analytics.</InfoTip>
          </label>
          {ipoOn && (
            <IpoPanel form={ipoForm} setForm={setIpoForm} symbol={symbol} setSymbol={setSymbol} currency={currency} embedded gmpHint={ipoGmpNote} />
          )}
        </div>
      )}
      {isRecurringEligible && (
        <div className="space-y-4 border border-line-soft bg-slate-50/60 rounded-xl p-4">
          <label className="flex items-center gap-2 text-sm font-medium text-ink-2 cursor-pointer">
            <input
              type="checkbox"
              checked={recurringInvestment}
              onChange={(e) => setRecurringInvestment(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Set up as a recurring investment (SIP)
          </label>
          {recurringInvestment && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="SIP Amount (per installment)">
                  <input
                    type="number"
                    step="any"
                    value={sipAmount}
                    onChange={(e) => setSipAmount(e.target.value)}
                    className={inputClass}
                    placeholder="e.g. 10000"
                  />
                </Field>
                <Field label="Frequency">
                  <CustomSelect
                    value={sipFrequency}
                    onChange={(v) => setSipFrequency(v as 'monthly' | 'quarterly')}
                    className={inputClass}
                    options={[
                      { value: 'monthly', label: 'Monthly' },
                      { value: 'quarterly', label: 'Quarterly' },
                    ]}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Start Date">
                  <DateInput
                    value={startDate}
                    onChange={(v) => setStartDate(v)}
                    className={inputClass}
                  />
                </Field>
                <Field label="SIP Date (day of month)">
                  <input
                    type="number"
                    min={1}
                    max={31}
                    step={1}
                    value={sipDay}
                    onChange={(e) => setSipDay(e.target.value)}
                    className={inputClass}
                    placeholder="e.g. 5"
                  />
                </Field>
              </div>
              {stockSipProgress && (
                <p className="text-xs text-slate-500">
                  {stockSipProgress.installmentsElapsed > 0
                    ? `${stockSipProgress.installmentsElapsed} installment${stockSipProgress.installmentsElapsed === 1 ? '' : 's'} due since start`
                    : 'No installments due yet'}
                  {stockSipProgress.nextInstallmentDate && ` · Next due ${formatDate(stockSipProgress.nextInstallmentDate)}`}
                </p>
              )}
              <p className="text-xs text-slate-600">
                This just tracks your plan and reminds you when the next installment is due — log
                each actual purchase under "Purchases" below once you invest, so quantity and
                average cost stay accurate.
              </p>
            </>
          )}
        </div>
      )}
      {isUnitTracked && heldInAccountField}
      {SIP_CLASSES.has(assetClass) && (
        <div className="space-y-4 border border-line-soft bg-slate-50/60 rounded-xl p-4">
          <Field label="Fund Name / Symbol (for live price)">
            <div className="relative">
              <input
                value={fundQuery}
                onChange={(e) => {
                  fundQueryTouched.current = true;
                  setFundQuery(e.target.value);
                  if (fundIsLinked) setSymbol(''); // typing again un-links the previous match
                  setMatchedFundName(null);
                }}
                onFocus={() => fundSuggestions.length > 0 && setFundSearchOpen(true)}
                onBlur={() => setTimeout(() => setFundSearchOpen(false), 150)}
                className={`${inputClass} ${fundIsLinked ? 'pr-9' : ''}`}
                placeholder="Start typing a fund name, e.g. HDFC Flexicap"
                autoComplete="off"
                title={fundQuery}
              />
              {fundSearchLoading && (
                <Loader2
                  size={16}
                  className="animate-spin text-slate-600 absolute right-3 top-1/2 -translate-y-1/2"
                />
              )}
              {!fundSearchLoading && fundIsLinked && (
                <CheckCircle2
                  size={16}
                  className="text-emerald-500 absolute right-3 top-1/2 -translate-y-1/2"
                />
              )}
              {fundSearchOpen && fundSuggestions.length > 0 && (
                <div className="absolute z-10 mt-1 w-full max-h-64 overflow-auto bg-surface border border-line rounded-lg shadow-lg">
                  {fundSuggestions.map((f) => (
                    <button
                      key={f.schemeCode}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => selectFund(f)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-brand-50 border-b border-line-soft last:border-0"
                    >
                      {f.schemeName}
                    </button>
                  ))}
                </div>
              )}
              {fundSearchOpen &&
                !fundSearchLoading &&
                fundSuggestions.length === 0 &&
                fundQuery.trim() === fundSearchedQuery &&
                fundQuery.trim().length >= 3 && (
                  <div className="absolute z-10 mt-1 w-full bg-surface border border-line rounded-lg shadow-lg px-3 py-2 text-sm">
                    {fundSearchFailed ? (
                      <span className="text-red-500">
                        Couldn't reach the fund search — check your connection, or restart the dev
                        server if you just updated the app.
                      </span>
                    ) : (
                      <span className="text-slate-600">
                        No funds matched "{fundSearchedQuery}". Try the AMC name alone, e.g. "HDFC".
                      </span>
                    )}
                  </div>
                )}
            </div>
            {fundIsLinked ? (
              <p className="text-xs text-emerald-600 mt-1 flex items-center gap-1">
                Linked to {matchedFundName ?? 'this fund'} — Current Value updates automatically.{' '}
                <button type="button" onClick={unlinkFund} className="text-slate-600 hover:text-slate-600 underline">
                  unlink
                </button>
              </p>
            ) : (
              <p className="text-xs text-slate-600 mt-1 flex items-center gap-1">
                <Link2Off size={12} /> Not linked yet — pick a fund from the list to track its live NAV.
              </p>
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="SIP Amount (per installment)">
              <input
                type="number"
                step="any"
                value={sipAmount}
                onChange={(e) => setSipAmount(e.target.value)}
                className={inputClass}
                placeholder="5000"
              />
            </Field>
            <Field label="Frequency">
              <CustomSelect
                value={sipFrequency}
                onChange={(v) => setSipFrequency(v as 'monthly' | 'quarterly')}
                className={inputClass}
                options={[
                  { value: 'monthly', label: 'Monthly' },
                  { value: 'quarterly', label: 'Quarterly' },
                ]}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start Date">
              <DateInput
                value={startDate}
                onChange={(v) => setStartDate(v)}
                className={inputClass}
              />
            </Field>
            <Field label="SIP Date (day of month)">
              <input
                type="number"
                min={1}
                max={31}
                step={1}
                value={sipDay}
                onChange={(e) => setSipDay(e.target.value)}
                className={inputClass}
                placeholder="e.g. 5"
              />
            </Field>
          </div>
          {sipProgress && sipProgress.installmentsElapsed > 0 && (
            <p className="text-xs text-slate-500">
              Invested so far:{' '}
              <span className="font-semibold text-brand-700">
                {formatPreciseCurrency(sipProgress.totalInvested, currency)}
              </span>{' '}
              ({sipProgress.installmentsElapsed} installment
              {sipProgress.installmentsElapsed === 1 ? '' : 's'} since start — updates automatically)
            </p>
          )}
        </div>
      )}
      {isSip && heldInAccountField}
      {isEpf && (
        <EpfSection
          value={epf}
          onChange={(next: EpfDetails) => {
            // Editing a balance hands Current Value back to the passbook total.
            if (next.employeeBalance !== epf.employeeBalance || next.employerBalance !== epf.employerBalance) {
              valueTouchedRef.current = false;
            }
            setEpf(next);
          }}
          currency={currency}
          interestRate={interestRate}
          onInterestRateChange={setInterestRate}
        />
      )}
      {isPpf && (
        <PpfSection
          value={ppf}
          onChange={setPpf}
          currency={currency}
          interestRate={interestRate}
          onInterestRateChange={setInterestRate}
          institution={institution}
          onInstitutionChange={setInstitution}
        />
      )}
      {isProperty && (
        <PropertySection
          value={property}
          onChange={setProperty}
          currency={currency}
          assetValue={Number(value) || 0}
          loans={allLiabilities}
        />
      )}
      {isDepositLike && (
        <div className="space-y-4 border border-line-soft bg-slate-50/60 rounded-xl p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bank / Institution">
              <input
                value={institution}
                onChange={(e) => setInstitution(e.target.value.toUpperCase())}
                className={`${inputClass}`}
                placeholder="e.g. HDFC Bank"
              />
            </Field>
            <Field label="Interest Rate (%)">
              <input
                type="number"
                step="any"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                className={inputClass}
                placeholder="7.10"
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start Date">
              <DateInput
                value={startDate}
                onChange={(v) => setStartDate(v)}
                className={inputClass}
              />
            </Field>
            <Field label="Maturity Date">
              <DateInput
                value={maturityDate}
                min={startDate || undefined}
                onChange={(v) => setMaturityDate(v)}
                className={`${inputClass} ${maturityBeforeStart ? errorInputClass : ''}`}
              />
              {maturityBeforeStart && <p className={errorTextClass}>Maturity date must be after the start date.</p>}
            </Field>
          </div>
          {RECURRING_DEPOSIT_CLASSES.has(assetClass) && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Monthly Installment">
                <input
                  type="number"
                  step="any"
                  value={monthlyInstallment}
                  onChange={(e) => setMonthlyInstallment(e.target.value)}
                  className={inputClass}
                  placeholder="0"
                />
              </Field>
            </div>
          )}
          {estimatedMaturityValue !== undefined && (
            <p className="text-xs text-slate-500">
              Maturity amount:{' '}
              <span className="font-semibold text-brand-700">
                {formatPreciseCurrency(estimatedMaturityValue, currency)}
              </span>{' '}
              <InfoTip>Quarterly-compounded estimate over the full term from start date to maturity date — actual payout may vary.</InfoTip>
            </p>
          )}
        </div>
      )}
      {assetClass === 'esop_rsu' && (
        <EsopSection
          value={esop}
          onChange={setEsop}
          currency={currency}
          onApplyValue={(amount, units) => {
            valueTouchedRef.current = true;
            setValue(amount.toFixed(2));
            if (!quantity) setQuantity(String(units));
          }}
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field required={!isSip && !isDepositLike && !ppfAuto && !propertyValueAuto} label={isSip || ppfAuto || propertyValueAuto ? 'Current Value (auto)' : (isDepositLike ? 'Maturity Amount (auto)' : 'Current Value')} hint={
          isUnitTracked && !symbol.trim()
            ? "Add a Symbol above for a live price, or enter today's value here manually."
            : isSip && fundIsLinked && !liveValueLoading && !liveValueError
              ? "Calculated from the fund's live NAV × units bought each installment."
              : undefined
        }>
          {isSip ? (
            <div className="relative">
              <input
                type="text"
                readOnly
                value={
                  liveValueLoading
                    ? 'Calculating…'
                    : value
                      ? formatPreciseCurrency(Number(value), currency)
                      : '—'
                }
                className={`${inputClass} bg-slate-50 text-slate-600 cursor-not-allowed`}
              />
              {liveValueLoading && (
                <Loader2
                  size={16}
                  className="animate-spin text-slate-600 absolute right-3 top-1/2 -translate-y-1/2"
                />
              )}
            </div>
          ) : ppfAuto || propertyValueAuto ? (
            <input
              type="text"
              readOnly
              value={value ? formatPreciseCurrency(Number(value), currency) : '—'}
              className={`${inputClass} bg-slate-50 text-slate-600 cursor-not-allowed`}
            />
          ) : isDepositLike ? (
            <div className="relative">
              <input
                type="text"
                readOnly
                value={
                  estimatedMaturityValue
                    ? formatPreciseCurrency(estimatedMaturityValue, currency)
                    : '—'
                }
                className={`${inputClass} bg-slate-50 text-slate-600 cursor-not-allowed`}
              />
            </div>
          ) : (
            <input
              type="number"
              step="any"
              value={value}
              onChange={(e) => {
                valueTouchedRef.current = true;
                setValue(e.target.value);
              }}
              className={`${inputClass} ${attemptedSubmit && valueMissing ? errorInputClass : ''}`}
              placeholder="0"
            />
          )}
          {isWeightTracked && (
            <p className="text-xs text-slate-600 mt-1">
              Defaults to total amount paid ({formatPreciseCurrency(totalPurchaseAmount, currency)}) — edit if today's market value is different.
            </p>
          )}
          {isSip && !fundIsLinked && !liveValueLoading && (
            <p className="text-xs text-slate-600 mt-1">Link a fund above for a live value — using amount invested so far for now.</p>
          )}
          {isSip && liveValueError && (
            <p className={errorTextClass}>Couldn't fetch this fund's live NAV — using amount invested so far instead.</p>
          )}
          {isEquityLive && equityLiveLoading && (
            <p className="text-xs text-slate-600 mt-1 flex items-center gap-1">
              <Loader2 size={12} className="animate-spin" /> Fetching live price for "{symbol.trim()}"…
            </p>
          )}
          {isEquityLive && !equityLiveLoading && equityLiveError && (
            <p className={errorTextClass}>
              Couldn't fetch a live price for "{symbol.trim()}" — enter the current value manually.
            </p>
          )}
          {isDepositLike && (
            <p className="text-xs text-slate-600 mt-1">Auto-calculated using quarterly compound interest formula</p>
          )}
          {ppfAuto && (
            <p className="text-xs text-slate-600 mt-1">Worked out from your passbook balance and deposits above, using PPF's own interest rules.</p>
          )}
          {propertyValueAuto && (
            <p className="text-xs text-slate-600 mt-1">Worked out from your area × rate per sq ft and ownership share above. Switch "Value comes from" to type it yourself.</p>
          )}
          {isProperty && !propertyValueAuto && (
            <p className="text-xs text-slate-600 mt-1">Your share of what the property would sell for today.</p>
          )}
          {!isSip && !isDepositLike && attemptedSubmit && valueMissing && <p className={errorTextClass}>Current Value is required.</p>}
        </Field>
        <Field
          required={isDepositLike}
          label={
            SIP_CLASSES.has(assetClass)
              ? 'Initial Investment Amount'
              : isDepositLike
                ? 'Invested Amount'
              : ppfAuto
                ? 'Invested (auto, from deposits)'
              : propertyInvestedAuto
                ? 'Invested (auto, total cost)'
              : isWeightTracked || isUnitTracked
                ? 'Invested (auto, from purchases)'
                : 'Invested (optional)'
          }
        >
          <input
            type="number"
            step="any"
            value={isDepositLike ? value : investedValue}
            readOnly={isWeightTracked || isUnitTracked || ppfAuto || propertyInvestedAuto}
            onChange={(e) => {
              if (isDepositLike) {
                valueTouchedRef.current = true;
                setValue(e.target.value);
              } else if (!isWeightTracked && !isUnitTracked && !ppfAuto && !propertyInvestedAuto) {
                setInvestedValue(e.target.value);
              }
            }}
            className={`${inputClass} ${(isWeightTracked || isUnitTracked || ppfAuto || propertyInvestedAuto) && !isDepositLike ? 'bg-slate-50 text-slate-600 cursor-not-allowed' : ''} ${isDepositLike && attemptedSubmit && valueMissing ? errorInputClass : ''}`}
            placeholder={SIP_CLASSES.has(assetClass) ? '0' : isDepositLike ? '0' : 'Auto: Qty × Avg'}
          />
          {isDepositLike && (
            <p className="text-xs text-slate-600 mt-1">Principal/Initial deposit amount</p>
          )}
          {isDepositLike && attemptedSubmit && valueMissing && <p className={errorTextClass}>Invested Amount is required.</p>}
        </Field>
      </div>
      <LivePreview
        currency={currency}
        value={Number(value) || 0}
        invested={
          costBasisForPreview
        }
        quantity={isUnitTracked || isWeightTracked ? netShareQty : undefined}
        earliestDate={earliestDateForPreview}
        targetPrice={Number(targetPrice) || undefined}
        stopLossPrice={Number(stopLossPrice) || undefined}
        showReturns={!isDepositLike}
      />
      {FUND_DETAIL_CLASSES.has(assetClass) && <FundDetailsSection value={fundDetails} onChange={setFundDetails} />}
      {isUnitTracked && !isSip && (
        <PriceLevelsSection
          currency={currency}
          targetPrice={targetPrice}
          stopLossPrice={stopLossPrice}
          onChange={(p) => {
            if (p.targetPrice !== undefined) setTargetPrice(p.targetPrice);
            if (p.stopLossPrice !== undefined) setStopLossPrice(p.stopLossPrice);
          }}
        />
      )}
      <button
        type="button"
        onClick={() => setShowMoreDetails((v) => !v)}
        className="flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-700"
      >
        {showMoreDetails ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        {showMoreDetails ? 'Hide details' : 'Show details'}
      </button>
      {showMoreDetails && (
        <div className="space-y-4 border-t border-line-soft pt-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Geography">
              <CustomSelect
                value={geography}
                onChange={setGeography}
                className={`${inputClass} bg-surface text-ink-2`}
                placeholder="—"
                options={GEOGRAPHY_OPTIONS.map((g) => ({ value: g.value as string, label: g.label }))}
              />
            </Field>
            <Field label="Sub-class">
              <input
                value={subClass}
                onChange={(e) => setSubClass(e.target.value)}
                className={inputClass}
                placeholder="e.g. Large Cap, SGB..."
              />
            </Field>
          </div>
          <FieldGroup label="Tags">
            <div className="min-h-[38px] flex flex-wrap gap-1.5 items-center px-2.5 py-1.5 rounded-lg border border-line bg-surface focus-within:ring-2 focus-within:ring-brand-500">
              {tags.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 text-ink-2 text-xs font-medium px-2 py-1 rounded-md"
                >
                  {t}
                  <button
                    type="button"
                    onClick={() => setTags((prev) => prev.filter((x) => x !== t))}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
              <input
                value={tagDraft}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v.endsWith(',')) addTag(v.slice(0, -1));
                  else setTagDraft(v);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addTag(tagDraft);
                  } else if (e.key === 'Backspace' && !tagDraft && tags.length) {
                    setTags((prev) => prev.slice(0, -1));
                  }
                }}
                onBlur={() => tagDraft && addTag(tagDraft)}
                className="flex-1 min-w-[90px] bg-transparent text-sm outline-none placeholder:text-slate-400"
                placeholder="e.g. long-term, swing-trade, tech…"
              />
            </div>
            <p className="text-xs text-slate-400 mt-1">Press Enter or comma to add · spaces become hyphens</p>
          </FieldGroup>
          <Field label="Notes">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className={`${inputClass} resize-none`}
              placeholder="Optional notes..."
            />
          </Field>
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={excludeFromAllocation}
              onChange={(e) => setExcludeFromAllocation(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <EyeOff size={14} className="text-slate-500" /> Exclude from allocation
                <InfoTip>Still counts toward net worth, but ignored in allocation % and recommendations.</InfoTip>
              </div>
            </div>
          </label>
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={emergencyFund}
              onChange={(e) => setEmergencyFund(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-medium text-ink">
                <AlertTriangle size={14} className="text-slate-500" /> Part of emergency fund
                <InfoTip>Tag the holdings you actually earmark for emergencies.</InfoTip>
              </div>
            </div>
          </label>
        </div>
      )}
      {attemptedSubmit && hasErrors && (
        <p data-save-error className="text-sm text-red-600 text-center">
          Please fix the highlighted field{errorCount > 1 ? 's' : ''} before saving.
        </p>
      )}
      {onClose ? (
        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-ink-2 py-2.5 rounded-lg text-base font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving}
            aria-busy={saving}
            style={{ touchAction: 'manipulation' }}
            className="inline-flex items-center justify-center gap-2 h-11 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors flex-1 bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-80 disabled:cursor-wait"
          >
            {saving && <Loader2 size={16} className="animate-spin" />}
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={submit}
          disabled={saving}
          aria-busy={saving}
          style={{ touchAction: 'manipulation' }}
          className="inline-flex items-center justify-center gap-2 h-11 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors w-full bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-80 disabled:cursor-wait"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          {saving ? 'Saving…' : 'Save Asset'}
        </button>
      )}
      </div>
    </div>
  );
}

function LiabilitiesTab({
  tab,
  setTab,
  onAdd,
}: {
  tab: Tab;
  setTab: (t: Tab) => void;
  onAdd: () => void;
}) {
  const allLiabilities = useLiabilitiesStore((s) => s.liabilities);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const liabilities = activeProfileId
    ? allLiabilities.filter((l) => l.profileId === activeProfileId)
    : allLiabilities;
  const user = useAuthStore((s) => s.user);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Liability | null>(null);
  useModalBackClose(modalOpen, () => setModalOpen(false));
  const [pendingDelete, setPendingDelete] = useState<Liability | null>(null);
  // Keep the open "Edit Liability" screen across a browser refresh (?editliab=<id>).
  useUrlRestore('editliab', modalOpen ? editing : null, liabilities, (l) => {
    setEditing(l);
    setModalOpen(true);
  });

  const handleDelete = async (id: string) => {
    if (!user) return;
    try {
      const original = allLiabilities.find((l) => l.id === id);
      await removeDoc(user, 'liabilities', id);
      if (original) {
        toast.undo('Liability deleted', () => {
          void upsertDoc(user, 'liabilities', original).catch(() => toast.error('Could not restore the liability.'));
        });
      }
    } catch (err) {
      console.error('Failed to delete liability', err);
      toast.error('Could not delete this liability. Please check your connection and try again.');
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    await handleDelete(pendingDelete.id);
    setPendingDelete(null);
  };

  const handleSave = async (liability: Liability) => {
    if (!user) return;
    try {
      await upsertDoc(user, 'liabilities', liability);
      setModalOpen(false);
    } catch (err) {
      console.error('Failed to save liability', err);
      toast.error('Could not save this liability. Please check your connection and try again.');
    }
  };

  // Edit Liability is a normal page inside the content area (like Edit Asset), not an overlay.
  if (modalOpen && editing) {
    return (
      <div className="animate-detail-in">
        <LiabilityDetailsForm
          key={editing.id}
          initial={editing}
          onSave={handleSave}
          onClose={() => setModalOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Liabilities"
        description={
          <HeaderPills
            pills={[
              { value: liabilities.length, label: 'active' },
              { value: formatPreciseCurrency(liabilities.reduce((s, l) => s + l.outstanding, 0)), label: 'outstanding', tone: 'red' },
            ]}
          />
        }
        actions={
          <Button onClick={onAdd} leftIcon={<Plus size={16} />} className="w-full sm:w-auto">
            Add liability
          </Button>
        }
      />

      <TabNav tab={tab} setTab={setTab} />

      <Card padding="none" className="overflow-hidden">
        {liabilities.length === 0 ? (
          <EmptyState
            icon={<Banknote size={18} />}
            title="No liabilities tracked"
            description="Add loans or credit lines to see your true net worth."
            action={
              <Button onClick={onAdd} leftIcon={<Plus size={16} />}>
                Add liability
              </Button>
            }
          />
        ) : (
          <TableContainer>
            <Table className="sm:min-w-[720px]">
              <THead>
                <tr>
                  <Th>Name</Th>
                  <Th className="hidden sm:table-cell">Type</Th>
                  <Th align="right">Outstanding</Th>
                  <Th align="right" className="hidden sm:table-cell">EMI</Th>
                  <th className="w-20 sm:w-24" aria-hidden="true" />
                </tr>
              </THead>
              <TBody>
                {liabilities.map((l) => (
                  <tr key={l.id} className="border-b border-line-soft last:border-b-0 transition-colors hover:bg-surface-hover/70">
                    <Td className="font-medium">
                      {l.name}
                      <span className="mt-0.5 block text-xs font-normal text-muted sm:hidden">
                        {l.liabilityClass ? LIABILITY_CLASS_LABELS[l.liabilityClass] : '—'}
                        {l.emi ? ` · EMI ${formatPreciseCurrency(l.emi, l.currency)}` : ''}
                      </span>
                    </Td>
                    <Td className="hidden text-muted sm:table-cell">{l.liabilityClass ? LIABILITY_CLASS_LABELS[l.liabilityClass] : '—'}</Td>
                    <Td numeric>{formatPreciseCurrency(l.outstanding, l.currency)}</Td>
                    <Td numeric className="hidden text-muted font-normal sm:table-cell">
                      {l.emi ? formatPreciseCurrency(l.emi, l.currency) : '—'}
                    </Td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1 justify-end">
                        <IconButton
                          label="Edit liability"
                          size="sm"
                          onClick={() => {
                            setEditing(l);
                            setModalOpen(true);
                          }}
                        >
                          <Pencil size={15} />
                        </IconButton>
                        <IconButton
                          label="Delete liability"
                          size="sm"
                          onClick={() => setPendingDelete(l)}
                          className="hover:!text-negative hover:!bg-negative-soft"
                        >
                          <Trash2 size={15} />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </TBody>
            </Table>
          </TableContainer>
        )}
      </Card>

      <ConfirmDeleteModal
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        title="Delete this liability?"
        description={<>This will permanently delete <strong>{pendingDelete?.name}</strong>. This can't be undone.</>}
      />
    </div>
  );
}


/**
 * Edit Asset for a stock held by several household profiles.
 * The profile circles pick whose purchases you are looking at:
 *  - a profile: only that profile's own holding, fully editable (edit, add purchase, delete);
 *  - All profiles (common): every purchase of the stock, with the weighted average. Read-only.
 */
function ProfileScopedAssetEdit({
  editing,
  allAssets,
  onSave,
  onClose,
  onDeleteHolding,
  addPurchaseOnOpen,
}: {
  editing: Asset;
  allAssets: Asset[];
  onSave: (a: Asset) => void | Promise<void>;
  onClose: () => void;
  onDeleteHolding: (id: string) => void | Promise<void>;
  addPurchaseOnOpen: boolean;
}) {
  const profiles = useHouseholdProfilesStore((s) => s.profiles);
  const accountPhoto = useAvatarUrl();
  const privacyMode = useUiStore((s) => s.privacyMode);
  const members = useMemo(
    () => sameStockHoldings(editing, allAssets).filter((m) => !m.combinedFrom && !!m.profileId),
    [editing, allAssets]
  );
  const byProfile = useMemo(() => new Map(members.map((m) => [m.profileId as string, m])), [members]);
  const [sel, setSel] = useState<string>(editing.combinedFrom ? 'all' : (editing.profileId ?? 'all'));
  const [pendingAdd, setPendingAdd] = useState(addPurchaseOnOpen);
  const [seed, setSeed] = useState<Asset | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const current = sel === 'all' ? undefined : byProfile.get(sel);
  const selProfile = profiles.find((p) => p.id === sel);
  const base = members[0] ?? editing;
  const mask = (v: string) => (privacyMode ? PRIVACY_DOTS : v);

  const choose = (id: string) => {
    setSeed(null);
    setSel(id);
  };

  const circles = (
    <div className="flex items-center pl-2 pr-1 shrink-0" role="radiogroup" aria-label="Profile">
      {[null, ...profiles].map((p) => {
        const selected = p === null ? sel === 'all' : sel === p.id;
        return (
          <motion.button
            key={p ? p.id : 'all'}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={p ? p.name : 'All profiles (common)'}
            title={p ? p.name : 'All profiles (common)'}
            onClick={() => choose(p ? p.id : 'all')}
            layout
            initial={false}
            animate={{ scale: selected ? 1.12 : 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className={`keep-round tap-scale -ml-2 h-8 w-8 rounded-full border-2 border-surface shrink-0 overflow-hidden flex items-center justify-center text-white ${
              p ? '' : 'bg-slate-400'
            } ${selected ? 'ring-2 ring-brand-600 z-10' : ''}`}
          >
            {p ? (
              <ProfileAvatar profile={p} className="h-full w-full rounded-full text-[12px]" />
            ) : accountPhoto ? (
              <img src={accountPhoto} alt="" className="keep-round h-full w-full rounded-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <Layers size={14} />
            )}
          </motion.button>
        );
      })}
    </div>
  );

  const header = (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          title="Back"
          className="mt-1 h-9 w-9 shrink-0 flex items-center justify-center rounded-full border border-line text-slate-500 hover:text-brand-600 hover:border-brand-600 transition-colors"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0">
          <h2 className="text-2xl font-bold text-ink tracking-tight">Edit Asset</h2>
          <p className="text-muted text-sm mt-0.5 truncate">{base.name}</p>
        </div>
      </div>
      <div className="flex h-9 items-center shrink-0">{circles}</div>
    </div>
  );

  // A profile's own holding, or a fresh one being added for a profile that has none yet.
  const formInitial = current ?? seed;
  if (sel !== 'all' && formInitial) {
    return (
      <div className="space-y-4">
        <AssetDetailsForm
          key={formInitial.id}
          initial={formInitial}
          onSave={onSave}
          onClose={onClose}
          addPurchaseOnOpen={pendingAdd || !!seed}
          profileSwitcher={circles}
        />
        {current && (
          <div className="max-w-[860px]">
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 px-3 py-2 text-sm font-medium"
            >
              <Trash2 size={15} /> Delete {selProfile?.name ?? 'this'} holding
            </button>
          </div>
        )}
        <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this holding?">
          <p className="text-sm text-muted mb-6">
            This will permanently delete <strong>{current?.name}</strong> from <strong>{selProfile?.name}</strong>. Other profiles are not touched.
          </p>
          <div className="flex gap-3">
            <button onClick={() => setConfirmDelete(false)} className="flex-1 border border-line text-slate-600 dark:text-slate-300 py-2.5 rounded-lg text-sm font-medium hover:bg-surface-hover">
              Cancel
            </button>
            <button
              onClick={() => {
                setConfirmDelete(false);
                if (current) void onDeleteHolding(current.id);
              }}
              className="flex-1 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-lg text-sm font-medium"
            >
              Delete
            </button>
          </div>
        </Modal>
      </div>
    );
  }

  // A profile that doesn't hold this stock yet.
  if (sel !== 'all') {
    return (
      <div className="space-y-5">
        {header}
        <div className="bg-surface border border-line rounded-2xl p-6 max-w-[860px] space-y-3">
          <p className="text-sm text-ink">
            <strong>{selProfile?.name}</strong> has no purchases of {base.name}.
          </p>
          <button
            type="button"
            onClick={() =>
              setSeed({
                ...base,
                id: newId(),
                profileId: sel,
                quantity: undefined,
                avgCost: undefined,
                investedValue: undefined,
                shareLots: [],
                saleLots: undefined,
                purchaseLots: undefined,
                institution: undefined,
                startDate: undefined,
                notes: undefined,
                value: 0,
                combinedFrom: undefined,
                updatedAt: Date.now(),
              })
            }
            className="inline-flex items-center gap-2 h-10 px-4 text-sm font-medium rounded-lg bg-brand-600 hover:bg-brand-700 text-white"
          >
            <Plus size={15} /> Add purchase for {selProfile?.name}
          </button>
        </div>
      </div>
    );
  }

  // All profiles: every purchase, with the weighted average.
  const rows = members
    .flatMap((m) =>
      buildHoldingLots(m).map((l) => ({
        key: `${m.id}:${l.id}`,
        profile: profiles.find((p) => p.id === m.profileId)?.name ?? 'No profile',
        date: l.date,
        qty: l.qty,
        price: l.price,
        amount: l.amount,
      }))
    )
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const totalQty = rows.reduce((t, r) => t + r.qty, 0);
  const totalAmt = rows.reduce((t, r) => t + r.amount, 0);
  const avg = totalQty > 0 ? totalAmt / totalQty : 0;
  const cur = base.currency;

  return (
    <div className="space-y-5">
      {header}
      <div className="max-w-[860px] space-y-4">
        {pendingAdd && (
          <p className="text-sm rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200/70 dark:border-amber-700/40 px-3 py-2 text-ink-2">
            Pick a profile above to add this purchase to.
          </p>
        )}
        <div className="grid grid-cols-3 gap-3">
          <div>
            <p className="text-xs text-muted">Total quantity</p>
            <p className="text-base font-semibold text-ink">{mask(formatLocaleNumber(totalQty, 'en-IN', { maximumFractionDigits: 4 }))}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Average price</p>
            <p className="text-base font-semibold text-ink">{mask(formatPreciseCurrency(avg, cur))}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Invested</p>
            <p className="text-base font-semibold text-ink">{mask(formatPreciseCurrency(totalAmt, cur))}</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-1.5 pr-3 font-medium">Profile</th>
                <th className="py-1.5 pr-3 font-medium">Date</th>
                <th className="py-1.5 pr-3 font-medium text-right">Qty</th>
                <th className="py-1.5 pr-3 font-medium text-right">Price</th>
                <th className="py-1.5 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t border-line-soft">
                  <td className="py-2 pr-3 text-ink">{r.profile}</td>
                  <td className="py-2 pr-3 text-muted">{r.date ? formatDate(r.date) : '—'}</td>
                  <td className="py-2 pr-3 text-right">{mask(formatLocaleNumber(r.qty, 'en-IN', { maximumFractionDigits: 4 }))}</td>
                  <td className="py-2 pr-3 text-right">{mask(formatPreciseCurrency(r.price, cur))}</td>
                  <td className="py-2 text-right">{mask(formatPreciseCurrency(r.amount, cur))}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-line font-semibold">
                <td className="py-2 pr-3 text-ink" colSpan={2}>Total / average</td>
                <td className="py-2 pr-3 text-right">{mask(formatLocaleNumber(totalQty, 'en-IN', { maximumFractionDigits: 4 }))}</td>
                <td className="py-2 pr-3 text-right">{mask(formatPreciseCurrency(avg, cur))}</td>
                <td className="py-2 text-right">{mask(formatPreciseCurrency(totalAmt, cur))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">
          This is every profile together. Tap a profile above to edit, add or delete only that profile's purchases.
        </p>
        {pendingAdd && (
          <button type="button" onClick={() => setPendingAdd(false)} className="text-xs text-brand-600 hover:underline">
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Shared liability details form. Used for Step 2 of the Add Liability flow
 * (`category`/`initialType` supplied, `onBack` returns to Step 1) and for the
 * Edit Liability modal (`initial` supplied, category/type derived from it).
 */
function LiabilityDetailsForm({
  category,
  initial,
  initialType,
  onBack,
  onClose,
  onSave,
}: {
  category?: CategoryDef<LiabilityClass>;
  initial: Liability | null;
  initialType?: LiabilityClass;
  onBack?: () => void;
  /** Present only on the Edit Liability page: shows the page header with a back arrow on the left. */
  onClose?: () => void;
  onSave: (l: Liability) => void;
}) {
  const startClass: LiabilityClass = initial?.liabilityClass ?? initialType ?? 'other_liability';
  const effectiveCategory = category ?? LIABILITY_CLASS_TO_CATEGORY[startClass];

  const [name, setName] = useState(initial?.name ?? '');
  const [liabilityClass, setLiabilityClass] = useState<LiabilityClass>(startClass);
  const [lender, setLender] = useState(initial?.lender ?? '');
  const [outstanding, setOutstanding] = useState(initial?.outstanding?.toString() ?? '');
  const [emi, setEmi] = useState(initial?.emi?.toString() ?? '');
  const [interestRate, setInterestRate] = useState(initial?.interestRate?.toString() ?? '');
  const [startDate, setStartDate] = useState(initial?.startDate ?? '');
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? '');
  const [currency, setCurrency] = useState(initial?.currency ?? 'INR');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [loanDetails, setLoanDetails] = useState<LoanDetails>(initial?.loanDetails ?? {});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const isCreditCard = liabilityClass === 'credit_card';
  const isLoc = liabilityClass === 'line_of_credit';

  const submit = () => {
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) nextErrors.name = 'Name is required.';
    if (!outstanding || Number.isNaN(Number(outstanding))) nextErrors.outstanding = 'Enter a valid amount.';
    else if (Number(outstanding) < 0) nextErrors.outstanding = 'Cannot be negative.';
    if (interestRate && (Number.isNaN(Number(interestRate)) || Number(interestRate) < 0))
      nextErrors.interestRate = 'Enter a valid rate.';
    if (startDate && dueDate && dueDate < startDate) nextErrors.dueDate = 'Due date must be after start date.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || saving) return;

    setSaving(true);
    try {
      onSave({
        // Keep what this form doesn't edit (household profile, card colour / icon, last 4 digits…).
        ...(initial ?? {}),
        id: initial?.id ?? newId(),
        name,
        liabilityClass,
        outstanding: Number(outstanding),
        emi: emi ? Number(emi) : undefined,
        currency,
        lender: lender || undefined,
        interestRate: interestRate ? Number(interestRate) : undefined,
        startDate: startDate || undefined,
        dueDate: dueDate || undefined,
        notes: notes || undefined,
        loanDetails: isLoanKind(liabilityClass) && Object.keys(loanDetails).length > 0 ? loanDetails : undefined,
        updatedAt: Date.now(),
      });
    } finally {
      setSaving(false);
    }
  };

  const fields = (
    <>
      {onBack && !onClose && (
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-brand-600 -mt-1"
        >
          <ArrowLeft size={16} /> Back to liability type
        </button>
      )}
      <Field label="Name" required>
        <input
          value={name}
          onChange={(e) => setName(e.target.value.toUpperCase())}
          className={`${inputClass} ${errors.name ? 'border-red-400' : ''}`}
          placeholder="e.g. Home Loan"
        />
        {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name}</p>}
      </Field>
      {effectiveCategory && effectiveCategory.types.length > 1 ? (
        <Field label={`${effectiveCategory.label} Type`}>
          <CustomSelect
            value={liabilityClass}
            onChange={(v) => setLiabilityClass(v as LiabilityClass)}
            className={inputClass}
            options={effectiveCategory.types.map((t) => ({ value: t.value, label: t.label }))}
          />
        </Field>
      ) : (
        <Field label="Liability Type">
          <p className="text-sm font-medium text-ink-2 border border-line rounded-lg px-3 py-2.5 bg-slate-50">
            {LIABILITY_CLASS_LABELS[liabilityClass]}
          </p>
        </Field>
      )}
      <Field label={isCreditCard ? 'Issuer' : 'Lender'}>
        <input
          value={lender}
          onChange={(e) => setLender(e.target.value)}
          className={inputClass}
          placeholder={isCreditCard ? 'e.g. HDFC Bank' : 'e.g. SBI, or a person\'s name'}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={isCreditCard ? 'Current Outstanding' : isLoc ? 'Amount Drawn' : 'Outstanding Amount'} required>
          <input
            type="number"
            value={outstanding}
            onChange={(e) => setOutstanding(e.target.value)}
            className={`${inputClass} ${errors.outstanding ? 'border-red-400' : ''}`}
            placeholder="0"
          />
          {errors.outstanding && <p className="text-xs text-red-500 mt-1">{errors.outstanding}</p>}
        </Field>
        <Field label="Currency">
          <CurrencySelect value={currency} onChange={setCurrency} className={inputClass} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={isCreditCard ? 'Minimum Due (optional)' : isLoc ? 'Monthly Payment (optional)' : 'Monthly EMI (optional)'}>
          <input type="number" value={emi} onChange={(e) => setEmi(e.target.value)} className={inputClass} placeholder="0" />
        </Field>
        <Field label="Interest Rate % (optional)">
          <input
            type="number"
            value={interestRate}
            onChange={(e) => setInterestRate(e.target.value)}
            className={`${inputClass} ${errors.interestRate ? 'border-red-400' : ''}`}
            placeholder="0"
          />
          {errors.interestRate && <p className="text-xs text-red-500 mt-1">{errors.interestRate}</p>}
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={isLoc ? 'Limit Start Date (optional)' : 'Start Date (optional)'}>
          <DateInput value={startDate} onChange={setStartDate} className={inputClass} />
        </Field>
        <Field label={isCreditCard ? 'Due Date (optional)' : isLoc ? 'Limit Expiry / Review Date (optional)' : liabilityClass === 'other_liability' ? 'Due Date (optional)' : 'Maturity / Due Date (optional)'}>
          <DateInput value={dueDate} onChange={setDueDate} className={`${inputClass} ${errors.dueDate ? 'border-red-400' : ''}`} />
          {errors.dueDate && <p className="text-xs text-red-500 mt-1">{errors.dueDate}</p>}
        </Field>
      </div>
      <Field label="Notes (optional)">
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={`${inputClass} min-h-[72px] py-2`}
          placeholder="Any additional details"
        />
      </Field>
      {isLoanKind(liabilityClass) && (
        <LoanInsights
          kind={liabilityClass}
          outstanding={Number(outstanding) || 0}
          rate={Number(interestRate) || 0}
          emi={Number(emi) || 0}
          startDate={startDate || undefined}
          dueDate={dueDate || undefined}
          currency={currency}
          details={loanDetails}
          onChange={setLoanDetails}
          onUseEmi={(v) => setEmi(String(v))}
          onUseOutstanding={(v) => setOutstanding(String(v))}
          onUseRate={(v) => setInterestRate(String(v))}
        />
      )}
      {!onClose && (
        <button
          onClick={submit}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 text-sm font-medium rounded-lg transition-colors w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white"
        >
          {saving ? 'Saving...' : 'Save Liability'}
        </button>
      )}
    </>
  );

  if (!onClose) return <div className="space-y-4">{fields}</div>;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Liabilities"
            title="Back to Liabilities"
            className="mt-1 h-9 w-9 shrink-0 flex items-center justify-center rounded-full border border-line text-slate-500 hover:text-brand-600 hover:border-brand-600 transition-colors"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-ink tracking-tight">Edit Liability</h2>
            <p className="text-muted text-sm mt-0.5">{LIABILITY_CLASS_LABELS[liabilityClass] ?? liabilityClass}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={submit}
          disabled={saving}
          aria-label="Save liability"
          title="Save"
          className="h-9 w-9 shrink-0 flex items-center justify-center rounded-full bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white shadow-sm transition-colors"
        >
          <Save size={16} />
        </button>
      </div>
      <div className="bg-surface border border-line rounded-2xl p-4 sm:p-6 space-y-4 max-w-[860px]">{fields}</div>
    </div>
  );
}

/** "2026-09" -> "Sep 2026" */
function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return formatLocaleDate(new Date(y, m - 1, 1), 'en-IN', { month: 'short', year: 'numeric' });
}

function NetWorthTab({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const user = useAuthStore((s) => s.user);
  const assets = useAssetsStore((s) => s.assets);
  const liabilities = useLiabilitiesStore((s) => s.liabilities);
  const privacyMode = useUiStore((s) => s.privacyMode);
  const assetsServerConfirmed = useSyncStatusStore((s) => s.assetsServerConfirmed);
  const liabilitiesServerConfirmed = useSyncStatusStore((s) => s.liabilitiesServerConfirmed);
  // Same reasoning as Dashboard.tsx's wealthDataKnown: trust a `0` total
  // only once we know it's real (already have items, or the server has
  // actually confirmed both collections) rather than just an offline cache
  // that hasn't loaded yet — otherwise this briefly flashes ₹0 for
  // everyone on first paint, worse on a slower mobile connection.
  const wealthDataKnown =
    assets.length > 0 || liabilities.length > 0 || (assetsServerConfirmed && liabilitiesServerConfirmed);

  // Use the live-resolved value (same as Dashboard / the holdings list), not
  // the stored `asset.value` — which only changes on a full edit-and-save, so
  // Buy More / Resume SIP wouldn't show up here.
  const livePrices = useLivePricesStore((s) => s.prices);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const liveGoldPricePerGram = useLivePricesStore((s) => s.goldPricePerGram);
  // Fully sold-out holdings are no longer part of the portfolio. The automatic daily
  // history and the Overview already skip them, so this page must too — otherwise the
  // cards here disagree with the chart (and "Take Snapshot" would record a wrong point).
  const totalAssets = assets
    .filter((a) => !isFullySold(a))
    .reduce((s, a) => s + resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram).value, 0);
  const totalLiabilities = liabilities.reduce((s, l) => s + l.outstanding, 0);
  const netWorth = totalAssets - totalLiabilities;
  const debtRatio = totalAssets > 0 ? (totalLiabilities / totalAssets) * 100 : 0;

  const snapshots = useSnapshotsStore((s) => s.snapshots);
  const today = toIsoDate();
  const todaysSnapshot = snapshots.find((s) => s.date === today);

  const sortedAsc = useMemo(() => {
    const sorted = [...snapshots].sort((a, b) => a.date.localeCompare(b.date));
    // Collapse same-day duplicates down to the latest save, same as the
    // Overview chart, so re-taking a snapshot mid-day never draws a
    // misleading near-vertical jump or repeats an x-axis label.
    const byDate = new Map<string, Snapshot>();
    for (const s of sorted) byDate.set(s.date, s);
    return [...byDate.values()];
  }, [snapshots]);

  // Today's live numbers (the same ones as the cards above), once they are trustworthy.
  const liveSnap = useMemo<Snapshot | null>(
    () =>
      sortedAsc.length > 0 && wealthDataKnown
        ? { id: 'live-today', date: today, netWorth, totalAssets, totalLiabilities }
        : null,
    [sortedAsc, wealthDataKnown, today, netWorth, totalAssets, totalLiabilities]
  );
  // Saved snapshots without the clearly-bad readings (a day or two that jumps far off the line and
  // straight back — e.g. saved while a price had not loaded). Same rule as the Overview chart, so
  // the chart, the high, the best/worst month and the 1D/1W/1M cards all agree with each other.
  // The Snapshot history list below still shows every saved day so a bad one can be deleted.
  const { cleanAsc, spikeIds } = useMemo(() => {
    const withLive = [...sortedAsc.filter((s) => s.date !== today), ...(liveSnap ? [liveSnap] : [])];
    // Every saved day counts, so real highs are not hidden; only a server-estimated Saturday point that
    // its neighbours clearly contradict is left out (it stays in the history list below, flagged).
    const kept = dropBadAutoSnapshots(withLive);
    const keptIds = new Set(kept.map((s) => s.id));
    return {
      cleanAsc: kept.filter((s) => s.id !== 'live-today'),
      spikeIds: new Set(sortedAsc.filter((s) => s.date !== today && !keptIds.has(s.id)).map((s) => s.id)),
    };
  }, [sortedAsc, today, liveSnap]);

  const [range, setRange] = useState<NetWorthRange>('ALL');
  const data = useMemo(() => {
    let base: Snapshot[];
    if (range === 'ALL') base = cleanAsc;
    else {
      const months = range === '3M' ? 3 : range === '6M' ? 6 : 12;
      const cutoff = new Date();
      cutoff.setMonth(cutoff.getMonth() - months);
      const iso = toIsoDate(cutoff);
      base = cleanAsc.filter((s) => s.date >= iso);
    }
    // The line always ends on TODAY'S LIVE numbers (the same ones as the cards above). Before, it
    // stopped at the last saved snapshot, so the chart's latest value could disagree with the
    // Assets / Net worth cards until a new snapshot was taken.
    if (!liveSnap) return base;
    return [...base.filter((s) => s.date !== today), liveSnap];
  }, [cleanAsc, range, liveSnap, today]);

  const historyDesc = useMemo(() => [...sortedAsc].reverse(), [sortedAsc]);

  const first = data[0];
  const last = data[data.length - 1];
  const hasTrend = data.length >= 2;
  const change = hasTrend ? last.netWorth - first.netWorth : 0;
  const changePct = hasTrend && first.netWorth > 0 ? (change / first.netWorth) * 100 : 0;
  // Snapshots are not evenly spaced (some days have none), so the average is per DAY.
  const spanDays = hasTrend
    ? Math.max(1, Math.round((new Date(`${last.date}T00:00:00`).getTime() - new Date(`${first.date}T00:00:00`).getTime()) / 86400000))
    : 1;
  const avgPerDay = hasTrend ? change / spanDays : 0;

  // Which series the chart draws.
  const [metric, setMetric] = useState<'netWorth' | 'totalAssets' | 'totalLiabilities'>('netWorth');
  const metricLabel = metric === 'netWorth' ? 'Net worth' : metric === 'totalAssets' ? 'Assets' : 'Liabilities';
  const metricChange = hasTrend ? last[metric] - first[metric] : 0;
  // For liabilities, going up is the bad direction.
  const metricBad = metric === 'totalLiabilities' ? metricChange > 0 : metricChange < 0;

  // Chart series on a real time axis (x = the date in ms), so spacing = time between snapshots.
  const chartPts = useMemo(() => data.map((d) => ({ t: isoToMs(d.date), v: d[metric] })), [data, metric]);
  const chartX = useMemo(() => {
    if (chartPts.length === 0) return { min: 0, max: 1, ticks: [] as number[] };
    const lo = chartPts[0].t;
    const hi = chartPts[chartPts.length - 1].t;
    // The axis covers the chosen range (3M / 6M / 1Y back from today), not just the span of the
    // saved history, so each button shows a different timeline. With less history than the range,
    // the line simply starts part-way along. "All" runs from the first saved day.
    let rangeStart = lo;
    if (range !== 'ALL') {
      const d = new Date();
      d.setMonth(d.getMonth() - (range === '3M' ? 3 : range === '6M' ? 6 : 12));
      rangeStart = Math.min(lo, isoToMs(toIsoDate(d)));
    }
    const min = lo === hi && rangeStart === lo ? lo - DAY_MS : rangeStart;
    const max = lo === hi ? hi + DAY_MS : hi;
    return { min, max, ticks: niceTimeTicks(min, max, 6) };
  }, [chartPts, range]);
  const chartYDomain = useMemo(() => paddedDomain(chartPts.map((p) => p.v)), [chartPts]);

  // Month-by-month change over the selected range. The first month is measured from the
  // first snapshot (it used to be skipped, so a single month never showed anything).
  const monthly = useMemo(() => {
    if (data.length < 2) return [] as { month: string; delta: number }[];
    const byMonth = new Map<string, number>();
    for (const s of data) byMonth.set(s.date.slice(0, 7), s.netWorth);
    const months = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    let prev = data[0].netWorth;
    return months.map(([month, end]) => {
      const delta = end - prev;
      prev = end;
      return { month, delta };
    });
  }, [data]);
  const bestMonth = useMemo(
    () => (monthly.length ? monthly.reduce((b, m) => (m.delta > b.delta ? m : b)) : null),
    [monthly]
  );
  const worstMonth = useMemo(
    () => (monthly.length > 1 ? monthly.reduce((b, m) => (m.delta < b.delta ? m : b)) : null),
    [monthly]
  );

  // All-time high and how far today is below it.
  // Includes today's live value, so the high can be today (and then "At the high" names today's date).
  const peak = useMemo(() => {
    const pool = liveSnap ? [...cleanAsc, liveSnap] : cleanAsc;
    return pool.length ? pool.reduce((b, s) => (s.netWorth > b.netWorth ? s : b)) : null;
  }, [cleanAsc, liveSnap]);
  const belowPeakPct = peak && peak.netWorth > 0 ? ((netWorth - peak.netWorth) / peak.netWorth) * 100 : 0;

  // Change from today's live net worth versus the last snapshot on or before each date.
  const periodChanges = useMemo(() => {
    if (cleanAsc.length === 0) return [];
    const onOrBefore = (iso: string) => {
      let found: Snapshot | undefined;
      for (const sn of cleanAsc) {
        if (sn.date <= iso) found = sn;
        else break;
      }
      return found;
    };
    // A snapshot only counts as "the value N ago" when it is close to that date. Before, with no
    // snapshot in the last 10 days, 1D and 1W both silently compared against an 11-day-old one.
    const gapDays = (a: string, b: string) => Math.round((isoToMs(a) - isoToMs(b)) / DAY_MS);
    const daysAgo = (n: number) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return d;
    };
    const monthsAgo = (n: number) => {
      const d = new Date();
      d.setMonth(d.getMonth() - n);
      return d;
    };
    // [label, target date, furthest the snapshot may be before it (days)]
    const targets: [string, Date, number][] = [
      ['1D', daysAgo(1), 2],
      ['1W', daysAgo(7), 3],
      ['1M', monthsAgo(1), 7],
      ['3M', monthsAgo(3), 14],
      ['YTD', new Date(new Date().getFullYear() - 1, 11, 31), 14],
      ['1Y', monthsAgo(12), 30],
    ];
    return targets.map(([label, d, tol]) => {
      const iso = toIsoDate(d);
      const base = onOrBefore(iso);
      if (!base || gapDays(iso, base.date) > tol) {
        return { label, delta: undefined as number | undefined, pct: undefined as number | undefined, since: undefined as string | undefined };
      }
      const delta = netWorth - base.netWorth;
      return { label, delta, pct: base.netWorth > 0 ? (delta / base.netWorth) * 100 : undefined, since: base.date as string | undefined };
    });
  }, [cleanAsc, netWorth]);

  const exportHistory = () => {
    exportSheet(
      'net-worth-history',
      historyDesc.map((sn) => ({
        Date: sn.date,
        Assets: Math.round(sn.totalAssets * 100) / 100,
        Liabilities: Math.round(sn.totalLiabilities * 100) / 100,
        'Net worth': Math.round(sn.netWorth * 100) / 100,
        ...Object.fromEntries(
          BREAKDOWN_GROUPS.map((g) => [g.label, Math.round((sn.breakdown?.[g.key] ?? 0) * 100) / 100])
        ),
      }))
    );
  };

  const trackingSinceLabel = sortedAsc[0]
    ? formatLocaleDate(new Date(`${sortedAsc[0].date}T00:00:00`), 'en-IN', { month: 'short', year: 'numeric' })
    : null;

  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Snapshot | null>(null);
  const [deleting, setDeleting] = useState(false);

  const takeSnapshot = async () => {
    if (!user || savingSnapshot) return;
    setSavingSnapshot(true);
    try {
      const snap: Snapshot = {
        id: todaysSnapshot?.id ?? newId(),
        date: today,
        netWorth,
        totalAssets,
        totalLiabilities,
        breakdown: computeBreakdown(assets, livePrices, sipValues, liveGoldPricePerGram),
      };
      await upsertDoc(user, 'snapshots', snap);
    } catch (err) {
      console.error('Failed to save snapshot', err);
      toast.error('Could not save the snapshot. Please check your connection and try again.');
    } finally {
      setSavingSnapshot(false);
    }
  };

  const confirmDeleteSnapshot = async () => {
    if (!user || !pendingDelete) return;
    setDeleting(true);
    try {
      const gone = pendingDelete;
      await removeDoc(user, 'snapshots', gone.id);
      toast.undo('Snapshot deleted', () => void upsertDoc(user, 'snapshots', gone));
      setPendingDelete(null);
    } catch (err) {
      console.error('Failed to delete snapshot', err);
      toast.error('Could not delete this snapshot. Please check your connection and try again.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Net worth"
        description={
          <HeaderPills
            pills={[
              { value: sortedAsc.length, label: sortedAsc.length === 1 ? 'snapshot' : 'snapshots' },
              ...(snapshots.length > 0 ? [{ prefix: 'Tracking since', value: trackingSinceLabel, noDot: true }] : []),
            ]}
          />
        }
        actions={
          <Button variant="primary" size="sm" leftIcon={<Camera size={15} />} loading={savingSnapshot} onClick={takeSnapshot}>
            {todaysSnapshot ? 'Update Snapshot' : 'Take Snapshot'}
          </Button>
        }
      />

      <TabNav tab={tab} setTab={setTab} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <SummaryCard
          label="Assets"
          value={maskPreciseAmount(totalAssets, 'INR', privacyMode)}
          tone="brand"
          loading={!wealthDataKnown}
        />
        <SummaryCard
          label="Liabilities"
          value={maskPreciseAmount(totalLiabilities, 'INR', privacyMode)}
          tone="red"
          loading={!wealthDataKnown}
        />
        <SummaryCard
          label="Net worth"
          value={maskPreciseAmount(netWorth, 'INR', privacyMode)}
          tone="slate"
          loading={!wealthDataKnown}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-3 sm:gap-4">
        <Card padding="lg">
          <CardHeader
            title="Net Worth History"
            description="Values in ₹ INR"
            actions={
              <div className="flex items-center gap-3">
                {last && (
                  <div className="text-right hidden sm:block">
                    <p className="text-xs text-muted">{formatDate(last.date)}</p>
                    <p className="font-numeric text-sm font-semibold text-ink">
                      {privacyMode ? PRIVACY_DOTS : formatPreciseCurrency(last[metric])}
                    </p>
                  </div>
                )}
                {sortedAsc.length >= 2 && (
                  <SegmentedControl<'netWorth' | 'totalAssets' | 'totalLiabilities'>
                    size="sm"
                    value={metric}
                    onChange={setMetric}
                    items={[
                      { key: 'netWorth', label: 'Net' },
                      { key: 'totalAssets', label: 'Assets' },
                      { key: 'totalLiabilities', label: 'Debt' },
                    ]}
                  />
                )}
                {sortedAsc.length >= 2 && (
                  <SegmentedControl<NetWorthRange>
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
                )}
              </div>
            }
          />
          {data.length === 0 ? (
            <EmptyState
              compact
              icon={<Camera size={18} />}
              title="No snapshots yet"
              description="Take your first snapshot to start tracking net worth history."
            />
          ) : (
            <div className="h-[260px] -ml-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartPts} margin={{ top: 12, right: 14, left: 0, bottom: 0 }}>
                  <defs>
                    <AreaGradient id="nwFill" color={metricBad ? chart.negative : chart.primary} />
                  </defs>
                  <CartesianGrid stroke={chart.grid} strokeDasharray="2 6" vertical={false} />
                  <XAxis
                    dataKey="t"
                    type="number"
                    scale="time"
                    domain={[chartX.min, chartX.max]}
                    ticks={chartX.ticks}
                    tickFormatter={makeTickFormatter(chartX.min, chartX.max)}
                    tick={chart.tick}
                    axisLine={false}
                    tickLine={false}
                    tickMargin={8}
                    padding={{ left: 4, right: 12 }}
                  />
                  <YAxis
                    tickFormatter={(v: number) => (privacyMode ? PRIVACY_DOTS : formatAxisAmount(v))}
                    tick={chart.tick}
                    axisLine={false}
                    tickLine={false}
                    width={56}
                    domain={chartYDomain}
                    tickCount={5}
                  />
                  <Tooltip
                    cursor={{ stroke: metricBad ? chart.negative : chart.primary, strokeWidth: 1, strokeDasharray: '3 4', strokeOpacity: 0.6 }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as { t: number; v: number };
                      const first0 = chartPts[0];
                      const d = pt.v - first0.v;
                      const pct = first0.v > 0 ? (d / first0.v) * 100 : undefined;
                      return (
                        <ChartTooltipCard
                          dateMs={pt.t}
                          label={metricLabel}
                          color={metricBad ? chart.negative : chart.primary}
                          value={privacyMode ? PRIVACY_DOTS : formatPreciseCurrency(pt.v)}
                          delta={chartPts.length > 1 && pt.t !== first0.t ? (privacyMode ? PRIVACY_DOTS : formatSignedCurrency(d, 'INR', 0)) : undefined}
                          deltaPct={chartPts.length > 1 && pt.t !== first0.t && pct !== undefined && !privacyMode ? `${pct >= 0 ? '+' : '−'}${formatPercentMagnitude(pct, 1)}` : undefined}
                        />
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="v"
                    isAnimationActive
                    animationDuration={600}
                    stroke={metricBad ? chart.negative : chart.primary}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    fill="url(#nwFill)"
                    dot={liveEndDot(metricBad ? chart.negative : chart.primary, chartPts.length - 1)}
                    activeDot={{ r: 5.5, strokeWidth: 2.5, stroke: 'var(--color-surface)', fill: metricBad ? chart.negative : chart.primary }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <div className="grid grid-cols-1 min-[500px]:grid-cols-3 lg:grid-cols-1 gap-3 sm:gap-4">
          <StatCard
            dense
            label="Growth"
            value={hasTrend ? formatSignedCurrency(change, 'INR', 0) : '—'}
            tone={hasTrend ? (change >= 0 ? 'positive' : 'negative') : 'default'}
            sublabel={hasTrend ? `${formatPercentMagnitude(changePct, 1)} overall` : 'Need more snapshots'}
          />
          <StatCard
            dense
            label="Best month"
            value={bestMonth ? formatSignedCurrency(bestMonth.delta, 'INR', 0) : '—'}
            tone={bestMonth ? (bestMonth.delta >= 0 ? 'positive' : 'negative') : 'default'}
            sublabel={bestMonth ? monthLabel(bestMonth.month) : 'Need more snapshots'}
          />
          <StatCard
            dense
            label="Avg / day"
            value={hasTrend ? formatSignedCurrency(avgPerDay, 'INR', 0) : '—'}
            tone={hasTrend ? (avgPerDay >= 0 ? 'positive' : 'negative') : 'default'}
            sublabel={hasTrend ? `over ${spanDays} day${spanDays === 1 ? '' : 's'}` : 'Need more snapshots'}
          />
        </div>
      </div>

      {sortedAsc.length > 0 && (
        <Card padding="lg">
          <CardHeader title="How it changed" description="Today's net worth versus past snapshots" />
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            {periodChanges.map((pc) => (
              <div key={pc.label} className="rounded-lg bg-surface-muted px-3 py-2.5">
                <p className="text-xs text-muted">{pc.label}</p>
                {pc.delta === undefined ? (
                  <>
                    <p className="font-numeric text-sm font-semibold text-faint mt-0.5">—</p>
                    <p className="text-[11px] text-muted">no snapshot then</p>
                  </>
                ) : (
                  <>
                    <p className={`font-numeric text-sm font-semibold mt-0.5 ${pc.delta >= 0 ? 'text-positive' : 'text-negative'}`}>
                      {privacyMode ? PRIVACY_DOTS : formatSignedCurrency(pc.delta, 'INR', 0)}
                    </p>
                    <p className={`font-numeric text-[11px] ${pc.delta >= 0 ? 'text-positive' : 'text-negative'}`}>
                      {pc.pct !== undefined ? `${pc.pct >= 0 ? '+' : '−'}${formatPercentMagnitude(pc.pct, 1)}` : ''}
                    </p>
                    {pc.since && <p className="text-[11px] text-muted">vs {formatDate(pc.since)}</p>}
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-2.5">
            <div className="rounded-lg bg-surface-muted px-3 py-2.5">
              <p className="text-xs text-muted">All-time high</p>
              <p className="font-numeric text-sm font-semibold text-ink mt-0.5">
                {peak ? maskPreciseAmount(peak.netWorth, 'INR', privacyMode) : '—'}
              </p>
              <p className="text-[11px] text-muted">{peak ? formatDate(peak.date) : ''}</p>
            </div>
            <div className="rounded-lg bg-surface-muted px-3 py-2.5">
              <p className="text-xs text-muted">From the high</p>
              <p className={`font-numeric text-sm font-semibold mt-0.5 ${belowPeakPct >= -0.005 ? 'text-positive' : 'text-negative'}`}>
                {peak ? (belowPeakPct >= -0.005 ? 'At the high' : formatPercentMagnitude(belowPeakPct, 1)) : '—'}
              </p>
              <p className="text-[11px] text-muted">{belowPeakPct < -0.005 ? 'below it' : ''}</p>
            </div>
            <div className="rounded-lg bg-surface-muted px-3 py-2.5">
              <p className="text-xs text-muted">Worst month</p>
              <p className={`font-numeric text-sm font-semibold mt-0.5 ${worstMonth && worstMonth.delta < 0 ? 'text-negative' : 'text-ink'}`}>
                {worstMonth ? (privacyMode ? PRIVACY_DOTS : formatSignedCurrency(worstMonth.delta, 'INR', 0)) : '—'}
              </p>
              <p className="text-[11px] text-muted">{worstMonth ? monthLabel(worstMonth.month) : ''}</p>
            </div>
            <div className="rounded-lg bg-surface-muted px-3 py-2.5">
              <p className="text-xs text-muted">Debt vs assets</p>
              <p className={`font-numeric text-sm font-semibold mt-0.5 ${debtRatio > 50 ? 'text-negative' : 'text-ink'}`}>
                {totalAssets > 0 ? hideNumber(`${debtRatio.toFixed(1)}%`) : '—'}
              </p>
              <p className="text-[11px] text-muted">{totalLiabilities > 0 ? 'of assets owed' : 'debt free'}</p>
            </div>
          </div>
        </Card>
      )}

      {monthly.length >= 2 && (
        <Card padding="lg">
          <CardHeader title="Monthly change" description="How much your net worth moved each month" />
          <div className="h-[200px] -ml-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly.slice(-12)} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="month"
                  tickFormatter={(m: string) => monthLabel(m).split(' ')[0]}
                  tick={chart.tick}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v: number) => (privacyMode ? PRIVACY_DOTS : formatAxisAmount(v))}
                  tick={chart.tick}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  cursor={{ fill: 'transparent' }}
                  contentStyle={chart.tooltip.contentStyle}
                  labelStyle={chart.tooltip.labelStyle}
                  itemStyle={chart.tooltip.itemStyle}
                  formatter={(v) => [privacyMode ? PRIVACY_DOTS : formatSignedCurrency(Number(v), 'INR', 0), 'Change']}
                  labelFormatter={(l) => monthLabel(String(l ?? ''))}
                />
                <Bar dataKey="delta" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {monthly.slice(-12).map((m) => (
                    <Cell key={m.month} fill={m.delta >= 0 ? chart.primary : chart.negative} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <Card padding="none">
        <CardHeader
          title="Snapshot history"
          description={
            historyDesc.length > 0
              ? `${historyDesc.length} recorded snapshot${historyDesc.length === 1 ? '' : 's'}`
              : 'Nothing recorded yet'
          }
          padded
          divided={historyDesc.length > 0}
          actions={
            historyDesc.length > 0 ? (
              <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={exportHistory}>
                Export Excel
              </Button>
            ) : undefined
          }
        />
        {historyDesc.length === 0 ? (
          <EmptyState
            icon={<Camera size={18} />}
            title="No snapshots yet"
            description="Take a snapshot any time to record today's net worth."
          />
        ) : (
          <div className="divide-y divide-line-soft">
            {historyDesc.map((snap, idx) => {
              const expanded = expandedId === snap.id;
              const isBaseline = idx === historyDesc.length - 1;
              return (
                <div key={snap.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setExpandedId(expanded ? null : snap.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setExpandedId(expanded ? null : snap.id);
                    }}
                    className="w-full flex items-center gap-3 px-4 sm:px-5 py-3 hover:bg-surface-hover cursor-pointer transition-colors"
                  >
                    {expanded ? (
                      <ChevronUp size={15} className="text-muted shrink-0" />
                    ) : (
                      <ChevronDown size={15} className="text-muted shrink-0" />
                    )}
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${snap.netWorth >= 0 ? 'bg-positive' : 'bg-negative'}`}
                    />
                    {/* Phones: the "Baseline" badge sits under the date so the
                        date is never truncated. sm and up: side by side. */}
                    <div className="min-w-0 flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
                      <span className="text-sm font-medium text-ink min-w-0 max-w-full truncate">{formatDate(snap.date)}</span>
                      {isBaseline && <Badge variant="neutral">Baseline</Badge>}
                      {spikeIds.has(snap.id) && (
                        <span title="This day jumps far off the line and comes straight back, so it is left out of the chart and the stats. Delete it if it was saved from a wrong price.">
                          <Badge variant="warning">Looks off</Badge>
                        </span>
                      )}
                    </div>
                    <span className="ml-auto font-numeric text-sm font-semibold text-ink shrink-0">
                      {maskPreciseAmount(snap.netWorth, 'INR', privacyMode)}
                    </span>
                    <IconButton
                      label="Delete snapshot"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPendingDelete(snap);
                      }}
                      className="hover:!text-negative hover:!bg-negative-soft shrink-0"
                    >
                      <Trash2 size={14} />
                    </IconButton>
                  </div>
                  {expanded && (
                    <div className="px-4 sm:px-5 pb-3.5 -mt-0.5 grid grid-cols-2 gap-2.5 text-sm">
                      <div className="rounded-lg bg-surface-muted px-3 py-2">
                        <p className="text-xs text-muted">Assets</p>
                        <p className="font-numeric font-medium text-ink">
                          {maskPreciseAmount(snap.totalAssets, 'INR', privacyMode)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-surface-muted px-3 py-2">
                        <p className="text-xs text-muted">Liabilities</p>
                        <p className="font-numeric font-medium text-ink">
                          {maskPreciseAmount(snap.totalLiabilities, 'INR', privacyMode)}
                        </p>
                      </div>
                      <SnapshotBreakdown snap={snap} privacyMode={privacyMode} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <ConfirmDeleteModal
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDeleteSnapshot}
        busy={deleting}
        title="Delete this snapshot?"
        description={
          <>
            This removes the <strong>{pendingDelete ? formatDate(pendingDelete.date) : ''}</strong> snapshot from your
            net worth history. This can't be undone.
          </>
        }
      />
    </div>
  );
}

/** Per-category split of a snapshot's assets (stocks, SIP, commodities, …), shown when its row is expanded. */
function SnapshotBreakdown({ snap, privacyMode }: { snap: Snapshot; privacyMode: boolean }) {
  const rows = BREAKDOWN_GROUPS.filter((g) => (snap.breakdown?.[g.key] ?? 0) !== 0);
  if (!snap.breakdown || rows.length === 0) {
    return (
      <p className="col-span-2 text-xs text-muted px-1">
        Category split wasn't recorded for this snapshot. Re-take today's snapshot to include it.
      </p>
    );
  }
  const total = rows.reduce((s, g) => s + (snap.breakdown![g.key] ?? 0), 0);
  return (
    <div className="col-span-2 rounded-lg bg-surface-muted px-3 py-2.5">
      <p className="text-xs text-muted mb-2">Assets by category</p>
      <div className="flex h-1.5 w-full overflow-hidden rounded-full mb-2.5">
        {rows.map((g) => (
          <span
            key={g.key}
            style={{ width: `${(((snap.breakdown![g.key] ?? 0) / total) * 100).toFixed(2)}%`, background: g.color }}
          />
        ))}
      </div>
      <ul className="space-y-1.5">
        {rows.map((g) => {
          const v = snap.breakdown![g.key] ?? 0;
          return (
            <li key={g.key} className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full shrink-0" style={{ background: g.color }} />
              <span className="text-ink">{g.label}</span>
              <span className="ml-auto text-xs text-muted font-numeric">
                {privacyMode ? PRIVACY_DOTS : `${((v / total) * 100).toFixed(1)}%`}
              </span>
              <span className="font-numeric font-medium text-ink w-28 text-right">
                {maskPreciseAmount(v, 'INR', privacyMode)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Extra room at the foot of a page on phones, so the last card clears the floating bottom nav and the eye button
 *  (the page already reserves most of it; this adds the phone's home-bar inset and a little air). */
const PHONE_BOTTOM_CLEARANCE = 'pb-[calc(2.5rem+env(safe-area-inset-bottom))] md:pb-0';

/** How many holdings each side of the Performs tab lists. */
const PERFORMS_COUNT = 6;

type PerformRow = {
  asset: Asset;
  percent: number;
  /** Total rupee change today = per-unit change × quantity. */
  total: number | undefined;
  /** What the position was worth at yesterday's close (quantity × previous close). */
  prevValue: number | undefined;
  price: number | undefined;
};

/** The Performs filter chips. Anything not listed (gold, FDs...) has no live day change, so it never appears here. */
type PerformFilter = 'all' | 'stocks' | 'etfs' | 'funds';
const PERFORM_FILTERS: { key: PerformFilter; label: string; noun: string }[] = [
  { key: 'all', label: 'All', noun: 'holdings' },
  { key: 'stocks', label: 'Stocks', noun: 'stocks' },
  { key: 'etfs', label: 'ETFs', noun: 'ETFs' },
  { key: 'funds', label: 'Funds', noun: 'funds' },
];
function performGroup(a: Asset): Exclude<PerformFilter, 'all'> | null {
  switch (a.assetClass) {
    case 'stock':
    case 'international_equity':
      return 'stocks';
    case 'etf':
      return 'etfs';
    case 'equity_mutual_fund':
    case 'index_fund':
    case 'hybrid_mutual_fund':
    case 'debt_mutual_fund':
    case 'sip':
      return 'funds';
    default:
      return null;
  }
}

function PerformsList({
  title,
  tone,
  topRows,
  allRows,
  onOpen,
  emptyText = 'Nothing to show yet.',
  hit,
}: {
  title: string;
  /** The holding found by the search; a new object on every search so it blinks again. */
  hit: { id: string } | null;
  tone: 'up' | 'down';
  /** Shown when the list has no holdings (e.g. nothing is down today). */
  emptyText?: string;
  /** Tapping a row opens that holding's Holding details page. */
  onOpen: (a: Asset) => void;
  /** The collapsed view: the best / worst few. */
  topRows: PerformRow[];
  /** Every gainer (or loser) of the day, shown when expanded. */
  allRows: PerformRow[];
}) {
  const Icon = tone === 'up' ? TrendingUp : TrendingDown;
  // Deliberately plain state: always starts collapsed, also after a refresh.
  const [expanded, setExpanded] = useState(false);
  const canExpand = allRows.length > topRows.length;
  const rows = expanded && canExpand ? allRows : topRows;
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!hit || !allRows.some((r) => r.asset.id === hit.id)) return;
    if (!topRows.some((r) => r.asset.id === hit.id)) setExpanded(true);
    // Wait for the list to open, then scroll to the row and blink it.
    const timer = window.setTimeout(() => {
      const el = Array.from(listRef.current?.children ?? []).find((c) => (c as HTMLElement).dataset.id === hit.id);
      if (!el) return;
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el.animate(
        [{ backgroundColor: 'rgba(245,180,30,0.45)' }, { backgroundColor: 'transparent' }],
        { duration: 700, iterations: 2 },
      );
    }, 60);
    return () => window.clearTimeout(timer);
  }, [hit]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card padding="none">
      <div className="flex items-center gap-2 px-5 py-4 border-b border-line-soft">
        <span
          className={`h-7 w-7 rounded-lg inline-flex items-center justify-center ${
            tone === 'up' ? 'bg-positive-soft text-positive' : 'bg-negative-soft text-negative'
          }`}
        >
          <Icon size={15} />
        </span>
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        {canExpand && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={expanded ? `Show fewer: ${title}` : `Show all ${allRows.length}: ${title}`}
            className="ml-auto -mr-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted hover:text-ink hover:bg-surface-hover transition-colors"
          >
            <span className="font-numeric">{expanded ? 'Show less' : `All ${allRows.length}`}</span>
            <ChevronDown size={16} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-sm text-muted text-center">{emptyText}</p>
      ) : (
        <ul ref={listRef} className="divide-y divide-line-soft">
          {rows.map((r) => {
            const a = r.asset;
            const up = r.percent >= 0;
            const flat = r.percent === 0;
            return (
              <li
                key={a.id}
                data-id={a.id}
                role="button"
                tabIndex={0}
                onClick={() => onOpen(a)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpen(a);
                  }
                }}
                className="flex items-center gap-3 px-5 py-3 cursor-pointer active:bg-slate-50 dark:active:bg-slate-800/40 hover:bg-surface-hover transition-colors"
              >
                <CompanyLogo symbol={a.symbol} name={a.name} market={a.market ?? 'IN'} isin={a.isin} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink truncate">{a.name}</p>
                  <p className="text-xs text-muted truncate">
                    {r.price !== undefined ? formatPreciseCurrency(r.price, a.currency) : a.symbol ?? ''}
                    {a.quantity ? ` · ${formatGrams(a.quantity)} qty` : ''}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold font-numeric ${
                    flat ? 'bg-slate-100 text-muted dark:bg-slate-800' : up ? 'bg-positive-soft text-positive' : 'bg-negative-soft text-negative'
                  }`}
                >
                  {flat ? '' : up ? '+' : '−'}
                  {formatPercentMagnitude(r.percent)}
                </span>
                <ChevronRight size={16} className="text-muted shrink-0 -ml-1" />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** Performs: today's total move for the portfolio, then the six best and six worst holdings by 1D % change, each
 *  expandable to all gainers / losers (same numbers as the Assets table's 1D column). */
// Where the Performance tab was when a holding was opened from it, so Back lands on the same screen
// (same scroll spot and All / Stocks / ETFs filter) instead of a fresh page at the top.
let performsReturn: { scroll: number; filter: PerformFilter } | null = null;

function PerformsTab({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const navigate = useNavigate();
  const navType = useNavigationType();
  const fromPerformsState = !!(useLocation().state as { fromPerforms?: boolean } | null)?.fromPerforms;
  // Only a Back/Forward arrival (or coming back from an opened holding) restores it; a fresh visit starts clean.
  const [restoreHolder] = useState(() => {
    const saved = navType === 'POP' || fromPerformsState ? performsReturn : null;
    performsReturn = null;
    return { current: saved };
  });
  const restoreOnMount = restoreHolder;
  // Open the same Holding details page the Assets tab opens (it restores from ?holding=<id>).
  const openHoldingDetails = (a: Asset) => {
    performsReturn = { scroll: window.scrollY, filter: filterRef.current };
    // Stay on the Performance tab in the URL so Back / the arrow returns here, not to the Assets list.
    navigate(`/wealth?tab=performs&holding=${encodeURIComponent(a.id)}`, { state: { fromPerforms: true } });
  };
  const allAssets = useAssetsStore((s) => s.assets);
  const activeProfileId = useHouseholdProfilesStore((s) => s.activeProfileId);
  const livePrices = useLivePricesStore((s) => s.prices);
  const previousCloses = useLivePricesStore((s) => s.previousCloses);
  const sipValues = useLivePricesStore((s) => s.sipValues);
  const liveGoldPricePerGram = useLivePricesStore((s) => s.goldPricePerGram);
  const dayChangeResetActive = useDayChangeResetWindow();
  const privacyMode = useUiStore((s) => s.privacyMode);
  const [filter, setFilter] = useState<PerformFilter>(restoreOnMount.current?.filter ?? 'all');
  const filterRef = useRef(filter);
  filterRef.current = filter;
  useLayoutEffect(() => {
    const saved = restoreOnMount.current;
    if (!saved) return;
    restoreOnMount.current = null;
    window.scrollTo({ top: saved.scroll, behavior: 'instant' });
    // The page can finish laying out a frame later; set it once more so the spot sticks.
    const r = requestAnimationFrame(() => window.scrollTo({ top: saved.scroll, behavior: 'instant' }));
    return () => cancelAnimationFrame(r);
  }, []);

  // Every holding with a live day change (before the All / Stocks / ETFs / Funds filter).
  const baseRows = useMemo(() => {
    // "All profiles": the same stock held in several profiles is one row (display only).
    const scoped = activeProfileId ? allAssets.filter((a) => a.profileId === activeProfileId) : combineAcrossProfiles(allAssets);
    const assets = scoped.filter((a) => !isFullySold(a));
    const rows: PerformRow[] = [];
    for (const a of assets) {
      const computed = resolveAssetValues(a, livePrices, sipValues, liveGoldPricePerGram);
      const previousClose = resolvePreviousClose(a.symbol, previousCloses);
      if (previousClose === undefined || !previousClose || computed.currentPrice === undefined) continue;
      // Between 8:00 AM and the open the day's move is 0: still list every
      // holding (with 0 values) instead of an empty "waiting" card.
      const perUnit = dayChangeResetActive ? 0 : computed.currentPrice - previousClose;
      rows.push({
        asset: a,
        percent: (perUnit / previousClose) * 100,
        total: a.quantity ? perUnit * a.quantity : undefined,
        prevValue: a.quantity ? previousClose * a.quantity : undefined,
        price: computed.currentPrice,
      });
    }
    return rows;
  }, [allAssets, activeProfileId, livePrices, previousCloses, sipValues, liveGoldPricePerGram, dayChangeResetActive]);

  // Chips only for the kinds the person actually holds, and only when there is more than one to choose between.
  const groupCounts = useMemo(() => {
    const c: Record<Exclude<PerformFilter, 'all'>, number> = { stocks: 0, etfs: 0, funds: 0 };
    for (const r of baseRows) {
      const g = performGroup(r.asset);
      if (g) c[g] += 1;
    }
    return c;
  }, [baseRows]);
  const visibleFilters = PERFORM_FILTERS.filter((f) => f.key === 'all' || groupCounts[f.key as Exclude<PerformFilter, 'all'>] > 0);
  const showChips = visibleFilters.length > 2;
  // A chip whose holdings are all sold / gone falls back to All.
  const activeFilter: PerformFilter = visibleFilters.some((f) => f.key === filter) ? filter : 'all';
  const activeNoun = PERFORM_FILTERS.find((f) => f.key === activeFilter)?.noun ?? 'holdings';

  const { best, worst, bestAll, worstAll, count, dayTotal, dayPercent, mixedCurrency } = useMemo(() => {
    const rows = (activeFilter === 'all' ? baseRows : baseRows.filter((r) => performGroup(r.asset) === activeFilter)).slice();
    rows.sort((x, y) => y.percent - x.percent);
    // Best = holdings that are up (or flat) today, Worst = holdings that are down. A gainer never shows under
    // "Worst" (and a loser never under "Best"), so the two lists can never share a holding either.
    const gainers = rows.filter((r) => r.percent >= 0);
    const losers = rows.filter((r) => r.percent < 0).reverse(); // biggest loss first
    // The ₹ strip adds up the per-holding ₹ changes. Holdings priced in another currency (US stocks) can't be
    // added to rupees without a rate, so they stay out of the ₹ total (they are still counted as up / down).
    let total = 0;
    let prev = 0;
    let mixed = false;
    for (const r of rows) {
      if (r.total === undefined || r.prevValue === undefined) continue;
      if (r.asset.currency !== 'INR') {
        mixed = true;
        continue;
      }
      total += r.total;
      prev += r.prevValue;
    }
    return {
      best: gainers.slice(0, PERFORMS_COUNT),
      worst: losers.slice(0, PERFORMS_COUNT),
      // Expanded view: every holding that is up today / down today (best→worst).
      bestAll: gainers,
      worstAll: losers,
      count: rows.length,
      dayTotal: total,
      dayPercent: prev > 0 ? (total / prev) * 100 : 0,
      mixedCurrency: mixed,
    };
  }, [baseRows, activeFilter]);

  const [query, setQuery] = useState('');
  const [hit, setHit] = useState<{ id: string; n: number } | null>(null);
  const [missing, setMissing] = useState(false);
  // Enter jumps to the match; pressing it again moves to the next one.
  const findStock = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;
    const starts = (r: PerformRow) => (r.asset.name.toLowerCase().startsWith(q) ? 0 : 1);
    const matches = baseRows
      .filter((r) => r.asset.name.toLowerCase().includes(q) || (r.asset.symbol ?? '').toLowerCase().includes(q))
      .sort((a, b) => starts(a) - starts(b));
    setMissing(matches.length === 0);
    if (matches.length === 0) return setHit(null);
    const next = matches[(matches.findIndex((r) => r.asset.id === hit?.id) + 1) % matches.length];
    if (activeFilter !== 'all' && performGroup(next.asset) !== activeFilter) setFilter('all');
    // Close the phone keyboard so the found row is visible.
    if (window.matchMedia('(max-width: 639px)').matches) (document.activeElement as HTMLElement | null)?.blur();
    setHit({ id: next.asset.id, n: (hit?.n ?? 0) + 1 });
  };

  const totalTone = dayTotal > 0 ? 'text-positive' : dayTotal < 0 ? 'text-negative' : 'text-ink';
  const sign = dayTotal > 0 ? '+' : dayTotal < 0 ? '−' : '';

  return (
    <PullToRefresh className="space-y-4">
      <PageHeader
        title="Performance"
        description={
          <HeaderPills
            pills={[
              { value: count, label: activeNoun },
              { value: bestAll.filter((r) => r.percent > 0).length, label: 'up' },
              { value: worstAll.length, label: 'down', tone: 'red' },
              {
                value: privacyMode ? PRIVACY_DOTS : `${rawSignedCurrency(dayTotal, 'INR', 0)} (${rawPercentMagnitude(dayPercent)})`,
                label: 'today',
                tone: dayTotal < 0 ? 'red' : 'brand',
                valueTone: dayTotal > 0 ? 'positive' : dayTotal < 0 ? 'negative' : undefined,
              },
            ]}
          />
        }
        actions={<UpdatedStamp />}
        actionsInline
      />
      <TabNav tab={tab} setTab={setTab} />
      {baseRows.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={<TrendingUp size={18} />}
            title="No day changes yet"
            description="Today's moves appear for stocks and funds with a live price once prices have loaded."
          />
        </Card>
      ) : (
        <>
          {/* Today's total move across the portfolio: the per-holding ₹ changes added up. */}
          <Card padding="none">
            <div className="px-5 py-4">
              <p className="text-xs text-muted">
                Today across {count} {activeNoun}
              </p>
              <p className={`mt-1 flex flex-wrap items-baseline gap-x-2 font-numeric ${totalTone}`}>
                <span className="text-2xl font-semibold">
                  {privacyMode ? PRIVACY_DOTS : `${sign}${formatPreciseCurrency(Math.abs(dayTotal), 'INR')}`}
                </span>
                <span className="text-sm font-medium">
                  ({privacyMode ? PRIVACY_DOTS : `${sign}${formatPercentMagnitude(dayPercent)}`})
                </span>
              </p>
              <p className="mt-1 text-xs text-muted">
                <span className="font-numeric">{bestAll.length}</span> up · <span className="font-numeric">{worstAll.length}</span> down
                {mixedCurrency ? ' · ₹ total covers rupee holdings only' : ''}
              </p>
            </div>
          </Card>

          {showChips && (
            <div role="tablist" aria-label="Filter by type" className="flex flex-wrap gap-2">
              {visibleFilters.map((f) => {
                const on = f.key === activeFilter;
                return (
                  <button
                    key={f.key}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setFilter(f.key)}
                    className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                      on ? 'bg-ink text-surface' : 'border border-line text-ink-2 hover:bg-surface-hover'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          )}

          <form onSubmit={findStock} role="search">
            <div className="flex items-center gap-2 sm:max-w-sm">
            <label className="relative block min-w-0 flex-1">
              <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                type="search"
                enterKeyHint="search"
                autoCapitalize="characters"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setMissing(false);
                }}
                placeholder="Search a stock"
                aria-label="Search a stock"
                className="h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm uppercase text-ink outline-none placeholder:normal-case focus:border-brand-500"
              />
            </label>
              {/* Phones: a tick to search, as well as the keyboard’s own search key. */}
              <button type="submit" aria-label="Search" className="tap-scale inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white sm:hidden">
                <Check size={18} />
              </button>
            </div>
            {missing && <p role="status" className="mt-1.5 text-xs text-muted">No stock in today’s list matches “{query.trim().toUpperCase()}”.</p>}
          </form>

          {count === 0 ? (
            <Card padding="none">
              <p className="px-5 py-8 text-sm text-muted text-center">Nothing to show for this filter yet.</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
              <PerformsList hit={hit} title={`Best performing today`} tone="up" topRows={best} allRows={bestAll} onOpen={openHoldingDetails} emptyText="Nothing is up today." />
              <PerformsList hit={hit} title={`Worst performing today`} tone="down" topRows={worst} allRows={worstAll} onOpen={openHoldingDetails} emptyText="Nothing is down today." />
            </div>
          )}
        </>
      )}
      <PerformsFoot />
    </PullToRefresh>
  );
}

/** Foot of Performs: the pull-down hint (the time itself sits by the title). Clears the floating nav on phones. */
function PerformsFoot() {
  return <LastUpdated updatedAt={useQuotesUpdatedAt()} hideTime className={PHONE_BOTTOM_CLEARANCE} />;
}

function AnalyticsTab({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const { allocItems, currency } = useAnalyticsData();
  const privacyMode = useUiStore((s) => s.privacyMode);
  const totalValue = allocItems.reduce((s, i) => s + Math.max(0, i.value), 0);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Analytics"
        description={
          <HeaderPills
            pills={[
              { value: allocItems.length, label: allocItems.length === 1 ? 'holding' : 'holdings' },
              { value: maskPreciseAmount(totalValue, currency, privacyMode), label: 'analysed', tone: 'neutral' },
              { value: currency, label: 'view', tone: 'amber' },
            ]}
          />
        }
      />
      <TabNav tab={tab} setTab={setTab} />
      <Suspense fallback={<ContentSkeleton />}>
        <AnalyticsContent />
      </Suspense>
    </div>
  );
}

function IpoTabPage({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const { assets, currency } = useAnalyticsData();
  const privacyMode = useUiStore((s) => s.privacyMode);
  const ipos = assets.flatMap((a) => (a.ipo ? [computeIpo(a.ipo)] : []));
  const blocked = ipos.reduce((s, c) => s + c.blocked, 0);
  const gain = ipos.reduce((s, c) => s + (c.gain ?? 0), 0);
  return (
    <div className="space-y-4">
      <PageHeader
        title="IPO"
        description={
          <HeaderPills
            pills={[
              { value: ipos.length, label: ipos.length === 1 ? 'IPO' : 'IPOs' },
              { value: maskPreciseAmount(blocked, currency, privacyMode), label: 'blocked in bids', shortLabel: 'blocked', tone: 'neutral' },
              {
                value: maskPreciseAmount(gain, currency, privacyMode),
                label: 'gain on held',
                shortLabel: 'gain',
                tone: gain < 0 ? 'red' : 'brand',
                valueTone: gain > 0 ? 'positive' : gain < 0 ? 'negative' : undefined,
              },
            ]}
          />
        }
      />
      <TabNav tab={tab} setTab={setTab} />
      <Suspense fallback={<ContentSkeleton />}>
        <IpoContent />
      </Suspense>
    </div>
  );
}

function AllocationTab({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  // Same numbers as Analytics → Rebalance: active profile, fully sold holdings
  // dropped, "exclude from allocation" respected, one currency at a time.
  const { allocItems, currency, currencies, livePrices, sipValues, gold } = useAnalyticsData();
  const { categories } = useMemo(() => buildCategoryBreakdown(allocItems), [allocItems]);
  const privacyMode = useUiStore((s) => s.privacyMode);
  const allocTotal = allocItems.reduce((s, i) => s + Math.max(0, i.value), 0);
  const topCategory = categories[0];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Allocation"
        description={
            <HeaderPills
              singleLine
              pills={[
                { value: categories.length, label: categories.length === 1 ? 'category' : 'categories' },
                { value: maskPreciseAmount(allocTotal, currency, privacyMode), label: 'allocated', tone: 'neutral' },
                ...(topCategory
                  ? [{ value: privacyMode ? PRIVACY_DOTS : `${topCategory.pct.toFixed(1)}%`, label: `in ${topCategory.label}`, tone: 'amber' as const }]
                  : []),
              ]}
            />
        }
      />

      <TabNav tab={tab} setTab={setTab} />

      {categories.length === 0 ? (
        <Card padding="none">
          <EmptyState
            icon={<BarChart2 size={18} />}
            title="Nothing to allocate yet"
            description="Add assets to see how your wealth is spread out."
          />
        </Card>
      ) : (
        <>
          <AllocationChart categories={categories} currency={currency} />
          <PortfolioScoreCard items={allocItems} currency={currency} livePrices={livePrices} sipValues={sipValues} gold={gold} />
          <SectorAllocationCard items={allocItems} currency={currency} />
          <MarketCapCard items={allocItems} currency={currency} />
          {currencies.length > 1 && (
            <p className="mt-3 text-xs text-muted flex items-center gap-1.5">
              Showing {currency} only
              <InfoTip>Amounts in different currencies can't be added together. Switch currency in Analytics.</InfoTip>
            </p>
          )}
        </>
      )}
    </div>
  );
}

function AllocationChart({
  categories,
  currency,
}: {
  categories: CategoryBreakdown[];
  currency: string;
}) {
  const sorted = [...categories].sort((a, b) => b.value - a.value);
  // Donut: Equity is split into its own slices (Direct Stock, SIP, ETF…), each with its own colour.
  const slices = sorted.flatMap((c) =>
    c.key === 'equity' && c.children.length > 1
      ? c.children.map((s) => ({ key: `equity:${s.assetClass}`, label: `Equity · ${s.label}`, color: s.color, value: s.value }))
      : [{ key: c.key, label: c.label, color: c.color, value: c.value }]
  );
  return (
    <Card padding="lg" className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
      <div className="relative">
        <ConcentricRings
          items={slices}
          size={260}
          centerExtra={(r) => formatPreciseCurrency(r.value)}
        />
      </div>
      <div className="min-w-0">
        <CategoryBreakdownList categories={sorted} currency={currency} defaultOpen={['equity']} />
      </div>
    </Card>
  );
}

function Field({
  label,
  hint,
  required,
  children,
  className,
}: {
  label: React.ReactNode;
  /** Longer explanation, shown in an "i" popover next to the label instead of as text under the field. */
  hint?: React.ReactNode;
  /** Compulsory field: shows a red * after the label. */
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block min-w-0 ${className ?? ''}`}>
      {/* min-h + items-end reserves space for a 2-line label and bottom-aligns
         the text, so when a field sits next to a shorter label in a grid row
         (e.g. "Interest Rate (%)" beside "Bank / Institution"), both inputs
         still start at the same y position instead of one sitting lower. */}
      <span className="text-sm font-medium text-slate-500 mb-1 flex items-end gap-1.5 min-h-[2.25rem] leading-snug">
        <span>
          {label}
          {required && <RequiredMark />}
        </span>
        {hint && <InfoTip>{hint}</InfoTip>}
      </span>
      {children}
    </label>
  );
}

/** Like Field, but a <div>: use it when the content has several buttons (tag chips, purity cards), because
 *  clicking a <label> activates the first button inside it — e.g. clicking "Tags" removed the first tag. */
function FieldGroup({ label, hint, required, children }: { label: React.ReactNode; hint?: React.ReactNode; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="block min-w-0" role="group">
      <span className="text-sm font-medium text-slate-500 mb-1 flex items-end gap-1.5 min-h-[2.25rem] leading-snug">
        <span>
          {label}
          {required && <RequiredMark />}
        </span>
        {hint && <InfoTip>{hint}</InfoTip>}
      </span>
      {children}
    </div>
  );
}

const inputClass = inputClasses;

// Same visual styling as inputClass but WITHOUT the `w-full`, so it's safe to
// pair with flex-basis utilities (flex-1, w-14, etc.) inside a flex row.
// Reusing inputClass there caused a Tailwind cascade bug: `w-full` and `w-14`
// have equal specificity, and Tailwind's generated stylesheet order (not the
// order classes are listed in JSX) decided which one won — so the currency
// <select> kept rendering at full width and crushed the number input next to it.
const fieldBaseClass = `min-h-10 sm:min-h-9 py-1.5 ${fieldBase}`;

const errorInputClass = 'border-red-400 focus:ring-red-400';
const errorTextClass = 'text-xs text-red-500 mt-1';
