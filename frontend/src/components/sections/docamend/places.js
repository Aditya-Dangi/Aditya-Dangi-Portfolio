import { PAGE_RATIO } from "./pages";

/**
 * Where things sit on the screen, as fractions of it: [x, y] of a centre, and
 * the height of a page. `map` has half its width and half its height instead.
 */
const LANDSCAPE = {
  ring: [0.5, 0.52],
  pile: [0.7, 0.56, 0.42],
  map: [0.69, 0.54, 0.25, 0.36],
  proof: [0.7, 0.54, 0.84],
  /** Close up, with the marked clause in the middle. */
  close: [0.71, 0.53, 1.5],
  old: [0.545, 0.54, 0.66],
  new: [0.825, 0.54, 0.66],
  claims: [0.72, 0.54, 0.8],
};
/** Below this shape (width over height) landscape pages shrink, or they would overlap. */
const ROOMY = 1.68;
const PAGES = ["pile", "proof", "close", "old", "new", "claims"];

/* The same places where the words are below the pages, as in docamend.css. */
const HEADER = 64;
const GAP = 14;

export const isStacked = (w, h) => w / h <= 1.05 || (w < 1024 && w / h <= 1.35);

/**
 * Pages grow and shrink with the width of the screen, for as long as there is
 * room for them between the header and the words of their own step.
 */
function aboveWords(stage, w, h) {
  const steps = stage.querySelectorAll(".docamend__step");
  const roomFor = (step) => {
    const top = HEADER + GAP;
    return [top, Math.max(120, (steps[step]?.offsetTop ?? h / 2) - GAP - top)];
  };
  /**
   * @param {number} step whose words are below
   * @param {number} byWidth height of a page, in widths of the screen
   * @param {number} [tall] height of everything there is to see, in pages
   * @param {number} [low] how far the middle of that is below the given point, in pages
   */
  const place = (step, byWidth, tall = 1.04, low = 0) => {
    const [top, room] = roomFor(step);
    const height = Math.max(0.16 * h, Math.min(byWidth * w, room / tall));
    return [(top + room / 2 - low * height) / h, height / h];
  };
  const [pairY, pairHeight] = place(4, 0.64);
  // Side by side, and not further apart than they need to be.
  const beside = (pairHeight * h) / PAGE_RATIO / w / 2 + 0.01;
  const [mapTop, mapRoom] = roomFor(2);
  const [proofTop, proofRoom] = roomFor(3);
  return {
    ring: [0.5, 0.45],
    pile: [0.5, ...place(1, 0.67, 1.36, 0.08)],
    map: [0.5, (mapTop + mapRoom / 2) / h, 0.4, mapRoom / 2 / h],
    proof: [0.5, ...place(3, 1.1)],
    close: [0.5, (proofTop + proofRoom / 2) / h, (0.98 * w * PAGE_RATIO) / h],
    old: [0.5 - beside, pairY, pairHeight],
    new: [0.5 + beside, pairY, pairHeight],
    claims: [0.5, ...place(5, 1.1)],
    /** A page that is close up ends here, where the words begin. */
    floor: proofTop + proofRoom,
  };
}

export function findPlaces(stage, w, h) {
  if (isStacked(w, h)) return aboveWords(stage, w, h);
  const amount = Math.min(1, w / h / ROOMY);
  const places = { ...LANDSCAPE, floor: Infinity };
  PAGES.forEach((name) => {
    const [x, y, height] = LANDSCAPE[name];
    places[name] = [x, y, height * amount];
  });
  return places;
}
