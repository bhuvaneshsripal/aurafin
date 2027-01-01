import { useTableSortSync } from './hooks/useTableSortSync';
import { KEEP_PAGE_FLAG } from './utils/hardRefresh';
import { doc, onSnapshot, getDocFromServer, type DocumentSnapshot } from 'firebase/firestore';
import { db } from './firebase/config';
import { VIEW_ONLY_BASE, VIEW_ONLY_TOKEN } from './utils/viewOnly';
import { hydrateViewerStores, parseSharePayload, revealAmountsForViewer } from './viewer/hydrate';
import ViewOnlyGuard from './components/ViewOnlyGuard';
import ViewOnlyBanner from './components/ViewOnlyBanner';
import { notifyViewOnly } from './utils/viewOnlyNotice';
import type { ShareDoc } from './utils/shareLink';
import { useCallback, useEffect, useRef, useState, Suspense } from 'react';
import { PAGE_REFRESH_EVENT } from './utils/tabTap';
import { REFRESH_PRICES_EVENT } from './utils/refreshPrices';
import { refreshIndexQuotes } from './utils/indexQuotes';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { useAssetsStore } from './store/assetsStore';
import { useLiabilitiesStore } from './store/liabilitiesStore';
import { useGoalsStore } from './store/goalsStore';
import { useTransactionsStore } from './store/transactionsStore';
import { useSnapshotsStore } from './store/snapshotsStore';
import { useBudgetStore } from './store/budgetStore';
import { useFinancialProfileStore } from './store/financialProfileStore';
import { useSyncStatusStore } from './store/syncStatusStore';
import { useHouseholdProfilesStore } from './store/householdProfilesStore';
import { useUiStore } from './store/uiStore';
import { useAppLockStore } from './store/appLockStore';
import { useDisplaySettingsStore } from './store/displaySettingsStore';
import { useNotificationPreferencesStore } from './store/notificationPreferencesStore';
import { useInstallPromptStore } from './store/installPromptStore';
import {
  useFirestoreCollectionSync,
  useAvatarSync,
  useAppLockSync,
  useFloatingEyeSync,
  useWealthFilterSync,
  useBasicDetailsSync,
  usePendingFlush,
  assignOrphanDataToProfile,
  useAutoNetWorthHistory,
  ALL_USER_COLLECTIONS,
} from './hooks/useFirestoreSync';
import { useWatchlistSync } from './hooks/useWatchlistSync';
import { useAccountStateSync } from './hooks/useAccountStateSync';
import { useShareSync } from './hooks/useShareSync';
import { useLivePrices } from './hooks/useLivePrices';
import { useBackgroundDataCache } from './hooks/useBackgroundDataCache';
import { useAppWarmup } from './hooks/useAppWarmup';
import { usePauseHoverOnScroll } from './hooks/usePauseHoverOnScroll';
import { useLiveSipValues } from './hooks/useLiveSipValues';
import { useLiveGoldPrice } from './hooks/useLiveGoldPrice';
import { useDigestSync } from './hooks/useDigestSync';
import { useNotificationPrefsSync } from './hooks/useNotificationPrefsSync';
import { useIpoAllotmentAlerts } from './hooks/useIpoAllotmentAlerts';
import { useMarketAlerts } from './hooks/useMarketAlerts';
import { useBuyAlerts } from './hooks/useBuyAlerts';
import { isInAppPath } from './utils/alertLinks';
import { usePushSubscription } from './hooks/usePushSubscription';
import { useResumeRefresh } from './hooks/useResumeRefresh';
import { usePageShortcuts } from './hooks/usePageShortcuts';
import { useScrollRestoration } from './hooks/useScrollRestoration';
import LoadingDots from './components/LoadingDots';
import AuthLoading from './components/AuthLoading';
import Sidebar from './components/Sidebar';
import TopHeader from './components/TopHeader';
import { useVisualViewportOffset } from './hooks/useVisualViewportOffset';
import BottomNav from './components/BottomNav';
import PrivacyFab from './components/PrivacyFab';
import RevealEyePrompt from './components/RevealEyePrompt';
import SuccessOverlay from './components/SuccessOverlay';
import Toaster from './components/Toaster';
import ConfirmHost from './components/ConfirmHost';
import NetworkBanner from './components/NetworkBanner';
import UpdateBanner from './components/UpdateBanner';
import LockScreen from './components/LockScreen';
import { hideBootShell } from './utils/bootShell';
import InstallPromptModal from './components/InstallPromptModal';
import ErrorBoundary from './components/ErrorBoundary';
import { PageSkeleton } from './components/ui/LoadingState';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { startRoutePrefetch } from './utils/routePrefetch';
import type { Asset, Liability, Goal, Transaction, Snapshot, BudgetItem, FinancialProfile, HouseholdProfile } from './types';

