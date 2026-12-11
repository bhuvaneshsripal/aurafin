import { create } from 'zustand';

/**
 * The number printed on the Overview "ATM card" face. Purely decorative: it is
 * never used for anything. People may change it in Settings > Preferences, but
 * must not enter a real card number (see isLikelyRealCard).
 * Saved with the account (synced by useAccountStateSync), not just this device.
 */
export const ATM_CARD_KEY = 'aurafin-atm-card-number';
export const DEFAULT_ATM_CARD_NUMBER = '1234567890123456';

/** Digits only, 16 long. */
export function cleanCardDigits(v: string): string {
  return v.replace(/\D/g, '').slice(0, 16);
}

/** "1234567890123456" -> "1234 5678 9012 3456" */
export function formatCardNumber(digits: string): string {
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** Real payment cards pass the Luhn checksum; a made-up number usually does not.
 *  Used to stop people saving what looks like their real card number. */
export function isLikelyRealCard(digits: string): boolean {
  if (digits.length < 13) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

function readStored(): string {
  try {
    const v = cleanCardDigits(localStorage.getItem(ATM_CARD_KEY) || '');
    return v.length === 16 && !isLikelyRealCard(v) ? v : DEFAULT_ATM_CARD_NUMBER;
  } catch {
    return DEFAULT_ATM_CARD_NUMBER;
  }
}

interface AtmCardState {
  digits: string;
  setDigits: (digits: string) => void;
  reset: () => void;
  /** Re-read from the device copy (after the account's copy arrives). */
  init: () => void;
}

export const useAtmCardStore = create<AtmCardState>((set) => ({
  digits: readStored(),
  setDigits: (digits) => {
    const clean = cleanCardDigits(digits);
    if (clean.length !== 16 || isLikelyRealCard(clean)) return;
    try {
      localStorage.setItem(ATM_CARD_KEY, clean);
    } catch {
      /* storage blocked: kept for this session only */
    }
    set({ digits: clean });
  },
  reset: () => {
    try {
      localStorage.removeItem(ATM_CARD_KEY);
    } catch {
      /* ignore */
    }
    set({ digits: DEFAULT_ATM_CARD_NUMBER });
  },
  init: () => set({ digits: readStored() }),
}));
