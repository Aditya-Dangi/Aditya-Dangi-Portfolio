import { BoxGeometry, Mesh } from "three";
import { smooth } from "./motion";

/** The "Angular" part of the cube: a screen on which an answer is being written. */
const { PI } = Math;
export const FOOT = [1.5, 0.12, 2.5];
/** The screen, which looks along x: its thickness, height and width, its middle and its lower edge. */
export const SCREEN = { thick: 0.1, h: 1.42, w: 2.15, x: -0.2, y: 0.22 };
/** One answer takes this long to be written, read and cleared. */
const ANSWER_SECONDS = 6.5;

export const buildFoot = (part) => part.slab("raised", ...FOOT, 0.14, 0.12, 0, 0);
export const buildScreen = (part, draw = drawWorkspace) => {
  part.box("mid", 0.22, 0.1, 0.8, SCREEN.x, 0.12, 0);
  part.box("paper", SCREEN.thick, SCREEN.h, SCREEN.w, SCREEN.x, SCREEN.y, 0);
  return part.decal("right", 2.07, 1.34, SCREEN.x + SCREEN.thick / 2, 0.93, 0, draw, 400);
};
export const buildKeyboard = (part) => {
  part.box("base", 0.42, 0.05, 1.2, 0.44, 0.12, 0.12);
  part.decal("floor", 0.42, 1.2, 0.44, 0.17, 0.12, (c, w, h, css) => {
    c.fillStyle = css.dim;
    for (let i = 0; i < 27; i += 1) c.fillRect(0.05 + (i % 3) * 0.115, 0.06 + Math.floor(i / 3) * 0.122, 0.085, 0.09);
  });
  part.slab("mid", 0.16, 0.05, 0.22, 0.07, 0.44, 0.12, -0.75);
};

/**
 * The answer is made of real lines, so it can be written word by word. The
 * last one is the quote, and the same words are marked on the page beside it.
 */
export function createWriting(kit, parent) {
  const written = [
    [0.875, 1.12, 0.92],
    [0.875, 1.0, 0.98],
    [0.875, 0.88, 0.7],
    [0.875, 0.68, 0.86, true],
    [-0.38, 0.9, 0.46, true],
  ].map(([z, y, length, isQuote]) => {
    const geometry = new BoxGeometry(0.035, isQuote ? 0.085 : 0.055, 1).translate(0, 0, -0.5);
    const line = new Mesh(geometry, kit.fills.accent);
    line.position.set(-0.14, y, z);
    parent.add(line);
    return { line, length, isQuote };
  });
  return {
    /** Light words on a dark screen, and the other way round. */
    paint() {
      written.forEach(({ line, isQuote }) => {
        if (!isQuote) line.material = kit.palette.isLight ? kit.fills.mid : kit.fills.paper;
      });
    },
    place(clock, still, left = 1) {
      const writing = still ? 0.8 : (clock / ANSWER_SECONDS) % 1;
      written.forEach(({ line, length }, i) => {
        const from = 0.05 + i * 0.1;
        const shown = smooth(from, from + 0.11, writing) * (1 - smooth(0.95, 1, writing)) * left;
        line.visible = shown > 0.01;
        line.scale.z = Math.max(0.01, length * shown);
      });
    },
  };
}

/** A question and room for its answer, beside the page it comes from. */
function drawWorkspace(c, w, h, css) {
  c.fillStyle = css.ink;
  c.fillRect(0, 0, w, h);
  c.fillStyle = css.paper;
  c.fillRect(0, 0, w, 0.15);
  c.fillStyle = css.dim;
  for (let i = 0; i < 3; i += 1) {
    c.beginPath();
    c.arc(0.1 + i * 0.09, 0.075, 0.025, 0, PI * 2);
    c.fill();
  }
  c.fillRect(w - 0.62, 0.05, 0.5, 0.05);
  // What was asked, and the box to ask the next thing.
  c.fillStyle = css.dim;
  c.beginPath();
  c.roundRect(0.44, 0.23, 0.72, 0.15, 0.06);
  c.fill();
  c.fillStyle = css.text;
  c.fillRect(0.51, 0.285, 0.5, 0.04);
  c.strokeStyle = css.dim;
  c.lineWidth = 0.014;
  c.beginPath();
  c.roundRect(0.14, h - 0.25, 1.02, 0.15, 0.06);
  c.stroke();
  c.fillStyle = css.accent;
  c.beginPath();
  c.arc(1.08, h - 0.175, 0.045, 0, PI * 2);
  c.fill();
  // The page.
  c.fillStyle = css.paper;
  c.fillRect(1.32, 0.25, 0.64, h - 0.35);
  c.fillStyle = css.soft;
  c.fillRect(1.42, 0.34, 0.3, 0.045);
  for (let i = 0; i < 9; i += 1) c.fillRect(1.42, 0.45 + i * 0.078, i % 4 === 3 ? 0.3 : 0.44, 0.024);
}