// Signed-out-only / rarely-visited screens stay out of the main bundle so
// the common path (an already signed-in user) parses less JS at startup.
const Login = lazyWithRetry(() => import('./pages/Login'));
const LegalPage = lazyWithRetry(() => import('./pages/LegalPage'));
const PublicCalculators = lazyWithRetry(() => import('./pages/PublicCalculators'));
const ResetPinPage = lazyWithRetry(() => import('./pages/ResetPinPage'));
const ResetPasswordPage = lazyWithRetry(() => import('./pages/ResetPasswordPage'));
const SharedView = lazyWithRetry(() => import('./pages/SharedView'));
const dashboardImport = () => import('./pages/Dashboard');
const Dashboard = lazyWithRetry(dashboardImport);
// Start downloading the default route's code right away, in parallel with
// auth + Firestore, instead of only after they finish.
void dashboardImport();
const wealthImport = () => import('./pages/Wealth');
const Wealth = lazyWithRetry(wealthImport);
const transactionsImport = () => import('./pages/Transactions');
const investmentPnLImport = () => import('./pages/InvestmentPnL');
const InvestmentPnL = lazyWithRetry(investmentPnLImport);
const essentialsImport = () => import('./pages/Essentials');
const Essentials = lazyWithRetry(essentialsImport);
const Transactions = lazyWithRetry(transactionsImport);
// Warm the other bottom-nav tabs once the browser is idle, so swiping to
// them never waits on a network fetch (which showed as a blank flash).
if (typeof window !== 'undefined') {
  const warm = () => {
    void wealthImport();
    void transactionsImport();
  };
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
    .requestIdleCallback;
  if (idle) idle.call(window, warm, { timeout: 3000 });
  else setTimeout(warm, 1500);
}
// A little later, warm the other frequently opened pages too. Skipped when the
// user has Data Saver on.
if (typeof window !== 'undefined' && !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) {
  setTimeout(() => {
    for (const load of [investmentPnLImport, essentialsImport, watchlistImport, settingsImport]) {
      load().catch(() => {}); // offline: the page loads when it's opened
    }
  }, 6000);
}
const Import = lazyWithRetry(() => import('./pages/Import'));
const ImportRealizedPnl = lazyWithRetry(() => import('./pages/ImportRealizedPnl'));
const Valuation = lazyWithRetry(() => import('./pages/Valuation'));
const StockQuote = lazyWithRetry(() => import('./pages/StockQuote'));
const Calculators = lazyWithRetry(() => import('./pages/Calculators'));
const settingsImport = () => import('./pages/Settings');
const Settings = lazyWithRetry(settingsImport);
const Indices = lazyWithRetry(() => import('./pages/Indices'));
const watchlistImport = () => import('./pages/Watchlist');
const Watchlist = lazyWithRetry(watchlistImport);
const Note = lazyWithRetry(() => import('./pages/Note'));
const AuraToday = lazyWithRetry(() => import('./pages/AuraToday'));
const WhatsNew = lazyWithRetry(() => import('./pages/WhatsNew'));
const Tutorial = lazyWithRetry(() => import('./pages/Tutorial'));
const InstallApp = lazyWithRetry(() => import('./pages/InstallApp'));
const Feedback = lazyWithRetry(() => import('./pages/Feedback'));
const VerifyEmail = lazyWithRetry(() => import('./pages/VerifyEmail'));
const Onboarding = lazyWithRetry(() => import('./pages/Onboarding'));

