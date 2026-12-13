import { create } from 'zustand';

/** The Assets tab's Category/Type/Currency filter selection. */
export interface WealthFilterSelection {
  categories: string[];
  types: string[];
  currencies: string[];
  /** Holdings sort choice (Sort by sheet / column headers), synced too. */
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  /** Tags, Analysis and the Advanced filters (demat account, profit/loss,
   *  today's move, holding period, sector) — synced the same way. */
  tags?: string[];
  analysis?: string[];
  accounts?: string[];
  pnl?: string[];
  moves?: string[];
  periods?: string[];
  sectors?: string[];
}

export const WEALTH_EXTRA_FILTER_FIELDS = ['tags', 'analysis', 'accounts', 'pnl', 'moves', 'periods', 'sectors'] as const;
export type WealthExtraFilterField = (typeof WEALTH_EXTRA_FILTER_FIELDS)[number];

interface WealthFilterState extends WealthFilterSelection {
  /** True once the synced value (the Firestore doc, or guest localStorage)
   *  has been loaded at least once. Lets the Wealth page hold off applying
   *  its default filter render until it knows whether a saved selection is
   *  coming, instead of briefly showing "no filter" and then jumping to the
   *  real one a moment later. */
  loaded: boolean;
  sortKey: string;
  sortDir: 'asc' | 'desc';
  tags: string[];
  analysis: string[];
  accounts: string[];
  pnl: string[];
  moves: string[];
  periods: string[];
  sectors: string[];
  setExtra: (v: Partial<Record<WealthExtraFilterField, string[]>>) => void;
  setCategories: (v: string[]) => void;
  setTypes: (v: string[]) => void;
  setCurrencies: (v: string[]) => void;
  /** Called by useWealthFilterSync whenever the remote value changes
   *  (including on sign-out, with `null`, to clear it for the next account). */
  syncFromRemote: (v: WealthFilterSelection | null) => void;
}

export const useWealthFilterStore = create<WealthFilterState>((set) => ({
  categories: [],
  types: [],
  currencies: [],
  loaded: false,
  sortKey: 'recent',
  sortDir: 'desc',
  tags: [],
  analysis: [],
  accounts: [],
  pnl: [],
  moves: [],
  periods: [],
  sectors: [],
  setExtra: (v) => set(v),
  setCategories: (categories) => set({ categories }),
  setTypes: (types) => set({ types }),
  setCurrencies: (currencies) => set({ currencies }),
  syncFromRemote: (v) =>
    set({
      categories: v?.categories ?? [],
      types: v?.types ?? [],
      currencies: v?.currencies ?? [],
      sortKey: v?.sortKey ?? 'recent',
      sortDir: v?.sortDir === 'asc' ? 'asc' : 'desc',
      tags: v?.tags ?? [],
      analysis: v?.analysis ?? [],
      accounts: v?.accounts ?? [],
      pnl: v?.pnl ?? [],
      moves: v?.moves ?? [],
      periods: v?.periods ?? [],
      sectors: v?.sectors ?? [],
      loaded: true,
    }),
}));
