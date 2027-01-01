import { IcosahedronGeometry, OctahedronGeometry } from "three";
import { clamp, createRandom, overshoot } from "./motion";

/**
 * The "Vector search" part of the cube. The cube draws it, and so does the room
 * that opens out of it, so that one can take over from the other unseen. What
 * is here takes `u`, the size of one unit of the cube.
 */
export const PLATE = [2.5, 0.16, 2.4];
/** The glass cube on it: the middle of its floor, and its side. */
export const GLASS = { x: -0.35, y: 0.3, z: -0.15, side: 1.24 };
export const LED = [-0.32, 0.2, 1.06];
export const DOT = 0.036;
const QUESTION_SECONDS = 2.8;

export const dashes = (part, x, z, from, to, u = 1) => {
  const points = [];
  for (let y = from; y > to; y -= 0.09) points.push(x, y, z, x, Math.max(to, y - 0.045), z);
  part.ink(points.map((at) => at * u), "glow");
};

/* Every dot is a piece of a page, placed by its meaning. */
const pick = createRandom(23);
const spread = () => (pick() + pick() + pick()) / 1.5 - 1;
const GROUPS = [
  [-0.34, 0.3, 0.22],
  [0.36, 0.1, 0.34],
  [0.3, 0.34, -0.36],
  [-0.3, -0.3, -0.2],
  [0.12, -0.36, 0.3],
];
/** Places from the middle of the glass. */
export const DOTS = Array.from({ length: 74 }, (_, i) => ({
  at: GROUPS[i % GROUPS.length].map((at) => Math.max(-0.56, Math.min(0.56, at + spread() * 0.21))),
  tone: i % 6 ? "mid" : "paper",
  size: i % 6 ? DOT : 0.05,
}));

export const buildPlate = (part, u = 1) =>
  part.slab("raised", PLATE[0] * u, PLATE[1] * u, PLATE[2] * u, 0.18 * u, 0, 0, 0);

export const buildStacks = (part, u = 1, y = PLATE[1]) =>
  part
    .stack(["base", "base", "accent"], 0.33 * u, 0.2 * u, -0.78 * u, y * u, 0.8 * u, 0.04 * u)
    .stack(["base", "paper"], 0.25 * u, 0.18 * u, 0.82 * u, y * u, 0.78 * u, 0.04 * u);

export const buildLegs = (part, u = 1) =>
  [[-1.05, 1], [1.05, 1], [1.05, -1]].forEach(([x, z]) => dashes(part, x, z, 0, -0.4, u));

export const drawFrame = (c, w, h, css, u = 1) => {
  c.strokeStyle = css.dim;
  c.lineWidth = 0.02 * u;
  c.strokeRect(0.12 * u, 0.12 * u, w - 0.24 * u, h - 0.24 * u);
};
/** Where the answers leave it. */
export const drawPath = (c, w, h, css, u = 1) => {
  c.strokeStyle = css.accent;
  c.lineWidth = 0.03 * u;
  c.beginPath();
  c.moveTo(1.6 * u, 1.1 * u);
  c.lineTo(w - 0.12 * u, 1.1 * u);
  c.stroke();
};

/** Lines on the floor of the glass, around its middle. */
export const floorGrid = (side) => {
  const end = side / 2;
  return [1, 2, 3].flatMap((i) => {
    const at = (i / 4 - 0.5) * side;
    return [at, 0, -end, at, 0, end, -end, 0, at, end, 0, at];
  });
};

/** How far the glass is turned. */
export const spinAt = (clock) => Math.sin(clock * 0.35) * 0.16;

/** Four questions in turn, each tied to the pieces closest in meaning. */
export function createQuestions(Part, parent, u = 1) {
  const questions = GROUPS.slice(0, 4).map((center) => {
    const from = center.map((at) => at * 0.8 + 0.04);
    const reach = ({ at }) => Math.hypot(...at.map((value, k) => value - from[k]));
    const found = [...DOTS].sort((a, b) => reach(a) - reach(b)).slice(0, 6);
    const part = new Part(parent, ...from.map((at) => at * u));
    part.solid("accent", new OctahedronGeometry(0.12 * u), 0, 0, 0);
    found.forEach((dot) => {
      const [x, y, z] = dot.at.map((at, k) => (at - from[k]) * u);
      part.solid("accent", new IcosahedronGeometry(0.062 * u, 1), x, y, z, { edge: null });
      part.ink([0, 0, 0, x, y, z], "glow");
    });
    return part.done().group;
  });
  return (clock, still) =>
    questions.forEach((question, i) => {
      const t = still ? (i === 1 ? 0.5 : 2) : (clock / QUESTION_SECONDS - i + questions.length) % questions.length;
      const end = clamp((t - 0.86) / 0.14);
      question.visible = t < 1;
      question.scale.setScalar(Math.max(0.01, overshoot(t / 0.22) * (1 - end * end * (3 - 2 * end))));
    });
}
