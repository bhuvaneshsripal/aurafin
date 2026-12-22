import { create } from 'zustand';

/** True while any Note page stock is at or below its target price. Set by useBuyAlerts. */
export const useNoteDotStore = create<{ reached: boolean }>(() => ({ reached: false }));
