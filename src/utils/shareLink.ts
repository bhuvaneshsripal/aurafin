import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAssetsStore } from '../store/assetsStore';
import { useLiabilitiesStore } from '../store/liabilitiesStore';
import { useGoalsStore } from '../store/goalsStore';
import { useHouseholdProfilesStore } from '../store/householdProfilesStore';
import { useLivePricesStore, type SipLiveEntry } from '../store/livePricesStore';
import { useSnapshotsStore } from '../store/snapshotsStore';
import { useTransactionsStore } from '../store/transactionsStore';
import { useBudgetStore } from '../store/budgetStore';
import { useFinancialProfileStore } from '../store/financialProfileStore';
import { useAvatarStore } from '../store/avatarStore';
import { useAuthStore } from '../store/authStore';
import type { Asset, BudgetItem, FinancialProfile, Goal, HouseholdProfile, Liability, Snapshot, Transaction } from '../types';

/**
 * View-only share link.
 *
 * The owner's app writes a small, read-only COPY of the headline figures to `shares/{token}`.
 * The token is a long random string, so only someone holding the link can open the copy
 * (Firestore rules allow a single-document read but never a listing). The viewer page never
 * signs in and has no way to write: the rules only let the owner create / update / delete.
 * Deleting the document (Stop sharing) kills the link immediately.
 *
 * The copy is what the real app needs to draw its own screens (Overview, Wealth, Performance,
 * Money), so the link looks exactly like the app but can only read. Private details are removed
 * before it leaves the owner's device: notes, account / folio / UAN / registration numbers,
 * nominee and tenant names, card last-4, transaction notes. PINs, security answers, basic
 * details and watchlist are never included. The financial profile (age, income, expenses) is included so Essentials can be viewed.
 */

export interface SharedAsset {
  id: string;
  name: string;
  cls: string;
  value: number;
  invested?: number;
  pnl?: number;
  pct?: number;
  qty?: number;
  profileId?: string;
}

export interface SharedLiability {
  id: string;
  name: string;
  cls?: string;
  outstanding: number;
  emi?: number;
  lender?: string;
  profileId?: string;
}

export interface SharedGoal {
  id: string;
  name: string;
  target: number;
  current: number;
  targetDate?: string;
  /** Progress follows net worth instead of `current`. */
  linked?: boolean;
  profileId?: string;
}

export interface SharedProfile {
  id: string;
  name: string;
  colour: string;
}

export interface SharePayload {
  v: 1;
  currency: string;
  assets: SharedAsset[];
  liabilities: SharedLiability[];
  goals: SharedGoal[];
  profiles: SharedProfile[];
}

export interface ShareDoc {
  ownerUid: string;
  ownerName: string;
  createdAt: number;
  updatedAt: number;
  /** JSON of SharePayload (one string keeps the document small and schema-free). */
  payload: string;
}

/** Live market numbers frozen at the moment the copy was made, so the viewer sees the owner's exact figures. */
export interface SharedLive {
  prices: Record<string, number>;
  previousCloses: Record<string, number>;
  sipValues: Record<string, SipLiveEntry>;
  goldPricePerGram: number | null;
  goldPriceAsOf: number | null;
  pricesUpdatedAt: number | null;
}

/** Version 2: full records for the real app's screens (version 1 was a short summary). */
export interface SharePayloadV2 {
  v: 2;
  currency: string;
  builtAt: number;
  assets: Asset[];
  liabilities: Liability[];
  goals: Goal[];
  profiles: HouseholdProfile[];
  snapshots: Snapshot[];
  transactions: Transaction[];
  budgets: BudgetItem[];
  /** Age, monthly income and expenses: lets Essentials (financial health) show on the link. Optional: older copies lack it. */
  financialProfile?: FinancialProfile | null;
  /** The owner's profile picture (small square JPEG data URL), so the link shows it in the top bar. */
  avatar?: string | null;
  live: SharedLive;
}

/** Firestore documents are capped at 1 MiB; stay well under it. */
const MAX_PAYLOAD_CHARS = 900_000;
const BUILT_AT = /"builtAt":\d+,?/;

export function firstName(full: string | null | undefined): string {
  const t = (full ?? '').trim();
  if (!t || t.includes('@')) return '';
  return t.split(/\s+/)[0];
}

