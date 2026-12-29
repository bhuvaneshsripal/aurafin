/**
 * Holds back background screen updates (live prices) while the person is touching or scrolling,
 * so a redraw never lands in the middle of a gesture. Updates run in order once things are still,
 * and never wait longer than MAX_WAIT_MS.
 */
const MAX_WAIT_MS = 3000;
const queue: (() => void)[] = [];
let fingerDown = false;
let stillAt = 0;
let queuedAt = 0;
let timer = 0;

if (typeof window !== 'undefined') {
  const opts = { passive: true, capture: true } as const;
  const down = () => {
    fingerDown = true;
  };
  const up = (e: TouchEvent) => {
    fingerDown = e.touches.length > 0;
    stillAt = Date.now() + 300;
  };
  window.addEventListener('touchstart', down, opts);
  window.addEventListener('touchend', up, opts);
  window.addEventListener('touchcancel', up, opts);
  window.addEventListener('scroll', () => { stillAt = Math.max(stillAt, Date.now() + 200); }, opts);
}

const busy = () => fingerDown || Date.now() < stillAt;

function flush() {
  if (busy() && Date.now() - queuedAt < MAX_WAIT_MS) {
    timer = window.setTimeout(flush, 120);
    return;
  }
  timer = 0;
  queue.splice(0).forEach((run) => run());
}

export function whenCalm(run: () => void) {
  if (!queue.length && !busy()) return run();
  if (!queue.length) queuedAt = Date.now();
  queue.push(run);
  if (!timer) timer = window.setTimeout(flush, 120);
}
