import { BoxGeometry, Color, CylinderGeometry, DynamicDrawUsage, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, PlaneGeometry } from "three";
import { write } from "./kit";
import { clamp, mix } from "./motion";

/** The machine in the middle of the cube: a gate with three layers floating above it. */
export const GATE = 1.42;
export const GATE_LEG = { x: 1.32, w: 0.32, d: 2.3 };
export const LAYER = 3.02;
/** How thick the layers are, from below. */
export const THICK = [0.2, 0.1, 0.13];
export const PUCK = { x: -0.72, z: 0.72, r: 0.42, h: 0.17 };
/** What the model is paying attention to: one column for each pair of words. */
export const GRID = 6;
const PITCH = 0.215;
const HOLES = [
  { x: -0.72, z: 0.72, r: 0.44 },
  { x: -0.76, z: -0.62, w: 0.86, d: 1.2 },
];
export const STACKS = [
  { tones: ["base", "accent"], r: 0.27, h: 0.12, x: 0.3, z: 1.05 },
  { tones: ["base", "base"], r: 0.19, h: 0.12, x: 0.98, z: 0.72 },
];

export function createMachine(kit, parent) {
  const { Part } = kit;
  const gate = new Part(parent);
  [-GATE_LEG.x, GATE_LEG.x].forEach((x) => {
    gate.box("base", GATE_LEG.w, GATE, GATE_LEG.d, x, 0, 0);
    gate.box("raised", 0.42, 0.1, 2.42, x, 0, 0);
    gate.decal("left", 0.32, GATE, x, GATE / 2, 1.15, (c, w, h, css) => {
      for (let i = 0; i < 6; i += 1) {
        c.fillStyle = i % 3 === 0 ? css.accent : css.dim;
        c.fillRect(0.08, 0.16 + i * 0.17, w - 0.16, 0.06);
      }
    });
  });
  const check = gate.decal("right", 2.3, GATE, 1.48, GATE / 2, 0, (c, w, h, css) => {
    c.strokeStyle = css.dim;
    c.lineWidth = 0.014;
    c.strokeRect(0.1, 0.1, w - 0.2, h - 0.3);
    write(c, "CHECK", 0.24, 0.32, 0.2, css.text, "left");
    for (let i = 0; i < 3; i += 1) {
      const y = 0.56 + i * 0.2;
      c.fillStyle = css.dim;
      c.fillRect(0.24, y, 1.1 - (i % 2) * 0.32, 0.05);
      c.strokeStyle = i === 1 ? css.soft : css.accent;
      c.lineWidth = 0.05;
      c.beginPath();
      c.moveTo(1.78, y);
      c.lineTo(1.84, y + 0.07);
      c.lineTo(1.98, y - 0.08);
      c.stroke();
    }
  });
  gate.done();
  // The scanner frame pages pass under.
  const frame = new Part(parent);
  frame.ink([-1.12, 0.02, 1.16, -1.12, GATE - 0.03, 1.16, 1.12, 0.02, 1.16, 1.12, GATE - 0.03, 1.16, -1.12, GATE - 0.03, 1.16, 1.12, GATE - 0.03, 1.16], "glow");
  frame.done();
  const scanner = new Mesh(
    new PlaneGeometry(2.2, GATE),
    kit.accentMaterial({ transparent: true, opacity: 0, depthWrite: false, side: 2 })
  );
  scanner.position.set(0, GATE / 2, 1.16);
  parent.add(scanner);

  const layerRag = new Part(parent, 0, GATE, 0);
  layerRag.slab("raised", LAYER, THICK[0], LAYER, 0.14, 0, 0, 0);
  const ragFace = layerRag.decal("top", LAYER, LAYER, 0, THICK[0], 0, (c, w, h, css) => {
    c.strokeStyle = css.dim;
    c.lineWidth = 0.022;
    c.beginPath();
    c.moveTo(0.2, 2.35);
    c.lineTo(0.2, 1.2);
    c.lineTo(0.75, 1.2);
    c.moveTo(0.38, 2.7);
    c.lineTo(1.2, 2.7);
    c.lineTo(1.2, 2.45);
    c.moveTo(2.55, 2.1);
    c.lineTo(2.8, 2.1);
    c.moveTo(2.55, 2.0);
    c.lineTo(2.72, 2.0);
    c.stroke();
  });
  layerRag.done();
  /** What is printed on the layers for each project, one over the other. */
  const wordsOn = (part, w, h, x, y, z, words) =>
    words.map(([word, size]) => {
      const mesh = part.decal("top", w, h, x, y + 0.004, z, (c, _w, _h, css) => write(c, word, w / 2, h / 2, size, css.text));
      // They share their place with each other and with the lines below.
      mesh.material.depthWrite = false;
      mesh.material.polygonOffsetFactor = -2;
      mesh.material.polygonOffsetUnits = -4;
      mesh.renderOrder = 1;
      return mesh;
    });
  const saved = wordsOn(layerRag, 1.3, 0.56, 2.56 - LAYER / 2, THICK[0], LAYER / 2 - 1.98, [["RAG", 0.42], ["SAVE", 0.42]]);
  const stacks = STACKS.map(({ tones, r, h, x, z }) => {
    const part = new Part(layerRag.group, x, THICK[0], z);
    part.stack(tones, r, h, 0, 0, 0, 0.03);
    return part.done().group;
  });

  const layerLlm = new Part(parent);
  layerLlm.slab("base", LAYER, THICK[1], LAYER, 0.14, 0, 0, 0);
  const llmFace = layerLlm.decal("top", LAYER, LAYER, 0, THICK[1], 0, (c, w, h, css) => {
    c.fillStyle = css.dim;
    [[0.2, 1.9, 0.5], [0.2, 2.05, 0.34], [0.2, 2.2, 0.44], [2.45, 1.5, 0.4], [2.45, 1.62, 0.26]].forEach(([x, y, l]) =>
      c.fillRect(x, y, l, 0.035)
    );
    c.strokeStyle = css.accent;
    c.lineWidth = 0.025;
    c.setLineDash([0.07, 0.06]);
    c.beginPath();
    c.moveTo(1.35, 2.75);
    c.lineTo(2.85, 2.75);
    c.stroke();
  });
  layerLlm.done();
  const llm = new Part(layerLlm.group);
  llm.box("ink", 0.62, 0.1, 0.86, 0.95, 0.1, -0.78, { edge: "base" });
  const ruled = wordsOn(llm, 0.86, 0.62, 0.95, 0.2, -0.78, [["LLM", 0.32], ["RULES", 0.23]]);
  llm.done();

  const layerTop = new Part(parent);
  layerTop.slab("accent", LAYER, THICK[2], LAYER, 0.14, 0, 0, 0, HOLES);
  layerTop.letters("mark", 1.02, 0.05, 0.72, THICK[2], 0);
  layerTop.done();
  const puck = new Part(parent, PUCK.x, 0, PUCK.z);
  puck.drum("accent", PUCK.r, PUCK.h, 0, 0, 0);
  puck.done();

  const pins = [];
  [layerLlm, layerTop].forEach((above) => {
    [[-1.32, 1.32], [1.32, 1.32], [1.32, -1.32], [-1.32, -1.32]].forEach(([x, z]) => {
      const pin = new Mesh(new CylinderGeometry(0.045, 0.045, 1, 14), kit.fills.mid);
      pin.position.set(x, 0, z);
      pin.castShadow = true;
      parent.add(pin);
      pins.push([pin, above]);
    });
  });

  const attention = new InstancedMesh(
    new BoxGeometry(0.165, 1, 0.165).translate(0, 0.5, 0),
    kit.dress(new MeshLambertMaterial()),
    GRID * GRID
  );
  attention.instanceMatrix.setUsage(DynamicDrawUsage);
  attention.castShadow = true;
  attention.frustumCulled = false;
  attention.position.set(0.76 - ((GRID - 1) / 2) * PITCH, THICK[1], 0.78 - ((GRID - 1) / 2) * PITCH);
  layerLlm.group.add(attention);
  const cell = new Matrix4();
  const cellColor = new Color();

  return {
    gate,
    check,
    frame: frame.group,
    scanner,
    layers: [layerRag.group, layerLlm.group, layerTop.group],
    faces: [ragFace, llmFace],
    llm: llm.group,
    stacks,
    puck: puck.group,
    attention,
    /** From the words of Docamend, at 0, to those of AI Bank. `shown` is for those on the lower layer. */
    setWords(isBank, shown = 1) {
      [...saved, ...ruled].forEach((mesh, i) => {
        mesh.material.opacity = (i % 2 ? isBank : 1 - isBank) * (i < 2 ? shown : 1);
        mesh.visible = mesh.material.opacity > 0.01;
      });
    },
    /** The columns rise and fall as it reads. */
    readAlong(clock, tall) {
      for (let i = 0; i < GRID * GRID; i += 1) {
        const [row, column] = [Math.floor(i / GRID), i % GRID];
        const wave = Math.sin(clock * 1.7 + row * 1.9) * Math.cos(clock * 1.15 - column * 1.3 + row * 0.7);
        const value = clamp(0.5 + wave * 0.62) ** 1.6;
        cell.makeScale(1, 0.05 + value * 0.4 * tall, 1).setPosition(column * PITCH, 0, row * PITCH);
        attention.setMatrixAt(i, cell);
        cellColor.copy(kit.fills.mid.color).lerp(kit.fills.accent.color, value);
        attention.setColorAt(i, cellColor);
      }
      attention.instanceMatrix.needsUpdate = true;
      attention.instanceColor.needsUpdate = true;
    },
    /** The room between the layers, and how high the puck floats over them. */
    spread(low, high, float) {
      const [below, above, top] = [layerRag.group, layerLlm.group, layerTop.group];
      below.position.y = GATE;
      above.position.y = GATE + THICK[0] + low;
      top.position.y = above.position.y + THICK[1] + high;
      puck.group.position.y = top.position.y + float;
      pins.forEach(([pin, over], i) => {
        const gap = i < 4 ? low : high;
        pin.scale.y = gap;
        pin.position.y = over.group.position.y - gap / 2;
      });
    },
  };
}
/** How they stand in the cube. `spread` and `settled` go from 0 to 1 as it opens. */
export const gapAt = (clock, lift, spread = 1, settled = 1) => {
  const breath = Math.sin(clock * 1.3) * 0.035 * settled;
  return { gap: mix(0.3, 0.68 + lift * 0.2, spread) + breath, float: mix(0, 0.36 + lift * 0.16 + breath * 2, spread) };
};
export const scanAt = (clock) => 0.13 + 0.05 * Math.sin(clock * 3);
