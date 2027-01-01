import { create } from 'zustand';

/** How many Note page stocks are at or below their target price. Set by useBuyAlerts. */
export const useNoteDotStore = create<{ count: number }>(() => ({ count: 0 }));