/** Long, unguessable link id (192 bits, URL-safe). */
export function generateShareToken(): string {
  const bytes = new Uint8Array(24);
  const c = globalThis.crypto;
  if (!c || typeof c.getRandomValues !== 'function') {
    // Never fall back to Math.random: a guessable link would expose someone's finances.
    throw new Error('This browser cannot create a secure link.');
  }
  c.getRandomValues(bytes);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function shareUrl(token: string): string {
  return `${window.location.origin}/share/${token}`;
}

/** Removes private details from an asset before it is shared. */
function cleanAsset(a: Asset): Asset {
  const out: Asset = { ...a };
  delete out.notes;
  delete out.last4;
  if (out.fundDetails) out.fundDetails = { ...out.fundDetails, folio: undefined };
  if (out.epf) out.epf = { ...out.epf, uan: undefined };
  if (out.ppf) out.ppf = { ...out.ppf, accountNumber: undefined, nominee: undefined };
  if (out.property) {
    out.property = { ...out.property, registrationNo: undefined, tenantName: undefined, coOwners: undefined };
  }
  return out;
}

function cleanLiability(l: Liability): Liability {
  const out: Liability = { ...l };
  delete out.notes;
  delete out.last4;
  return out;
}

function cleanTransaction(t: Transaction): Transaction {
  const out: Transaction = { ...t };
  delete out.note;
  return out;
}

/** Only the prices of things the person actually holds (the price cache also holds watchlist and search results). */
function pickHeld(map: Record<string, number>, assets: Asset[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const a of assets) {
    const key = a.symbol?.toUpperCase();
    if (key && map[key] !== undefined) out[key] = map[key];
  }
  return out;
}

/** Builds the read-only copy from what is on screen right now (live prices included). */
export function buildSharePayload(): SharePayloadV2 {
  const assets = useAssetsStore.getState().assets;
  const liabilities = useLiabilitiesStore.getState().liabilities;
  const goals = useGoalsStore.getState().goals;
  const profiles = useHouseholdProfilesStore.getState().profiles;
  const live = useLivePricesStore.getState();

  // Most common currency among the assets (the app sums values as one currency).
  const counts = new Map<string, number>();
  assets.forEach((a) => counts.set(a.currency, (counts.get(a.currency) ?? 0) + 1));
  const currency = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'INR';

  const sipValues: Record<string, SipLiveEntry> = {};
  for (const a of assets) {
    const key = a.symbol?.trim();
    if (key && live.sipValues[key]) sipValues[key] = live.sipValues[key];
  }

  return {
    v: 2,
    currency,
    builtAt: Date.now(),
    assets: assets.map(cleanAsset),
    liabilities: liabilities.map(cleanLiability),
    goals: [...goals],
    // The viewer always opens on "All"; the owner's default-profile flag is theirs to keep.
    profiles: profiles.map((p) => ({ ...p, isDefault: undefined })),
    snapshots: [...useSnapshotsStore.getState().snapshots],
    transactions: useTransactionsStore.getState().transactions.map(cleanTransaction),
    budgets: [...useBudgetStore.getState().items],
    financialProfile: useFinancialProfileStore.getState().profile ?? null,
    avatar: (() => {
      // The uploaded picture, else the Google photo link (same order the app itself uses).
      const a = useAvatarStore.getState().dataUrl ?? useAuthStore.getState().user?.photoURL ?? null;
      return a && a.length <= 200_000 ? a : null; // keep the shared copy well under Firestore's size limit
    })(),
    live: {
      prices: pickHeld(live.prices, assets),
      previousCloses: pickHeld(live.previousCloses, assets),
      sipValues,
      goldPricePerGram: live.goldPricePerGram,
      goldPriceAsOf: live.goldPriceAsOf,
      pricesUpdatedAt: live.pricesUpdatedAt,
    },
  };
}

export function serializePayload(p: SharePayloadV2): string {
  // JSON.stringify drops `undefined` fields, keeping the copy compact.
  let json = JSON.stringify(p);
  // Too big for one Firestore document: drop the least important history first.
  if (json.length > MAX_PAYLOAD_CHARS) {
    json = JSON.stringify({ ...p, budgets: [] });
  }
  if (json.length > MAX_PAYLOAD_CHARS) {
    const keep = [...p.transactions].sort((a, b) => b.date.localeCompare(a.date));
    for (const n of [500, 250, 100, 0]) {
      json = JSON.stringify({ ...p, budgets: [], transactions: keep.slice(0, n) });
      if (json.length <= MAX_PAYLOAD_CHARS) break;
    }
  }
  if (json.length > MAX_PAYLOAD_CHARS) throw new Error('Your portfolio is too large to share as a link.');
  return json;
}

/** Creates a brand-new link (replacing any earlier one, which stops working). */
export async function createShareLink(uid: string, ownerName: string, previousToken?: string | null): Promise<string> {
  const token = generateShareToken();
  const now = Date.now();
  const body: ShareDoc = {
    ownerUid: uid,
    ownerName: firstName(ownerName),
    createdAt: now,
    updatedAt: now,
    payload: serializePayload(buildSharePayload()),
  };
  await setDoc(doc(db, 'shares', token), body);
  await setDoc(doc(db, 'users', uid, 'shareLink', 'main'), { token, createdAt: now });
  if (previousToken && previousToken !== token) {
    try {
      await deleteDoc(doc(db, 'shares', previousToken));
    } catch {
      /* the old copy stays unreachable once the owner's pointer moved on */
    }
  }
  return token;
}

/** Stops sharing: the link shows "no longer active" right away. */
export async function revokeShareLink(uid: string, token: string | null): Promise<void> {
  if (token) {
    try {
      await deleteDoc(doc(db, 'shares', token));
    } catch {
      /* already gone */
    }
  }
  await deleteDoc(doc(db, 'users', uid, 'shareLink', 'main'));
}

/** Pushes fresh figures into the existing link. Returns the JSON sent, or null when nothing changed. */
export async function pushShareUpdate(token: string, ownerName: string, lastJson: string | null): Promise<string | null> {
  const json = serializePayload(buildSharePayload());
  // `builtAt` changes on every build; only real changes (data or prices) are worth a write.
  if (lastJson !== null && json.replace(BUILT_AT, '') === lastJson.replace(BUILT_AT, '')) return null;
  await updateDoc(doc(db, 'shares', token), {
    payload: json,
    updatedAt: Date.now(),
    ownerName: firstName(ownerName),
  });
  return json;
}

/** Best-effort cleanup used when the account's data is wiped. */
export async function revokeShareLinkForUser(uid: string): Promise<void> {
  try {
    const link = await getDoc(doc(db, 'users', uid, 'shareLink', 'main'));
    const token = link.exists() ? (link.data().token as string | undefined) : undefined;
    await revokeShareLink(uid, token ?? null);
  } catch {
    /* nothing shared, or offline: the next visit can stop it from Settings */
  }
}
