import { useAssetsStore } from '../store/assetsStore';
import { useLiabilitiesStore } from '../store/liabilitiesStore';
import { useGoalsStore } from '../store/goalsStore';
import { useTransactionsStore } from '../store/transactionsStore';
import { useSnapshotsStore } from '../store/snapshotsStore';
import { useBudgetStore } from '../store/budgetStore';
import { useFinancialProfileStore } from '../store/financialProfileStore';
import { useAvatarStore } from '../store/avatarStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { useLivePricesStore } from '../store/livePricesStore';
import { useSyncStatusStore } from '../store/syncStatusStore';
import { useAuthStore } from '../store/authStore';
import { useUiStore } from '../store/uiStore';
import { ALL_USER_COLLECTIONS } from '../hooks/useFirestoreSync';
import type { SharePayloadV2 } from '../utils/shareLink';

/** Reads the shared copy written by the owner's app (version 2 = full records). Anything else returns null. */
export function parseSharePayload(json: string): SharePayloadV2 | null {
  try {
    const p = JSON.parse(json) as Partial<SharePayloadV2>;
    if (p && p.v === 2 && Array.isArray(p.assets) && Array.isArray(p.liabilities)) {
      return {
        v: 2,
        currency: p.currency ?? 'INR',
        builtAt: p.builtAt ?? Date.now(),
        assets: p.assets,
        liabilities: p.liabilities,
        goals: p.goals ?? [],
        profiles: p.profiles ?? [],
        snapshots: p.snapshots ?? [],
        transactions: p.transactions ?? [],
        budgets: p.budgets ?? [],
        financialProfile: p.financialProfile ?? null,
        avatar: p.avatar ?? null,
        live: p.live ?? {
          prices: {},
          previousCloses: {},
          sipValues: {},
          goldPricePerGram: null,
          goldPriceAsOf: null,
          pricesUpdatedAt: null,
        },
      };
    }
  } catch {
    /* fall through */
  }
  return null;
}

/**
 * Fills the app's own stores from the shared copy, so the real screens draw exactly what the owner
 * sees. Called again every time the owner's app pushes a fresh copy. Nothing is saved anywhere:
 * storage is in-memory on a share link (utils/viewOnlyBoot) and no sync hook is mounted.
 */
export function hydrateViewerStores(p: SharePayloadV2, ownerName: string) {
  // A stand-in "signed in" person, so screens that show the account name / avatar render normally.
  // It has no real uid, so no write could ever be accepted for it (and writes are refused anyway).
  useAuthStore.setState({
    user: { uid: 'view-only', email: null, displayName: ownerName || 'Shared portfolio', photoURL: null, isAnonymous: false },
    loading: false,
    verifying: false,
    needsOnboarding: false,
  } as never);

  useAssetsStore.getState().setAssets(p.assets);
  useLiabilitiesStore.getState().setLiabilities(p.liabilities);
  useGoalsStore.getState().setGoals(p.goals);
  useTransactionsStore.getState().setTransactions(p.transactions);
  useSnapshotsStore.getState().setSnapshots(p.snapshots);
  useBudgetStore.getState().setItems(p.budgets);
  useHouseholdProfilesStore.getState().setProfiles(p.profiles);
  useFinancialProfileStore.getState().setItems(p.financialProfile ? [p.financialProfile] : []);
  useAvatarStore.getState().setDataUrl(p.avatar ?? null);

  // The owner's market numbers, frozen at the moment the copy was made.
  useLivePricesStore.setState({
    prices: p.live.prices,
    previousCloses: p.live.previousCloses,
    sipValues: p.live.sipValues,
    goldPricePerGram: p.live.goldPricePerGram,
    goldPriceAsOf: p.live.goldPriceAsOf,
    pricesUpdatedAt: p.live.pricesUpdatedAt ?? p.builtAt,
    lastUpdated: p.live.pricesUpdatedAt ?? p.builtAt,
    loading: false,
    pricesAttempted: true,
    sipValuesAttempted: true,
    goldAttempted: true,
    goldPriceLoading: false,
    goldPriceError: false,
  });

  // Every collection counts as loaded and confirmed, so no screen waits on a server answer.
  const sync = useSyncStatusStore.getState();
  ALL_USER_COLLECTIONS.forEach((c) => {
    sync.markCollectionLoaded(c);
    sync.markCollectionServerConfirmed(c);
  });
  sync.setAssetsSynced(false);
  sync.setLiabilitiesSynced(false);
  sync.setTransactionsSynced(false);
  sync.setGoalsSynced(false);
}

/** Amounts are shown on a share link (the eye in the top bar still hides them). */
export function revealAmountsForViewer() {
  if (useUiStore.getState().privacyMode) useUiStore.setState({ privacyMode: false });
}
