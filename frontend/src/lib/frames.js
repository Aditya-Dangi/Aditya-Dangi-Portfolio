/** For work that takes longer than a frame: do some, let the page move on, do more. */

/** Longest that work may hold up a frame. A 180 Hz screen shows one every 5.5 ms. */
const SLICE_MS = 1.5;
/** Hidden tabs get no frames, but the work should still end. */
const HIDDEN_MS = 120;

/** Resolves once the next frame is out of the way. */
export const nextFrame = () =>
  new Promise((resolve) => {
    let timer = 0;
    const frame = requestAnimationFrame(() => {
      clearTimeout(timer);
      setTimeout(resolve);
    });
    timer = setTimeout(() => {
      cancelAnimationFrame(frame);
      resolve();
    }, HIDDEN_MS);
  });

/**
 * For loops: `await breathe()` in every round waits for the next frame, but
 * only when this one has had enough.
 */
export function createBreather() {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < SLICE_MS) return;
    await nextFrame();
    since = performance.now();
  };
}