// While a lazy-loaded page is still downloading, show a page-shaped skeleton
// (title, stat cards, list rows) instead of an empty screen. Pages that load
// quickly never show it for more than a blink; slow ones look "loading", not broken.
const RouteFallback = PageSkeleton;

/** A screen a share link cannot open (e.g. typed in the address bar or reached by a button): say so, then go back. */
function ViewOnlyBlockedRoute() {
  const navigate = useNavigate();
  useEffect(() => {
    notifyViewOnly();
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate('/', { replace: true });
  }, [navigate]);
  return null;
}

function AppShell({ viewer }: { viewer?: { ownerName: string; updatedAt: number; onRefresh?: () => Promise<void> } }) {
  const location = useLocation();
  const viewOnly = !!viewer;
  // Tapping the nav button of the page you're already on refreshes it: bumping this
  // rebuilds the page, so it loads its data again and opens on its main view.
  const [pageRefresh, setPageRefresh] = useState(0);
  useEffect(() => {
    const onRefresh = () => setPageRefresh((n) => n + 1);
    window.addEventListener(PAGE_REFRESH_EVENT, onRefresh);
    return () => window.removeEventListener(PAGE_REFRESH_EVENT, onRefresh);
  }, []);
  const needsOnboarding = useAuthStore((s) => s.needsOnboarding);
  // Re-render the whole page tree when the eye toggles, so formatters that
  // read the privacy flag (utils/privateFormat) repaint everywhere at once.
  useUiStore((s) => s.privacyMode);
  // Keeps each page's scroll position across in-app navigation (sidebar,
  // bottom nav, back button) — see the hook for why a hard refresh still
  // resets to the top.
  useScrollRestoration();
  useEffect(() => startRoutePrefetch(), []);
  // The app never changes version by itself (no daily hard refresh, no switch on return): a new
  // version is applied only when the person taps Update (Settings > New version).
  // Opened (or brought back) after 30+ minutes away: show the refresh line until fresh prices arrive.
  useResumeRefresh();
  // Coming back to the tab/app never changes the page: you stay exactly where you left off.
  useVisualViewportOffset();
  // Ctrl+O Overview, Alt+W Wealth, Ctrl+P Performance (not during onboarding).
  usePageShortcuts(!needsOnboarding);

  // First-time sign-ups/sign-ins get the full-screen onboarding wizard with
  // none of the normal chrome (sidebar/topbar/bottom nav) — matches how
  // Login is rendered outside the shell. Any route they try to hit while
  // onboarding is pending bounces back to /onboarding — except /import,
  // which the wizard's "Import from Broker" step links to directly. That
  // link fires completeOnboarding() and navigate('/import') together, and
  // checking location.pathname here (rather than only needsOnboarding)
  // means /import renders immediately and reliably even if the onboarding
  // flag hasn't finished propagating yet, instead of racing back to
  // /onboarding and bouncing on to the Dashboard.
  const handingOffToAddAsset =
    location.pathname === '/wealth' && !!(location.state as { startAddAsset?: string } | null)?.startAddAsset;
  if (!viewOnly && needsOnboarding && location.pathname !== '/import' && !handingOffToAddAsset) {
    return (
      <ErrorBoundary key="onboarding">
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="*" element={<Navigate to="/onboarding" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <div className="flex min-h-dvh bg-page">
      {/* Keyboard users: jump past the sidebar/header straight to the page. */}
      <a
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[300] focus:px-3 focus:py-2 focus:rounded-lg focus:bg-brand-600 focus:text-white focus:text-sm focus:font-medium"
      >
        Skip to content
      </a>
      {!viewOnly && <LockScreen />}
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 app-scale">
        {!viewOnly && <UpdateBanner />}
        <TopHeader />
        {viewer && <ViewOnlyBanner ownerName={viewer.ownerName} updatedAt={viewer.updatedAt} onRefresh={viewer.onRefresh} />}
        <main id="main-content" tabIndex={-1} className="focus:outline-none flex-1 flex flex-col w-full max-w-[1240px] mx-auto px-4 pt-5 pb-36 sm:px-6 sm:pt-6 sm:pb-36 md:px-8 md:pt-7 md:pb-10">
          <ErrorBoundary key={`${location.pathname}#${pageRefresh}`}>
            <Suspense fallback={<RouteFallback />}>
              <div key={`${location.pathname}#${pageRefresh}`} className={`animate-page-in ${['/settings', '/whats-new'].includes(location.pathname) ? 'flex-1 flex flex-col' : ''}`} data-page>
                {viewOnly ? (
                  <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/wealth" element={<Wealth />} />
                    <Route path="/wealth/performance" element={<InvestmentPnL />} />
                    <Route path="/transactions" element={<Transactions />} />
                    <Route path="/indices" element={<Indices />} />
                    <Route path="/essentials" element={<Essentials />} />
                    <Route path="/aura-today" element={<AuraToday />} />
                    <Route path="/valuation" element={<Valuation />} />
                    <Route path="/stock" element={<StockQuote />} />
                    <Route path="/calculators" element={<Calculators />} />
                    <Route path="*" element={<ViewOnlyBlockedRoute />} />
                  </Routes>
                ) : (
                  <Routes>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/wealth" element={<Wealth />} />
                  <Route path="/wealth/performance" element={<InvestmentPnL />} />
                  <Route path="/trades" element={<Navigate to="/wealth?tab=trades" replace />} />
                  <Route path="/essentials" element={<Essentials />} />
                  <Route path="/transactions" element={<Transactions />} />
                  <Route path="/import" element={<Import />} />
                  <Route path="/wealth/performance/import" element={<ImportRealizedPnl />} />
                  <Route path="/analytics" element={<Navigate to="/wealth?tab=analytics" replace />} />
                  <Route path="/valuation" element={<Valuation />} />
                  <Route path="/stock" element={<StockQuote />} />
                  <Route path="/calculators" element={<Calculators />} />
                  <Route path="/indices" element={<Indices />} />
                  <Route path="/aura-today" element={<AuraToday />} />
                  <Route path="/watchlist" element={<Watchlist />} />
                  <Route path="/note" element={<Note />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/whats-new" element={<WhatsNew />} />
                  <Route path="/tutorial" element={<Tutorial />} />
                  <Route path="/install" element={<InstallApp />} />
                  <Route path="/feedback" element={<Feedback />} />
                  <Route path="/onboarding" element={<Navigate to="/" replace />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
                )}
              </div>
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <BottomNav />
      <Toaster />
      <ConfirmHost />
      {!viewOnly && <NetworkBanner />}
      <PrivacyFab />
      {!viewOnly && <RevealEyePrompt />}
      {!viewOnly && <SuccessOverlay />}
      {!viewOnly && <InstallPromptModal />}
      {viewOnly && <ViewOnlyGuard />}
    </div>
  );
}

function InstallPromptListener() {
  const setDeferredPrompt = useInstallPromptStore((s) => s.setDeferredPrompt);
  const setInstalled = useInstallPromptStore((s) => s.setInstalled);

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', handler);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [setDeferredPrompt, setInstalled]);

  return null;
}

function LivePriceSync() {
  useLivePrices();
  useLiveSipValues();
  useLiveGoldPrice();
  return null;
}

function WeeklyDigestSync() {
  // Notification switches follow the account to every device.
  useNotificationPrefsSync();
  // The Saturday email itself is sent by the server; this keeps its data and on/off switch current.
  useDigestSync();
  // IPO allotment day: ask whether shares were allotted.
  useIpoAllotmentAlerts();
  return null;
}

/** Tapping a phone notification while the app is already open: the service worker focuses the app and
 *  sends the alert's screen here (a holding's details, a stock page...). */
function NotificationLinkListener() {
  const navigate = useNavigate();
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== 'aurafin-open-url' || !isInAppPath(e.data.url)) return;
      navigate(e.data.url);
    };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, [navigate]);
  return null;
}

function MarketAlertsSync() {
  useMarketAlerts();
  // Note page target prices.
  useBuyAlerts();
  // Lets the server reach this device with alerts even when the app is closed.
  usePushSubscription();
  return null;
}

function DataSync() {
  const setAssets = useAssetsStore((s) => s.setAssets);
  const setLiabilities = useLiabilitiesStore((s) => s.setLiabilities);
  const setGoals = useGoalsStore((s) => s.setGoals);
  const setTransactions = useTransactionsStore((s) => s.setTransactions);
  const setSnapshots = useSnapshotsStore((s) => s.setSnapshots);
  const setBudgetItems = useBudgetStore((s) => s.setItems);
  const setFinancialProfile = useFinancialProfileStore((s) => s.setItems);
  const setHouseholdProfiles = useHouseholdProfilesStore((s) => s.setProfiles);
  const setAssetsSynced = useSyncStatusStore((s) => s.setAssetsSynced);
  const setLiabilitiesSynced = useSyncStatusStore((s) => s.setLiabilitiesSynced);
  const setTransactionsSynced = useSyncStatusStore((s) => s.setTransactionsSynced);
  const setGoalsSynced = useSyncStatusStore((s) => s.setGoalsSynced);

  useFirestoreCollectionSync<Asset>('assets', setAssets, setAssetsSynced);
  useFirestoreCollectionSync<Liability>('liabilities', setLiabilities, setLiabilitiesSynced);
  useFirestoreCollectionSync<Goal>('goals', setGoals, setGoalsSynced);
  useFirestoreCollectionSync<Transaction>('transactions', setTransactions, setTransactionsSynced);
  useFirestoreCollectionSync<Snapshot>('snapshots', setSnapshots);
  useFirestoreCollectionSync<BudgetItem>('budgets', setBudgetItems);
  useFirestoreCollectionSync<FinancialProfile>('financialProfile', setFinancialProfile);
  useFirestoreCollectionSync<HouseholdProfile>('profiles', setHouseholdProfiles);
  useAvatarSync();
  useAppLockSync();
  useWealthFilterSync();
  useTableSortSync();
  useWatchlistSync();
  useAccountStateSync();
  // Keeps the view-only share link (Settings > Shared access) current while it is switched on.
  useShareSync();
  useBasicDetailsSync();
  useFloatingEyeSync();
  // Pushes saves made while the network was weak/offline once it returns.
  usePendingFlush();
  // Keeps the saved market tables fresh (once a minute) for offline viewing.
  useBackgroundDataCache();
  // Preloads other screens' data (watchlist prices) so they open already filled.
  useAppWarmup();
  usePauseHoverOnScroll(); // lighter page while scrolling, on every screen
  // Records today's live net worth as the day's history point automatically, so
  // the "Net worth over time" chart keeps building (Saturdays only) without tapping "Take Snapshot".
  useAutoNetWorthHistory();

  // One-time backfill: data created before household profiles existed has
  // no profileId. While there's exactly one profile, "whose data is this"
  // is unambiguous, so quietly tag any orphaned records with it. This stops
  // being safe (and stops running) the moment a second profile is added.
  const user = useAuthStore((s) => s.user);
  const profiles = useHouseholdProfilesStore((s) => s.profiles);
  const assets = useAssetsStore((s) => s.assets);
  const liabilities = useLiabilitiesStore((s) => s.liabilities);
  const goals = useGoalsStore((s) => s.goals);
  const transactions = useTransactionsStore((s) => s.transactions);

  useEffect(() => {
    if (!user || profiles.length !== 1) return;
    const soleProfileId = profiles[0].id;
    // Pass the user (not just the uid) so a guest's records are stamped in
    // their on-device storage instead of being sent to Firestore.
    assignOrphanDataToProfile(user, 'assets', assets, soleProfileId);
    assignOrphanDataToProfile(user, 'liabilities', liabilities, soleProfileId);
    assignOrphanDataToProfile(user, 'goals', goals, soleProfileId);
    assignOrphanDataToProfile(user, 'transactions', transactions, soleProfileId);
  }, [user, profiles, assets, liabilities, goals, transactions]);

  // Offline-safe fallback: if the server never confirms (no connection),
  // don't leave headline figures in a skeleton state forever — show
  // whatever the cache has after a few seconds. Also force every
  // collection's "initial load" flag on, so a genuinely unreachable
  // Firestore (no persisted cache available at all, e.g. a first-ever
  // visit with no network) doesn't leave the whole app stuck behind the
  // full-screen loading gate in App() below forever.
  const forceMarkAllLoaded = useSyncStatusStore((s) => s.forceMarkAllLoaded);
  useEffect(() => {
    const timer = setTimeout(() => {
      // Only treat a collection as "known" if it actually holds data. An
      // empty store after 3s on a weak/no connection usually means "not
      // loaded yet", not "you have nothing" -- confirming it here is what
      // made the app claim "No assets yet" / show Rs 0 offline. Empty ones
      // stay as skeletons until the server really answers.
      if (useAssetsStore.getState().assets.length > 0) setAssetsSynced(false);
      if (useLiabilitiesStore.getState().liabilities.length > 0) setLiabilitiesSynced(false);
      if (useTransactionsStore.getState().transactions.length > 0) setTransactionsSynced(false);
      if (useGoalsStore.getState().goals.length > 0) setGoalsSynced(false);
      // Unblock the app's loading gate regardless (it only needs "something
      // to render", not confirmed data).
      forceMarkAllLoaded(ALL_USER_COLLECTIONS);
    }, 3000);
    return () => clearTimeout(timer);
  }, [setAssetsSynced, setLiabilitiesSynced, setTransactionsSynced, setGoalsSynced, forceMarkAllLoaded]);

  return null;
}

/**
 * Gates rendering of the real app behind two async things finishing:
 * Firebase confirming who's signed in (handled above in App by `loading`),
 * and — this component's job — every Firestore collection DataSync
 * subscribes to having delivered its first snapshot. Without this second
 * gate, `<AppShell />` would mount immediately after auth resolves while
 * every store (assets, goals, transactions, ...) was still sitting at its
 * initial `[]`, so every page briefly rendered its real "you have no
 * data yet" empty state before the first snapshot arrived and replaced it
 * — indistinguishable, for that flash, from an account that's genuinely
 * empty.
 *
 * `needsOnboarding` skips the gate: a brand-new account has no data to
 * wait for, and the onboarding wizard doesn't render anything
 * data-dependent, so making it wait here would just be a pointless delay.
 *
 * `/import` is also exempted, for the same reason AppShell special-cases
 * it: the wizard's "Import from Broker" step fires completeOnboarding()
 * and navigate('/import') together, so needsOnboarding can flip to false
 * a render before the first Firestore snapshot lands for a brand-new
 * account. Without this exemption, this gate would return null right
 * then — unmounting AppShell (and the router state it's about to act on)
 * until data finishes loading — and once it remounts, the person has
 * often already bailed out to the default route, landing on the
 * Dashboard instead of the import screen they actually clicked into.
 */
function AppReady({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const needsOnboarding = useAuthStore((s) => s.needsOnboarding);
  const loaded = useSyncStatusStore((s) => s.loadedCollections);
  const [timedOut, setTimedOut] = useState(false);

  // Safety net (offline / very slow network): after 2.5s show whatever we
  // have rather than a loading screen for minutes.
  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), 1200);
    return () => clearTimeout(t);
  }, []);

  // Cache-first: the first snapshot (from IndexedDB cache OR server) is
  // enough to render. Pages already show skeletons for headline numbers
  // until the server confirms (see Dashboard's *DataKnown flags), and live
  // prices fill in afterwards, so there is no reason to block the whole app.
  const dataReady = ALL_USER_COLLECTIONS.every((c) => loaded[c]);
  const blocked = !needsOnboarding && !dataReady && !timedOut && location.pathname !== '/import';

  // The instant HTML shell stays up while we wait, and goes once the real page renders.
  useEffect(() => {
    if (!blocked) hideBootShell();
  }, [blocked]);

  if (blocked) return <AuthLoading message="Loading your account…" />;
  return <>{children}</>;
}

