import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  OctahedronGeometry,
  Vector3,
} from "three";
import { nextFrame } from "../../../../lib/frames";
import { clamp, drop, ease, mix, smooth, spring } from "../motion";
import { createStage } from "../room/stage";
import {
  DOT,
  DOTS,
  GLASS,
  LED,
  PLATE,
  buildLegs,
  buildPlate,
  buildStacks,
  createQuestions,
  drawFrame,
  drawPath,
  floorGrid,
  spinAt,
} from "../vectorPart";

/**
 * The inside of the cube's "Vector search" part. It starts as that part, in the
 * same place and size on the screen, then comes to the middle and opens: the
 * glass walls fold out, the dots settle on the ground as pages, and the ground
 * rises. Its height is how close each place is in meaning to the question. The
 * closest pages come up to the question, each on a thread to where it belongs.
 *
 * Units: the part in the cube, UNIT times as large.
 */
const { PI } = Math;
const UNIT = 4;
const [WIDTH, FLOOR, DEPTH] = PLATE.map((side) => side * UNIT);
/** Half the side of the map. */
const REACH = 4.25;
const WALL_H = 2.5;

const MOST_TALL = 2.9;
/** A question reaches one unit further every this many seconds. */
const WAVE = 0.085;
const RISE_SECONDS = 0.75;
/** The most pages that come up. */
export const FOUND = 4;

/** The found pages, next to each other under the question. */
const FAN = { gap: 1.02, below: 1.75, size: 2.5 };

/** A page that is pointed at comes this much closer, and gets this much larger. */
const CLOSER = { by: 1.7, size: 0.75 };

/**
 * Made in pieces, a frame apart, so the page keeps moving meanwhile.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {object} options
 * @param {{ at: number[] }[]} options.lines
 * @param {(layout: object) => void} options.onLayout where things are on the screen
 * @param {() => void} options.onClosed
 */
