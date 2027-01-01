/** Where the picture goes, in shares of the stage: left, top, right, bottom. */
export const BESIDE = [0.41, 0.12, 0.97, 0.95];
export const BELOW = [0.05, 0.33, 0.95, 0.94];

/** The round buttons in the corner: how far they reach in from the side, and up from the bottom. */
const BUTTON_SIDE = 70;
const BUTTON_FOOT = 68;
/** The menu bar covers this much of the top. */
const HEADER = 74;
const GAP = 16;

/** Where the longest of the texts ends, on a stage where they stand above the picture. */
export function endOfWords(stage) {
  const words = [...stage.querySelectorAll(".story__step:not(.story__step--closing)")];
  return Math.max(
    ...words.map((step) => {
      const text = step.querySelector(".story__text");
      return step.offsetTop + text.offsetTop + text.offsetHeight;
    })
  );
}

/**
 * The same place in pixels, clear of the round buttons.
 * @param {number} w
 * @param {number} h
 * @param {boolean} stacked whether the words stand above the picture
 * @param {HTMLElement} stage holds the words; its `data-fit` says how much
 *   smaller than drawn the picture is shown, which the buttons and bar are not
 */
export function freeArea(w, h, stacked, stage) {
  const [left, top, right, bottom] = stacked ? BELOW : BESIDE;
  const x = w * left;
  const fit = Number(stage.dataset.fit) || 1;
  const y = Math.max(h * top, stacked ? endOfWords(stage) + GAP : HEADER / fit);
  const end = stacked ? w * right : Math.min(w * right, w - BUTTON_SIDE / fit);
  const floor = stacked ? Math.min(h * bottom, h - BUTTON_FOOT) : h * bottom;
  return { x, y, w: end - x, h: floor - y };
}
