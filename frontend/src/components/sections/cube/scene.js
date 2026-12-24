import {
  AmbientLight,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NoToneMapping,
  Object3D,
  OrthographicCamera,
  PCFSoftShadowMap,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Raycaster,
  RepeatWrapping,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { createFrameLoop } from "../../../lib/frameLoop";
import { easeSharpness, pixelRatioFor, restoreSharpness } from "../../../lib/sharpness";
import { warmUp } from "../../../lib/warmUp";
import { LETTERS } from "../../../lib/letters";
import { LETTER_UNITS, LETTER_WIDTH, createKit, gearGeometry, write } from "./kit";

/**
 * The hero scene: the ASD logo cube, which unfolds like a cardboard box and
 * turns out to hold a machine that sorts trades. The strip of four sides
 * becomes its belt: front, bottom, back, lid.
 *
 * Units: one side of the cube is SIDE. +x runs down-right on screen and +z
 * down-left; the belt carries trades from +z to -z.
 */

const { PI } = Math;
const SIDE = 3.2;
const HALF = SIDE / 2;
const WALL = 0.13;
const OUTER = SIDE + WALL * 2;
const OPEN_SECONDS = 2.9;

const LIVELY_FOR_MS = 900;
const SHADOW_MS = 1000 / 60;

/** Belt: slots of cards in two lanes, looping over the whole strip. */
const SLOT = 0.4;
const SLOTS = 32;
const LOOP = SLOT * SLOTS;
const ENTRY = 4.75;
const EXIT = -1.75;

const clamp = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const ease = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
};
/** A side dropping: gathers speed, lands, settles with one small bounce. */
const drop = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  if (t < 0.72) return (t / 0.72) ** 2 * (1.6 - 0.6 * (t / 0.72));
  const rest = (t - 0.72) / 0.28;
  return 1 - 0.055 * Math.sin(rest * PI) * (1 - rest * 0.4);
};
const overshoot = (x) => {
  const t = clamp(x) - 1;
  return 1 + 2.3 * t ** 3 + 1.3 * t ** 2;
};
/** Repeatable randomness, so the pile looks the same on every visit. */
const createRandom = (seed) => {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
};

/** What can be pointed at: where its label attaches, and what catches the pointer. */
const PART_POINTS = {
  trades: [-1, -0.05, 4.8],
  sql: [-0.2, 1.6, -0.25],
  machine: [-1.3, 0.1, -0.9],
  settled: [0, 1.42, 0],
  ai: [0.5, 0.1, 0.75],
  flagged: [1.2, 0, -0.35],
  security: [0.55, 0, 0.35],
  ui: [0.3, -0.1, 1.2],
};

