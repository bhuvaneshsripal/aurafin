import { create } from 'zustand';
import type { ReactNode } from 'react';

export interface ConfirmOptions {
  title?: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  tone?: 'destructive' | 'neutral';
}

interface ConfirmState {
  open: boolean;
  options: ConfirmOptions;
  resolve: ((ok: boolean) => void) | null;
  ask: (options: ConfirmOptions) => Promise<boolean>;
  settle: (ok: boolean) => void;
}

export const useConfirmStore = create<ConfirmState>((set, get) => ({
  open: false,
  options: {},
  resolve: null,
  ask: (options) =>
    new Promise<boolean>((resolve) => {
      // A second request while one is open cancels the first.
      get().resolve?.(false);
      set({ open: true, options, resolve });
    }),
  settle: (ok) => {
    const { resolve } = get();
    set({ open: false, resolve: null });
    resolve?.(ok);
  },
}));

/** Ask "are you sure?" for any delete/remove/clear action, from anywhere (no component state needed).
 *  Resolves true only if the person presses the confirm button.
 *
 *    if (!(await confirmAction({ title: 'Delete this note?' }))) return;
 *    deleteNote(id);
 */
export function confirmAction(options: ConfirmOptions = {}): Promise<boolean> {
  return useConfirmStore.getState().ask(options);
}
