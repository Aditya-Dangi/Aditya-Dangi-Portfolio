/** Above this rate, idle scenes draw every other frame: it looks the same and halves the work. */
const FAST_SCREEN_MS = 10;

/**
 * Drives a canvas at the screen's own refresh rate.
 *
 * @param {object} options
 * @param {(dt: number) => void} options.draw receives seconds since the last draw
 * @param {(now: number) => boolean} options.isLively true while motion is fast enough to need every frame
 */
export function createFrameLoop({ draw, isLively }) {
  let frame = 0;
  let last = 0;
  let lastTick = 0;
  let beat = 1000 / 60;
  let skipped = false;
  let running = false;

  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    beat += (Math.min(now - lastTick, 50) - beat) * 0.05;
    lastTick = now;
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
      frame = requestAnimationFrame(tick);
    },
  };
}