/**
 * A page opened from a share link (/share/<token>): the real app (same sidebar, top bar, Overview,
 * Wealth, Performance and Money screens, same styling) drawn from the owner's shared copy, with every
 * way of changing data switched off. No account, no sync hooks, nothing saved.
 */
function ViewerApp({ token }: { token: string }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'error' | 'legacy'>('loading');
  const [meta, setMeta] = useState<{ ownerName: string; updatedAt: number }>({ ownerName: '', updatedAt: Date.now() });
  const initTheme = useUiStore((s) => s.initTheme);
  const initSidebar = useUiStore((s) => s.initSidebar);
  const initDisplaySettings = useDisplaySettingsStore((s) => s.init);

  useEffect(() => {
    initTheme();
    initSidebar();
    initDisplaySettings();
    revealAmountsForViewer();
    hideBootShell();
    // Keep the shared page out of search engines.
    const m = document.createElement('meta');
    m.name = 'robots';
    m.content = 'noindex, nofollow';
    document.head.appendChild(m);
    const prevTitle = document.title;
    document.title = 'Shared portfolio · Aurafin';
    return () => {
      m.remove();
      document.title = prevTitle;
    };
  }, [initTheme, initSidebar, initDisplaySettings]);

  // Shows whatever the owner's shared copy holds right now (used by the live listener and the Refresh button).
  const applySnapshot = useCallback((snap: DocumentSnapshot) => {
    if (!snap.exists()) {
      setStatus('missing');
      return;
    }
    const d = snap.data() as ShareDoc;
    const p = typeof d.payload === 'string' ? parseSharePayload(d.payload) : null;
    if (!p) {
      // A link made by an older version holds a short summary only: show that simple page until
      // the owner's app refreshes the link (it does so by itself the next time it is open).
      setStatus(typeof d.payload === 'string' && d.payload.includes('"v":1') ? 'legacy' : 'error');
      return;
    }
    hydrateViewerStores(p, d.ownerName || '');
    setMeta((m) => ({ ...m, ownerName: d.ownerName || '', updatedAt: d.updatedAt || d.createdAt || Date.now() }));
    setStatus('ready');
  }, []);

  useEffect(() => {
    return onSnapshot(
      doc(db, 'shares', token),
      applySnapshot,
      (err) => setStatus(err?.code === 'permission-denied' || err?.code === 'not-found' ? 'missing' : 'error')
    );
  }, [token, applySnapshot]);

  /** Refresh button: reload the shared copy from the server, plus the live prices and index levels. */
  const refreshAll = useCallback(async () => {
    window.dispatchEvent(new Event(REFRESH_PRICES_EVENT));
    await Promise.allSettled([
      getDocFromServer(doc(db, 'shares', token)).then(applySnapshot),
      refreshIndexQuotes(),
    ]);
  }, [token, applySnapshot]);

  if (status === 'legacy') return <Suspense fallback={null}><SharedView token={token} /></Suspense>;
  if (status === 'ready') {
    return (
      <BrowserRouter basename={VIEW_ONLY_BASE}>
        <AppShell viewer={{ ...meta, onRefresh: refreshAll }} />
      </BrowserRouter>
    );
  }
  return (
    <div className="min-h-dvh bg-page flex items-center justify-center px-6 text-center">
      {status === 'loading' ? (
        <LoadingDots />
      ) : (
        <div className="max-w-sm">
          <p className="text-lg font-semibold text-ink">
            {status === 'missing' ? 'This link is no longer active' : 'This link could not be opened'}
          </p>
          <p className="mt-2 text-sm text-muted">
            {status === 'missing'
              ? 'The owner has stopped sharing this portfolio, or the link is not correct. Ask them for a new link.'
              : 'Please check your connection and try again.'}
          </p>
        </div>
      )}
    </div>
  );
}

