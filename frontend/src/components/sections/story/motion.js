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

/** Calls `redraw` once the site's font is in, for text painted on a canvas. */
export function whenFontReady(font, redraw) {
  if (!document.fonts || document.fonts.check(font)) return;
  document.fonts.load(font).then(redraw, () => {});
}
