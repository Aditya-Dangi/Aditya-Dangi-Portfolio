/** The "Answers out" part of the cube: an arch over the belt, and a wall behind it. */
export const LEG = { x: 1.36, h: 1.22 };
export const BEAM = [3.02, 0.2, 0.5];
export const WALL_BEHIND = { w: 2, h: 1, d: 0.1, z: -0.78 };

export const buildLeg = (part, x, at = x) => {
  part.box("base", 0.24, LEG.h, 0.42, at, 0, 0);
  part.box("raised", 0.34, 0.1, 0.52, at, 0, 0);
};
/** What is printed on the leg at the front. */
export const printLeg = (part, x) =>
  part.decal("right", 0.42, LEG.h, x, LEG.h / 2, 0, (c, w, h, css) => {
    for (let i = 0; i < 4; i += 1) {
      c.fillStyle = i === 1 ? css.accent : css.dim;
      c.fillRect(0.1, 0.2 + i * 0.2, 0.22, 0.06);
    }
  });
export const buildBeam = (part, y = LEG.h) => {
  part.box("raised", ...BEAM, 0, y, 0);
  part.decal("left", BEAM[0], BEAM[1], 0, y + BEAM[1] / 2, BEAM[2] / 2, (c, w, h, css) => {
    for (let i = 0; i < 14; i += 1) {
      c.fillStyle = i % 5 === 2 ? css.accent : css.dim;
      c.fillRect(0.2 + i * 0.19, 0.07, 0.11, 0.06);
    }
  });
};
export const buildWall = (part, z = WALL_BEHIND.z) => part.box("base", WALL_BEHIND.w, WALL_BEHIND.h, WALL_BEHIND.d, 0, 0, z);