export function createCubeScene(canvas, { still = false, light = false, onLayout }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const kit = createKit();
  const { Part } = kit;
  const scene = new Scene();
  const root = new Group();
  scene.add(root);

  const camera = new OrthographicCamera(-1, 1, 1, -1, -60, 120);
  camera.position.set(10, 8.165, 10);
  camera.lookAt(0, 0, 0);

  scene.add(new AmbientLight("#ffffff", 1));
  const sun = new DirectionalLight("#ffffff", 2.75);
  sun.position.set(7, 26, 15);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(light ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: -10, far: 60 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const glow = new PointLight("#ffffff", 0, 4.5, 1.6);
  glow.position.set(0, 0.95, 1.5);
  root.add(glow);

  /* ---- the six sides ---------------------------------------------------- */
  const side = (parent, tone, w, d, cx, cz, x = 0, z = 0) => {
    const part = new Part(parent, x, 0, z);
    part.box(tone, w, WALL - 0.012, d, cx, -WALL, cz, { edge: tone === "mid" ? "base" : tone });
    // The inside is dark whatever colour the logo face is.
    part.box("base", w - 0.02, 0.012, d - 0.02, cx, -0.012, cz, { edge: null });
    return part;
  };
  const bottom = side(root, "base", SIDE, SIDE, 0, 0);
  const front = side(root, "paper", OUTER, SIDE, 0, HALF, 0, HALF);
  const back = side(root, "mid", OUTER, SIDE, 0, -HALF, 0, -HALF);
  const lid = side(back.group, "accent", OUTER, SIDE + WALL, 0, -(SIDE + WALL) / 2, 0, -SIDE);
  const left = side(root, "base", SIDE, SIDE, -HALF, 0, -HALF);
  const right = side(root, "mid", SIDE, SIDE, HALF, 0, HALF);

  const logoFace = (letter, fill, ink) => (c, w, h, css) => {
    c.fillStyle = css[fill];
    c.fillRect(0, 0, w, h);
    const scale = (Math.min(w, h) * 0.72) / LETTER_UNITS;
    c.translate((w - LETTER_WIDTH[letter] * scale) / 2, (h - LETTER_UNITS * scale) / 2);
    c.scale(scale, scale);
    c.fillStyle = css[ink];
    c.fill(new Path2D(LETTERS[letter]), "evenodd");
  };
  front.decal("underFront", OUTER - 0.04, SIDE - 0.04, 0, -WALL, HALF, logoFace("A", "text", "bg"));
  right.decal("underRight", SIDE - 0.04, SIDE - 0.04, HALF, -WALL, 0, logoFace("D", "face", "bg"));
  lid.decal("underLid", SIDE + WALL - 0.04, OUTER - 0.04, 0, -WALL, -(SIDE + WALL) / 2, logoFace("S", "accent", "onAccent"));

  // Hinges and corner bolts.
  [-1, 1].forEach((end) => {
    [-1.15, 1.15].forEach((at) => {
      const hinge = (axis) => {
        const geometry = new CylinderGeometry(0.065, 0.065, 0.42, 14);
        return axis === "x" ? geometry.rotateZ(PI / 2) : geometry.rotateX(PI / 2);
      };
      bottom.solid("mid", hinge("z"), end * HALF, 0.02, at);
      bottom.solid("mid", hinge("x"), at * 1.24, 0.02, end * HALF);
      back.solid("mid", hinge("x"), at * 1.24, 0.02, -SIDE + 0.02);
      left.drum("mid", 0.055, 0.035, -HALF + end * 1.4, 0, at * 1.22);
      right.drum("mid", 0.055, 0.035, HALF + end * 1.4, 0, at * 1.22);
    });
  });

  /* ---- belt -------------------------------------------------------------- */
  const beltTexture = kit.texture(1, 0.125, (c, w, h, css) => {
    c.fillStyle = css.ink;
    c.fillRect(0, 0, w, h);
    c.fillStyle = css.faint;
    c.fillRect(0, 0, w, h * 0.09);
  }, 512);
  beltTexture.wrapT = RepeatWrapping;
  beltTexture.repeat.set(1, SIDE / SLOT);
  const beltMaterial = new MeshLambertMaterial({
    map: beltTexture,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  [[bottom, 0], [front, HALF], [back, -HALF], [lid, -HALF]].forEach(([part, z]) => {
    const belt = new Mesh(new PlaneGeometry(2.05, SIDE), beltMaterial);
    belt.rotation.x = -PI / 2;
    belt.position.set(0, 0.008, z);
    belt.receiveShadow = true;
    part.group.add(belt);
    [-1, 1].forEach((edge) => {
      part.box("raised", 0.1, 0.13, SIDE - 0.04, edge * 1.1, 0, z);
      if (part === bottom) return;
      // Rollers along the outside of the rails.
      for (let i = 0; i < 7; i += 1) {
        part.drum("base", 0.09, 0.05, edge * 1.4, 0, z - 1.26 + i * 0.42);
      }
    });
  });
  [-1.1, 1.1].forEach((x) => {
    front.box("mid", 0.17, 0.26, 0.17, x, 0, SIDE - 0.1);
    front.box("accent", 0.17, 0.05, 0.17, x, 0.26, SIDE - 0.1);
  });

  /* ---- the machine: a gate with three layers floating above it ------------ */
  const machine = new Group();
  root.add(machine);
  const GATE = 1.42;
  const gate = new Part(machine);
  [-1.32, 1.32].forEach((x) => {
    gate.box("base", 0.32, GATE, 2.3, x, 0, 0);
    gate.box("raised", 0.42, 0.1, 2.42, x, 0, 0);
    gate.decal("left", 0.32, GATE, x, GATE / 2, 1.15, (c, w, h, css) => {
      for (let i = 0; i < 6; i += 1) {
        c.fillStyle = i % 3 === 0 ? css.accent : css.dim;
        c.fillRect(0.08, 0.16 + i * 0.17, w - 0.16, 0.06);
      }
    });
  });
  gate.decal("right", 2.3, GATE, 1.48, GATE / 2, 0, (c, w, h, css) => {
    c.strokeStyle = css.dim;
    c.lineWidth = 0.014;
    c.strokeRect(0.1, 0.1, w - 0.2, h - 0.3);
    write(c, "MATCH", 0.24, 0.32, 0.2, css.text, "left");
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
  // The scanner frame trades pass under.
  gate.ink([-1.12, 0.02, 1.16, -1.12, GATE - 0.03, 1.16, 1.12, 0.02, 1.16, 1.12, GATE - 0.03, 1.16, -1.12, GATE - 0.03, 1.16, 1.12, GATE - 0.03, 1.16], "glow");
  gate.done();
  const scanner = new Mesh(
    new PlaneGeometry(2.2, GATE),
    kit.accentMaterial({ transparent: true, opacity: 0, depthWrite: false, side: 2 })
  );
  scanner.position.set(0, GATE / 2, 1.16);
  machine.add(scanner);

  const PLATE = 3.02;
  const layerSql = new Part(machine, 0, GATE, 0);
  layerSql.slab("raised", PLATE, 0.2, PLATE, 0.14, 0, 0, 0);
  layerSql.stack(["base", "accent"], 0.27, 0.12, 0.3, 0.2, 1.05, 0.03);
  layerSql.stack(["base", "base"], 0.19, 0.12, 0.98, 0.2, 0.72, 0.03);
  layerSql.decal("top", PLATE, PLATE, 0, 0.2, 0, (c, w, h, css) => {
    write(c, "SQL", 1.98, 2.56, 0.42, css.text);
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
  layerSql.done();

  const layerApi = new Part(machine);
  layerApi.slab("base", PLATE, 0.1, PLATE, 0.14, 0, 0, 0);
  layerApi.decal("top", PLATE, PLATE, 0, 0.1, 0, (c, w, h, css) => {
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
  layerApi.box("ink", 0.62, 0.1, 0.86, 0.95, 0.1, -0.78, { edge: "base" });
  layerApi.decal("top", 0.86, 0.62, 0.95, 0.2, -0.78, (c, w, h, css) => write(c, "API", w / 2, h / 2, 0.32, css.text));
  layerApi.done();

  const HOLES = [
    { x: -0.72, z: 0.72, r: 0.44 },
    { x: -0.76, z: -0.62, w: 0.86, d: 1.2 },
  ];
  const layerTop = new Part(machine);
  layerTop.slab("accent", PLATE, 0.13, PLATE, 0.14, 0, 0, 0, HOLES);
  layerTop.letters("mark", 1.02, 0.05, 0.72, 0.13, 0);
  layerTop.done();
  const puck = new Part(machine, -0.72, 0, 0.72);
  puck.drum("accent", 0.42, 0.17, 0, 0, 0);
  puck.done();

  const pins = [];
  [layerApi, layerTop].forEach((above) => {
    [[-1.32, 1.32], [1.32, 1.32], [1.32, -1.32], [-1.32, -1.32]].forEach(([x, z]) => {
      const pin = new Mesh(new CylinderGeometry(0.045, 0.045, 1, 14), kit.fills.mid);
      pin.position.set(x, 0, z);
      pin.castShadow = true;
      machine.add(pin);
      pins.push([pin, above]);
    });
  });

  const gears = [];
  const addGear = (parent, tone, r, teeth, x, y, z, ratio, depth = 0.16) => {
    const part = new Part(parent, x, y, z);
    part.solid(tone, gearGeometry(r, teeth, depth));
    part.done();
    gears.push([part.group, ratio]);
  };
  addGear(layerApi.group, "mid", 0.5, 14, 0.62, 0.1, 0.92, 1);
  addGear(layerApi.group, "accent", 0.32, 9, 1.08, 0.1, 0.24, -14 / 9);

  /* ---- things that float over the opened sides --------------------------- */
  const floats = [];
  const float = (id, parent, x, y, z, order, build) => {
    const part = new Part(parent, x, 0, z);
    build(part);
    part.done();
    floats.push({ id, group: part.group, y, order, phase: floats.length * 1.7 });
    return part;
  };
  const dashes = (part, x, z, from, to) => {
    const points = [];
    for (let y = from; y > to; y -= 0.09) points.push(x, y, z, x, Math.max(to, y - 0.045), z);
    part.ink(points, "glow");
  };

  const leds = [];
  const addLed = (part, x, y, z, size = 0.07) => {
    const led = new Mesh(new BoxGeometry(size, size, 0.02), kit.accentMaterial());
    led.position.set(x, y, z);
    part.group.add(led);
    leds.push([led, leds.length]);
  };

  const sql = float("sql", left.group, -2.1, 0.42, 0.15, 0, (part) => {
    part.slab("raised", 2.5, 0.16, 2.4, 0.18, 0, 0, 0);
    part.stack(["base", "base", "accent"], 0.62, 0.38, -0.2, 0.16, -0.25);
    part.stack(["base", "paper"], 0.32, 0.24, 0.72, 0.16, 0.62);
    for (let i = 0; i < 3; i += 1) {
      const y = 0.16 + i * 0.27;
      part.box("base", 0.62, 0.23, 0.62, -0.78, y, 0.78);
      part.decal("left", 0.62, 0.23, -0.78, y + 0.115, 1.09, (c, w, h, css) => {
        c.fillStyle = css.dim;
        for (let k = 0; k < 4; k += 1) c.fillRect(0.26 + k * 0.08, h / 2 - 0.05, 0.035, 0.1);
      });
      addLed(part, -0.98, y + 0.115, 1.1);
    }
    part.decal("floor", 2.5, 2.4, 0, 0.16, 0, (c, w, h, css) => {
      c.strokeStyle = css.dim;
      c.lineWidth = 0.02;
      c.strokeRect(0.12, 0.12, w - 0.24, h - 0.24);
      c.strokeStyle = css.accent;
      c.lineWidth = 0.03;
      c.beginPath();
      c.moveTo(1.6, 1.1);
      c.lineTo(w - 0.12, 1.1);
      c.stroke();
    });
    [[-1.05, 1], [1.05, 1], [1.05, -1]].forEach(([x, z]) => dashes(part, x, z, 0, -0.4));
  });

  const TRAY_Y = 0.38;
  const flagged = float("flagged", right.group, 1.72, TRAY_Y, -0.6, 1, (part) => {
    part.slab("raised", 2.6, 0.14, 1.5, 0.16, 0, 0, 0);
    part.decal("floor", 2.6, 1.5, 0, 0.14, 0, (c, w, h, css) => {
      c.setLineDash([0.09, 0.07]);
      c.strokeStyle = css.accent;
      c.lineWidth = 0.03;
      c.strokeRect(0.16, 0.16, w - 0.32, h - 0.32);
    });
    part.drum("mid", 0.05, 0.62, 1.12, 0.14, -0.58);
    part.drum("accent", 0.1, 0.14, 1.12, 0.76, -0.58);
    [[-1.1, 0.55], [1.1, 0.55]].forEach(([x, z]) => dashes(part, x, z, 0, -0.36));
  });

  const security = float("security", right.group, 2.0, 0.5, 0.98, 2, (part) => {
    part.slab("base", 1.5, 0.1, 0.92, 0.12, 0, 0, 0);
    part.box("ink", 0.5, 0.06, 0.6, 0.36, 0.1, 0, { edge: "base" });
    part.decal("floor", 1.5, 0.92, 0, 0.1, 0, (c, w, h, css) => {
      drawLock(c, 0.4, 0.42, 0.24, css);
      c.fillStyle = css.accent;
      for (let i = 0; i < 4; i += 1) c.fillRect(0.2 + i * 0.12, 0.76, 0.06, 0.06);
    });
    part.decal("floor", 0.5, 0.6, 0.36, 0.16, 0, (c, w, h, css) => {
      for (let i = 0; i < 9; i += 1) {
        c.fillStyle = i === 4 ? css.accent : css.dim;
        c.fillRect(0.08 + (i % 3) * 0.125, 0.12 + Math.floor(i / 3) * 0.13, 0.085, 0.085);
      }
    });
    dashes(part, 0.62, 0.36, 0, -0.48);
  });

  const bars = [];
  const ui = float("ui", root, 3.05, -0.05, 3.1, 3, (part) => {
    part.slab("raised", 1.5, 0.12, 2.5, 0.14, 0.12, 0, 0);
    part.box("mid", 0.22, 0.1, 0.8, -0.2, 0.12, 0);
    part.box("paper", 0.1, 1.42, 2.15, -0.2, 0.22, 0);
    part.decal("right", 2.07, 1.34, -0.15, 0.93, 0, drawDashboard, 400);
    part.box("base", 0.42, 0.05, 1.2, 0.44, 0.12, 0.12);
    part.decal("floor", 0.42, 1.2, 0.44, 0.17, 0.12, (c, w, h, css) => {
      c.fillStyle = css.dim;
      for (let i = 0; i < 27; i += 1) c.fillRect(0.05 + (i % 3) * 0.115, 0.06 + Math.floor(i / 3) * 0.122, 0.085, 0.09);
    });
    part.slab("mid", 0.16, 0.05, 0.22, 0.07, 0.44, 0.12, -0.75);
  });
  // The chart is made of real bars, so it can move.
  for (let i = 0; i < 6; i += 1) {
    const hot = i === 3 || i === 5;
    const geometry = new BoxGeometry(0.05, 1, 0.15).translate(0, 0.5, 0);
    const bar = new Mesh(geometry, hot ? kit.fills.accent : kit.fills.mid);
    bar.position.set(-0.13, 0.36, 0.36 - i * 0.235);
    ui.group.add(bar);
    bars.push([bar, [0.28, 0.46, 0.36, 0.66, 0.5, 0.82][i]]);
  }

  const tokens = [];
  const ai = float("ai", root, 3.35, 0.55, -3.5, 4, (part) => {
    part.slab("raised", 1.9, 0.14, 1.9, 0.18, 0, 0, 0);
    part.chip(1.4, 0, 0.14, 0);
    part.decal("top", 0.86, 0.86, 0, 0.52, 0, (c, w, h, css) => write(c, "AI", w / 2, h / 2, 0.5, css.onAccent));
    [[-0.8, 0.8], [0.8, 0.8], [0.8, -0.8]].forEach(([x, z]) => {
      part.drum("mid", 0.06, 0.05, x, 0.14, z);
      dashes(part, x, z, 0, -0.55);
    });
  });
  for (let i = 0; i < 5; i += 1) {
    const token = new Mesh(new BoxGeometry(0.13, 0.13, 0.13), i % 2 ? kit.fills.paper : kit.fills.accent);
    ai.group.add(token);
    tokens.push(token);
  }

  const settled = float("settled", lid.group, 0, 0, -2.3, 5, (part) => {
    [-1.36, 1.36].forEach((x) => {
      part.box("base", 0.24, 1.22, 0.42, x, 0, 0);
      part.box("raised", 0.34, 0.1, 0.52, x, 0, 0);
    });
    part.box("raised", 3.02, 0.2, 0.5, 0, 1.22, 0);
    part.box("base", 2.0, 1.0, 0.1, 0, 0, -0.78);
    part.decal("left", 3.02, 0.2, 0, 1.32, 0.25, (c, w, h, css) => {
      for (let i = 0; i < 14; i += 1) {
        c.fillStyle = i % 5 === 2 ? css.accent : css.dim;
        c.fillRect(0.2 + i * 0.19, 0.07, 0.11, 0.06);
      }
    });
    part.decal("right", 0.42, 1.22, 1.48, 0.61, 0, (c, w, h, css) => {
      for (let i = 0; i < 4; i += 1) {
        c.fillStyle = i === 1 ? css.accent : css.dim;
        c.fillRect(0.1, 0.2 + i * 0.2, 0.22, 0.06);
      }
    });
  });

  // Printed on the inside of the two side walls.
  left.decal("floor", SIDE, SIDE, -HALF, 0, 0, (c, w, h, css) => {
    c.strokeStyle = css.faint;
    c.lineWidth = 0.018;
    c.strokeRect(0.32, 0.32, w - 0.64, h - 0.64);
    c.strokeStyle = css.accent;
    c.lineWidth = 0.03;
    c.setLineDash([0.09, 0.08]);
    c.beginPath();
    c.moveTo(2.2, 1.75);
    c.lineTo(w, 1.75);
    c.stroke();
  });
  right.decal("floor", SIDE, SIDE, HALF, 0, 0, (c, w, h, css) => {
    c.strokeStyle = css.faint;
    c.lineWidth = 0.018;
    c.strokeRect(0.32, 0.32, w - 0.64, h - 0.64);
    for (let i = 1; i < 6; i += 1) {
      c.beginPath();
      c.moveTo(0.32 + i * 0.43, 0.32);
      c.lineTo(0.32 + i * 0.43, h - 0.32);
      c.stroke();
    }
  });

  [bottom, front, back, lid, left, right].forEach((part) => part.done());

  // Signals travelling between the parts.
  const signals = [
    [[-2.6, 0.04, 0.15], [-1.55, 0.04, 0.15]],
    [[1.6, 0.04, 1.35], [3.05, 0.04, 1.35], [3.05, 0.04, 1.6]],
  ].map((points) => {
    const mesh = new Mesh(new BoxGeometry(0.07, 0.05, 0.07), kit.accentMaterial());
    root.add(mesh);
    const path = points.map((point) => new Vector3(...point));
    const total = path.slice(1).reduce((sum, point, i) => sum + point.distanceTo(path[i]), 0);
    return { mesh, path, total };
  });

  /* ---- trades ------------------------------------------------------------ */
  const cardFace = (fill, ink, stamp) =>
    kit.texture(0.76, 0.49, (c, w, h, css) => {
      c.fillStyle = css[fill];
      c.fillRect(0, 0, w, h);
      c.strokeStyle = css.dim;
      c.lineWidth = 0.014;
      c.strokeRect(0.006, 0.006, w - 0.012, h - 0.012);
      c.fillStyle = css[ink];
      c.fillRect(0.075, 0.095, 0.32, 0.05);
      c.fillRect(0.075, 0.225, 0.22, 0.03);
      c.fillRect(0.075, 0.345, 0.42, 0.035);
      c.fillStyle = css[stamp];
      c.fillRect(0.57, 0.09, 0.11, 0.09);
    }, 300);
  const cardGeometry = new BoxGeometry(0.76, 0.49, 0.055);
  const CARD_TONES = [
    ["paper", "paper", "soft", "accent"],
    ["mid", "face", "dim", "accent"],
    ["accent", "accent", "onAccent", "onAccent"],
  ];
  const cards = CARD_TONES.map(([tone, ...face]) => {
    const edge = kit.fills[tone];
    const printed = new MeshLambertMaterial({ map: cardFace(...face) });
    const mesh = new InstancedMesh(cardGeometry, [edge, edge, edge, edge, printed, printed], SLOTS * 4 + 12);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  });

  const random = createRandom(7);
  const trades = [];
  for (let slot = 0; slot < SLOTS; slot += 1) {
    for (let lane = 0; lane < 2; lane += 1) {
      for (let level = 0; level < (light ? 1 : 2); level += 1) {
        const isFlagged = slot % 8 === 4 && lane === 1 && level === 0;
        const tone = isFlagged ? 2 : Number((slot * 7 + lane * 3 + level * 5) % 9 === 0);
        trades.push({ slot, lane, level, tone, jitter: Array.from({ length: 6 }, () => random() * 2 - 1) });
      }
    }
  }

  const dummy = new Object3D();
  const upright = new Quaternion();
  const tumble = new Quaternion();
  const pose = new Quaternion();
  const euler = new Euler();
  const counts = [0, 0, 0];
  const place = (tone, x, y, z, scale) => {
    if (scale < 0.01) return;
    dummy.position.set(x, y, z);
    dummy.quaternion.copy(pose);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    cards[tone].setMatrixAt(counts[tone], dummy.matrix);
    counts[tone] += 1;
  };

  const layCards = (openness, travelled, trayY) => {
    counts.fill(0);
    trades.forEach(({ slot, lane, level, tone, jitter }) => {
      const along = (slot * SLOT + travelled) % LOOP;
      const z = ENTRY - along;
      const from = 0.8 + Math.abs(z) * 0.012 + level * 0.03;
      const shown = smooth(from, from + 0.1, openness);
      if (shown < 0.01) return;

      const mess = smooth(1.45, 2.5, z);
      const early = smooth(1.7, 4.7, z);
      const laneX = lane ? 0.42 : -0.42;
      const rowY = 0.27 + level * 0.52;

      if (tone === 2) {
        // Flagged trades hop off onto the tray and queue there.
        const fly = (past) => {
          const t = smooth(0, 2, past);
          const arc = Math.sin(t * PI);
          pose.setFromEuler(euler.set(arc * 0.5, (t * PI) / 2 + arc * 0.3, -arc * 0.6));
          const queued = Math.max(0, past - 2) * 0.17;
          place(2, mix(laneX, 2.45, t) + queued, mix(rowY, trayY + 0.39, t) + arc * 1.2, mix(EXIT, -0.6, t), (1 - smooth(10.6, 11.6, past)) * shown);
        };
        const past = EXIT - z;
        if (past > 0) return fly(past);
        if (past + LOOP < 11.7) fly(past + LOOP);
      }

      tumble.setFromEuler(euler.set(jitter[0] * 1.5, jitter[1] * 1.7, jitter[2] * 1.5));
      pose.copy(upright).slerp(tumble, mess);
      const falling = (1 - smooth(0, 0.75, along)) * 2 + (1 - shown) * 0.6;
      const pileY = 0.3 + (level * 0.7 + Math.abs(jitter[4]) * 0.45) * (0.7 + early * 0.5);
      place(
        tone,
        mix(laneX, laneX * 0.9 + jitter[3] * 0.42, mess),
        mix(rowY, pileY, mess) + falling,
        z + jitter[5] * 0.28 * mess,
        smooth(0, 0.3, along) * shown * (1 - smooth(11.75, 12.05, along))
      );
    });
    cards.forEach((mesh, i) => {
      mesh.count = counts[i];
      mesh.instanceMatrix.needsUpdate = true;
    });
  };

  /* ---- pointing at things ------------------------------------------------- */
  const hidden = new MeshBasicMaterial({ visible: false });
  const targets = [];
  const target = (id, parent, w, h, d, x, y, z) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), hidden);
    mesh.position.set(x, y + h / 2, z);
    mesh.userData.id = id;
    parent.add(mesh);
    targets.push(mesh);
  };
  target("machine", machine, 3.1, 3.7, 3.1, 0, 0, 0);
  target("trades", root, 2.6, 1.5, 3.1, 0, 0, 3.2);
  target("settled", root, 3, 1.4, 6.1, 0, 0, -4.8);
  // These reach below their part, so it cannot lift out from under the pointer.
  const reach = 0.3;
  target("sql", sql.group, 2.5, 1.5 + reach, 2.4, 0, -reach, 0);
  target("flagged", flagged.group, 2.6, 0.8 + reach, 1.5, 0, -reach, 0);
  target("security", security.group, 1.5, 0.3 + reach, 0.92, 0, -reach, 0);
  target("ui", ui.group, 1.5, 1.7 + reach, 2.5, 0.1, -reach, 0);
  target("ai", ai.group, 1.9, 1.1 + reach, 1.9, 0, -reach, 0);
  const cubeTarget = new Mesh(new BoxGeometry(OUTER, OUTER, OUTER), hidden);
  cubeTarget.position.y = HALF;
  root.add(cubeTarget);

  const anchors = {
    trades: root,
    machine: layerTop.group,
    sql: sql.group,
    settled: settled.group,
    flagged: flagged.group,
    security: security.group,
    ui: ui.group,
    ai: ai.group,
  };

  /* ---- state and frame ---------------------------------------------------- */
  const size = { w: 1, h: 1 };
  const lifts = Object.fromEntries(Object.keys(PART_POINTS).map((id) => [id, 0]));
  const lean = new Vector2();
  const leanTo = new Vector2();
  let wanted = still ? 1 : 0;
  let openness = wanted;
  let active = null;
  let peek = 0;
  let isPeeking = false;
  let travelled = 0;
  let clock = 0;
  let lastShadow = 0;
  let livelyUntil = 0;

  const frameScene = (zoom, dip) => {
    const { w, h } = size;
    const compact = w < 640;
    const labels = compact ? 26 : 140;
    const unit = Math.min((w - 8) / 11.7, (h - labels) / 7.7);
    const closedUnit = Math.min(unit * 1.42, (h - 40) / 5.7);
    const openTop = (h - unit * 7.7 - labels) / 2 + (compact ? 13 : 74);
    const scale = mix(closedUnit, unit, zoom);
    const cx = mix(w / 2, (w - 11.7 * unit) / 2 + 4.7 * unit, zoom);
    const cy = mix(h / 2 + closedUnit * 1.36, openTop + 4.3 * unit, zoom) + dip;
    camera.left = -cx / scale;
    camera.right = (w - cx) / scale;
    camera.top = cy / scale;
    camera.bottom = -(h - cy) / scale;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return unit;
  };

  const probe = new Vector3();
  const toScreen = (object, point) => {
    object.localToWorld(probe.set(...point)).project(camera);
    return [((probe.x + 1) / 2) * size.w, ((1 - probe.y) / 2) * size.h];
  };

  const update = (dt) => {
    const step = dt / OPEN_SECONDS;
    openness += Math.min(step, Math.max(-step, wanted - openness));
    if (still) openness = wanted;
    clock += dt;
    const glide = 1 - Math.exp(-dt * 7);
    lean.lerp(leanTo, still ? 1 : glide * 0.6);
    peek = mix(peek, isPeeking && openness === 0 ? 1 : 0, glide);
    Object.keys(lifts).forEach((id) => {
      lifts[id] = still ? Number(active === id) : mix(lifts[id], active === id ? 1 : 0, glide);
    });

    const q = openness;
    const settledIn = smooth(0.88, 1, q);
    if (!still) travelled += dt * settledIn * (1.55 + lifts.trades * 1.1 + lifts.settled * 1.1);

    const fold = (a, b) => ((1 - drop(a, b, q)) * PI) / 2;
    lid.group.rotation.x = fold(0.13, 0.55) - peek * 0.16;
    back.group.rotation.x = fold(0.2, 0.8);
    right.group.rotation.z = fold(0.28, 0.6);
    front.group.rotation.x = -fold(0.36, 0.7);
    left.group.rotation.z = -fold(0.44, 0.78);
    root.rotation.set(-lean.y * 0.035, lean.x * 0.06, 0);

    // The layers sit flat inside the cube, then spread and breathe.
    const spread = smooth(0.55, 0.95, q);
    const breath = Math.sin(clock * 1.3) * 0.035 * settledIn;
    const gap = mix(0.3, 0.68 + lifts.machine * 0.2, spread) + breath;
    layerApi.group.position.y = GATE + 0.2 + gap;
    layerTop.group.position.y = layerApi.group.position.y + 0.1 + gap;
    puck.group.position.y = layerTop.group.position.y + mix(0, 0.36 + lifts.machine * 0.16 + breath * 2, spread);
    pins.forEach(([pin, above]) => {
      pin.scale.y = gap;
      pin.position.y = above.group.position.y - gap / 2;
    });
    gears.forEach(([gear, ratio]) => {
      gear.rotation.y = travelled * 0.55 * ratio;
    });
    scanner.material.opacity = settledIn * (0.13 + 0.05 * Math.sin(clock * 3));
    glow.intensity = settledIn * 2.2 + 8 * smooth(0.12, 0.35, q) * (1 - smooth(0.6, 0.85, q));

    floats.forEach(({ id, group, y, order, phase }) => {
      const arrive = overshoot((q - 0.74 - order * 0.018) / 0.16);
      group.visible = q > 0.74 + order * 0.018;
      group.scale.setScalar(Math.max(0.01, arrive));
      const bob = id === "settled" ? 0 : Math.sin(clock * 1.1 + phase) * 0.045 * settledIn;
      group.position.y = y * arrive + bob + lifts[id] * (id === "settled" ? 0.12 : 0.28);
    });
    bars.forEach(([bar, height], i) => {
      bar.scale.y = Math.max(0.04, height * (0.86 + 0.14 * Math.sin(clock * 1.6 + i * 1.1)) + lifts.ui * 0.06);
    });
    tokens.forEach((token, i) => {
      const t = still ? (i + 0.5) / 5 : (clock * 0.22 + i / 5) % 1;
      const angle = i * 2.4 + clock * 0.5;
      token.position.set(Math.cos(angle) * 0.42, 0.62 + t * 1.15, Math.sin(angle) * 0.42);
      token.rotation.y = angle;
      token.scale.setScalar(Math.sin(t * PI) * (1 + lifts.ai * 0.5) + 0.001);
    });
    leds.forEach(([led, i]) => {
      led.visible = still || Math.sin(clock * 4 + i * 2.1) > -0.55;
    });
    signals.forEach(({ mesh, path, total }, i) => {
      let distance = ((clock * 0.9 + i * 0.6) % (total + 0.5)) - 0.25;
      mesh.visible = q > 0.95 && distance > 0 && distance < total;
      for (let k = 1; mesh.visible && k < path.length; k += 1) {
        const length = path[k].distanceTo(path[k - 1]);
        if (distance <= length || k === path.length - 1) {
          mesh.position.lerpVectors(path[k - 1], path[k], Math.min(1, distance / length));
          break;
        }
        distance -= length;
      }
    });
    beltTexture.offset.y = -(travelled / SLOT) % 1;
    layCards(q, travelled, flagged.group.position.y);

    // Pull back before the lid swings up, and dip so it clears the header.
    const zoom = ease(0, 0.42, q);
    frameScene(zoom, 0);
    root.updateMatrixWorld(true);
    const lidTop = Math.min(
      toScreen(lid.group, [-OUTER / 2, 0, -SIDE])[1],
      toScreen(lid.group, [OUTER / 2, 0, -SIDE])[1]
    );
    const need = 18 - lidTop;
    const unit = frameScene(zoom, (need + Math.sqrt(need * need + 400)) / 2);

    onLayout?.({
      shown: smooth(0.9, 1, q),
      unit,
      width: size.w,
      lifts,
      points: Object.fromEntries(
        Object.entries(PART_POINTS).map(([id, point]) => [id, toScreen(anchors[id], point)])
      ),
    });
  };

  const stir = () => {
    livelyUntil = performance.now() + LIVELY_FOR_MS;
  };

  const draw = (dt) => {
    update(dt);
    // Shadows are the dearest part and can lag a frame unnoticed.
    const now = performance.now();
    if (!loop.running || now - lastShadow > SHADOW_MS - 4) {
      renderer.shadowMap.needsUpdate = true;
      lastShadow = now;
    }
    renderer.render(scene, camera);
  };

  const fitCanvas = () => {
    renderer.setPixelRatio(pixelRatioFor(size.w, size.h, light));
    renderer.setSize(size.w, size.h, false);
  };
  /** Sharpness is shared, so the other scene may have changed it too. */
  const refit = () => {
    if (pixelRatioFor(size.w, size.h, light) !== renderer.getPixelRatio()) fitCanvas();
  };
  const loop = createFrameLoop({
    draw,
    isLively: (now) => openness !== wanted || now < livelyUntil,
    onStrain: () => {
      easeSharpness();
      refit();
    },
    onFine: (ms) => {
      restoreSharpness(ms);
      refit();
    },
  });

  const redrawIfIdle = () => {
    if (!loop.running) draw(0);
  };

  const caster = new Raycaster();
  const pointer = new Vector2();
  const aim = (x, y) => {
    pointer.set((x / size.w) * 2 - 1, 1 - (y / size.h) * 2);
    caster.setFromCamera(pointer, camera);
  };

  const applyGlow = () => {
    glow.color.copy(kit.palette.accent);
  };
  applyGlow();

  return {
    /** Resolves once the scene can be drawn without a pause. */
    warmUp: () => warmUp(renderer, scene, camera, []),
    resize(w, h) {
      size.w = w;
      size.h = h;
      fitCanvas();
      kit.setLineScale(Math.min(1.1, Math.max(0.6, w / 850)), w, h);
      redrawIfIdle();
    },
    setRunning: loop.setRunning,
    setOpen(value) {
      wanted = value ? 1 : 0;
      redrawIfIdle();
    },
    setActive(id) {
      active = id;
      stir();
      redrawIfIdle();
    },
    /** Lean toward the pointer; both run from -1 to 1. */
    setLean(x, y) {
      leanTo.set(x, y);
      stir();
    },
    /** The part under a point of the canvas: an id, "cube" while closed, or null. */
    hitTest(x, y) {
      aim(x, y);
      if (openness < 0.9) {
        isPeeking = openness < 0.05 && caster.intersectObject(cubeTarget).length > 0;
        return isPeeking ? "cube" : null;
      }
      isPeeking = false;
      return caster.intersectObjects(targets, false)[0]?.object.userData.id ?? null;
    },
    clearPeek() {
      isPeeking = false;
    },
    refreshTheme() {
      kit.refresh();
      applyGlow();
      redrawIfIdle();
    },
    dispose() {
      loop.setRunning(false);
      scene.traverse((object) => object.geometry?.dispose());
      cards.forEach((mesh) => mesh.dispose());
      kit.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

function drawLock(c, x, y, r, css) {
  c.fillStyle = css.text;
  c.strokeStyle = css.text;
  c.lineWidth = r * 0.22;
  c.beginPath();
  c.arc(x, y - r * 0.25, r * 0.42, PI, 0);
  c.lineTo(x + r * 0.42, y + r * 0.1);
  c.moveTo(x - r * 0.42, y - r * 0.25);
  c.lineTo(x - r * 0.42, y + r * 0.1);
  c.stroke();
  c.beginPath();
  c.rect(x - r * 0.7, y, r * 1.4, r);
  c.fill();
  c.fillStyle = css.bg;
  c.beginPath();
  c.arc(x, y + r * 0.45, r * 0.17, 0, PI * 2);
  c.fill();
}

function drawDashboard(c, w, h, css) {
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
  c.fillStyle = css.faint;
  c.fillRect(0.08, 0.23, 0.4, h - 0.31);
  for (let i = 0; i < 6; i += 1) {
    c.fillStyle = i === 1 ? css.accent : css.soft;
    c.fillRect(0.14, 0.31 + i * 0.15, 0.16 + ((i * 7) % 3) * 0.05, 0.035);
  }
  c.fillStyle = css.text;
  c.fillRect(0.58, 0.24, 0.62, 0.055);
  c.fillStyle = css.dim;
  c.fillRect(0.58, 0.34, 0.95, 0.028);
  c.strokeStyle = css.faint;
  c.lineWidth = 0.012;
  for (let i = 0; i < 4; i += 1) {
    c.beginPath();
    c.moveTo(0.58, 0.55 + i * 0.2);
    c.lineTo(w - 0.08, 0.55 + i * 0.2);
    c.stroke();
  }
}
