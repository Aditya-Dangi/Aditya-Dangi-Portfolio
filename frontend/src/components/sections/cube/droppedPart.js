import { dashes } from "./vectorPart";
import { BELT_PACE, DROPPED, LOOP, alongOf } from "./pagesPart";
import { smooth } from "./motion";

/** The "Held back" part of the cube: a tray for the points without proof. */
export const TRAY = [2.6, 0.14, 1.5];
/** Where the cube has it, and the pole that stands on it. */
export const TRAY_AT = [3.32, 0.38, -0.6];
export const POLE = [1.12, -0.58];
export { BELT_PACE };
/** Where the check is, on the way of the belt, and how long the way to the tray is from there. */
export const CHECKED = 6.5;
export const FLIGHT = 2;
const LANDED_X = 2.45;

export const buildTray = (part) => part.slab("raised", ...TRAY, 0.16, 0, 0, 0);
export const buildPole = (part) => part.drum("mid", 0.05, 0.62, POLE[0], TRAY[1], POLE[1]);
export const buildLamp = (part) => part.drum("accent", 0.1, 0.14, POLE[0], 0.76, POLE[1]);
export const buildTrayLegs = (part) => [[-1.1, 0.55], [1.1, 0.55]].forEach(([x, z]) => dashes(part, x, z, 0, -0.36));
export const drawTray = (c, w, h, css) => {
  c.setLineDash([0.09, 0.07]);
  c.strokeStyle = css.accent;
  c.lineWidth = 0.03;
  c.strokeRect(0.16, 0.16, w - 0.32, h - 0.32);
};

/** How far a dropped page is past the check, or -1. */
export const pastOf = (page, travelled) => {
  const past = alongOf(page, travelled) - CHECKED;
  if (past > 0) return past;
  return past + LOOP < 11.7 ? past + LOOP : -1;
};
/** Where one that has landed stands on the tray, and its size. */
export const queued = (past) => [
  LANDED_X + Math.max(0, past - FLIGHT) * 0.17 - TRAY_AT[0],
  0.44,
  0,
  1 - smooth(10.6, 11.6, past),
];
export const isDropped = ({ tone }) => tone === DROPPED;
