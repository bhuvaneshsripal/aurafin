/** Shows the full-screen "done" animation (see components/SuccessOverlay). Works from anywhere,
 *  even if the screen that triggered it is about to disappear (e.g. a holding that was just fully sold). */
export const SUCCESS_FLASH_EVENT = 'aurafin:success-flash';

export interface SuccessFlash {
  title: string;
  subtitle?: string;
  /** Optional line shown in a pill at the bottom, e.g. "Credited ₹200 to HDFC Savings". */
  note?: string;
}

export function showSuccessFlash(detail: SuccessFlash) {
  window.dispatchEvent(new CustomEvent<SuccessFlash>(SUCCESS_FLASH_EVENT, { detail }));
}
