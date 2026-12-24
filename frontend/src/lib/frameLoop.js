/** Above this rate, idle scenes draw every other frame: it looks the same and halves the work. */
const FAST_SCREEN_MS = 10;
/** Slower than this for this long means the computer cannot keep up. */
const STRAINED_MS = 24;
const STRAINED_FOR_MS = 1500;
/** A gap this long is a hidden or paused page, which says nothing about speed. */
const PAUSED_MS = 250;

/**
 * Drives a canvas at the screen's own refresh rate.
 *
 * @param {object} options
 * @param {(dt: number) => void} options.draw receives seconds since the last draw
 * @param {(now: number) => boolean} options.isLively true while motion is fast enough to need every frame
 * @param {() => void} [options.onStrain] called when frames keep arriving late
 * @param {(ms: number) => void} [options.onFine] called now and then with how long they have arrived in time
 */
export function createFrameLoop({ draw, isLively, onStrain, onFine }) {
  let frame = 0;
  let last = 0;
  let lastTick = 0;
  let beat = 1000 / 60;
  let fineAt = 0;
  let fineSince = 0;
  let toldAt = 0;
  let skipped = false;
  let running = false;

  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    if (now - lastTick > PAUSED_MS) fineAt = now;
    else beat += (now - lastTick - beat) * 0.05;
    lastTick = now;
    if (beat < STRAINED_MS || fineAt === now) {
      fineAt = now;
      if (now - toldAt > 1000) {
        toldAt = now;
        onFine?.(now - fineSince);
      }
    } else {
      fineSince = now;
      if (now - fineAt > STRAINED_FOR_MS) {
        fineAt = now;
        onStrain?.();
      }
    }
    skipped = !skipped;
    if (skipped && beat < FAST_SCREEN_MS && !isLively(now)) return;
    const dt = Math.min(Math.max(now - last, 0) / 1000, 0.05);
    last = now;
    draw(dt);
  };

  return {
    get running() {
      return running;
    },
    setRunning(value) {
      if (value === running) return;
      running = value;
      cancelAnimationFrame(frame);
      if (!running) return;
      last = performance.now();
      lastTick = last;
      fineAt = last;
      fineSince = last;
      frame = requestAnimationFrame(tick);
    },
  };
}
