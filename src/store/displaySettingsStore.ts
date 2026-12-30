import { create } from 'zustand';

// Base values these scales are relative to — matches the static values that
// used to live directly in index.css (html font-size, and the .app-scale
// zoom on the content column). First-time defaults: laptop 90% font / 100% screen,
// phone 90% font / 90% screen. The person can change both at any time.
const BASE_FONT_PX = 17;
const DEFAULT_FONT_SCALE = 0.9;
const DEFAULT_SCREEN_SCALE = 1;
const PHONE_SCREEN_SCALE = 0.9;
// Narrow screens, plus phones held sideways (wider, but short and touch-only).
const PHONE_QUERY = '(max-width: 767px), (pointer: coarse) and (max-height: 500px)';

const FONT_STEP = 0.05;
const FONT_MIN = 0.85;
const FONT_MAX = 1.3;

const SCREEN_STEP = 0.05;
const SCREEN_MIN = 0.75;
const SCREEN_MAX = 1.15;

const FONT_KEY = 'aurafin-font-scale';
const SCREEN_KEY = 'aurafin-screen-scale';

const EYE_SHOW_KEY = 'aurafin-floating-eye';
const EYE_POS_KEY = 'aurafin-floating-eye-pos';

/**
 * Where the floating eye was left. `x` is px from the left edge. With
 * `anchor: 'bottom'`, `y` is px from the bottom edge of the screen: the bottom
 * is the same place in the browser and in the installed app (the browser's
 * address bar only changes the top), so the eye stays put when switching.
 * Older saves have no anchor: there `y` was px from the top.
 */
export type EyePos = { x: number; y: number; anchor?: 'bottom'; /** When the person last dragged it (ms). Newest move wins across devices. */ at?: number };

