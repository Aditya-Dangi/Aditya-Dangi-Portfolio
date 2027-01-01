/** Small helpers shared by the scroll stories. */
export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const mix = (a, b, t) => a + (b - a) * t;
/** 0 before `from`, 1 after `to`, easing in and out between them. */
export const ramp = (value, from, to) => {
  const t = clamp((value - from) / (to - from));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const easeInOut = (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);

/** Value of a design token in the current theme. */
export const token = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/**
 * Writes on a canvas in a size that may change all the time. For every new size
 * the browser sets up the font again, which takes longer than drawing with it.
 * So only a few sizes are used, and what is missing is made up by scaling.
 * @param {(size: number) => string} fontOf
 * @param {number} [most] the widest the text may be
 */
export function writeSized(c, text, x, y, size, fontOf, most) {
  if (size <= 0) return;
  const step = size < 24 ? 0.5 : size < 60 ? 1 : 4;
  const set = Math.max(step, Math.round(size / step) * step);
  const scale = size / set;
  c.font = fontOf(set);
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.fillText(text, 0, 0, most && most / scale);
  c.restore();
}

/** Calls `redraw` once the site's font is in, for text painted on a canvas. */
export function whenFontReady(font, redraw) {
  if (!document.fonts || document.fonts.check(font)) return;
  document.fonts.load(font).then(redraw, () => {});
}
