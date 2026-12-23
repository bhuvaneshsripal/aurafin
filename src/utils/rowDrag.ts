/** Motion for dragging holding rows: the held row follows the pointer and the others slide. */
export const SLIDE: KeyframeAnimationOptions = { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

/** Screen px per CSS px (the app is zoomed by the "Screen size" setting). */
const zoomOf = (el: HTMLElement) => (el.offsetHeight ? el.getBoundingClientRect().height / el.offsetHeight : 1) || 1;

/** Where the row's slot is, ignoring any drag or slide offset currently applied to it. */
export function restingTop(el: HTMLElement) {
  const cs = getComputedStyle(el);
  const slide = cs.transform === 'none' ? 0 : new DOMMatrix(cs.transform).m42;
  const held = parseFloat(cs.translate.split(' ')[1] ?? '') || 0;
  return el.getBoundingClientRect().top - (slide + held) * zoomOf(el);
}

export function followPointer(el: HTMLElement, pointerY: number, grab: number) {
  el.style.translate = `0 ${(pointerY - grab - restingTop(el)) / zoomOf(el)}px`;
}

/** Call after the rows have re-ordered, with where each one was drawn before. */
export function slideRows(rows: Record<string, HTMLElement | null>, from: Map<string, number>, heldId: string | null) {
  for (const [id, top] of from) {
    const el = rows[id];
    if (!el || id === heldId) continue;
    el.getAnimations().forEach((a) => a.cancel());
    const dy = (top - el.getBoundingClientRect().top) / zoomOf(el);
    if (dy) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], SLIDE);
  }
}

/** Glide the dropped row from under the pointer into its slot. */
export function dropRow(el: HTMLElement) {
  const from = el.style.translate;
  el.style.translate = '';
  if (from) el.animate([{ translate: from }, { translate: '0 0' }], SLIDE);
}