function readEyePos(): EyePos | null {
  try {
    const p = JSON.parse(localStorage.getItem(EYE_POS_KEY) ?? 'null');
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    const at = Number.isFinite(p.at) ? { at: p.at as number } : {};
    return p.anchor === 'bottom' ? { x: p.x, y: p.y, anchor: 'bottom', ...at } : { x: p.x, y: p.y, ...at };
  } catch {
    return null;
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

// Round to avoid floating point noise like 0.9500000000000001 after repeated
// +/- taps.
function round(value: number) {
  return Math.round(value * 100) / 100;
}

function deviceScreenScale() {
  return window.matchMedia(PHONE_QUERY).matches ? PHONE_SCREEN_SCALE : DEFAULT_SCREEN_SCALE;
}

/** True if this browser was already using the app before (signed in, or picked a theme). */
function isReturningUser() {
  return localStorage.getItem('aurafin-cached-user') !== null || localStorage.getItem('aurafin-theme') !== null;
}

function applyFontScale(scale: number) {
  document.documentElement.style.fontSize = `${BASE_FONT_PX * scale}px`;
}

function applyScreenScale(scale: number) {
  document.documentElement.style.setProperty('--app-zoom', String(scale));
}

interface DisplaySettingsState {
  fontScale: number;
  screenScale: number;
  /** Show the floating (draggable) eye button on screen. */
  floatingEye: boolean;
  /** Where the floating eye was left; null = default corner. */
  eyePos: EyePos | null;
  setFloatingEye: (on: boolean) => void;
  /** Apply the on/off choice that arrived from the account (another device). Saved locally only; never written back. */
  syncFloatingEyeFromRemote: (on: boolean) => void;
  setEyePos: (pos: EyePos | null) => void;
  /** Apply a position that arrived from the account (another device/browser). Saved locally only; never written back. */
  syncEyePosFromRemote: (pos: EyePos | null) => void;
  init: () => void;
  increaseFont: () => void;
  decreaseFont: () => void;
  resetFont: () => void;
  increaseScreen: () => void;
  decreaseScreen: () => void;
  resetScreen: () => void;
}

export const useDisplaySettingsStore = create<DisplaySettingsState>((set, get) => ({
  fontScale: DEFAULT_FONT_SCALE,
  screenScale: DEFAULT_SCREEN_SCALE,
  floatingEye: localStorage.getItem(EYE_SHOW_KEY) === 'true',
  eyePos: readEyePos(),
  setFloatingEye: (on) => {
    try { localStorage.setItem(EYE_SHOW_KEY, String(on)); } catch { /* best-effort */ }
    set({ floatingEye: on });
  },
  syncFloatingEyeFromRemote: (on) => {
    try { localStorage.setItem(EYE_SHOW_KEY, String(on)); } catch { /* best-effort */ }
    set({ floatingEye: on });
  },
  setEyePos: (pos) => {
    try {
      if (pos) localStorage.setItem(EYE_POS_KEY, JSON.stringify(pos));
      else localStorage.removeItem(EYE_POS_KEY);
    } catch { /* best-effort */ }
    set({ eyePos: pos });
  },
  syncEyePosFromRemote: (pos) => {
    try {
      if (pos) localStorage.setItem(EYE_POS_KEY, JSON.stringify(pos));
      else localStorage.removeItem(EYE_POS_KEY);
    } catch { /* best-effort */ }
    set({ eyePos: pos });
  },

  init: () => {
    const storedFont = parseFloat(localStorage.getItem(FONT_KEY) ?? '');
    const fontScale = clamp(
      Number.isFinite(storedFont) ? storedFont : DEFAULT_FONT_SCALE,
      FONT_MIN,
      FONT_MAX
    );
    let storedScreen = parseFloat(localStorage.getItem(SCREEN_KEY) ?? '');
    if (!Number.isFinite(storedScreen)) {
      // Nothing chosen yet. Decide once and save it: first-time users get the default for
      // their device, people already using the app keep the 100% they have been seeing.
      storedScreen = isReturningUser() ? DEFAULT_SCREEN_SCALE : deviceScreenScale();
      try { localStorage.setItem(SCREEN_KEY, String(storedScreen)); } catch { /* best-effort */ }
    }
    const screenScale = clamp(storedScreen, SCREEN_MIN, SCREEN_MAX);
    applyFontScale(fontScale);
    applyScreenScale(screenScale);
    set({ fontScale, screenScale });
  },

  increaseFont: () => {
    const next = round(clamp(get().fontScale + FONT_STEP, FONT_MIN, FONT_MAX));
    applyFontScale(next);
    localStorage.setItem(FONT_KEY, String(next));
    set({ fontScale: next });
  },
  decreaseFont: () => {
    const next = round(clamp(get().fontScale - FONT_STEP, FONT_MIN, FONT_MAX));
    applyFontScale(next);
    localStorage.setItem(FONT_KEY, String(next));
    set({ fontScale: next });
  },
  resetFont: () => {
    applyFontScale(DEFAULT_FONT_SCALE);
    localStorage.setItem(FONT_KEY, String(DEFAULT_FONT_SCALE));
    set({ fontScale: DEFAULT_FONT_SCALE });
  },

  increaseScreen: () => {
    const next = round(clamp(get().screenScale + SCREEN_STEP, SCREEN_MIN, SCREEN_MAX));
    applyScreenScale(next);
    localStorage.setItem(SCREEN_KEY, String(next));
    set({ screenScale: next });
  },
  decreaseScreen: () => {
    const next = round(clamp(get().screenScale - SCREEN_STEP, SCREEN_MIN, SCREEN_MAX));
    applyScreenScale(next);
    localStorage.setItem(SCREEN_KEY, String(next));
    set({ screenScale: next });
  },
  resetScreen: () => {
    const next = deviceScreenScale();
    applyScreenScale(next);
    localStorage.setItem(SCREEN_KEY, String(next));
    set({ screenScale: next });
  },
}));

export const FONT_MIN_SCALE = FONT_MIN;
export const FONT_MAX_SCALE = FONT_MAX;
export const SCREEN_MIN_SCALE = SCREEN_MIN;
export const SCREEN_MAX_SCALE = SCREEN_MAX;
