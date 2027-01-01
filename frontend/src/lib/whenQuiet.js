import { nextFrame } from "./frames";

/** Scrolling has stopped once it has been still for this long. */
const STILL_MS = 400;
/** The page gets this long to settle after it has loaded. */
const SETTLE_MS = 1800;

/** Between two turns of the wheel the page rests for about this long. */
const PAUSE_MS = 140;

const tasks = [];
let isWorking = false;
/** When somebody last scrolled, clicked or typed. */
let scrolledAt = -STILL_MS;
["scroll", "wheel", "touchstart", "touchmove", "pointerdown", "keydown"].forEach((type) =>
  window.addEventListener(type, () => (scrolledAt = performance.now()), { passive: true, capture: true })
);

const loaded = new Promise((resolve) => {
  if (document.readyState === "complete") resolve();
  else window.addEventListener("load", resolve, { once: true });
});
/** Resolves in the next frame in which nobody scrolls, or in which it `isUrgent`. */
export async function whenStill(isUrgent = () => false) {
  do await nextFrame();
  while (performance.now() - scrolledAt < PAUSE_MS && !isUrgent());
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const idle = () =>
  new Promise((resolve) => {
    if (window.requestIdleCallback) window.requestIdleCallback(resolve, { timeout: 2000 });
    else setTimeout(resolve, 60);
  });

async function work() {
  isWorking = true;
  await loaded;
  await wait(SETTLE_MS);
  while (tasks.length) {
    await idle();
    if (performance.now() - scrolledAt < STILL_MS) await wait(STILL_MS);
    else await tasks.shift()?.().catch(() => {});
  }
  isWorking = false;
}

/**
 * Runs `task` while nobody is scrolling, after the ones before it. Used to
 * fetch and read code before it is needed: reading it takes long enough to be
 * felt in the middle of a scroll.
 *
 * @param {() => Promise<unknown>} task
 * @returns {() => void} take it back
 */
export function whenQuiet(task) {
  if (navigator.connection?.saveData) return () => {};
  tasks.push(task);
  if (!isWorking) work();
  return () => {
    const at = tasks.indexOf(task);
    if (at >= 0) tasks.splice(at, 1);
  };
}
