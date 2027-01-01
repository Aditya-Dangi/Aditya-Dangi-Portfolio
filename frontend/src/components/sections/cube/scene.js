import {
  AmbientLight,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  EdgesGeometry,
  Euler,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  NoToneMapping,
  OrthographicCamera,
  PCFSoftShadowMap,
  PointLight,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { createFrameLoop } from "../../../lib/frameLoop";
import { easeSharpness, pixelRatioFor, restoreSharpness } from "../../../lib/sharpness";
import { createBreather } from "../../../lib/frames";
import { drawInPieces, warmUp } from "../../../lib/warmUp";
import { LETTERS } from "../../../lib/letters";
import { createAgents } from "./agentsPart";
import { LEG, buildBeam, buildLeg as buildArchLeg, buildWall, printLeg } from "./answersPart";
import { FLIGHT, TRAY, TRAY_AT, buildLamp, buildPole, buildTray, buildTrayLegs, drawTray, isDropped, pastOf, queued } from "./droppedPart";
import { LETTER_UNITS, LETTER_WIDTH, createKit } from "./kit";
import { createMachine, gapAt, scanAt } from "./machinePart";
import { drop, ease, mix, overshoot, smooth } from "./motion";
import {
  ANSWER,
  BELT_PACE,
  DROPPED,
  ENTRY,
  HALF,
  OUTER,
  SIDE,
  WALL,
  alongOf,
  buildPosts,
  buildRollers,
  buildSide,
  createBelt,
  createPages,
  createStream,
  layPage,
  rowOf,
} from "./pagesPart";
import {
  KEYS,
  LOCK,
  PLATE as SECURITY_PLATE,
  buildKeypad,
  buildLeg,
  buildLock,
  buildPlate as buildSecurityPlate,
  drawDots,
  keyGeometry,
} from "./securityPart";
import { buildFoot, buildKeyboard, buildScreen, createWriting } from "./uiPart";
import {
  DOTS,
  GLASS,
  LED,
  PLATE as VECTOR_PLATE,
  buildLegs,
  buildPlate,
  buildStacks,
  createQuestions,
  drawFrame,
  drawPath,
  floorGrid,
  spinAt,
} from "./vectorPart";

/**
 * The hero scene: the ASD logo cube, which unfolds like a cardboard box and
 * turns out to hold an AI at work: pages go in, a model reads the ones that
 * matter, and answers come out with their proof. The strip of four sides
 * becomes its belt: front, bottom, back, lid.
 *
 * Units: one side of the cube is SIDE. +x runs down-right on screen and +z
 * down-left; the belt carries pages from +z to -z.
 */

const { PI } = Math;
const OPEN_SECONDS = 2.9;

const LIVELY_FOR_MS = 900;
const SHADOW_MS = 1000 / 60;

/** How far each part comes out of the cube, along x and up, before it goes its own way. */
const WAYS_OUT = {
  pages: [0, 0.9],
  vectors: [-0.8, 0.4],
  machine: [0, 1.25],
  answers: [0, 1.15],
  agents: [0.5, 0.6],
  dropped: [0.7, 0.55],
  security: [0.7, 0.5],
  ui: [0.1, 0.8],
};
const OUT_PACE = 9;
/** Where the belt leaves the check. */
const CHECK_Z = -1.75;

/** What can be pointed at: where its label attaches, and what catches the pointer. */
const PART_POINTS = {
  pages: [-1, -0.05, 4.8],
  vectors: [-0.35, 1.62, -0.15],
  machine: [-1.3, 0.1, -0.9],
  answers: [0, 1.42, 0],
  agents: [0.75, 0.1, 1.05],
  dropped: [1.2, 0, -0.35],
  security: [0.55, 0, 0.35],
  ui: [0.3, -0.1, 1.2],
};

/** How far parts fade that have nothing to do with what was picked, and while they are pointed at. */
const FADED = 0.88;
const POINTED_AT = 0.45;
const LOOK_PACE = 7;
/** How far the screen goes to the front, in both directions, when it has faded. */
const ASIDE = 0.95;
/**
 * What is grey and what fades, for each thing that can be picked. `docamend`
 * stands for all parts without a look of their own; the machine has the logo
 * on it and always stays.
 */
const FULL = [0, 0];
const GREY = [1, 0];
const LOOKS = {
  all: { docamend: FULL, ui: GREY, security: GREY, agents: GREY },
  docamend: { docamend: FULL, ui: GREY, security: GREY, agents: [1, FADED] },
  bank: { docamend: [0, FADED], ui: [1, FADED], security: FULL, agents: [1, FADED] },
  technologies: { docamend: [0, FADED], ui: FULL, security: FULL, agents: FULL },
};
const lookOf = (id) => (id === "machine" ? null : id in LOOKS.all ? id : "docamend");

export async function createCubeScene(canvas, { still = false, light = false, onLayout }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const breathe = createBreather();
  await breathe();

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
    buildSide(part, tone, w, d, cx, cz);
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
  await breathe();
  front.decal("underFront", OUTER - 0.04, SIDE - 0.04, 0, -WALL, HALF, logoFace("A", "text", "bg"));
  await breathe();
  right.decal("underRight", SIDE - 0.04, SIDE - 0.04, HALF, -WALL, 0, logoFace("D", "face", "bg"));
  await breathe();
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
  await breathe();
  const belt = createBelt(kit);
  for (const [part, z] of [[bottom, 0], [front, HALF], [back, -HALF], [lid, -HALF]]) {
    await breathe();
    belt.lay(part, z);
    if (part !== bottom) buildRollers(part, z);
  }
  buildPosts(front);

  /* ---- the machine: a gate with three layers floating above it ------------ */
  await breathe();
  const machine = new Group();
  root.add(machine);
  const works = createMachine(kit, machine);

  /* ---- things that float over the opened sides --------------------------- */
  const floats = [];
  const float = (id, parent, x, y, z, order, build) => {
    const part = new Part(parent, x, 0, z);
    build(part);
    part.done();
    floats.push({ id, group: part.group, x, y, z, order, phase: floats.length * 1.7 });
    return part;
  };
  const leds = [];
  const addLed = (part, x, y, z, size = 0.07) => {
    const led = new Mesh(new BoxGeometry(size, size, 0.02), kit.accentMaterial());
    led.position.set(x, y, z);
    part.group.add(led);
    leds.push([led, leds.length]);
  };

  await breathe();
  const vectors = float("vectors", left.group, -2.1, 0.42, 0.15, 0, (part) => {
    buildPlate(part);
    buildStacks(part);
    buildLegs(part);
    addLed(part, ...LED);
    part.decal("floor", VECTOR_PLATE[0], VECTOR_PLATE[2], 0, VECTOR_PLATE[1], 0, (...on) => {
      drawFrame(...on);
      drawPath(...on);
    });
  });
  const space = new Part(vectors.group, GLASS.x, GLASS.y + GLASS.side / 2, GLASS.z);
  space.ink(new EdgesGeometry(new BoxGeometry(GLASS.side, GLASS.side, GLASS.side)).attributes.position.array, "raised");
  space.ink(floorGrid(GLASS.side).map((at, i) => (i % 3 === 1 ? -GLASS.side / 2 : at)), "ink");
  DOTS.forEach(({ at, tone, size: r }) => {
    space.solid(tone, new IcosahedronGeometry(r, 1), ...at, { edge: null });
  });
  space.done();
  const showQuestions = createQuestions(Part, space.group);

  await breathe();
  const dropped = float("dropped", right.group, TRAY_AT[0] - HALF, TRAY_AT[1], TRAY_AT[2], 1, (part) => {
    buildTray(part);
    part.decal("floor", TRAY[0], TRAY[2], 0, TRAY[1], 0, drawTray);
    buildPole(part);
    buildLamp(part);
    buildTrayLegs(part);
  });

  await breathe();
  const security = float("security", right.group, 2.0, 0.5, 0.98, 2, (part) => {
    buildSecurityPlate(part);
    buildKeypad(part);
    KEYS.forEach(({ at, tone }) => part.solid(tone, keyGeometry(), ...at, { edge: null }));
    // Lying on its back.
    buildLock(part, part, 1, (geometry) => geometry.rotateX(-PI / 2).translate(...LOCK.at));
    part.decal("floor", SECURITY_PLATE[0], SECURITY_PLATE[2], 0, SECURITY_PLATE[1], 0, drawDots);
    buildLeg(part);
  });

  await breathe();
  const ui = float("ui", root, 3.05, -0.05, 3.1, 3, (part) => {
    buildFoot(part);
    buildScreen(part);
    buildKeyboard(part);
  });
  const writing = createWriting(kit, ui.group);

  await breathe();
  let crew;
  const agents = float("agents", root, 3.4, 0.55, -3.5, 4, (part) => {
    crew = createAgents(kit, { plate: part, legs: part, chip: part });
  });

  await breathe();
  const answers = float("answers", lid.group, 0, 0, -2.3, 5, (part) => {
    [-LEG.x, LEG.x].forEach((x) => buildArchLeg(part, x));
    printLeg(part, 1.48);
    buildBeam(part);
    buildWall(part);
  });

  // Printed on the inside of the two side walls.
  await breathe();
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
  await breathe();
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

  for (const part of [bottom, front, back, lid, left, right]) {
    await breathe();
    part.done();
  }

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

  /* ---- pages in, answers out --------------------------------------------- */
  const stream = createStream(light);
  await breathe();
  const pages = createPages(kit, root, stream.length + 12);
  const turned = new Euler();

  const layPages = (openness, travelled) => {
    pages.begin();
    // Without Docamend there is nothing to read.
    const left = 1 - looks.docamend.value.y / FADED;
    // Those on a part that is out of its place go along with it.
    const out = (id) => (puller === id ? pulled : 0);
    const tray = [dropped.group.position.x - TRAY_AT[0] + HALF, dropped.group.position.y];
    stream.forEach((page) => {
      const along = alongOf(page, travelled);
      const z = ENTRY - along;
      const from = 0.8 + Math.abs(z) * 0.012 + page.level * 0.03;
      const shown = smooth(from, from + 0.1, openness) * left;
      if (shown < 0.01) return;

      if (isDropped(page)) {
        // Points without proof hop off onto the tray and queue there.
        const past = pastOf(page, travelled);
        if (past > 0 && !(gone === "dropped" && past >= FLIGHT)) {
          const t = smooth(0, FLIGHT, past);
          const arc = Math.sin(t * PI);
          const [laneX, rowY] = rowOf(page);
          const [x, y, atZ, size] = queued(past);
          pages.pose.setFromEuler(turned.set(arc * 0.5, (t * PI) / 2 + arc * 0.3, -arc * 0.6));
          pages.place(
            DROPPED,
            mix(laneX, TRAY_AT[0] + x + tray[0], t),
            mix(rowY, tray[1] + y, t) + arc * 1.2,
            mix(CHECK_Z, TRAY_AT[2] + atZ, t),
            size * shown
          );
        }
        if (z < CHECK_Z) return;
      }

      const [x, y, atZ, size] = layPage(pages, page, along, shown);
      const lifted = z > HALF ? out("pages") : 0;
      if (lifted && gone === "pages") return;
      // None hangs half over the edge.
      const edge = lifted ? mix(1, smooth(HALF, HALF + 0.3, z), lifted) : 1;
      pages.place(page.tone === 0 && z < 0 ? ANSWER : page.tone, x, y + lifted * WAYS_OUT.pages[1], atZ, size * edge);
    });
    pages.end();
  };

  /* ---- what is grey or faded --------------------------------------------- */
  const looks = Object.fromEntries(Object.keys(LOOKS.all).map((id) => [id, kit.createLook()]));
  const apart = [machine, ui.group, security.group, agents.group];
  kit.wear(root, looks.docamend, (object) => apart.includes(object));
  kit.wear(security.group, looks.security);
  kit.wear(agents.group, looks.agents);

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
  target("pages", root, 2.6, 1.5, 3.1, 0, 0, 3.2);
  target("answers", root, 3, 1.4, 6.1, 0, 0, -4.8);
  // These reach below their part, so it cannot lift out from under the pointer.
  const reach = 0.3;
  target("vectors", vectors.group, 2.5, 1.6 + reach, 2.4, 0, -reach, 0);
  target("dropped", dropped.group, 2.6, 0.8 + reach, 1.5, 0, -reach, 0);
  target("security", security.group, 1.5, 0.3 + reach, 0.92, 0, -reach, 0);
  target("ui", ui.group, 1.5, 1.7 + reach, 2.5, 0.1, -reach, 0);
  target("agents", agents.group, 2.5, 0.7 + reach, 2.5, 0, -reach, 0);
  const cubeTarget = new Mesh(new BoxGeometry(OUTER, OUTER, OUTER), hidden);
  cubeTarget.position.y = HALF;
  root.add(cubeTarget);

  // What only the rooms draw with. Its programs are built along with the others,
  // in time for the first one that is opened.
  const forRooms = new Group();
  const speck = new BoxGeometry(0.01, 0.01, 0.01);
  forRooms.add(
    new Mesh(speck, kit.dress(new MeshBasicMaterial({ map: kit.textures[0] }))),
    new InstancedMesh(speck, kit.accentMaterial(), 1)
  );
  forRooms.visible = false;
  root.add(forRooms);

  const anchors = {
    pages: root,
    machine: works.layers[2],
    vectors: vectors.group,
    answers: answers.group,
    dropped: dropped.group,
    security: security.group,
    ui: ui.group,
    agents: agents.group,
  };
  /** What comes out of the cube, and where it stands. */
  const bodies = { ...anchors, pages: front.group, machine };

  /* ---- state and frame ---------------------------------------------------- */
  const size = { w: 1, h: 1 };
  /** Until then nobody sees it, and nothing outside has to follow it. */
  let isReady = false;
  let lineScale = 1;
  const lifts = Object.fromEntries(Object.keys(PART_POINTS).map((id) => [id, 0]));
  const lean = new Vector2();
  const leanTo = new Vector2();
  let wanted = still ? 1 : 0;
  let openness = wanted;
  let active = null;
  let view = "all";
  /** Goes from the words of Docamend on the machine, at 0, to those of AI Bank. */
  let words = 0;
  let peek = 0;
  let isPeeking = false;
  /** A part that is shown somewhere else for now. */
  let gone = null;
  /** The part that comes out, whether it is on its way out, and how far it is. */
  let puller = null;
  let isPulled = false;
  let pulled = 0;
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
    if (!still) travelled += dt * settledIn * (BELT_PACE + lifts.pages * 1.1 + lifts.answers * 1.1);

    const fold = (a, b) => ((1 - drop(a, b, q)) * PI) / 2;
    lid.group.rotation.x = fold(0.13, 0.55) - peek * 0.16;
    back.group.rotation.x = fold(0.2, 0.8);
    right.group.rotation.z = fold(0.28, 0.6);
    front.group.rotation.x = -fold(0.36, 0.7);
    left.group.rotation.z = -fold(0.44, 0.78);
    root.rotation.set(-lean.y * 0.035, lean.x * 0.06, 0);

    // The layers sit flat inside the cube, then spread and breathe.
    const spread = smooth(0.55, 0.95, q);
    const { gap, float: over } = gapAt(clock, lifts.machine, spread, settledIn);
    works.spread(gap, gap, over);
    works.readAlong(clock, spread * (0.8 + lifts.machine * 0.4));
    works.scanner.material.opacity = settledIn * scanAt(clock);
    glow.intensity = settledIn * 2.2 + 8 * smooth(0.12, 0.35, q) * (1 - smooth(0.6, 0.85, q));

    // Closed, it is the logo, and all of it can be seen.
    const settled = smooth(0.55, 0.9, q);
    const look = still ? 1 : 1 - Math.exp(-dt * LOOK_PACE);
    Object.entries(looks).forEach(([id, { value }]) => {
      const [grey, faded] = isPulled && lookOf(puller) === id ? FULL : LOOKS[view][id];
      value.x = mix(value.x, grey * settled, look);
      value.y = mix(value.y, faded * settled * (active && lookOf(active) === id ? POINTED_AT : 1), look);
    });
    words = mix(words, view === "bank" ? 1 : 0, look);
    works.setWords(words);

    pulled = mix(pulled, isPulled ? 1 : 0, 1 - Math.exp(-dt * OUT_PACE));
    machine.position.y = puller === "machine" ? pulled * WAYS_OUT.machine[1] : 0;
    machine.visible = gone !== "machine";
    front.group.position.y = puller === "pages" ? pulled * WAYS_OUT.pages[1] : 0;
    front.group.visible = gone !== "pages";
    if (puller === "machine") glow.intensity *= 1 - pulled;
    floats.forEach(({ id, group, x, y, z, order, phase }) => {
      const arrive = overshoot((q - 0.74 - order * 0.018) / 0.16);
      group.visible = q > 0.74 + order * 0.018 && id !== gone;
      group.scale.setScalar(Math.max(0.01, arrive));
      const bob = id === "answers" ? 0 : Math.sin(clock * 1.1 + phase) * 0.045 * settledIn;
      const out = id === puller ? pulled : 0;
      // It stands in front of the machine, so it makes room once it is not wanted.
      const aside = id === "ui" ? (looks.ui.value.y / FADED) * ASIDE : 0;
      group.position.z = z + aside;
      group.position.x = x + aside + out * (WAYS_OUT[id]?.[0] ?? 0);
      group.position.y = y * arrive + bob + lifts[id] * (id === "answers" ? 0.12 : 0.28) + out * (WAYS_OUT[id]?.[1] ?? 0);
    });
    space.group.rotation.y = spinAt(clock) * settledIn;
    showQuestions(clock, still);
    writing.place(clock, still);
    crew.place(clock, lifts.agents, still);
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
    belt.move(travelled);
    layPages(q, travelled);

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

    if (!isReady) return;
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
    renderer.setDrawingBufferSize(size.w, size.h, pixelRatioFor(size.w, size.h, light));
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

  const applyTheme = () => {
    glow.color.copy(kit.palette.accent);
    writing.paint();
    kit.wear(ui.group, looks.ui);
  };
  applyTheme();

  return {
    /** Resolves once the scene can be drawn without a pause. */
    async warmUp() {
      // Open, as most of it is inside. Also gives all that has colours of its own those colours.
      openness = 1;
      update(0);
      await warmUp(renderer, scene, camera, kit.textures);
      await drawInPieces(renderer, scene, camera);
      openness = wanted;
      isReady = true;
    },
    resize(w, h) {
      size.w = w;
      size.h = h;
      fitCanvas();
      lineScale = Math.min(1.1, Math.max(0.6, w / 850));
      kit.setLineScale(lineScale, w, h);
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
    /** @param {keyof typeof LOOKS} next what is shown in colour */
    setView(next) {
      view = next;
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
    /** Lets a part come out of its place, or go back with null. */
    pull(id) {
      if (still) return;
      puller = id ?? puller;
      isPulled = Boolean(id);
      stir();
      redrawIfIdle();
    },
    /**
     * All it takes to draw a part elsewhere just as it is here: its foot on the
     * canvas, the way it still has to go and how fast, the size of a unit, how
     * it is turned, the width of lines, and the time its movements go by.
     */
    locate(id) {
      const [x, y] = toScreen(bodies[id], [0, 0, 0]);
      const left = still || !isPulled ? 0 : 1 - pulled;
      const end = toScreen(bodies[id], [WAYS_OUT[id][0] * left, WAYS_OUT[id][1] * left, 0]);
      return {
        x,
        y,
        rest: [end[0] - x, end[1] - y],
        pace: OUT_PACE,
        isOut: left < 0.2,
        unit: size.w / (camera.right - camera.left),
        tilt: root.rotation.x,
        turn: root.rotation.y,
        line: lineScale,
        clock,
        travelled,
        beltPace: BELT_PACE + (lifts.pages + lifts.answers) * 1.1,
        lift: lifts[id],
        look: looks[lookOf(id)]?.value.toArray() ?? FULL,
        words,
      };
    },
    setGone(id) {
      gone = id;
      // Now, also when it is running: the part is about to be shown elsewhere.
      draw(0);
    },
    clearPeek() {
      isPeeking = false;
    },
    refreshTheme() {
      kit.refresh();
      applyTheme();
      redrawIfIdle();
    },
    dispose() {
      loop.setRunning(false);
      scene.traverse((object) => object.geometry?.dispose());
      [...pages.meshes, works.attention].forEach((mesh) => mesh.dispose());
      kit.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
