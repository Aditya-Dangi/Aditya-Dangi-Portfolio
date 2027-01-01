import { BoxGeometry, Mesh } from "three";
import { write } from "./kit";
import { clamp, smooth } from "./motion";
import { dashes } from "./vectorPart";

/**
 * The "AI agents" part of the cube: a model in the middle, and the tools it
 * calls one after another.
 */
const { PI } = Math;
export const PLATE = [2.5, 0.14, 2.5];
export const CHIP = 1.15;

const drawSearch = (c, w, h, css) => {
  c.strokeStyle = css.onPaper;
  c.lineWidth = 0.05;
  c.beginPath();
  c.arc(0.22, 0.22, 0.11, 0, PI * 2);
  c.moveTo(0.3, 0.3);
  c.lineTo(0.4, 0.4);
  c.stroke();
};
const drawCode = (c, w, h, css) => {
  c.strokeStyle = css.onPaper;
  c.lineWidth = 0.05;
  c.beginPath();
  c.moveTo(0.19, 0.15);
  c.lineTo(0.09, 0.25);
  c.lineTo(0.19, 0.35);
  c.moveTo(0.31, 0.15);
  c.lineTo(0.41, 0.25);
  c.lineTo(0.31, 0.35);
  c.stroke();
};
const drawPaper = (c, w, h, css) => {
  c.strokeStyle = css.onPaper;
  c.lineWidth = 0.04;
  c.strokeRect(0.13, 0.08, 0.24, 0.34);
  c.beginPath();
  c.moveTo(0.19, 0.2);
  c.lineTo(0.31, 0.2);
  c.moveTo(0.19, 0.29);
  c.lineTo(0.31, 0.29);
  c.stroke();
};
/** Where each one is, and the picture on it. */
export const TOOLS = [[-0.9, 0.9, drawSearch], [0.9, 0.9, drawCode], [0.9, -0.9, drawPaper]];

/** @param {{ plate, legs, chip }} parts may all be the same one */
export function createAgents(kit, { plate, legs, chip }) {
  const { Part } = kit;
  const parent = plate.group;
  plate.slab("raised", ...PLATE, 0.2, 0, 0, 0);
  const ways = plate.decal("floor", PLATE[0], PLATE[2], 0, PLATE[1], 0, (c, w, h, css) => {
    c.strokeStyle = css.accent;
    c.lineWidth = 0.03;
    c.setLineDash([0.08, 0.07]);
    TOOLS.forEach(([x, z]) => {
      c.beginPath();
      c.moveTo(w / 2, h / 2);
      c.lineTo(w / 2 + x, h / 2 + z);
      c.stroke();
    });
  });
  chip.chip(CHIP, 0, PLATE[1], 0);
  chip.decal("top", 0.7, 0.7, 0, 0.47, 0, (c, w, h, css) => write(c, "AI", w / 2, h / 2, 0.42, css.onAccent));
  TOOLS.forEach(([x, z]) => dashes(legs, x * 1.15, z * 1.15, 0, -0.5));

  const tools = TOOLS.map(([x, z, icon]) => {
    const part = new Part(parent, x, 0, z);
    part.slab("paper", 0.56, 0.12, 0.56, 0.1, 0, 0, 0);
    part.decal("top", 0.5, 0.5, 0, 0.12, 0, icon);
    return part.done().group;
  });
  const calls = TOOLS.flatMap(([x, z], i) =>
    [0, 1].map((isBack) => {
      const mesh = new Mesh(new BoxGeometry(0.12, 0.12, 0.12), isBack ? kit.fills.paper : kit.fills.accent);
      parent.add(mesh);
      return { mesh, x, z, i, isBack };
    })
  );
  return {
    ways,
    tools,
    calls,
    /** One tool after another: a call goes out, and its result comes back. */
    place(clock, lift, still) {
      const turn = still ? 0.25 : (clock * 0.55) % TOOLS.length;
      calls.forEach(({ mesh, x, z, i, isBack }) => {
        const t = clamp(((turn - i) * 2 - isBack) * 1.1);
        const along = isBack ? 1 - t : t;
        mesh.visible = t > 0 && t < 1;
        mesh.position.set(x * along, 0.5 + Math.sin(along * PI) * 0.55 - along * 0.08, z * along);
        mesh.rotation.y = t * PI;
        mesh.scale.setScalar(Math.min(1, Math.sin(t * PI) * 2.4) * (1 + lift * 0.4) + 0.001);
      });
      tools.forEach((tool, i) => {
        const called = smooth(0.35, 0.5, turn - i) * (1 - smooth(0.75, 1, turn - i));
        tool.position.y = 0.26 + called * 0.16 + lift * 0.08;
      });
    },
  };
}