export async function createMeaningScene(canvas, { lines, light = false, still = false, onLayout, onClosed }) {
  const stage = await createStage(canvas, { unit: UNIT, floor: FLOOR, fit: [14.8, 13.4], light, still, onClosed });
  const { kit, root, at: now, eye, stir, redrawIfIdle, toScreen } = stage;
  const { Part } = kit;

  /* ---- the part as it is in the cube ------------------------------------- */
  const plate = new Part(root);
  buildPlate(plate, UNIT);
  const floorDecal = (draw) =>
    plate.decal("floor", WIDTH, DEPTH, 0, FLOOR, 0, (c, w, h, css) => draw(c, w, h, css, UNIT), 75);
  floorDecal(drawFrame);
  const path = floorDecal(drawPath);
  plate.done();
  // These go down into the plate to make room.
  const stacks = new Part(root);
  buildStacks(stacks, UNIT, 0);
  stacks.done();
  const legs = new Part(root);
  buildLegs(legs, UNIT);
  legs.done();
  const led = new Mesh(new BoxGeometry(0.07 * UNIT, 0.07 * UNIT, 0.02 * UNIT), kit.accentMaterial());
  led.position.set(...LED.map((at) => at * UNIT));
  root.add(led);
  const asking = new Group();
  asking.position.set(GLASS.x * UNIT, (GLASS.y + GLASS.side / 2) * UNIT, GLASS.z * UNIT);
  root.add(asking);
  const showQuestions = createQuestions(Part, asking, UNIT);

  await nextFrame();

  /* Four walls, each on a hinge along the ground, one unit square. */
  const glass = new Group();
  root.add(glass);
  const floor = new Part(glass);
  floor.ink(floorGrid(1), "ink");
  floor.done();
  const walls = [0, 1, 2, 3].map((i) => {
    const turn = new Group();
    turn.rotation.y = (i * PI) / 2;
    glass.add(turn);
    const wall = new Part(turn, 0, 0, 0.5);
    wall.ink([-0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, 0.5, 1, 0, -0.5, 1, 0, -0.5, 1, 0, -0.5, 0, 0], "raised");
    // The lines on the floor go on up the walls.
    const rules = new Part(wall.group);
    for (let k = 1; k < 4; k += 1) {
      rules.ink([k / 4 - 0.5, 0, 0, k / 4 - 0.5, 1, 0, -0.5, k / 4, 0, 0.5, k / 4, 0], "ink");
    }
    return { group: wall.done().group, rules: rules.done().group };
  });
  const top = new Part(glass);
  top.ink([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 0, -0.5], "raised");
  top.done();

  await nextFrame();

  /* ---- the ground -------------------------------------------------------- */
  const SIDE = light ? 34 : 48;
  const PITCH = (REACH * 2) / SIDE;
  const CELLS = SIDE * SIDE;
  const ground = new InstancedMesh(
    new BoxGeometry(PITCH * 0.86, 1, PITCH * 0.86).translate(0, 0.5, 0),
    kit.dress(new MeshLambertMaterial()),
    CELLS
  );
  ground.instanceMatrix.setUsage(DynamicDrawUsage);
  ground.castShadow = true;
  ground.receiveShadow = true;
  ground.frustumCulled = false;
  ground.position.y = FLOOR;
  root.add(ground);
  const cellAt = new Matrix4();
  const cellColor = new Color();
  const centers = Array.from({ length: CELLS }, (_, i) => [
    (Math.floor(i / SIDE) + 0.5) * PITCH - REACH,
    ((i % SIDE) + 0.5) * PITCH - REACH,
  ]);
  centers.forEach(([x, z], i) => {
    ground.setMatrixAt(i, cellAt.makeScale(1, 0.01, 1).setPosition(x, 0, z));
    // From the start: its shader is another one with colours.
    ground.setColorAt(i, cellColor);
  });

  const spots = lines.map(({ at }) => [at[0] * (REACH - 0.4), at[1] * (REACH - 0.4)]);
  const cellOf = ([x, z]) => {
    const [row, column] = [x, z].map((value) => Math.min(SIDE - 1, Math.max(0, Math.floor((value + REACH) / PITCH))));
    return row * SIDE + column;
  };
  const cells = spots.map(cellOf);
  /** How much each line has to say about each cell: [cell, line, weight] in a row. */
  const pull = [];
  const crowd = new Float32Array(CELLS);
  centers.forEach(([x, z], cell) => {
    spots.forEach(([lx, lz], line) => {
      const far = (x - lx) ** 2 + (z - lz) ** 2;
      // Further away it no longer counts.
      if (far > 2.4) return;
      crowd[cell] += Math.exp(-far / 0.62);
      if (far < 1.3) pull.push(cell, line, Math.exp(-far / 0.34));
    });
  });
  const mostCrowded = Math.max(...crowd);

  /** Height of each cell, where it comes from and goes to, and how warm it is. */
  const tall = new Float32Array(CELLS).fill(0.01);
  const from = new Float32Array(CELLS).fill(0.01);
  const to = new Float32Array(CELLS);
  const warm = new Float32Array(CELLS);
  const warmFrom = new Float32Array(CELLS);
  const warmTo = new Float32Array(CELLS);
  const wait = new Float32Array(CELLS);
  let risen = 99;
  let lastWait = 0;

  /** Hills where many lines are close together. */
  const rest = () => {
    for (let i = 0; i < CELLS; i += 1) {
      to[i] = 0.1 + (crowd[i] / mostCrowded) ** 1.8 * 1.9;
      warmTo[i] = 0;
    }
  };
  const setOff = ([x, z], pace) => {
    from.set(tall);
    warmFrom.set(warm);
    centers.forEach(([cx, cz], i) => (wait[i] = Math.hypot(cx - x, cz - z) * pace));
    lastWait = Math.max(...wait);
    risen = 0;
  };

  const low = new Color();
  const mid = new Color();
  const shapeGround = (dt) => {
    if (risen > lastWait + RISE_SECONDS) return false;
    risen += dt;
    const { array } = ground.instanceMatrix;
    for (let i = 0; i < CELLS; i += 1) {
      const t = clamp((risen - wait[i]) / RISE_SECONDS);
      const s = spring(t);
      tall[i] = Math.max(0.01, mix(from[i], to[i], s));
      warm[i] = clamp(mix(warmFrom[i], warmTo[i], Math.min(1, s)));
      array[i * 16 + 5] = tall[i];
      cellColor.copy(low).lerp(mid, clamp(tall[i] / 1.9)).lerp(kit.palette.accent, warm[i]);
      ground.setColorAt(i, cellColor);
    }
    ground.instanceMatrix.needsUpdate = true;
    ground.instanceColor.needsUpdate = true;
    return true;
  };

  await nextFrame();

  /* ---- one page for every line ------------------------------------------- */
  const PAGE = [0.3, 0.38, 0.03];
  const face = (paper, ink, title) =>
    kit.texture(PAGE[0], PAGE[1], (c, w, h, css) => {
      c.fillStyle = css[paper];
      c.fillRect(0, 0, w, h);
      c.fillStyle = css[title];
      c.fillRect(0.04, 0.045, 0.13, 0.03);
      c.fillStyle = css[ink];
      [0.22, 0.19, 0.22, 0.16, 0.2, 0.1].forEach((length, i) => c.fillRect(0.04, 0.11 + i * 0.04, length, 0.014));
    }, 320);
  const pageGeometry = new BoxGeometry(...PAGE).translate(0, PAGE[1] / 2, 0);
  const papers = [["paper", ["paper", "soft", "accent"]], ["accent", ["accent", "onAccent", "onAccent"]]].map(([tone, look]) => {
    const edge = kit.fills[tone];
    const printed = kit.dress(new MeshLambertMaterial({ map: face(...look) }));
    const mesh = new InstancedMesh(pageGeometry, [edge, edge, edge, edge, printed, printed], lines.length);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  });
  const dots = new InstancedMesh(new IcosahedronGeometry(DOT * UNIT, 1), kit.dress(new MeshLambertMaterial()), lines.length);
  dots.instanceMatrix.setUsage(DynamicDrawUsage);
  dots.castShadow = true;
  dots.receiveShadow = true;
  dots.frustumCulled = false;
  root.add(dots);
  /* Every dot of the closed glass becomes the page closest to it on the map.
     There are more pages than dots, so some come out of a dot that has its own. */
  const sources = new Array(lines.length);
  const howFar = ({ at: [x, , z] }, i) => Math.hypot(x / 0.56 - lines[i].at[0], z / 0.56 - lines[i].at[1]);
  const free = new Set(lines.keys());
  DOTS.forEach((dot) => {
    const next = [...free].reduce((a, b) => (howFar(dot, b) < howFar(dot, a) ? b : a));
    sources[next] = { dot, size: dot.size / DOT };
    free.delete(next);
  });
  free.forEach((i) => {
    sources[i] = { dot: DOTS.reduce((a, b) => (howFar(b, i) < howFar(a, i) ? b : a)), size: 0 };
  });
  const paintDots = () => {
    sources.forEach(({ dot }, i) => dots.setColorAt(i, kit.fills[dot.tone].color));
    dots.instanceColor.needsUpdate = true;
  };

  /* ---- the question ------------------------------------------------------ */
  const question = new Part(root);
  question.solid("accent", new OctahedronGeometry(0.34), 0, 0, 0);
  question.done();
  const threads = new InstancedMesh(
    new CylinderGeometry(0.02, 0.02, 1, 6).translate(0, 0.5, 0),
    kit.accentMaterial(),
    FOUND * 2
  );
  threads.instanceMatrix.setUsage(DynamicDrawUsage);
  threads.frustumCulled = false;
  root.add(threads);

  /* ---- state ------------------------------------------------------------- */
  let found = [];
  let hovered = -1;
  /** How far each page has come up to the question, and how far it is lifted by pointing at it. */
  const near = new Float32Array(lines.length);
  const lift = new Float32Array(lines.length);
  /** Its place among the found ones, from the middle. It is kept while the page goes back. */
  const seat = new Float32Array(lines.length);
  const asked = { isOn: false, x: 0, z: 0, y: 3, toX: 0, toZ: 0, toY: 3, shown: 0, fall: 0 };
  const dummy = new Object3D();
  const axis = new Vector3(0, 1, 0);
  const way = new Vector3();
  const footOf = (i) => FLOOR + tall[cells[i]];
  /** Where the foot of each page is, and its size. */
  const pages = lines.map(() => ({ x: 0, y: 0, z: 0, size: 1, rest: { x: 0, y: 0, z: 0, size: 1 } }));
  const toEye = new Vector3();
  const placePage = (i, quiet) => {
    const [x, z] = spots[i];
    const page = pages[i];
    const up = near[i];
    page.x = mix(x, asked.x + Math.cos(now.azimuth) * seat[i] * FAN.gap, up);
    page.z = mix(z, asked.z - Math.sin(now.azimuth) * seat[i] * FAN.gap, up);
    page.y = mix(footOf(i), asked.y - FAN.below - seat[i] ** 2 * 0.07 + Math.sin(now.clock * 1.3 + i) * 0.03, up);
    page.size = mix(quiet, FAN.size, up);
    const { rest } = page;
    Object.assign(rest, { x: page.x, y: page.y, z: page.z, size: page.size });
    if (lift[i] < 0.001) return page;
    // Straight toward the eye, so that it grows around the place it has on the screen.
    const grown = page.size * (1 + lift[i] * mix(CLOSER.size, 0.16, up));
    const half = PAGE[1] / 2;
    toEye.set(rest.x, rest.y + half * rest.size, rest.z).sub(eye).negate().normalize().multiplyScalar(lift[i] * CLOSER.by);
    page.x += toEye.x;
    page.y += toEye.y + half * (rest.size - grown);
    page.z += toEye.z;
    page.size = grown;
    return page;
  };
  const placePages = (dt) => {
    const glide = still ? 1 : 1 - Math.exp(-dt * 8);
    const settle = now.opened;
    const spin = spinAt(now.partClock);
    const [cos, sin] = [Math.cos(spin), Math.sin(spin)];
    const counts = [0, 0];
    lines.forEach((_, i) => {
      const [x, z] = spots[i];
      const isFound = found.includes(i);
      const delay = (i % 13) * 0.009;
      const go = ease(0.3 + delay, 0.62 + delay, settle);
      const fall = drop(0.45 + delay, 0.76 + delay, settle);
      const isPage = smooth(0.7 + delay, 0.8 + delay, settle);
      near[i] = mix(near[i], isFound && risen > 0.3 ? 1 : 0, still ? 1 : glide * 0.7);
      lift[i] = mix(lift[i], i === hovered ? 1 : 0, glide);
      // In the glass, then out over the map, then down.
      const { dot, size: own } = sources[i];
      const gx = (GLASS.x + dot.at[0] * cos + dot.at[2] * sin) * UNIT;
      const gz = (GLASS.z - dot.at[0] * sin + dot.at[2] * cos) * UNIT;
      const high = (GLASS.y + GLASS.side / 2 + dot.at[1]) * UNIT;
      dummy.position.set(mix(gx, x, go), mix(high + Math.sin(go * PI) * 0.8, footOf(i) + 0.12, fall), mix(gz, z, go));
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(Math.max(0.001, mix(own, 1, smooth(0, 0.35, go)) * (1 - isPage)));
      dummy.updateMatrix();
      dots.setMatrixAt(i, dummy.matrix);
      if (isPage < 0.01) return;
      const page = placePage(i, asked.isOn && !isFound ? 0.8 : 1);
      dummy.position.set(page.x, page.y, page.z);
      dummy.rotation.set(0, now.azimuth, 0);
      dummy.scale.setScalar(isPage * page.size);
      dummy.updateMatrix();
      const kind = near[i] > 0.12 ? 1 : 0;
      papers[kind].setMatrixAt(counts[kind], dummy.matrix);
      counts[kind] += 1;
    });
    papers.forEach((mesh, kind) => {
      mesh.count = counts[kind];
      mesh.instanceMatrix.needsUpdate = true;
    });
    dots.visible = settle < 0.95;
    dots.instanceMatrix.needsUpdate = true;
  };

  const placeQuestion = (dt) => {
    const glide = still ? 1 : 1 - Math.exp(-dt * 7);
    asked.shown = mix(asked.shown, asked.isOn ? 1 : 0, glide);
    asked.fall = still ? 1 : Math.min(1, asked.fall + dt / 0.5);
    asked.x = mix(asked.x, asked.toX, glide);
    asked.z = mix(asked.z, asked.toZ, glide);
    asked.y = mix(asked.y, asked.toY, glide);
    const y = asked.y + (1 - drop(0, 1, asked.fall)) * 5 + Math.sin(now.clock * 1.5) * 0.06;
    question.group.visible = asked.shown > 0.03;
    question.group.position.set(asked.x, y, asked.z);
    question.group.rotation.y = now.clock * 0.8;
    question.group.scale.setScalar(Math.max(0.01, asked.shown));
    let count = 0;
    const thread = (x0, y0, z0, x1, y1, z1, thick) => {
      way.set(x1 - x0, y1 - y0, z1 - z0);
      dummy.position.set(x0, y0, z0);
      dummy.scale.set(thick, Math.max(0.001, way.length()), thick);
      dummy.quaternion.setFromUnitVectors(axis, way.normalize());
      dummy.updateMatrix();
      threads.setMatrixAt(count, dummy.matrix);
      count += 1;
    };
    found.forEach((i) => {
      if (near[i] < 0.05) return;
      const page = pages[i];
      const [x, z] = spots[i];
      thread(asked.x, y, asked.z, page.x, page.y + PAGE[1] * page.size, page.z, near[i]);
      thread(page.x, page.y, page.z, x, footOf(i), z, near[i] * 0.55);
    });
    threads.count = count;
    threads.instanceMatrix.needsUpdate = true;
  };

  /** The middle of the part's foot to start with, the middle of the map in the end. */
  const placeWalls = () => {
    const { opened } = now;
    const grow = ease(0.16, 0.44, opened);
    const wide = mix(GLASS.side * UNIT, REACH * 2 + 0.2, grow);
    const high = mix(GLASS.side * UNIT, WALL_H, grow);
    glass.position.set(mix(GLASS.x * UNIT, 0, grow), mix(GLASS.y * UNIT, FLOOR + 0.02, grow), mix(GLASS.z * UNIT, 0, grow));
    glass.rotation.y = spinAt(now.partClock) * (1 - grow);
    // Under the ground once that is there.
    floor.group.position.y = opened > 0.72 ? -0.05 : 0;
    const climb = ease(0.08, 0.42, opened);
    glass.scale.set(wide, high, wide);
    walls.forEach(({ group: wall, rules }, i) => {
      rules.visible = climb > 0.01;
      rules.scale.y = Math.max(0.01, climb);
      const fold = drop(0.42 + i * 0.035, 0.74 + i * 0.035, opened);
      wall.rotation.x = (fold * PI) / 2;
      // Lying down, its height runs along the ground.
      wall.scale.y = mix(1, high / wide, fold);
    });
    const away = smooth(0.4, 0.56, opened);
    top.group.position.y = 1 + away * 1.4;
    top.group.scale.setScalar(Math.max(0.001, 1 - away));
    top.group.visible = away < 0.98;
    const sink = ease(0.14, 0.4, opened);
    stacks.group.position.y = FLOOR - sink * 0.75 * UNIT;
    stacks.group.visible = sink < 0.99;
    ground.visible = opened > 0.6;
    // What only the small part has.
    const left = 1 - smooth(0.02, 0.18, opened);
    legs.group.visible = left > 0.01;
    legs.group.scale.y = Math.max(0.01, left);
    path.visible = left > 0.01;
    path.material.opacity = left;
    led.visible = left > 0.5 && (still || Math.sin(now.partClock * 4) > -0.55);
    asking.visible = left > 0.01;
    asking.scale.setScalar(Math.max(0.01, left));
    asking.rotation.y = spinAt(now.partClock);
    if (asking.visible) showQuestions(now.partClock, still);
  };

  /** Whether the ground is between a place and the eye. */
  const isHidden = ([x, y, z], far) => {
    const [sx, sy, sz] = [(eye.x - x) / far, (eye.y - y) / far, (eye.z - z) / far];
    for (let s = PITCH * 0.6; y + sy * s < FLOOR + MOST_TALL; s += PITCH * 0.5) {
      const spot = [x + sx * s, z + sz * s];
      if (Math.abs(spot[0]) > REACH || Math.abs(spot[1]) > REACH) return false;
      if (FLOOR + tall[cellOf(spot)] > y + sy * s) return true;
    }
    return false;
  };

  let isUp = false;
  const update = (dt) => {
    const { opened, wanted } = now;
    // The ground comes up once the first dots are down, and is flat again before it closes.
    if (!isUp && wanted && opened > 0.62) {
      isUp = true;
      rest();
      setOff([0, 0], 0.07);
    } else if (isUp && !wanted) {
      isUp = false;
      to.fill(0.01);
      warmTo.fill(0);
      setOff([0, 0], 0);
    }
    const isMoving = shapeGround(still ? 9 : wanted ? dt : dt * 2.2);
    placeWalls();
    placePages(dt);
    placeQuestion(dt);
    if (isMoving) stir(300);
  };

  const applyTheme = () => {
    const { palette } = kit;
    low.copy(palette.tones.base[0]);
    mid.copy(palette.tones.mid[0]);
    if (palette.isLight) mid.lerp(kit.palette.tones.ink[0], 0.16);
    else mid.multiplyScalar(1.5);
    paintDots();
    // The colours of the ground are only written while it moves.
    setOff([0, 0], 0);
  };
  const clear = () => {
    found = [];
    asked.isOn = false;
    if (isUp && now.wanted) {
      rest();
      setOff([asked.x, asked.z], WAVE * 0.5);
    }
    stir(1600);
    redrawIfIdle();
  };

  return stage.run(
    {
      update,
      onLayout: () =>
        onLayout?.({
          opened: now.opened,
          head: (i) => toScreen(pages[i].x, pages[i].y + PAGE[1] * pages[i].size, pages[i].z),
          ground: ([x, z]) => {
            const at = [x * (REACH - 0.4), z * (REACH - 0.4)];
            return toScreen(at[0], FLOOR + tall[cellOf(at)] + 0.75, at[1]);
          },
        }),
      paint: applyTheme,
      onClose: clear,
    },
    {
      /** Lets the ground rise where lines are close to the question, and the best ones come up to it. */
      show(scores, lifted, isTyping) {
        found = lifted;
        const best = scores[found[0]];
        const most = Math.max(best, 0.42);
        const strength = scores.map((score) => clamp((score - 0.06) / (most - 0.06)) ** 1.7);
        to.fill(0);
        for (let k = 0; k < pull.length; k += 3) {
          const value = strength[pull[k + 1]] * pull[k + 2];
          if (value > to[pull[k]]) to[pull[k]] = value;
        }
        for (let i = 0; i < CELLS; i += 1) {
          warmTo[i] = clamp((to[i] - 0.16) * 2);
          to[i] = 0.08 + to[i] * MOST_TALL;
        }
        found.forEach((i, k) => (seat[i] = k - (found.length - 1) / 2));
        // It hangs over its best matches, nearest to the best one.
        const weights = found.slice(0, 3).map((i, k) => strength[i] / (k + 1));
        const all = weights.reduce((sum, weight) => sum + weight, 0) || 1;
        asked.toX = weights.reduce((sum, weight, k) => sum + weight * spots[found[k]][0], 0) / all;
        asked.toZ = weights.reduce((sum, weight, k) => sum + weight * spots[found[k]][1], 0) / all;
        asked.toY = FLOOR + MOST_TALL * Math.min(1, best / most) + 2.75;
        if (still || !asked.isOn) Object.assign(asked, { x: asked.toX, z: asked.toZ, y: asked.toY });
        if (!asked.isOn || !isTyping) asked.fall = 0;
        asked.isOn = true;
        setOff([asked.toX, asked.toZ], isTyping ? WAVE * 0.35 : WAVE);
        if (!isTyping) wait.forEach((value, i) => (wait[i] = value + 0.26));
        lastWait += isTyping ? 0 : 0.26;
        stir(1600);
        redrawIfIdle();
      },
      clear,
      setHovered(i) {
        hovered = i;
        stir();
        redrawIfIdle();
      },
      /**
       * The line whose page is seen at a point of the screen, or is at most
       * `spare` pixels beside it, or -1. It goes by where the pages rest, so one
       * that comes closer does not get in the way of its neighbours.
       */
      lineAt(x, y, spare) {
        let best = -1;
        let least = Infinity;
        let front = Infinity;
        const [cos, sin] = [Math.cos(now.azimuth), Math.sin(now.azimuth)];
        pages.forEach(({ rest }, i) => {
          const [w, h] = [(PAGE[0] / 2) * rest.size, (PAGE[1] / 2) * rest.size];
          const middle = rest.y + h;
          const [mx, my] = toScreen(rest.x, middle, rest.z);
          const wide = toScreen(rest.x + cos * w, middle, rest.z - sin * w)[0] - mx;
          const high = my - toScreen(rest.x, middle + h, rest.z)[1];
          const [dx, dy] = [(x - mx) / wide, (my - y) / high];
          const [onX, onY] = [dx, dy].map((value) => Math.min(1, Math.max(-1, value)));
          const beside = Math.hypot((dx - onX) * wide, (dy - onY) * high);
          if (beside > Math.min(spare, least)) return;
          const at = [rest.x + cos * w * onX, middle + h * onY, rest.z - sin * w * onX];
          const far = Math.hypot(at[0] - eye.x, at[1] - eye.y, at[2] - eye.z);
          // Of two in the same place, the one in front.
          if (beside === least && far > front) return;
          if (!isHidden(at, far)) [best, least, front] = [i, beside, far];
        });
        return best;
      },
    }
  );
}
