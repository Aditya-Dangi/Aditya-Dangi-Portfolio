import { BoxGeometry, CylinderGeometry, TorusGeometry } from "three";
import { dashes } from "./vectorPart";

/**
 * The "Security" part of the cube: a plate with a keypad and a lock. The cube
 * draws it, and so does the room that opens out of it, so that one can take
 * over from the other unseen. What is here takes `u`, the size of one unit of
 * the cube.
 */
const { PI } = Math;
export const PLATE = [1.5, 0.1, 0.92];
const KEYPAD = { x: 0.36, w: 0.5, h: 0.06, d: 0.6 };
export const KEY = { side: 0.09, h: 0.03 };
/** Three columns of three: the middle of the foot of each key. */
export const KEYS = Array.from({ length: 9 }, (_, i) => {
  const [column, row] = [Math.floor(i / 3), i % 3];
  return {
    at: [KEYPAD.x + (column - 1) * 0.135, PLATE[1] + KEYPAD.h, (row - 1) * 0.15],
    tone: i === 4 ? "accent" : "mid",
    column,
    row,
  };
});
/** Where the middle of the lock's body lies, and its size. */
export const LOCK = { at: [-0.36, PLATE[1] + 0.03, 0.05], w: 0.32, h: 0.24, thick: 0.06 };

export const buildPlate = (part, u = 1) => part.slab("base", PLATE[0] * u, PLATE[1] * u, PLATE[2] * u, 0.12 * u, 0, 0, 0);
export const buildKeypad = (part, u = 1, y = PLATE[1]) =>
  part.box("ink", KEYPAD.w * u, KEYPAD.h * u, KEYPAD.d * u, KEYPAD.x * u, y * u, 0, { edge: "base" });
export const buildLeg = (part, u = 1) => dashes(part, 0.62, 0.36, 0, -0.48, u);
export const keyGeometry = (u = 1) => new BoxGeometry(KEY.side * u, KEY.h * u, KEY.side * u).translate(0, (KEY.h * u) / 2, 0);

/** The lock standing up and facing +z, around the middle of its body. `turn` is for laying it down. */
export const buildLock = (body, shackle, u = 1, turn = (geometry) => geometry) => {
  const { w, h, thick } = LOCK;
  const add = (part, tone, geometry, x, y, z, edge) =>
    part.solid(tone, turn(geometry.translate(x * u, y * u, z * u)), 0, 0, 0, { edge });
  add(body, "paper", new BoxGeometry(w * u, h * u, thick * u), 0, 0, 0, "paper");
  add(body, "ink", new CylinderGeometry(0.034 * u, 0.034 * u, 0.008 * u, 20).rotateX(PI / 2), 0, 0.022, thick / 2, null);
  add(body, "ink", new BoxGeometry(0.026 * u, 0.075 * u, 0.008 * u), 0, -0.03, thick / 2, null);
  const [r, rod] = [0.095, 0.022];
  add(shackle, "mid", new TorusGeometry(r * u, rod * u, 10, 22, PI), 0, h / 2 + 0.06, 0, null);
  [-1, 1].forEach((side) =>
    add(shackle, "mid", new CylinderGeometry(rod * u, rod * u, 0.07 * u, 10), side * r, h / 2 + 0.025, 0, null)
  );
};

/** Four dots in front of the lock, like a code being typed. */
export const drawDots = (c, w, h, css, u = 1) => {
  c.fillStyle = css.accent;
  for (let i = 0; i < 4; i += 1) c.fillRect((0.24 + i * 0.1) * u, 0.76 * u, 0.055 * u, 0.055 * u);
};
