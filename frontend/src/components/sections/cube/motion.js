/** How things in the cube and its rooms move. */
const { PI } = Math;

export const clamp = (x) => Math.min(1, Math.max(0, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const ease = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};
/** Gathers speed, lands, and settles with one small bounce. */
export const drop = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  if (t < 0.72) return (t / 0.72) ** 2 * (1.6 - 0.6 * (t / 0.72));
  const rest = (t - 0.72) / 0.28;
  return 1 - 0.055 * Math.sin(rest * PI) * (1 - rest * 0.4);
};
export const spring = (t) => (t >= 1 ? 1 : 1 - Math.exp(-5.2 * t) * Math.cos(t * 6.4));
export const overshoot = (x) => {
  const t = clamp(x) - 1;
  return 1 + 2.3 * t ** 3 + 1.3 * t ** 2;
};
/** Repeatable randomness, so things look the same on every visit. */
export const createRandom = (seed) => {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
};
