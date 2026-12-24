/** More pixels than this cost a lot of memory and no longer show. */
const MOST_PIXELS = 3840 * 2160;
/** Share of the extra sharpness kept at each level. */
const LEVELS = [1, 0.5, 0];
const FIRST_RETRY_MS = 8000;

// Shared by the scenes: a computer that is busy is busy for all of them.
let level = 0;
let retryAfter = FIRST_RETRY_MS;
let changedAt = 0;

/** Draw fewer pixels while frames arrive late. */
export function easeSharpness() {
  if (level === LEVELS.length - 1) return;
  // Late again soon after going back up: wait longer before the next try.
  if (level > 0 || changedAt) retryAfter = Math.min(retryAfter * 2, 120000);
  level += 1;
  changedAt = performance.now();
}

/** Go back up once things have run well for a while. */
export function restoreSharpness(fineForMs) {
  if (level === 0 || fineForMs < retryAfter || performance.now() - changedAt < retryAfter) return;
  level -= 1;
  changedAt = performance.now();
}

/**
 * How many pixels a 3D scene draws per CSS pixel.
 *
 * Ordinary screens get twice what they can show, and the browser scales it
 * down. Small print and thin lines are soft without that. Screens that are
 * already dense get their own resolution.
 *
 * @param {number} width of the canvas, in CSS pixels
 * @param {number} height
 * @param {boolean} light true on phones
 */
export function pixelRatioFor(width, height, light) {
  const own = window.devicePixelRatio || 1;
  const least = Math.min(own, light ? 1.75 : 2);
  const wanted = light ? Math.min(own, 2.5) : own < 1.5 ? own * 2 : Math.max(own, 2);
  const most = Math.sqrt(MOST_PIXELS / Math.max(1, width * height));
  return least + Math.max(0, Math.min(wanted, most) - least) * LEVELS[level];
}