function MainApp() {
  // Public policy pages: reachable signed-out (and by Google's verification bot).
  const legalPath = window.location.pathname.replace(/\/+$/, '');
  const legalKind = legalPath === '/privacy' ? 'privacy' : legalPath === '/terms' ? 'terms' : null;
  // "Reset PIN" / "Reset Password" buttons in the emails: work in any browser, signed in or not.
  const resetPinPage = legalPath === '/reset-pin';
  const resetPasswordPage = legalPath === '/reset-password';
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);
  const needsVerify = useAuthStore((s) => s.needsVerify);
  const init = useAuthStore((s) => s.init);
  const initTheme = useUiStore((s) => s.initTheme);
  const initPrivacy = useUiStore((s) => s.initPrivacy);
  const initSidebar = useUiStore((s) => s.initSidebar);
  const initLock = useAppLockStore((s) => s.init);
  const initDisplaySettings = useDisplaySettingsStore((s) => s.init);
  const initNotificationPrefs = useNotificationPreferencesStore((s) => s.init);
  const startRouteChecked = useRef(false);

  useEffect(() => {
    init();
    initTheme();
    initPrivacy();
    initSidebar();
    initLock();
    initDisplaySettings();
    initNotificationPrefs();
  }, [init, initTheme, initPrivacy, initSidebar, initLock, initDisplaySettings, initNotificationPrefs]);

  useEffect(() => {
    // Signed-out or legal pages have no Overview to wait for: drop the shell straight away.
    if (legalKind || resetPinPage || resetPasswordPage || (!loading && !user)) hideBootShell();
  }, [legalKind, resetPinPage, resetPasswordPage, loading, user]);

  if (legalKind) return <Suspense fallback={null}><LegalPage kind={legalKind} /></Suspense>;
  if (resetPinPage) return <Suspense fallback={null}><ResetPinPage /></Suspense>;
  if (resetPasswordPage) return <Suspense fallback={null}><ResetPasswordPage /></Suspense>;

  if (loading) {
    return null;
  }

  if (!user && legalPath === '/calculators') {
    // Public calculators, opened from the login page's "Calculators" link.
    return <Suspense fallback={null}><PublicCalculators /></Suspense>;
  }

  if (!user) {
    // Signed out (logout, expired session, fresh visit): the address goes back
    // to the start page too, instead of keeping the old /essentials?tab=... URL.
    if (window.location.pathname !== '/') window.history.replaceState(null, '', '/');
    return <Suspense fallback={null}><Login /></Suspense>;
  }

  // Before any sync or alerts start: the email address must be proven to be theirs.
  if (needsVerify) return <Suspense fallback={null}><VerifyEmail /></Suspense>;

  // Logging in or opening the app starts on the Overview page, at the top. A refresh (the browser's
  // reload, or tapping the tab you're on) stays on that same page. Done before <BrowserRouter>
  // mounts so it reads the corrected URL (no flash of the old page).
  if (!startRouteChecked.current) {
    startRouteChecked.current = true;
    // A refresh the person asked for on a page (tapping the tab they're on)
    // reloads onto that same page.
    let keepPage = false;
    try {
      keepPage = sessionStorage.getItem(KEEP_PAGE_FLAG) === '1';
      sessionStorage.removeItem(KEEP_PAGE_FLAG);
    } catch { /* ignore */ }
    // A plain browser refresh (F5, the reload button, pull-to-refresh) also stays exactly where it was.
    try {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      if (nav?.type === 'reload') keepPage = true;
    } catch { /* ignore */ }
    if (!keepPage && window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/');
    }
    // Drop the cache-busting "_r" the refresh added, leaving the rest of the address as it was.
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.has('_r')) {
        u.searchParams.delete('_r');
        window.history.replaceState(null, '', u.pathname + u.search + u.hash);
      }
    } catch { /* ignore */ }
  }

  return (
    <BrowserRouter>
      {/* DataSync mounts unconditionally so its Firestore listeners start
          right away — it's what AppReady above is waiting to hear from. */}
      <DataSync />
      <LivePriceSync />
      <WeeklyDigestSync />
      <MarketAlertsSync />
      <NotificationLinkListener />
      <InstallPromptListener />
      <AppReady>
        <AppShell />
      </AppReady>
    </BrowserRouter>
  );
}

export default function App() {
  // View-only link from Settings > Shared access: opens for anyone, signed in or not, and can only read.
  // Decided before anything else so a share page never starts the account / sync machinery.
  if (VIEW_ONLY_TOKEN) return <ViewerApp token={VIEW_ONLY_TOKEN} />;
  return <MainApp />;
}
