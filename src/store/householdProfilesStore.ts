import { create } from 'zustand';
import type { HouseholdProfile } from '../types';

// Kept in sessionStorage on purpose: a refresh keeps whichever profile you were
// on, but closing the app/tab and opening it again starts a new session, which
// opens to the profile marked as default in Settings (or "All profiles").
const ACTIVE_PROFILE_KEY = 'aurafin-active-profile';
// Separate from ACTIVE_PROFILE_KEY itself, since that key is *absent* both
// when this device has never chosen a profile AND when it explicitly chose
// "All Profiles" (removed on purpose) — this flag disambiguates the two so
// the synced default below is only ever applied once, on a truly new device.
const INIT_FLAG_KEY = 'aurafin-profile-init';

function getStoredActiveId(): string | null {
  try {
    return sessionStorage.getItem(ACTIVE_PROFILE_KEY);
  } catch {
    return null;
  }
}

function hasInitializedLocally(): boolean {
  try {
    return sessionStorage.getItem(INIT_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

function markInitializedLocally() {
  try {
    sessionStorage.setItem(INIT_FLAG_KEY, '1');
  } catch {
    // ignore storage failures (private browsing, etc.)
  }
}

interface HouseholdProfilesState {
  profiles: HouseholdProfile[];
  /** null = "All / Household" combined view. */
  activeProfileId: string | null;
  setProfiles: (profiles: HouseholdProfile[]) => void;
  setActiveProfileId: (id: string | null) => void;
}

export const useHouseholdProfilesStore = create<HouseholdProfilesState>((set) => ({
  profiles: [],
  activeProfileId: getStoredActiveId(),
  setProfiles: (profiles) => {
    // Manual order (set in Settings → Profiles) first; anything without one keeps creation order.
    const sorted = [...profiles].sort(
      (a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER) || a.createdAt - b.createdAt
    );

    // New session (app freshly opened): open to whichever profile the account
    // has marked as its default, rather than defaulting to "All Profiles".
    // A plain refresh keeps the session, so it keeps the current profile.
    if (!hasInitializedLocally()) {
      const remoteDefault = sorted.find((p) => p.isDefault);
      if (remoteDefault) {
        markInitializedLocally();
        try {
          sessionStorage.setItem(ACTIVE_PROFILE_KEY, remoteDefault.id);
        } catch {
          // ignore storage failures (private browsing, etc.)
        }
        set({ profiles: sorted, activeProfileId: remoteDefault.id });
        return;
      }
    }

    set({ profiles: sorted });
  },
  setActiveProfileId: (id) => {
    markInitializedLocally();
    try {
      if (id) sessionStorage.setItem(ACTIVE_PROFILE_KEY, id);
      else sessionStorage.removeItem(ACTIVE_PROFILE_KEY);
    } catch {
      // ignore storage failures (private browsing, etc.)
    }
    set({ activeProfileId: id });
  },
}));

/** A handful of pleasant, distinguishable avatar colours to offer when
 *  creating a new household profile. */
export const PROFILE_COLOURS = [
  '#2c6e49', // brand green
  '#e2603f', // coral
  '#5b6ee1', // indigo
  '#c9932a', // gold
  '#0f766e', // teal
  '#be185d', // rose
  '#7c3aed', // violet
  '#334155', // slate
];

/** Where "All profiles" sits in the profile order: 0 = first (default), profiles.length = last. */
export function allSlotOf(profiles: HouseholdProfile[]): number {
  const raw = profiles.find((p) => typeof p.allSlot === 'number')?.allSlot ?? 0;
  return Math.max(0, Math.min(raw, profiles.length));
}
