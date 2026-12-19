import { create } from 'zustand';
import type { NewsItem } from '../utils/auraNews';

// Saved ("watchlisted") headlines live on this device. Unlike the weekly feed they are NOT cleared on
// Sunday evening — a saved story stays until you un-save it yourself.
const KEY = 'aurafin-saved-news';

function load(): NewsItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as NewsItem[]).filter((i) => i && i.id && i.title && i.link) : [];
  } catch {
    return [];
  }
}

function persist(items: NewsItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // storage full / private mode: the saved list still works for this session
  }
}

interface SavedNewsState {
  items: NewsItem[];
  isSaved: (id: string) => boolean;
  toggle: (item: NewsItem) => void;
  remove: (id: string) => void;
}

export const useSavedNewsStore = create<SavedNewsState>((set, get) => ({
  items: load(),
  isSaved: (id) => get().items.some((i) => i.id === id),
  toggle: (item) => {
    const cur = get().items;
    const next = cur.some((i) => i.id === item.id) ? cur.filter((i) => i.id !== item.id) : [item, ...cur];
    persist(next);
    set({ items: next });
  },
  remove: (id) => {
    const next = get().items.filter((i) => i.id !== id);
    persist(next);
    set({ items: next });
  },
}));
