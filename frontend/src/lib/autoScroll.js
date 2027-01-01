/** Screens per second while a scene plays, slow enough to read its words... */
const SCENE_PACE = 0.34;
/** ...and where there is only text to read. */
const TEXT_PACE = 0.26;
/** How quickly one pace turns into the other, per second. */
const EASE = 1.6;
/** Parts that hold still while scrolling plays them. */
const SCENES = ".story:not(.story--still), .docamend, .contact-track";
/** How often to look at what is on the screen. */
const LOOK_MS = 150;
/** After a slow frame the page goes on from where it was, so nothing is skipped. */
const LONGEST_FRAME_S = 0.05;
/** A flick on a trackpad can still be running when the button is pressed. */
const IGNORE_WHEEL_MS = 500;
/** Further from where it was put than this: something else has moved the page. */
const MOVED_PX = 2;
/** The space that lib/scroll.js keeps above what it scrolls to. */
const GAP_PX = 16;

let startCurrent;

/** For a button elsewhere on the page. */
export const startAutoScroll = () => startCurrent?.();

/**
 * Scrolls down the page at a steady pace, so that every scene is seen in full.
 * It ends where the contact letter is open. Touching the screen, scrolling or
 * pressing a key hands the page back at once.
 *
 * @param {object} options
 * @param {(isRunning: boolean) => void} options.onChange
 * @param {() => HTMLElement | null} options.getControls pressing these does not count as taking over
 */
export function createAutoScroll({ onChange, getControls }) {
  let frame = 0;
  let last = 0;
  let lookedAt = 0;
  let startedAt = 0;
  let top = 0;
  let end = 0;
  let pace = 0;
  let wantedPace = TEXT_PACE;
  let speed = 1;
  let isRunning = false;
  let wakeLock = null;

  const look = () => {
    const middle = window.innerHeight / 2;
    const isScene = [...document.querySelectorAll(SCENES)].some((scene) => {
      const box = scene.getBoundingClientRect();
      return box.top < middle && box.bottom > middle;
    });
    wantedPace = isScene ? SCENE_PACE : TEXT_PACE;

    const root = document.documentElement;
    const bottom = root.scrollHeight - window.innerHeight;
    const letter = document.querySelector('[data-place="letter"]');
    const header = parseInt(getComputedStyle(root).getPropertyValue("--header-h"), 10) || 60;
    end = letter
      ? Math.min(bottom, letter.getBoundingClientRect().top + window.scrollY - header - GAP_PX)
      : bottom;
  };

  const tick = (now) => {
    const dt = Math.min(Math.max(now - last, 0) / 1000, LONGEST_FRAME_S);
    last = now;
    if (now - lookedAt > LOOK_MS) {
      lookedAt = now;
      look();
    }
    // The layout above can change while things load.
    if (Math.abs(window.scrollY - top) > MOVED_PX) top = window.scrollY;
    pace += (wantedPace * speed - pace) * (1 - Math.exp(-dt * EASE));
    top = Math.min(end, top + pace * window.innerHeight * dt);
    window.scrollTo({ top, behavior: "instant" });
    if (top >= end) stop();
    else frame = requestAnimationFrame(tick);
  };

  const onTakeOver = (event) => {
    if (getControls()?.contains(event.target)) return;
    if (event.type === "wheel" && performance.now() - startedAt < IGNORE_WHEEL_MS) return;
    stop();
  };
  const onHide = () => document.hidden && stop();
  const TAKE_OVER = ["pointerdown", "touchstart", "wheel", "keydown"];

  /** A phone would switch its screen off, as nobody is touching it. */
  const stayAwake = async () => {
    try {
      const lock = await navigator.wakeLock?.request("screen");
      if (isRunning && !wakeLock) wakeLock = lock ?? null;
      else lock?.release();
    } catch {
      // Not allowed, on a low battery for example. The page scrolls all the same.
    }
  };

  const start = () => {
    if (isRunning) return;
    isRunning = true;
    top = window.scrollY;
    pace = 0;
    last = performance.now();
    startedAt = last;
    lookedAt = last;
    look();
    TAKE_OVER.forEach((type) => window.addEventListener(type, onTakeOver, { passive: true }));
    document.addEventListener("visibilitychange", onHide);
    stayAwake();
    frame = requestAnimationFrame(tick);
    onChange(true);
  };

  const stop = () => {
    if (!isRunning) return;
    isRunning = false;
    cancelAnimationFrame(frame);
    TAKE_OVER.forEach((type) => window.removeEventListener(type, onTakeOver));
    document.removeEventListener("visibilitychange", onHide);
    wakeLock?.release();
    wakeLock = null;
    onChange(false);
  };

  startCurrent = start;
  return {
    start,
    stop,
    /** @param {number} value 1 is the usual pace */
    setSpeed(value) {
      speed = value;
    },
  };
}
