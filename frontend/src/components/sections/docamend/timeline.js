/**
 * When everything in the Docamend scene happens, in fractions of its scroll
 * distance. The words (DocamendShowcase.js) and the 3D scene share it.
 */

export const STEPS = [
  { name: "Docamend", from: 0, rest: 0 },
  { name: "Ask", from: 0.1, rest: 0.178 },
  { name: "Search", from: 0.243, rest: 0.342 },
  { name: "Proof", from: 0.412, rest: 0.565 },
  { name: "Compare", from: 0.585, rest: 0.745 },
  { name: "Check claims", from: 0.765, rest: 0.876 },
  { name: "How it is built", from: 0.922, rest: 1 },
];

/** Loose pages spiral into one pile. */
export const GATHER = [0.045, 0.115];
/** The question is typed, then its words leave the box. */
export const TYPE = [0.112, 0.168];
export const SEND = 0.182;
/** The pile comes apart into passages. */
export const BURST = 0.24;
export const MATCH = [0.312, 0.335];
/** The passages of the right page find each other. */
export const BUILD = [0.355, 0.425];
export const ZOOM_IN = [0.432, 0.472];
export const MARK = [0.472, 0.508];
export const ZOOM_OUT = [0.515, 0.55];
export const PROVE = [0.545, 0.562];
export const PAIR = [0.588, 0.64];
export const CHANGES = [0.645, 0.668, 0.691, 0.714];
export const UNPAIR = [0.755, 0.8];
export const CLAIMS = [0.808, 0.83, 0.852];
/** How long one change or one claim takes. */
export const BEAT = 0.018;
export const FREE = [0.898, 0.972];
